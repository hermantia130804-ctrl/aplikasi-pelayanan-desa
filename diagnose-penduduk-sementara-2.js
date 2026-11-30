#!/usr/bin/env node
/**
 * diagnose-penduduk-sementara-2.js — READ-ONLY, fokus 3 hal untuk patch presisi:
 *  A. Isi komponen src/components/foto-kepala-keluarga.tsx (pola yang akan ditiru).
 *  B. Titik render <FotoKepalaKeluarga> & akhir loop anggota di data-warga-sementara.tsx.
 *  C. Struktur update/create di src/lib/server/actions/penduduk-sementara-rt.ts.
 *
 * Jalankan di root repo:  node diagnose-penduduk-sementara-2.js
 * Copy seluruh output ke saya.
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const hr = () => console.log("\n" + "=" .repeat(78));

function read(p) {
  const full = path.join(ROOT, p);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
}
function rel(p) { return p.split(path.sep).join("/"); }
function printNumbered(content, label) {
  console.log("\n### " + label + " ###");
  if (!content) { console.log("  (file tidak ada)"); return; }
  const lines = content.split(/\r?\n/);
  lines.forEach((l, i) => console.log(String(i + 1).padStart(5) + " | " + l));
}
function grepLines(content, pattern, max = 50) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  const lines = content.split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) { hits.push({ n: i + 1, line: lines[i] }); if (hits.length >= max) break; }
  }
  return hits;
}
function context(content, lineNo, before, after) {
  const lines = content.split(/\r?\n/);
  const start = Math.max(0, lineNo - 1 - before);
  const end = Math.min(lines.length, lineNo + after);
  const out = [];
  for (let i = start; i < end; i++) out.push(String(i + 1).padStart(5) + " | " + lines[i]);
  return out.join("\n");
}

// ============================================================
console.log("=== Diagnostik Penduduk Sementara #2 (fokus: pola foto + titik sisip + server action) ===");
console.log("[cwd] " + ROOT);

// A. foto-kepala-keluarga.tsx (FULL — pola yang ditiru)
hr();
printNumbered(read("src/components/foto-kepala-keluarga.tsx"), "A. src/components/foto-kepala-keluarga.tsx  (pola compress + lightbox + action call yang ditiru)");

// C. penduduk-sementara-rt.ts (FULL — supaya tahu cara extend update/create)
hr();
printNumbered(read("src/lib/server/actions/penduduk-sementara-rt.ts"), "C. src/lib/server/actions/penduduk-sementara-rt.ts  (struktur update/create + cara simpan field foto)");

// B. data-warga-sementara.tsx — titik render FotoKepalaKeluarga + akhir loop anggota + kkGroups.map
hr();
const dws = read("src/components/data-warga-sementara.tsx");
console.log("\n### B. src/components/data-warga-sementara.tsx — bagian relevan ###");
if (!dws) {
  console.log("  (file tidak ada)");
} else {
  // B1. semua kemunculan kkGroups
  console.log("\n-- B1. semua kemunculan 'kkGroups' (baris + isi) --");
  grepLines(dws, /kkGroups/, 30).forEach(h => console.log("  :" + h.n + "  " + h.line.trim().slice(0, 130)));

  // B2. context sekitar render kkGroups.map (cari yang ada .map)
  const mapHits = grepLines(dws, /kkGroups[\s?]*\.map\s*\(/, 5);
  if (mapHits.length === 0) {
    console.log("\n-- B2. (tidak ketemu 'kkGroups.map(') --");
  } else {
    console.log("\n-- B2. context render kkGroups.map (titik sisip foto UI: setelah anggota terakhir per KK) --");
    mapHits.forEach(h => {
      console.log("\n  >>> kkGroups.map di baris " + h.n + ":");
      console.log(context(dws, h.n, 4, 60).split(/\r?\n/).map(l => "  " + l).join("\n"));
    });
  }

  // B3. semua <FotoKepalaKeluarga (titik render komponen foto yang sudah ada — anchor + pola posisi)
  const fkk = grepLines(dws, /<FotoKepalaKeluarga/, 10);
  console.log("\n-- B3. semua render <FotoKepalaKeluarga ...> (baris + ±12 context) --");
  if (fkk.length === 0) console.log("  (tidak ada <FotoKepalaKeluarga di JSX — mungkin dirender via nama lain)");
  fkk.forEach(h => {
    console.log("\n  >>> <FotoKepalaKeluarga di baris " + h.n + ":");
    console.log(context(dws, h.n, 12, 14).split(/\r?\n/).map(l => "  " + l).join("\n"));
  });

  // B4. type Penduduk + field fotoKk (sekitar baris 90-115)
  console.log("\n-- B4. type Penduduk + deklarasi fotoKk (baris 88-120) --");
  console.log(context(dws, 100, 12, 18).split(/\r?\n/).map(l => "  " + l).join("\n"));
}

hr();
console.log("=== Selesai. Copy seluruh output ke saya. ===");
console.log("Dari output ini saya tulis setup-foto-ktp-kk.js SEKALI JALAN:");
console.log("  - clone pola FotoKepalaKeluarga (compress + lightbox + source='sementara'),");
console.log("  - tambah field fotoKtpKk di schema PendudukSementara,");
console.log("  - render 2 foto (KTP KK + Kartu KK) di bawah anggota terakhir per kelompok KK,");
console.log("  - extend update/create action supaya simpan fotoKtpKk.");
