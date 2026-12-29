import { ref, onValue }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { db, isConfigured } from "./firebase-init.js";
import { $, filterPlayers, queueNumbers, renderStats, playerCard, toList } from "./utils.js";

let players = [];
let loaded = false;

function render() {
  if (!loaded) return;
  const list = filterPlayers(players, {
    search: $("#search").value,
    status: $("#statusFilter").value,
    order: $("#order").value,
  });
  const numbers = queueNumbers(players);
  $("#playerList").innerHTML = list.length
    ? list.map((p) => playerCard(p, numbers.get(p.id))).join("")
    : `<p class="empty">${players.length ? "Tidak ada pemain yang cocok." : "Belum ada antrean."}</p>`;
}

function showNotice(text) {
  $("#notice").textContent = text;
  $("#notice").hidden = false;
}

["#search", "#statusFilter", "#order"].forEach((s) => $(s).addEventListener("input", render));
$("#clearSearch").addEventListener("click", () => {
  $("#search").value = "";
  $("#statusFilter").value = "all";
  $("#order").value = "oldest";
  render();
});

if (!isConfigured) {
  showNotice("Firebase belum dikonfigurasi. Isi js/firebase-config.js (lihat README).");
  $("#playerList").innerHTML = '<p class="empty">Database belum terhubung.</p>';
} else {
  onValue(ref(db, "players"), (snap) => {
    players = toList(snap);
    loaded = true;
    $("#notice").hidden = true;
    renderStats(players);
    render();
  }, (error) => {
    console.error(error);
    showNotice("Gagal memuat data. Periksa koneksi atau Security Rules, lalu muat ulang.");
    $("#playerList").innerHTML = '<p class="empty">Data tidak bisa dimuat.</p>';
  });
}
