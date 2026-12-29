import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { ref, get, onValue, query, orderByChild, limitToLast }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { app, db, isConfigured } from "./firebase-init.js";
import { addPlayer, editPlayer, deletePlayer, setStatus, finishOneMatch } from "./db.js";
import { $, escapeHtml, formatDate, filterPlayers, queueNumbers, renderStats, playerCard, toList } from "./utils.js";

let players = [];
let currentUser = null;
let unsubscribers = [];
let busy = false;
let historyLimit = 50;
let unsubscribeHistory = null;
const selected = new Map(); // id -> sisa match saat dicentang

// SweetAlert2 hanya menampilkan satu popup, jadi toast tidak boleh menimpa dialog yang terbuka.
const toast = (icon, title) => {
  if (Swal.isVisible() && !Swal.getPopup().classList.contains("swal2-toast")) return;
  Swal.fire({ toast: true, position: "top", icon, title, timer: 3000, showConfirmButton: false });
};

const alertBox = (icon, title, text) =>
  Swal.fire({ icon, title, text, background: "#0d1b3d", color: "#eaf2ff" });

const confirmBox = async (title, text, confirmButtonText, icon = "question") =>
  (await Swal.fire({
    icon, title, text, confirmButtonText, showCancelButton: true, cancelButtonText: "Batal",
    confirmButtonColor: "#1f6bff",
  })).isConfirmed;

function errorMessage(error) {
  const map = {
    "auth/invalid-credential": "Email atau password salah.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa saat.",
    "auth/network-request-failed": "Tidak ada koneksi internet.",
    PERMISSION_DENIED: "Akses ditolak oleh Security Rules.",
  };
  return map[error.code] || error.message || "Terjadi kesalahan.";
}

function show(view) {
  ["loginView", "adminView"].forEach((id) => ($("#" + id).hidden = id !== view));
  $("#logoutBtn").hidden = view !== "adminView";
}

/* ---------- Daftar & pilihan ---------- */
const visiblePlayers = () => filterPlayers(players, {
  search: $("#search").value,
  status: $("#statusFilter").value,
  order: $("#order").value,
});

function render() {
  const list = visiblePlayers();
  const numbers = queueNumbers(players);
  $("#playerList").innerHTML = list.length
    ? list.map((p) => playerCard(p, numbers.get(p.id), { admin: true, checked: selected.has(p.id) })).join("")
    : `<p class="empty">${players.length ? "Tidak ada pemain yang cocok." : "Belum ada antrean. Tambahkan pemain di atas."}</p>`;
  renderSelectionBar();
}

function renderSelectionBar() {
  const names = players.filter((p) => selected.has(p.id)).map((p) => p.username);
  $("#selectedCount").textContent = `${selected.size} pemain dipilih`;
  $("#selectedNames").textContent = names.join(", ");
  ["#finishBtn", "#playingBtn", "#waitingBtn"].forEach((s) => ($(s).disabled = busy || !selected.size));
}

// Buang pilihan yang datanya berubah dari perangkat lain.
function pruneSelection() {
  let changed = false;
  for (const [id, expected] of selected) {
    const p = players.find((x) => x.id === id);
    if (!p || p.remainingMatch !== expected) { selected.delete(id); changed = true; }
  }
  if (changed && !busy) toast("info", "Sebagian pilihan dibatalkan karena datanya berubah.");
}

async function run(task, successText) {
  if (busy) return false;
  busy = true;
  document.body.classList.add("is-busy");
  renderSelectionBar();
  try {
    await task();
    if (successText) toast("success", successText);
    return true;
  } catch (error) {
    console.error(error);
    await alertBox("error", "Gagal", errorMessage(error));
    return false;
  } finally {
    busy = false;
    document.body.classList.remove("is-busy");
    renderSelectionBar();
  }
}

async function handleFinish() {
  if (busy || !selected.size) return;
  const snapshot = new Map(selected); // kunci pilihan sebelum dialog muncul
  const names = players.filter((p) => snapshot.has(p.id)).map((p) => p.username).join(", ");
  if (!(await confirmBox(`Selesai 1 match untuk ${snapshot.size} pemain?`, names, "Ya, kurangi"))) return;

  let result;
  const ok = await run(async () => {
    result = await finishOneMatch(snapshot, currentUser);
  });
  if (!ok) return;
  snapshot.forEach((_, id) => selected.delete(id));
  render();
  const skipped = result.skipped.length
    ? ` Dilewati karena datanya sudah berubah: ${result.skipped.join(", ")}.` : "";
  await alertBox(result.done.length ? "success" : "warning",
    result.done.length ? "Berhasil!" : "Tidak ada yang diproses",
    `${result.done.length} pemain dikurangi 1 match.${skipped}`);
}

