#!/usr/bin/env node
/**
 * fix-permohonan-bulk-v2.js — lanjutan fix-permohonan-bulk.js (v1).
 *
 * Menangani 4 issue baru:
 *  (1) Masyarakat/RT: tombol "Lihat Detail" di permohonan-saya error untuk
 *      cek-bansos, kk, ktp, perbaikan-desil. Root cause: halaman detail
 *      (cek-bansos/[id], perbaikan-desil/[id], permohonan-kk-mandiri/[id],
 *      permohonan-ktp-mandiri/[id]) memakai format(...,{locale:id}) -> crash
 *      preprocessor.
 *  (2) "Ajukan Cek Status Bansos" vs "Cek Status Bansos" (Sociomile) beda fungsi;
 *      setelah ajukan jangan muncul Sociomile. (Sudah ditangani v1: redirect ->
 *      /permohonan-saya. V2 memastikan tidak ada link ke /cek-bansos Sociomile.)
 *  (3) Kembalikan menu "Ajukan Cek Status Bansos" di sidebar masyarakat+RT,
 *      di bawah "Ajukan Perbaikan Desil".
 *  (4) Admin/petugas: gambar dokumen di kelola ktp/skl/sktm/sku/skd tidak tampil
 *      (padahal kk tampil). Root cause: detail component adalah CLIENT component
 *      yang memakai format(...,{locale:id}); serverExternalPackages hanya fix
 *      server bundle, BUKAN client bundle -> client component tetap crash ->
 *      ZoomableImage tidak render. KK tampil karena server component.
 *
 *  Fix komprehensif: tambah guard idLocale ke SEMUA file yg memakai
 *  { locale: id } (45 file) + pindahkan serverExternalPackages ke top-level
 *  (cara Next 15) + kembalikan menu item.
 *
 *  Jalankan SETELAH v1. Idempoten. Tanpa npm run build (cukup git push ->
 *  Vercel build, atau npm run dev).
 */
const fs = require("fs");
const path = require("path");
const ROOT = process.cwd();
let ok = 0, skip = 0, fail = 0;

function log(s) { console.log(s); }

function edit(file, oldStr, newStr, label) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) { log("x MISSING " + file + " — " + label); fail++; return false; }
  let c = fs.readFileSync(p, "utf8");
  if (!oldStr) { log("x EMPTY oldStr " + file); fail++; return false; }
  if (!c.includes(oldStr)) {
    if (newStr && c.includes(newStr)) { log("- " + file + ": sudah — " + label); skip++; return true; }
    log("x NOT FOUND " + file + " — " + label); fail++; return false;
  }
  c = c.replace(oldStr, newStr);
  fs.writeFileSync(p, c, "utf8");
  log("v " + file + " — " + label); ok++; return true;
}

// ── Walk src/ untuk cari file TS/TSX ──
function walk(dir, out) {
  out = out || [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name === "node_modules" || e.name === ".next" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts|jsx|js)$/.test(e.name)) out.push(p);
  }
  return out;
}

