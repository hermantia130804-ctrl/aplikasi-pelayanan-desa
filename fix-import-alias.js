#!/usr/bin/env node
/**
 * fix-import-alias.js — Perbaiki import error PRE-EXISTING:
 * foto-kepala-keluarga.tsx mengimpor { pendudukSementaraRTAction } tapi file
 * penduduk-sementara-rt.ts hanya mengekspor { sementaraRTAction }.
 *
 * Solusi: tambah alias export di akhir file (1 baris). Tidak menyentuh logika.
 * Idempoten. Tidak auto-push.
 */
const fs = require("fs");
const path = require("path");

const file = path.join(process.cwd(), "src", "lib", "server", "actions", "penduduk-sementara-rt.ts");
if (!fs.existsSync(file)) {
  console.log("ERROR: file tidak ada: " + file);
  console.log("Jalankan di root repo aplikasi-pelayanan-desa.");
  process.exit(1);
}

let c = fs.readFileSync(file, "utf8");
const ALIAS_MARKER = "as pendudukSementaraRTAction";

if (c.includes(ALIAS_MARKER)) {
  console.log("v alias export sudah ada — skip.");
  process.exit(0);
}

if (!c.includes("sementaraRTAction")) {
  console.log("x fungsi sementaraRTAction tidak ketemu di file — batal.");
  process.exit(1);
}

// Pastikan file diakhiri newline
if (!c.endsWith("\n")) c += "\n";

c += "\n// Alias kompatibilitas: foto-kepala-keluarga.tsx mengimpor nama ini.\n";
c += "export { sementaraRTAction as pendudukSementaraRTAction };\n";

fs.writeFileSync(file, c, "utf8");
console.log("v tambah alias export: sementaraRTAction -> pendudukSementaraRTAction");
console.log("  (foto-kepala-keluarga.tsx yang ada sekarang bisa import dengan benar)");
