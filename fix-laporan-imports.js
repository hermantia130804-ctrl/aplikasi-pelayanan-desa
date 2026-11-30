#!/usr/bin/env node
/**
 * fix-laporan-imports.js — Perbaiki import auth/prisma di laporan-lampit-print/page.tsx
 * yang gagal build ("Can't resolve '@/lib/auth'") + hilangkan dependency lucide-react
 * dari tombol (pakai inline SVG).
 *
 * Deteksi ROBUST: scan SEMUA file .ts/.tsx di src/, cari import yang memuat `auth` dan
 * `prisma` (named ATAU default, tunggal ATAU digabung), ambil path real-nya, lalu
 * timpa baris import di print page. Tidak pakai tebakan.
 *
 * Jalankan di root repo. Idempoten.
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const printPage = path.join(ROOT, "src", "app", "laporan-lampit-print", "page.tsx");
const buttonFile = path.join(ROOT, "src", "components", "download-laporan-lampit.tsx");

if (!fs.existsSync(printPage)) {
  console.log("ERROR: src/app/laporan-lampit-print/page.tsx tidak ada.");
  console.log("  Jalankan dulu: node setup-laporan-lampit-pdf.js");
  process.exit(1);
}

// ---------- scan semua .ts/.tsx ----------
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}
const files = walk(path.join(ROOT, "src"));

const importRe =
  /import\s+(?:(\w+)(?:\s*,\s*\{([^}]*)\})?|\{([^}]*)\})\s+from\s*["']([^"']+)["']/g;

const printPageRel = path.relative(ROOT, printPage);

const authHits = [];
const prismaHits = [];

for (const f of files) {
  const rel = path.relative(ROOT, f);
  // JANGAN jadikan kandidat dari file yang sedang diperbaiki (import-nya yg salah).
  if (rel === printPageRel) continue;
  const src = fs.readFileSync(f, "utf8");
  src.split(/\r?\n/).forEach((line, i) => {
    if (!/^import\b/.test(line.trim())) return;
    let m;
    importRe.lastIndex = 0;
    while ((m = importRe.exec(line))) {
      const defName = m[1] || null;        // default import
      const grpA = m[2] ? m[2].split(",").map(s => s.trim()).filter(Boolean) : [];
      const grpB = m[3] ? m[3].split(",").map(s => s.trim()).filter(Boolean) : [];
      const named = grpA.concat(grpB);
      const fromPath = m[4];

      if (defName === "auth" || named.includes("auth")) {
        authHits.push({
          file: path.relative(ROOT, f), line: i + 1, stmt: line.trim(),
          path: fromPath, kind: defName === "auth" ? "default" : "named",
        });
      }
      if (defName === "prisma" || named.includes("prisma")) {
        prismaHits.push({
          file: path.relative(ROOT, f), line: i + 1, stmt: line.trim(),
          path: fromPath, kind: defName === "prisma" ? "default" : "named",
        });
      }
    }
  });
}

console.log("=== AUTH import candidates ===");
if (authHits.length === 0) {
  console.log("  (tidak ketemu import auth di src/)");
} else {
  authHits.forEach(h => console.log(`  ${h.file}:${h.line}  [${h.kind}] -> ${h.path}`));
}
console.log("\n=== PRISMA import candidates ===");
if (prismaHits.length === 0) {
  console.log("  (tidak ketemu import prisma di src/)");
} else {
  prismaHits.forEach(h => console.log(`  ${h.file}:${h.line}  [${h.kind}] -> ${h.path}`));
}

// ---------- pilih path terbaik (paling sering dipakai, hindari 'next-auth' utk auth()) ----------
function best(hits, avoid) {
  const freq = {};
  for (const h of hits) {
    if (avoid && avoid.test(h.path)) continue;
    freq[h.path] = (freq[h.path] || { n: 0, kind: h.kind });
    freq[h.path].n++;
  }
  let best = null;
  for (const p in freq) {
    if (!best || freq[p].n > freq[best].n) best = p;
  }
  return best ? { path: best, kind: freq[best].kind } : null;
}
// auth: hindari 'next-auth' (itu getServerSession, bukan auth()). kecuali cuma itu yg ada.
let authBest = best(authHits, /^next-auth$/);
if (!authBest) authBest = best(authHits, null);
const prismaBest = best(prismaHits, null);

let changed = [];

// ---------- fix print page imports ----------
let c = fs.readFileSync(printPage, "utf8");

if (authBest) {
  const newLine = authBest.kind === "default"
    ? `import auth from "${authBest.path}";`
    : `import { auth } from "${authBest.path}";`;
  const before = c;
  // ganti baris import auth lama (apa pun path-nya)
  c = c.replace(/^import\s+(?:\{\s*auth\s*\}|auth)\s+from\s+["'][^"']+["'];\s*$/m, newLine);
  if (c !== before) {
    changed.push(`print page import auth -> "${authBest.path}" (${authBest.kind})`);
  } else {
    // mungkin baris tidak persis match; inject manual di paling atas file
    c = newLine + "\n" + c.replace(/^import\s+(?:\{\s*auth\s*\}|auth)\s+from\s+["'][^"']+["'];?\s*\n?/m, "");
    changed.push(`print page import auth -> "${authBest.path}" (${authBest.kind}) [injected]`);
  }
} else {
  console.log("\n! Tidak bisa auto-fix auth. Lihat kandidat di atas, lalu edit manual:");
  console.log('  src/app/laporan-lampit-print/page.tsx baris 1: ganti path import auth.');
}

if (prismaBest) {
  const newLine = prismaBest.kind === "default"
    ? `import prisma from "${prismaBest.path}";`
    : `import { prisma } from "${prismaBest.path}";`;
  const before = c;
  c = c.replace(/^import\s+(?:\{\s*prisma\s*\}|prisma)\s+from\s+["'][^"']+["'];\s*$/m, newLine);
  if (c !== before) {
    changed.push(`print page import prisma -> "${prismaBest.path}" (${prismaBest.kind})`);
  } else {
    c = newLine + "\n" + c.replace(/^import\s+(?:\{\s*prisma\s*\}|prisma)\s+from\s+["'][^"']+["'];?\s*\n?/m, "");
    changed.push(`print page import prisma -> "${prismaBest.path}" (${prismaBest.kind}) [injected]`);
  }
} else {
  console.log("\n! Tidak bisa auto-fix prisma. Lihat kandidat di atas, lalu edit manual:");
  console.log('  src/app/laporan-lampit-print/page.tsx baris 2: ganti path import prisma.');
}

fs.writeFileSync(printPage, c, "utf8");

// ---------- fix button: hilangkan lucide-react (pakai inline SVG) ----------
const newButton = [
  '"use client";',
  'import { useState } from "react";',
  '',
  '/** Tombol "Download PDF" — buka print page di tab baru.',
  ' *  Print page auto window.print(). User pilih "Save as PDF" (kertas legal). */',
  'export function DownloadLaporanLampit() {',
  '  const [loading, setLoading] = useState(false);',
  '  const onClick = () => {',
  '    setLoading(true);',
  '    window.open("/laporan-lampit-print", "_blank");',
  '    setTimeout(() => setLoading(false), 1200);',
  '  };',
  '  return (',
  '    <button',
  '      type="button"',
  '      onClick={onClick}',
  '      disabled={loading}',
  '      className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"',
  '      title="Download laporan LAMPIT (PDF, kertas legal)"',
  '    >',
  '      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">',
  '        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />',
  '        <polyline points="7 10 12 15 17 10" />',
  '        <line x1="12" y1="15" x2="12" y2="3" />',
  '      </svg>',
  '      {loading ? "Membuka..." : "Download PDF"}',
  '    </button>',
  '  );',
  '}',
  ''
].join("\n");
fs.writeFileSync(buttonFile, newButton, "utf8");
changed.push("button: hilangkan lucide-react -> inline SVG (no new dep)");

// ---------- summary ----------
console.log("\n" + "=".repeat(70));
console.log("PERUBAHAN:");
changed.forEach(x => console.log("  v " + x));
console.log("\nSekarang jalankan:");
console.log("  npm run build                # konfirmasi sukses");
console.log("  git add -A && git commit -m \"fix: import auth/prisma laporan LAMPIT + tombol lucide-free\"");
console.log("  git pull --rebase origin main && git push origin main");
console.log("\nKalau masih error, paste output build + kandidat import di atas ke saya.");
