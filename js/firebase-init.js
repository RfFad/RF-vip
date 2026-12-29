// Satu-satunya tempat Firebase SDK diinisialisasi.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

export const isConfigured = !Object.values(firebaseConfig).some((v) => String(v).includes("ISI_"));
export const app = isConfigured ? initializeApp(firebaseConfig) : null;
export const db = isConfigured ? getDatabase(app) : null;
