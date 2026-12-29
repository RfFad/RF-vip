// Semua operasi tulis ke Realtime Database.
// Setiap pemain punya nomor versi (rev). Rules hanya menerima rev lama + 1,
// jadi jika dua admin menulis bersamaan, yang kedua ditolak lalu diulang
// dengan data terbaru. Satu update() bersifat atomik: berhasil semua atau batal semua.
import { ref, get, update, push, child, onValue, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { db } from "./firebase-init.js";

let online = false;
if (db) onValue(ref(db, ".info/connected"), (snap) => { online = snap.val() === true; });

const read = async (id) => (await get(ref(db, "players/" + id))).val();
const newKey = (path) => push(child(ref(db), path)).key;

async function commit(build) {
  // Tanpa cek ini, penulisan saat offline akan diantre diam-diam.
  if (!online) throw new Error("Tidak ada koneksi ke database. Periksa internet lalu coba lagi.");
  for (let attempt = 1; ; attempt++) {
    const { updates, result } = await build();
    try {
      if (Object.keys(updates).length) await update(ref(db), updates);
      return result;
    } catch (error) {
      if (attempt >= 5) throw error;
    }
  }
}

function patch(updates, id, player, changes) {
  const all = { ...changes, rev: player.rev + 1, updatedAt: serverTimestamp() };
  for (const [key, value] of Object.entries(all)) updates[`players/${id}/${key}`] = value;
}

export function addPlayer({ mlId, username, totalMatch, payment }) {
  const id = newKey("players");
  return commit(async () => ({
    updates: {
      ["players/" + id]: {
        mlId, username, totalMatch, payment,
        remainingMatch: totalMatch,
        status: "waiting",
        rev: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    },
  }));
}

export function editPlayer(id, { mlId, username, totalMatch, payment }) {
  return commit(async () => {
    const old = await read(id);
    if (!old) throw new Error("Data pemain sudah dihapus.");
    const used = old.totalMatch - old.remainingMatch;
    if (totalMatch < used) {
      throw new Error(`Pemain sudah bermain ${used} match, jadi total jatah minimal ${used}.`);
    }
    const remainingMatch = totalMatch - used;
    let status = old.status;
    if (remainingMatch === 0) status = "done";
    else if (status === "done") status = "waiting";
    const updates = {};
    patch(updates, id, old, { mlId, username, totalMatch, payment, remainingMatch, status });
    return { updates };
  });
}

export function setStatus(ids, status) {
  return commit(async () => {
    const updates = {};
    const list = await Promise.all(ids.map(read));
    list.forEach((p, i) => {
      if (p && p.remainingMatch > 0) patch(updates, ids[i], p, { status });
    });
    return { updates };
  });
}

export function deletePlayer(id) {
  return commit(async () => ({ updates: { ["players/" + id]: null } }));
}

/**
 * Mengurangi 1 match untuk setiap pemain terpilih.
 * selection: Map<idPemain, sisaMatchSaatDipilih>
 * Jika sisa di server sudah berbeda (mis. admin lain lebih dulu memproses),
 * pemain itu dilewati sehingga tidak terpotong dua kali.
 */
export function finishOneMatch(selection, user) {
  const entries = [...selection];
  return commit(async () => {
    const updates = {};
    const result = { done: [], skipped: [] };
    const list = await Promise.all(entries.map(([id]) => read(id)));
    list.forEach((p, i) => {
      const [id, expected] = entries[i];
      if (!p || p.remainingMatch <= 0 || p.remainingMatch !== expected) {
        result.skipped.push(p?.username ?? "(data terhapus)");
        return;
      }
      const remainingMatch = p.remainingMatch - 1;
      patch(updates, id, p, { remainingMatch, status: remainingMatch === 0 ? "done" : "waiting" });
      updates["history/" + newKey("history")] = {
        playerId: id,
        playerName: p.username,
        mlId: p.mlId,
        amount: 1,
        remainingAfter: remainingMatch,
        adminUid: user.uid,
        adminEmail: user.email,
        createdAt: serverTimestamp(),
      };
      result.done.push(p.username);
    });
    return { updates, result };
  });
}
