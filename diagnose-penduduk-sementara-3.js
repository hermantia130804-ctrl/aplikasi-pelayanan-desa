#!/usr/bin/env node
/**
 * diagnose-penduduk-sementara-3.js — READ-ONLY, FINAL, super-sempit.
 * Cuma cetak 2 rentang di src/components/data-warga-sementara.tsx:
 *   - baris 985-1018  : fungsi filter groups (supaya tahu nama variabel yang di-.map di JSX)
 *   - baris 1240-1405 : render section (map kartu KK + loop anggota + penutup card + flat view + empty state)
 * Titik sisip <FotoKtpKkKeluarga/> = setelah anggota terakhir, sebelum penutup card.
 *
 * Jalankan: node diagnose-penduduk-sementara-3.js
 * Copy output ke saya. SETELAH INI langsung saya tulis setup-foto-ktp-kk.js (patch lengkap, sekali jalan).
 */
const fs = require("fs");
const path = require("path");

const file = path.join(process.cwd(), "src", "components", "data-warga-sementara.tsx");
if (!fs.existsSync(file)) {
  console.log("FILE TIDAK ADA: " + file);
  process.exit(0);
}
const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);

function printRange(label, from, to) {
  console.log("\n" + "=".repeat(78));
  console.log("### " + label + "  (baris " + from + "-" + to + ") ###");
  const start = Math.max(0, from - 1);
  const end = Math.min(lines.length, to);
  for (let i = start; i < end; i++) {
    console.log(String(i + 1).padStart(5) + " | " + lines[i]);
  }
}

console.log("=== Diagnostik Penduduk Sementara #3 (FINAL — render section kartu KK) ===");
console.log("[file] src/components/data-warga-sementara.tsx  (" + lines.length + " baris total)");

printRange("A. fungsi filter groups (variabel yang di-.map di JSX)", 985, 1018);
printRange("B. render section: map kartu KK + loop anggota + penutup card + flat view + empty state", 1240, 1405);

console.log("\n" + "=".repeat(78));
console.log("=== Selesai. Ini diagnostik TERAKHIR. Copy output ke saya. ===");
console.log("Setelah ini saya tulis setup-foto-ktp-kk.js — patch lengkap SEKALI JALAN:");
console.log("  1. NEW file src/components/foto-ktp-kk-keluarga.tsx (clone pola FotoKepalaKeluarga, base64, 2 foto, lightbox)");
console.log("  2. schema: + fotoKtpKk + fotoKartuKk (String? base64) di model PendudukSementara");
console.log("  3. type Penduduk di data-warga-sementara.tsx: + fotoKtpKk? + fotoKartuKk?");
console.log("  4. server action penduduk-sementara-rt.ts: + operation 'updateFotoKtpKk'");
console.log("  5. render <FotoKtpKkKeluarga/> DI BAWAH anggota terakhir per kelompok KK (titik sisip dari output ini)");
