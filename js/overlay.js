// Tampilan antrean untuk aplikasi live streaming. Hanya membaca data.
import { ref, onValue } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { db, isConfigured } from "./firebase-init.js";
import { $, escapeHtml, toList, queueNumbers, byRegistration } from "./utils.js";

const max = Math.min(Math.max(parseInt(new URLSearchParams(location.search).get("max"), 10) || 5, 1), 20);
const info = (text) => ($("#list").innerHTML = `<li class="info">${text}</li>`);

function render(players) {
  const numbers = queueNumbers(players);
  const active = players.filter((p) => p.remainingMatch > 0).sort(byRegistration);
  const playing = active.filter((p) => p.status === "playing");
  const waiting = active.filter((p) => p.status !== "playing");
  const shown = [...playing, ...waiting.slice(0, max)];
  const rest = waiting.length - Math.min(waiting.length, max);

  $("#list").innerHTML = shown.map((p) => `
    <li class="${p.status === "playing" ? "playing" : ""}">
      <i>${String(numbers.get(p.id)).padStart(2, "0")}</i>
      <b>${escapeHtml(p.username)}</b>
      <small>${p.status === "playing" ? "MAIN · " : ""}${p.remainingMatch} match</small>
    </li>`).join("");
  if (!shown.length) info("Antrean kosong");
  $("#more").hidden = !rest;
  $("#more").textContent = `+${rest} pemain lagi`;
}

if (!isConfigured) info("Firebase belum dikonfigurasi");
else onValue(ref(db, "players"), (snap) => render(toList(snap)), () => info("Data tidak bisa dimuat"));