async function bulkStatus(status, text) {
  const ids = [...selected.keys()];
  if (ids.length) await run(() => setStatus(ids, status), text);
}

/* ---------- Form pemain ---------- */
function readForm(form) {
  const data = {
    mlId: form.mlId.value.trim(),
    username: form.username.value.trim(),
    totalMatch: Number(form.totalMatch.value),
    payment: Number(form.payment.value),
  };
  if (!/^\d{5,12}( ?\(\d{3,6}\))?$/.test(data.mlId)) return "ID ML harus 5-12 angka, boleh diikuti server, contoh 123456789 (1234).";
  if (!data.username || data.username.length > 30) return "Username wajib diisi, maksimal 30 karakter.";
  if (!Number.isInteger(data.totalMatch) || data.totalMatch < 1 || data.totalMatch > 1000) return "Jatah bermain harus 1 sampai 1000.";
  if (form.payment.value === "" || !Number.isInteger(data.payment) || data.payment < 0 || data.payment > 1e9) return "Pembayaran harus angka 0 atau lebih (tanpa titik).";
  return data;
}

$("#addForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const data = readForm(form);
  if (typeof data === "string") return alertBox("warning", "Periksa isian", data);
  const same = players.find((p) => p.mlId === data.mlId);
  if (same && !(await confirmBox("ID ML sudah terdaftar",
    `Dipakai oleh ${same.username}. Untuk menambah jatah, sebaiknya gunakan Edit. Tetap buat data baru?`,
    "Tetap tambah", "warning"))) return;
  if (await run(() => addPlayer(data), "Pemain ditambahkan")) form.reset();
});

async function openEdit(player) {
  const field = (name, label, value, type = "text") =>
    `<label>${label}<input name="${name}" type="${type}" value="${escapeHtml(value)}"></label>`;
  const { value } = await Swal.fire({
    title: "Edit pemain",
    confirmButtonColor: "#1f6bff",
    html: `<form id="editForm" class="form-grid single">
      ${field("mlId", "ID Mobile Legends", player.mlId)}
      ${field("username", "Username", player.username)}
      ${field("totalMatch", "Total jatah bermain", player.totalMatch, "number")}
      ${field("payment", "Total pembayaran (Rp)", player.payment, "number")}
    </form>`,
    showCancelButton: true, cancelButtonText: "Batal", confirmButtonText: "Simpan",
    preConfirm: () => {
      const data = readForm($("#editForm"));
      if (typeof data === "string") { Swal.showValidationMessage(data); return false; }
      return data;
    },
  });
  if (value) await run(() => editPlayer(player.id, value), "Perubahan disimpan");
}

/* ---------- Event ---------- */
$("#playerList").addEventListener("change", (event) => {
  if (!event.target.matches("[data-select]")) return;
  const card = event.target.closest(".player");
  const p = players.find((x) => x.id === card.dataset.id);
  if (event.target.checked) selected.set(p.id, p.remainingMatch);
  else selected.delete(p.id);
  card.classList.toggle("is-selected", event.target.checked);
  renderSelectionBar();
});

$("#playerList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || busy) return;
  const player = players.find((x) => x.id === button.closest(".player").dataset.id);
  if (!player) return;
  const { action } = button.dataset;
  if (action === "edit") return openEdit(player);
  if (action === "play") return run(() => setStatus([player.id], "playing"), "Status: Sedang Bermain");
  if (action === "wait") return run(() => setStatus([player.id], "waiting"), "Status: Menunggu");
  if (await confirmBox("Hapus pemain?",
    `${player.username} akan dihapus dan pembayarannya keluar dari total pemasukan. Riwayat tetap tersimpan.`,
    "Ya, hapus", "warning")) {
    await run(() => deletePlayer(player.id), "Pemain dihapus");
  }
});

