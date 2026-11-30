#!/usr/bin/env node
/**
 * fix-database-url.js — Perbaiki DATABASE_URL di .env untuk `prisma db push`.
 *
 * Gejala: prisma db push error "the URL must start with the protocol postgresql://".
 * Penyebab umum: .env punya DATABASE_URL tapi nilainya bukan postgres URL valid,
 * sementara connection string yang benar ada di var lain (POSTGRES_URL,
 * POSTGRES_PRISMA_URL, POSTGRES_URL_NON_POOLING, DIRECT_URL, dll).
 *
 * Script ini: diagnosa .env (tanpa mencetak nilai/secret), lalu copy postgres URL
 * terbaik ke DATABASE_URL. Backup .env -> .env.bak dulu. Tidak cetak nilai apapun.
 *
 * Idempoten. Local-only (tidak sentuh schema / Vercel env / runtime).
 */
const fs = require("fs");
const path = require("path");

const envPath = path.join(process.cwd(), ".env");
const bakPath = path.join(process.cwd(), ".env.bak");

if (!fs.existsSync(envPath)) {
  console.log("ERROR: .env tidak ada.");
  console.log("  Jalankan dulu: npx vercel env pull .env --environment=production");
  process.exit(1);
}

const raw = fs.readFileSync(envPath, "utf8");
const eol = raw.includes("\r\n") ? "\r\n" : "\n";
const lines = raw.split(/\r?\n/);

// Parse semua KEY=VALUE, deteksi postgres URL
const vars = [];            // { key, value, lineIdx }
const postgresCandidates = []; // { key, value }

lines.forEach((line, i) => {
  const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!m) return;
  const key = m[1];
  let value = m[2];
  // strip surrounding quotes + trailing whitespace
  value = value.replace(/\s+$/, "");
  if ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  vars.push({ key, value, lineIdx: i });
  if (/^postgres(ql)?:\/\//i.test(value)) {
    postgresCandidates.push({ key, value });
  }
});

const dbVar = vars.find(v => v.key === "DATABASE_URL");
const dbValid = dbVar && /^postgres(ql)?:\/\//i.test(dbVar.value);

// === Diagnosa ===
console.log("=== Diagnosa .env (nilai tidak dicetak) ===");

if (!dbVar) {
  console.log("DATABASE_URL    : TIDAK ADA di .env");
} else if (dbValid) {
  console.log("DATABASE_URL    : VALID (postgres URL, panjang " + dbVar.value.length + " char)");
} else if (dbVar.value === "") {
  console.log("DATABASE_URL    : ADA tapi KOSONG");
} else {
  let hint = "non-postgres";
  if (/^\$\{.+\}$/.test(dbVar.value)) hint += " (terlihat seperti reference $" + "{...})";
  else if (/^@vercel/i.test(dbVar.value)) hint += " (terlihat seperti @vercel/* reference)";
  else if (/^file:/i.test(dbVar.value)) hint += " (terlihat seperti SQLite file: URL)";
  console.log("DATABASE_URL    : ADA tapi " + hint + " (panjang " + dbVar.value.length + " char)");
}

console.log("");
console.log("Var lain dengan postgres URL terdeteksi:");
if (postgresCandidates.length === 0) {
  console.log("  (tidak ada var postgres:// di .env)");
} else {
  postgresCandidates.forEach(c => console.log("  - " + c.key));
}

// === Fix ===
if (dbValid) {
  console.log("");
  console.log("v DATABASE_URL sudah valid — tidak perlu perubahan.");
  console.log("  Lanjut: npx prisma db push");
  process.exit(0);
}

if (postgresCandidates.length === 0) {
  console.log("");
  console.log("x Tidak ada postgres URL di .env. Ambil manual:");
  console.log("  Vercel: dashboard -> Project -> Settings -> Environment Variables");
  console.log("          cari POSTGRES_URL / POSTGRES_PRISMA_URL / DATABASE_URL (production)");
  console.log("          copy nilainya (mulai postgresql://...)");
  console.log("  Neon/Supabase: dashboard -> connection string (direct / non-pooled)");
  console.log("  Lalu paste ke .env:");
  console.log('    DATABASE_URL="postgresql://..."');
  console.log("  Lalu: npx prisma db push");
  process.exit(1);
}

// Pilih kandidat terbaik (utamanya non-pooled/direct untuk prisma db push)
const prefer = [
  /NON.?POOLING/i,
  /DIRECT/i,
  /^POSTGRES_PRISMA_URL$/,
  /^POSTGRES_URL$/,
];
let chosen = null;
for (const re of prefer) {
  chosen = postgresCandidates.find(c => re.test(c.key));
  if (chosen) break;
}
if (!chosen) chosen = postgresCandidates[0];

console.log("");
console.log("Sumber dipilih: " + chosen.key);

// Backup
fs.writeFileSync(bakPath, raw, "utf8");
console.log("v Backup .env -> .env.bak");

// Update DATABASE_URL
const quoted = '"' + chosen.value + '"';
let newLines;
if (dbVar) {
  newLines = lines.slice();
  newLines[dbVar.lineIdx] = "DATABASE_URL=" + quoted;
} else {
  newLines = lines.slice();
  if (newLines.length > 0 && newLines[newLines.length - 1].trim() !== "") newLines.push("");
  newLines.push("DATABASE_URL=" + quoted);
}

fs.writeFileSync(envPath, newLines.join(eol), "utf8");
console.log("v DATABASE_URL diupdate di .env (dari " + chosen.key + ", postgres URL, " + chosen.value.length + " char)");
console.log("");
console.log("Sekarang jalankan:");
console.log("  npx prisma db push");
console.log("");
console.log("Jika masih error, paste output ini ke saya.");
