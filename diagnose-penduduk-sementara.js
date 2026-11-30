#!/usr/bin/env node
/**
 * diagnose-penduduk-sementara.js — READ-ONLY.
 * Mencari struktur komponen "Penduduk Sementara" (tab Kelola Data Warga, akun RT)
 * supaya patch "foto KTP KK + foto KK per-kelompok KK" bisa presisi (tidak break build).
 *
 * Tidak menulis/ubah file apa pun. Jalankan di root repo:
 *   node diagnose-penduduk-sementara.js
 * lalu copy seluruh output ke saya.
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const log = (m) => console.log(m);
const hr = () => console.log("\n" + "-".repeat(72));

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name === "node_modules" || e.name === ".next" || e.name === ".git" || e.name === "generated" || e.name === "dist" || e.name === "build") continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) out.push(full);
  }
  return out;
}

function rel(p) { return p.replace(ROOT + path.sep, "").split(path.sep).join("/"); }

function readFile(p) {
  try { return fs.readFileSync(p, "utf8"); } catch { return null; }
}

function grepLines(content, pattern, max = 30) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  const lines = content.split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) { hits.push({ n: i + 1, line: lines[i] }); if (hits.length >= max) break; }
  }
  return hits;
}

function context(content, lineNo, before = 12, after = 18) {
  const lines = content.split(/\r?\n/);
  const start = Math.max(0, lineNo - 1 - before);
  const end = Math.min(lines.length, lineNo + after);
  const out = [];
  for (let i = start; i < end; i++) {
    out.push(String(i + 1).padStart(5) + " | " + lines[i]);
  }
  return out.join("\n");
}

function printModelBlocks(schemaContent) {
  // parse model ... { ... } blocks
  const re = /model\s+(\w+)\s*\{([^}]*)\}/g;
  let m;
  const blocks = [];
  while ((m = re.exec(schemaContent)) !== null) {
    blocks.push({ name: m[1], body: m[0], at: m.index });
  }
  // find line number of each
  const lines = schemaContent.split(/\r?\n/);
  function lineOf(offset) {
    let n = 1, i = 0;
    while (i < offset && i < schemaContent.length) { if (schemaContent[i] === "\n") n++; i++; }
    return n;
  }
  const wanted = blocks.filter(b => /penduduk|sementara|warga|keluarga|kk/i.test(b.name));
  if (wanted.length === 0) {
    log("  (tidak ada model dengan nama mengandung penduduk/sementara/warga/keluarga/kk)");
    log("  — semua model di schema:");
    blocks.forEach(b => log("    " + b.name + "  (line " + lineOf(b.at) + ")"));
    return null;
  }
  wanted.forEach(b => {
    const start = lineOf(b.at);
    const end = start + b.body.split(/\r?\n/).length - 1;
    log("\n  model " + b.name + "  (schema.prisma line " + start + "-" + end + "):");
    b.body.split(/\r?\n/).forEach(l => log("    " + l));
  });
  return wanted;
}

// ============================================================
log("=== Diagnostik Penduduk Sementara (foto KTP KK + KK per-kelompok KK) ===");
log("[cwd] " + ROOT);
hr();

// 1. Cari file komponen terkait "sementara" / "penduduk" / "data warga"
log("[1] Cari file ts/tsx mengandung 'sementara' / 'penduduk' / 'data warga' / 'keluarga':");
const allFiles = walk(path.join(ROOT, "src"));
const candidates = [];
for (const f of allFiles) {
  const c = readFile(f);
  if (!c) continue;
  const score =
    (/sementara/i.test(c) ? 2 : 0) +
    (/penduduk/i.test(c) ? 1 : 0) +
    (/data[\s-]?warga|dataWarga/i.test(c) ? 1 : 0) +
    (/keluarga|noKK|kkId|isKepalaKeluarga/i.test(c) ? 1 : 0);
  if (score > 0) candidates.push({ f, score, lines: c.split(/\r?\n/).length });
}
candidates.sort((a, b) => b.score - a.score || b.lines - a.lines);
if (candidates.length === 0) {
  log("  (tidak ketemu) — coba beri tahu saya nama tab/file komponen Penduduk Sementara Anda.");
} else {
  candidates.slice(0, 15).forEach(c => log("  " + rel(c.f) + "  (" + c.lines + " baris, skor " + c.score + ")"));
}

// 2. Schema Prisma
hr();
log("[2] Model Prisma terkait (penduduk / sementara / warga / keluarga / kk):");
const schemaPath = path.join(ROOT, "prisma", "schema.prisma");
const schema = readFile(schemaPath);
if (!schema) {
  log("  prisma/schema.prisma tidak ketemu.");
} else {
  printModelBlocks(schema);
}

// 3. Komponen utama: imports + marker + context
hr();
log("[3] Komponen utama (file skor tertinggi) — imports + marker + context:");
const main = candidates[0];
if (!main) {
  log("  (tidak ada kandidat)");
} else {
  const content = readFile(main.f);
  log("  FILE: " + rel(main.f));
  const isClient = /^\s*["']use client["']/.test(content);
  log("  'use client': " + (isClient ? "YA (bisa pakai useState/input file langsung)" : "TIDAK (perlu child client component untuk interaksi)"));
  log("\n  -- imports (baris 1-35) --");
  content.split(/\r?\n/).slice(0, 35).forEach((l, i) => log("  " + String(i + 1).padStart(4) + " | " + l));

  log("\n  -- marker KK / anggota / kepala keluarga (baris + isi) --");
  const markers = grepLines(content, /noKK|kkId|isKepalaKeluarga|kepalaKeluarga|\banggota\b|\.map\s*\(|groupBy|keluarga|foto|image|upload/i, 40);
  if (markers.length === 0) log("  (tidak ada marker ketemu)");
  markers.forEach(h => log("    :" + h.n + "  " + h.line.trim().slice(0, 120)));

  // context di sekitar marker "anggota" atau ".map(" pertama yang relevan
  const ctxHit = markers.find(h => /anggota|\.map\s*\(|keluarga/i.test(h.line)) || markers[0];
  if (ctxHit) {
    log("\n  -- context sekitar baris " + ctxHit.n + " (titik sisip foto UI kemungkinan di sekitar sini) --");
    log(context(content, ctxHit.n, 14, 22).split(/\r?\n/).map(l => "  " + l).join("\n"));
  }
}

// 4. Util upload/compress yang sudah ada
hr();
log("[4] Pola upload/kompres yang sudah ada di repo (FileReader/canvas/toDataURL/compress/capture):");
const uploadHits = [];
for (const f of allFiles) {
  const c = readFile(f);
  if (!c) continue;
  if (/FileReader|toDataURL|canvas|compress|createObjectURL|capture=|input[^>]*type=["']file/i.test(c)) {
    const firstLine = grepLines(c, /FileReader|toDataURL|canvas|compress|createObjectURL|capture=|type=["']file/i, 3);
    uploadHits.push({ f, firstLine });
  }
}
if (uploadHits.length === 0) {
  log("  (tidak ada) — saya akan bawa util kompres client-side sendiri (canvas) di patch.");
} else {
  uploadHits.slice(0, 10).forEach(h => {
    log("  " + rel(h.f));
    h.firstLine.forEach(l => log("    :" + l.n + "  " + l.line.trim().slice(0, 110)));
  });
}

// 5. UI components tersedia
hr();
log("[5] Komponen UI (shadcn) tersedia:");
["dialog", "button", "input", "tabs", "tooltip"].forEach(name => {
  const p1 = path.join(ROOT, "src", "components", "ui", name + ".tsx");
  const p2 = path.join(ROOT, "src", "components", "ui", name + ".ts");
  const ada = fs.existsSync(p1) || fs.existsSync(p2);
  log("  src/components/ui/" + name + ".tsx — " + (ada ? "ADA" : "tidak ada"));
});

// 6. Struktur tab / route
hr();
log("[6] Tab 'Kelola Data Warga' / route penduduk-sementara:");
const tabHits = [];
for (const f of allFiles) {
  const c = readFile(f);
  if (!c) continue;
  if (/Kelola Data Warga|kelola[\s-]?data[\s-]?warga|penduduk[\s-]?sementara/i.test(c)) {
    tabHits.push({ f, lines: grepLines(c, /Kelola Data Warga|penduduk[\s-]?sementara|sementara/i, 5) });
  }
}
if (tabHits.length === 0) log("  (tidak ketemu string 'Kelola Data Warga'/'penduduk-sementara')");
tabHits.slice(0, 8).forEach(h => {
  log("  " + rel(h.f));
  h.lines.forEach(l => log("    :" + l.n + "  " + l.line.trim().slice(0, 110)));
});

hr();
log("=== Selesai. Copy seluruh output di atas ke saya. ===");
log("Dari output ini saya akan tulis setup-foto-ktp-kk.js (patch presisi):");
log("  - tambah field fotoKtpKk + fotoKartuKk (String? base64) di model Prisma yang benar,");
log("  - sisip UI upload (kamera/file) + kompres canvas + lightbox Dialog,");
log("  - posisi: di bawah anggota terakhir per kelompok KK.");