$("#selectAllBtn").addEventListener("click", () => {
  visiblePlayers().filter((p) => p.remainingMatch > 0).forEach((p) => selected.set(p.id, p.remainingMatch));
  render();
});
$("#unselectBtn").addEventListener("click", () => {
  selected.clear();
  render();
});
$("#resetBtn").addEventListener("click", () => {
  selected.clear();
  $("#search").value = "";
  $("#statusFilter").value = "all";
  $("#order").value = "oldest";
  render();
});
["#search", "#statusFilter", "#order"].forEach((s) => $(s).addEventListener("input", render));
$("#finishBtn").addEventListener("click", handleFinish);
$("#playingBtn").addEventListener("click", () => bulkStatus("playing", "Ditandai Sedang Bermain"));
$("#waitingBtn").addEventListener("click", () => bulkStatus("waiting", "Dikembalikan ke Menunggu"));
$("#moreHistoryBtn").addEventListener("click", () => { historyLimit += 50; watchHistory(); });

/* ---------- Link overlay ---------- */
$("#overlayUrl").value = new URL("overlay.html", location.href).href;
$("#copyOverlayBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#overlayUrl").value);
    toast("success", "Link disalin");
  } catch {
    $("#overlayUrl").select();
    toast("info", "Tekan lama teks link lalu pilih Salin");
  }
});

/* ---------- Data real-time ---------- */
function watchHistory() {
  unsubscribeHistory?.();
  const q = query(ref(db, "history"), orderByChild("createdAt"), limitToLast(historyLimit));
  unsubscribeHistory = onValue(q, (snap) => {
    const rows = [];
    snap.forEach((child) => { rows.unshift(child.val()); }); // terbaru di atas
    $("#historyBody").innerHTML = !rows.length
      ? '<tr><td colspan="5" class="empty">Belum ada riwayat.</td></tr>'
      : rows.map((h) => `<tr>
          <td data-label="Pemain">${escapeHtml(h.playerName)}</td>
          <td data-label="ID ML">${escapeHtml(h.mlId)}</td>
          <td data-label="Dikurangi">${escapeHtml(h.amount)} match (sisa ${escapeHtml(h.remainingAfter)})</td>
          <td data-label="Waktu">${formatDate(h.createdAt)}</td>
          <td data-label="Admin">${escapeHtml(h.adminEmail)}</td>
        </tr>`).join("");
    $("#moreHistoryBtn").hidden = rows.length < historyLimit;
  }, (error) => toast("error", errorMessage(error)));
}

function stopWatching() {
  unsubscribers.forEach((stop) => stop());
  unsubscribers = [];
  unsubscribeHistory?.();
  unsubscribeHistory = null;
  players = [];
  selected.clear();
  $("#playerList").innerHTML = "";
  $("#historyBody").innerHTML = "";
}

function startWatching() {
  unsubscribers.push(onValue(ref(db, "players"), (snap) => {
    players = toList(snap);
    pruneSelection();
    renderStats(players);
    render();
  }, (error) => toast("error", errorMessage(error))));
  watchHistory();
}

/* ---------- Login ---------- */
if (!isConfigured) {
  $("#notice").textContent = "Firebase belum dikonfigurasi. Isi js/firebase-config.js (lihat README).";
  $("#notice").hidden = false;
  $("#loginBtn").disabled = true;
  show("loginView");
} else {
  const auth = getAuth(app);

  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { email, password } = event.target;
    $("#loginBtn").disabled = true;
    try {
      await signInWithEmailAndPassword(auth, email.value.trim(), password.value);
      event.target.reset();
    } catch (error) {
      await alertBox("error", "Login gagal", errorMessage(error));
    } finally {
      $("#loginBtn").disabled = false;
    }
  });
  $("#logoutBtn").addEventListener("click", () => signOut(auth));

  onAuthStateChanged(auth, async (user) => {
    stopWatching();
    currentUser = null;
    if (!user) return show("loginView");
    try {
      const adminDoc = await get(ref(db, "admins/" + user.uid));
      if (!adminDoc.exists()) {
        await alertBox("error", "Bukan akun admin",
          `Di Realtime Database, tambahkan admins/${user.uid} bernilai true`);
        return signOut(auth);
      }
    } catch (error) {
      await alertBox("error", "Gagal memeriksa akses", errorMessage(error));
      return signOut(auth);
    }
    currentUser = user;
    $("#adminEmail").textContent = user.email;
    show("adminView");
    startWatching();
  });
}
