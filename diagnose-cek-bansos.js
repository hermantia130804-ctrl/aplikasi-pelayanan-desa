#!/usr/bin/env node
/**
 * diagnose-cek-bansos.js — diagnostic READ-ONLY untuk fitur "Cek Bantuan dan Desil".
 * Jalankan di root repo:  node diagnose-cek-bansos.js
 *
 * Memeriksa 5 titik wiring + tes reachability Sociomile (MINSOS). Tidak mengubah apa pun.
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
function readRel(rel) {
  const full = path.join(ROOT, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
}
const P = (ok, msg) => console.log(`${ok ? "[OK]   " : "[MISS] "}${msg}`);

console.log("=== Diagnostik Cek Bantuan dan Desil ===\n");

// 1. menu href di layanan-dropdown.tsx
const dd = readRel("src/components/layanan-dropdown.tsx");
if (!dd) {
  P(false, "src/components/layanan-dropdown.tsx TIDAK ADA");
} else if (dd.includes('href: "/#cek-bansos"') || dd.includes('href:"/#cek-bansos"')) {
  P(true, "menu href = /#cek-bansos (popup) — layanan-dropdown.tsx");
} else if (dd.includes("cekbansos.kemensos.go.id")) {
  P(false, "menu href MASIH ke https://cekbansos.kemensos.go.id (step 4 setup belum jalan / ter-revert). Popup TIDAK akan terbuka.");
} else {
  P(false, "menu 'Cek Bantuan dan Desil' tidak ditemukan / href tidak dikenal di layanan-dropdown.tsx");
}

// 2. dialog component
const dlg = readRel("src/components/cek-bansos-dialog.tsx");
P(!!(dlg && dlg.includes("CekBansosDialog")), "src/components/cek-bansos-dialog.tsx (komponen popup)");

// 3. server action
const act = readRel("src/lib/server/actions/cek-bansos-publik.ts");
P(!!(act && act.includes("cekBansosPublikAction")), "src/lib/server/actions/cek-bansos-publik.ts (server action)");

// 4. service sociomile
const svc = readRel("src/lib/server/services/sociomile-bansos.ts");
P(!!(svc && svc.includes("fetchDetailBansosByNik")), "src/lib/server/services/sociomile-bansos.ts (service MINSOS)");

// 5. dialog dirender di layout publik
const layout = readRel("src/app/(public)/layout.tsx") || readRel("src/app/layout.tsx");
if (!layout) {
  P(false, "layout publik TIDAK DITEMUKAN (cek src/app/(public)/layout.tsx atau src/app/layout.tsx)");
} else if (layout.includes("<CekBansosDialog")) {
  P(true, "<CekBansosDialog /> dirender di layout publik");
} else {
  P(false, "<CekBansosDialog /> TIDAK dirender di layout — klik menu set hash #cek-bansos tapi popup tidak terbuka. INI PENYEBAB 'menu tidak berfungsi'.");
}

// 6. tes reachability Sociomile (MINSOS)
console.log("\n=== Tes reachability Sociomile (MINSOS) ===");
const ENDPOINT = "https://superchat.sociomile.net/talk2bot";
const ROOM_ID = "6abd3eb90de3aa91408eb350";
const body = new URLSearchParams({
  id: ROOM_ID, driver: "web", userId: `diag_${Date.now()}`,
  message: "cek bansos", question: "", attachment: "", interactive: "0",
  prev_question: "ask_name", timestamp: String(Math.floor(Date.now()/1000)),
  user_name: "herman", user_phone: "6285772646402", timezone: "UTC",
}).toString();

fetch(ENDPOINT, { method: "POST", headers: {"Content-Type":"application/x-www-form-urlencoded"}, body })
  .then(async (res) => {
    console.log(`  HTTP status: ${res.status} ${res.statusText}`);
    let json = null;
    try { json = await res.json(); } catch {}
    if (json && Array.isArray(json.messages) && json.messages.length > 0) {
      const text = json.messages.map(m => m.text).join(" | ").slice(0, 120);
      console.log(`  Bot balas: "${text}"`);
      console.log("  [OK]   Sociomile REACHABLE + bot merespons. Kalau wiring (1-5) juga OK, fitur HARUS jalan.");
    } else {
      console.log("  [MISS] Bot tidak memberikan balasan (MINSOS mungkin OFF). Lihat catatan jam di bawah.");
    }
  })
  .catch((e) => {
    console.log(`  [MISS] Fetch gagal: ${e.message}`);
    console.log("        Kemungkinan: bot MINSOS offline, atau endpoint berubah.");
  })
  .finally(() => {
    console.log("\n=== Catatan jam operasional MINSOS ===");
    console.log("  Bot MINSOS aktif: Senin–Jumat, 10:00–17:00 WIB. OFF di weekend + di luar jam itu.");
    const now = new Date();
    const dow = now.getDay(); // 0=Sun ... 6=Sat
    const dayName = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"][dow];
    console.log(`  Hari ini server: ${dayName}, ${now.toLocaleString()}`);
    if (dow === 0 || dow === 6) {
      console.log("  >> INI WEEKEND — bot MINSOS OFF. Fitur akan kembali jalan Senin 10:00 WIB.");
    } else {
      const h = now.getHours();
      if (h < 10 || h >= 17) console.log(`  >> Di luar jam 10:00–17:00 WIB — bot MINSOS OFF. Coba lagi jam kerja.`);
      else console.log("  >> Dalam jam aktif — kalau tes fetch [MISS], endpoint/credential mungkin berubah.");
    }
    console.log("\n=== Cara fix kalau ada [MISS] di wiring (1-5) ===");
    console.log("  Jalankan ulang installer (idempoten, aman):");
    console.log("    node setup-cek-bansos-publik.js");
    console.log("  Itu akan membuat ulang file hilang + re-patch menu href + render dialog, lalu commit+push.");
  });
