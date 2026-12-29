export const STATUS = { waiting: "Menunggu", playing: "Sedang Bermain", done: "Selesai" };

export const $ = (sel) => document.querySelector(sel);

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const rupiah = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");

export const formatDate = (ts) =>
  ts
    ? new Date(ts).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })
    : "Baru saja";

const millis = (p) => p.createdAt || Date.now();

export const byRegistration = (a, b) => millis(a) - millis(b) || a.id.localeCompare(b.id);

// Nomor antrean: urutan daftar di antara pemain yang masih punya sisa match.
export function queueNumbers(players) {
  return new Map(
    players.filter((p) => p.remainingMatch > 0).sort(byRegistration).map((p, i) => [p.id, i + 1]));
}

export function filterPlayers(players, { search, status, order }) {
  const q = search.trim().toLowerCase();
  const list = players.filter((p) =>
    (status === "all" || p.status === status) &&
    (!q || p.username.toLowerCase().includes(q) || p.mlId.toLowerCase().includes(q)));
  list.sort(byRegistration);
  if (order === "newest") list.reverse();
  return list;
}

export const toList = (snap) =>
  Object.entries(snap.val() || {}).map(([id, value]) => ({ id, ...value }));

export function renderStats(players) {
  const sum = (key) => players.reduce((total, p) => total + (p[key] || 0), 0);
  $("#statPlayers").textContent = players.length;
  $("#statWaiting").textContent = players.filter((p) => p.status === "waiting").length;
  $("#statMatches").textContent = sum("remainingMatch");
  $("#statIncome").textContent = rupiah(sum("payment"));
  $("#activeCount").textContent = players.filter((p) => p.remainingMatch > 0).length;
}

// HTML satu baris pemain, dipakai di halaman publik dan admin.
export function playerCard(p, number, { admin = false, checked = false } = {}) {
  const used = p.totalMatch - p.remainingMatch;
  const percent = p.totalMatch ? Math.round((used / p.totalMatch) * 100) : 0;
  const name = escapeHtml(p.username);
  return `
  <article class="player ${checked ? "is-selected" : ""}" data-id="${escapeHtml(p.id)}">
    <div class="top">
      ${admin ? `<label class="check"><input type="checkbox" data-select ${checked ? "checked" : ""}
          ${p.remainingMatch > 0 ? "" : "disabled"} aria-label="Pilih ${name}"></label>` : ""}
      <div class="who">
        <h3>${number ? String(number).padStart(2, "0") : "✓"}. ${name}</h3>
        <p>ID: ${escapeHtml(p.mlId)}</p>
      </div>
      <span class="badge badge-${escapeHtml(p.status)}">${STATUS[p.status] || "-"}</span>
    </div>
    <div class="row"><span>Match Progress</span><b>${p.remainingMatch} sisa dari ${p.totalMatch} match</b></div>
    <div class="bar" role="img" aria-label="${used} dari ${p.totalMatch} match sudah dimainkan"><i style="width:${percent}%"></i></div>
    <div class="row"><span>Pembayaran</span><b>${rupiah(p.payment)}</b></div>
    ${admin ? `<div class="row-actions">
      ${p.status === "waiting" ? '<button class="btn btn-small" data-action="play">Main</button>' : ""}
      ${p.status === "playing" ? '<button class="btn btn-small" data-action="wait">Tunggu</button>' : ""}
      <button class="btn btn-small" data-action="edit">Edit</button>
      <button class="btn btn-small btn-danger" data-action="delete">Hapus</button>
    </div>` : ""}
  </article>`;
}