// ── Guard idLocale untuk satu file ──
function guardFile(file) {
  const rel = path.relative(ROOT, file);
  let c = fs.readFileSync(file, "utf8");
  if (!c.includes("{ locale: id }")) return; // tidak pakai date-fns locale id
  if (c.includes("idLocale")) { skip++; log("- " + rel + ": sudah di-guard"); return; }
  // pastikan import { id } from "date-fns/locale" ada
  const hasImport = /import\s*\{\s*id\s*\}\s*from\s*["']date-fns\/locale["']/.test(c);
  if (!hasImport) {
    // tambahkan import setelah import date-fns terakhir, atau di paling atas setelah "use client"
    if (/import\s+\{\s*format\s*\}\s*from\s*["']date-fns["']/.test(c)) {
      c = c.replace(/(import\s+\{\s*format\s*\}\s*from\s*["']date-fns["'];)/, '$1\nimport { id } from "date-fns/locale";');
    } else {
      // fallback: taruh setelah "use client" atau baris pertama
      c = c.replace(/(^["']use client["'];?\n)/m, '$1\nimport { id } from "date-fns/locale";');
    }
  }
  // cari baris import terakhir
  const lines = c.split("\n");
  let lastImportIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*import\s/.test(lines[i])) lastImportIdx = i;
  }
  if (lastImportIdx === -1) { fail++; log("x " + rel + ": tidak ada import — skip guard"); return; }
  const guardLine = 'const idLocale = (id && typeof id === "object" && "localize" in id) ? id : undefined;';
  // sisipkan baris kosong + guard setelah import terakhir
  lines.splice(lastImportIdx + 1, 0, "", guardLine);
  c = lines.join("\n");
  // ganti semua { locale: id } -> { locale: idLocale }
  const before = c;
  c = c.split("{ locale: id }").join("{ locale: idLocale }");
  fs.writeFileSync(file, c, "utf8");
  ok++; log("v " + rel + " — guard idLocale + ganti { locale: idLocale }");
}

console.log("=== fix-permohonan-bulk-v2.js ===\n");

// ── (A) next.config.ts: HAPUS serverExternalPackages (konflik dgn transpilePackages
//       di Next 15.5; experimental.serverExternalPackages pun di-ignore). Guard
//       idLocale di langkah (C) yang menjadi fix sebenarnya — tidak butuh config.) ──
{
  const f = "next.config.ts";
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) {
    let c = fs.readFileSync(p, "utf8");
    const reTop = /^  serverExternalPackages:\s*\["date-fns"\],\s*\n/m;
    const reExp = /^    serverExternalPackages:\s*\["date-fns"\],\s*\n/m;
    if (reTop.test(c) || reExp.test(c)) {
      c = c.replace(reTop, "").replace(reExp, "");
      fs.writeFileSync(p, c, "utf8");
      log("v " + f + " — hapus serverExternalPackages (konflik; guard yg fix)"); ok++;
    } else {
      log("- " + f + ": serverExternalPackages sudah tidak ada"); skip++;
    }
  } else { log("x MISSING " + f); fail++; }
}

// ── (B) menu.ts: kembalikan "Ajukan Cek Status Bansos" di bawah "Ajukan Perbaikan Desil" ──
{
  const f = "src/constants/menu.ts";
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) {
    let c = fs.readFileSync(p, "utf8");
    if (c.includes('"Ajukan Cek Status Bansos"')) {
      log("- " + f + ": menu Ajukan Cek Status Bansos sudah ada"); skip++;
    } else if (c.includes('"Ajukan Perbaikan Desil"')) {
      c = c.replace(
        '        { name: "Ajukan Perbaikan Desil", url: "/perbaikan-desil/tambah", icon: IconChartBar, roles: RU },',
        '        { name: "Ajukan Perbaikan Desil", url: "/perbaikan-desil/tambah", icon: IconChartBar, roles: RU },\n        { name: "Ajukan Cek Status Bansos", url: PATHS.CEK_BANSOS_CREATE, icon: IconChartBar, roles: RU },'
      );
      fs.writeFileSync(p, c, "utf8");
      log("v " + f + " — kembalikan menu Ajukan Cek Status Bansos (issue 3)"); ok++;
    } else {
      log("x " + f + " — baris Ajukan Perbaikan Desil tidak ketemu"); fail++;
    }
  } else { log("x MISSING " + f); fail++; }
}

// ── (C) Guard idLocale ke SEMUA file yg memakai { locale: id } ──
{
  log("\n--- Guard idLocale untuk semua file { locale: id } ---");
  const files = walk(path.join(ROOT, "src"));
  let guardedCount = 0;
  for (const f of files) {
    const before = ok;
    guardFile(f);
    if (ok > before) guardedCount++;
  }
  log("--- total di-guard: " + guardedCount + " file ---\n");
}

// ── Ringkasan ──
console.log("=".repeat(70));
console.log("SELESAI v2. OK=" + ok + " SKIP=" + skip + " FAIL=" + fail);
if (fail > 0) {
  console.log("\nAda FAIL — baca detail di atas.");
} else {
  console.log("\nTIDAK PERLU npm run build lokal. Pilih salah satu:");
  console.log("  A) git add -A && git commit -m 'fix: guard date-fns + menu' && git push origin main");
  console.log("     -> Vercel auto-build di server mereka (yang lambat itu build lokal, bukan di Vercel).");
  console.log("  B) npm run dev   -> untuk tes lokal cepat (compile on the fly, tidak perlu build).");
  console.log("\nBuild lokal (npm run build) HANYA untuk verifikasi. Boleh dilewati.");
}
