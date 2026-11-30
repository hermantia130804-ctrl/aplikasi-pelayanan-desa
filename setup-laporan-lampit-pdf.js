#!/usr/bin/env node
/**
 * setup-laporan-lampit-pdf.js — Fitur "Download Laporan LAMPIT (PDF)" di akun RT.
 *
 * Membuat:
 *  1. src/components/print-on-load.tsx          (client: auto window.print() saat buka)
 *  2. src/components/download-laporan-lampit.tsx (client: tombol -> buka print page tab baru)
 *  3. src/app/laporan-lampit-print/page.tsx     (server: render template Excel LAMPIT, kertas LEGAL)
 *
 * Lalu menyuntik tombol <DownloadLaporanLampit/> ke halaman kelola-lampid RT.
 *
 * Template direplikasi persis dari TEMPLET LAMPIT RT.xlsx:
 *  - Judul 3 baris (LAPORAN DATA..., DESA SUKAMAJU..., RT./RW./TAHUN)
 *  - 2 tabel usia paralel (kiri: 0-11 BLN + usia 1-38 | kanan: usia 39-74 + 75+ + JUMLAH), kolom USIA/L/P
 *  - Tabel ringkasan (PENDUDUK, WAJIB KTP 17+, KARTU KELUARGA, PENDUDUK SEMENTARA, + 4 baris PENDUDUK untuk LAHIR/MATI/PINDAH/DATANG)
 *  - Kotak KETERANGAN PERUBAHAN PENDUDUK
 *  - Footer: LAPORAN PADA TANGGAL, KETUA RT., ( paraf )
 *  - @page { size: legal portrait } -> tidak terpotong saat print.
 *
 * Data: ambil dari prisma.pendudukSementara (noRt/noRw user RT), hitung sebaran usia + jumlah.
 * Field akses defensif (as any) supaya kompil meski schema beda. Import auth/prisma auto-detect.
 *
 * Idempoten. Tidak auto-push. Tidak tambah dependency.
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const log = (m) => console.log(m);
let ok = 0, skip = 0, fail = 0;
const step = (n, s, d) => { const i = s==="ok"?"v":s==="skip"?"-":"x"; log("  "+i+" "+n+(d?" — "+d:"")); if(s==="ok")ok++;else if(s==="skip")skip++;else fail++; };

log("=== setup-laporan-lampit-pdf.js — Download Laporan LAMPIT (PDF, kertas legal) ===");

const actionFile = path.join(ROOT, "src", "lib", "server", "actions", "penduduk-sementara-rt.ts");
const schemaPath = path.join(ROOT, "prisma", "schema.prisma");
if (!fs.existsSync(actionFile) || !fs.existsSync(schemaPath)) {
  log("ERROR: jalankan di root repo. Butuh src/lib/server/actions/penduduk-sementara-rt.ts + prisma/schema.prisma");
  process.exit(1);
}

// === Auto-detect import paths dari file action yang sudah ada ===
const act = fs.readFileSync(actionFile, "utf8");
const authMatch = act.match(/import\s+\{\s*auth\s*\}\s+from\s+["']([^"']+)["']/);
const prismaMatch = act.match(/import\s+\{\s*prisma\s*\}\s+from\s+["']([^"']+)["']/);
const authPath = authMatch ? authMatch[1] : "@/lib/auth";
const prismaPath = prismaMatch ? prismaMatch[1] : "@/lib/prisma";
log("\n[detect] import auth    : " + authPath + (authMatch ? " (terdeteksi)" : " (default)"));
log("[detect] import prisma  : " + prismaPath + (prismaMatch ? " (terdeteksi)" : " (default)"));

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }
function writeIfNew(p, content) {
  if (fs.existsSync(p)) { step(path.basename(p), "skip", "sudah ada"); return; }
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, content, "utf8");
  step(path.basename(p), "ok", "dibuat");
}

// ============================================================
// 1. print-on-load.tsx (client)
// ============================================================
log("\n[1] print-on-load.tsx");
writeIfNew(path.join(ROOT, "src", "components", "print-on-load.tsx"), [
  '"use client";',
  'import { useEffect } from "react";',
  '',
  '/** Trigger window.print() otomatis saat halaman dibuka (sedikit delay supaya render selesai). */',
  'export function PrintOnLoad() {',
  '  useEffect(() => {',
  '    const t = setTimeout(() => { try { window.print(); } catch {} }, 400);',
  '    return () => clearTimeout(t);',
  '  }, []);',
  '  return null;',
  '}',
  ''
].join("\n"));

// ============================================================
// 2. download-laporan-lampit.tsx (client button)
// ============================================================
log("\n[2] download-laporan-lampit.tsx");
writeIfNew(path.join(ROOT, "src", "components", "download-laporan-lampit.tsx"), [
  '"use client";',
  'import { useState } from "react";',
  'import { Download } from "lucide-react";',
  '',
  '/** Tombol "Download PDF" — buka print page di tab baru, print page auto window.print().',
  ' *  User pilih "Save as PDF" di dialog print (kertas legal, tidak terpotong). */',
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
  '      <Download className="h-4 w-4" />',
  '      {loading ? "Membuka..." : "Download PDF"}',
  '    </button>',
  '  );',
  '}',
  ''
].join("\n"));

// ============================================================
// 3. app/laporan-lampit-print/page.tsx (server, render template)
// ============================================================
log("\n[3] app/laporan-lampit-print/page.tsx");
writeIfNew(path.join(ROOT, "src", "app", "laporan-lampit-print", "page.tsx"), buildPrintPage(authPath, prismaPath));

// ============================================================
// 4. Inject tombol ke halaman kelola-lampid
// ============================================================
log("\n[4] Inject tombol DownloadLaporanLampit ke halaman kelola-lampid");
injectButton();

// ============================================================
// Summary
// ============================================================
log("\n" + "=".repeat(70));
log("SELESAI. OK=" + ok + " SKIP=" + skip + " FAIL=" + fail);
if (fail > 0) {
  log("\nAda FAIL — baca detail di atas. Untuk injeksi tombol: kalau tidak ketemu anchor otomatis,");
  log('tambahkan manual di halaman laporan RT: <DownloadLaporanLampit /> (import dari "@/components/download-laporan-lampit").');
} else {
  log('\nLANGKAH BERIKUTNYA:');
  log('  npm run build                (PASTIKAN kompil sukses)');
  log('  git add -A');
  log('  git commit -m "feat: download laporan LAMPIT PDF (kertas legal, replikasi template Excel)"');
  log('  git pull --rebase origin main && git push origin main');
  log('\nSetelah deploy:');
  log('  RT: Kelola Data Warga -> menu Laporan -> klik "Download PDF"');
  log('  -> tab baru terbuka, dialog print muncul -> pilih "Save as PDF" / printer');
  log('  -> kertas LEGAL, layout = template Excel (judul, 2 tabel usia, ringkasan, keterangan, footer).');
  log('\nCatatan:');
  log('  - Data usia/jumlah auto-isi dari pendudukSementara (noRt/noRw RT).');
  log('  - Sel LAHIR/MATI/PINDAH/DATANG + tanggal/paraf dikosongkan (RT isi manual sesudah print).');
  log('  - Kalau schema pendudukSementara tidak punya jenisKelamin/tanggalLahir, sel usia kosong (aman).');
}

// ============================================================
// Helpers
// ============================================================
function injectButton() {
  const glob = (dir) => {
    let out = [];
    if (!fs.existsSync(dir)) return out;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) out = out.concat(glob(p));
      else if (e.name === "page.tsx" || e.name === "page.ts") out.push(p);
    }
    return out;
  };
  // cari halaman kelola-lampid (atau kelola-lampit)
  const appDir = path.join(ROOT, "src", "app");
  const pages = glob(appDir).filter(p => /kelola-lampi[dt]/i.test(p));
  if (pages.length === 0) {
    step("cari halaman kelola-lampid", "fail", "tidak ketemu app/kelola-lampi[d|t]/**/page.tsx");
    log('    -> tambah manual: <DownloadLaporanLampit /> di halaman laporan RT');
    return;
  }
  let injected = false;
  for (const pg of pages) {
    let c = fs.readFileSync(pg, "utf8");
    if (c.includes("DownloadLaporanLampit")) { step("sudah ada di " + path.basename(path.dirname(pg)), "skip"); injected = true; continue; }
    // tambah import (setelah import terakhir "use client"/baris import)
    if (!c.includes('download-laporan-lampit')) {
      // cari baris import terakhir
      const importAnchor = c.match(/^(import .+;\s*\n)/m);
      if (importAnchor) {
        c = c.replace(importAnchor[0], importAnchor[0] + 'import { DownloadLaporanLampit } from "@/components/download-laporan-lampit";\n');
      } else {
        c = 'import { DownloadLaporanLampit } from "@/components/download-laporan-lampit";\n' + c;
      }
    }
    // sisipkan <DownloadLaporanLampit/> sebelum </div> pertama setelah header utama, atau sebelum tag penutup pertama
    // strategi: cari <h1 atau <header ... </...> lalu sisip setelahnya. fallback: sisip sebelum } return pertama.
    let did = false;
    // coba sisip setelah heading pertama
    const h = c.match(/(<h1[^>]*>[\s\S]*?<\/h1>)/);
    if (h) { c = c.replace(h[0], h[0] + '\n        <DownloadLaporanLampit />'); did = true; }
    if (!did) {
      const h2 = c.match(/(<h2[^>]*>[\s\S]*?<\/h2>)/);
      if (h2) { c = c.replace(h2[0], h2[0] + '\n        <DownloadLaporanLampit />'); did = true; }
    }
    if (!did) {
      // fallback: sebelum </main> atau </div> pertama
      const m = c.match(/<\/(main|div)>/);
      if (m) { c = c.replace(m[0], '        <DownloadLaporanLampit />\n' + m[0]); did = true; }
    }
    if (did) {
      fs.writeFileSync(pg, c, "utf8");
      step("injeksi tombol di " + path.relative(ROOT, pg), "ok");
      injected = true;
    } else {
      step("injeksi tombol di " + path.relative(ROOT, pg), "fail", "anchor tidak ketemu");
    }
  }
  if (!injected) {
    step("injeksi tombol", "fail", "tidak ada anchor yang cocok");
    log('    -> tambah manual: <DownloadLaporanLampit /> di halaman laporan RT');
  }
}

function buildPrintPage(authPath, prismaPath) {
  return [
    'import { auth } from "' + authPath + '";',
    'import { prisma } from "' + prismaPath + '";',
    'import { PrintOnLoad } from "@/components/print-on-load";',
    '',
    'export const dynamic = "force-dynamic";',
    '',
    'function ageOf(r: any): number | null {',
    '  const t = r?.tanggalLahir;',
    '  if (!t) return null;',
    '  const d = new Date(t);',
    '  if (isNaN(d.getTime())) return null;',
    '  const now = new Date();',
    '  let a = now.getFullYear() - d.getFullYear();',
    '  const m = now.getMonth() - d.getMonth();',
    '  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;',
    '  return a < 0 ? 0 : a;',
    '}',
    '',
    'export default async function LaporanLampitPrintPage() {',
    '  const session = await auth();',
    '  if (!session?.user?.userId) return <div style={{ padding: 24, fontFamily: "sans-serif" }}>Akses ditolak. Silakan login sebagai RT.</div>;',
    '  const me: any = await prisma.user.findUnique({ where: { userId: session.user.userId } });',
    '  if (!me) return <div style={{ padding: 24 }}>User tidak ditemukan.</div>;',
    '  const noRt = String(me.noRt ?? "");',
    '  const noRw = String(me.noRw ?? "");',
    '  const year = new Date().getFullYear();',
    '',
    '  let records: any[] = [];',
    '  try { records = await prisma.pendudukSementara.findMany({ where: { noRt, noRw } }); } catch { records = []; }',
    '',
    '  const buckets: Record<string, { L: number; P: number }> = {};',
    '  const k = (s: string) => (buckets[s] = buckets[s] || { L: 0, P: 0 });',
    '  k("0-11 BLN"); for (let i = 1; i <= 74; i++) k(String(i)); k("75 +");',
    '  let totalL = 0, totalP = 0, wajib17L = 0, wajib17P = 0;',
    '  for (const r of records) {',
    '    const jk = r?.jenisKelamin;',
    '    const isL = jk === "LAKI-LAKI" || jk === "L";',
    '    const isP = jk === "PEREMPUAN" || jk === "P";',
    '    if (!isL && !isP) continue;',
    '    if (isL) totalL++; else totalP++;',
    '    const a = ageOf(r);',
    '    if (a !== null && a >= 17) { if (isL) wajib17L++; else wajib17P++; }',
    '    let key: string | null = null;',
    '    if (a === null) key = null;',
    '    else if (a < 1) key = "0-11 BLN";',
    '    else if (a <= 74) key = String(a);',
    '    else key = "75 +";',
    '    if (key) { if (isL) buckets[key].L++; else buckets[key].P++; }',
    '  }',
    '  const kkCount = new Set(records.map((r: any) => r?.noKk).filter(Boolean)).size;',
    '  const grandL = totalL, grandP = totalP, grandT = totalL + totalP;',
    '  const wajibT = wajib17L + wajib17P;',
    '',
    '  const leftRows = ["0-11 BLN", ...Array.from({ length: 38 }, (_, i) => String(i + 1))];',
    '  const rightRows = [...Array.from({ length: 36 }, (_, i) => String(i + 39)), "75 +"];',
    '',
    '  const b = (s: string) => (buckets[s] ? buckets[s] : { L: 0, P: 0 });',
    '  const show = (n: number) => (n === 0 ? "" : String(n));',
    '',
    '  const summary = [',
    '    { label: "PENDUDUK", L: "", P: "", J: "" },',
    '    { label: "WAJIB KTP 17 +", L: show(wajib17L), P: show(wajib17P), J: show(wajibT) },',
    '    { label: "KARTU KELUARGA", L: "", P: "", J: show(kkCount) },',
    '    { label: "PENDUDUK SEMENTARA", L: show(totalL), P: show(totalP), J: show(grandT) },',
    '    { label: "PENDUDUK", L: "", P: "", J: "" },',
    '    { label: "PENDUDUK", L: "", P: "", J: "" },',
    '    { label: "PENDUDUK", L: "", P: "", J: "" },',
    '    { label: "PENDUDUK", L: "", P: "", J: "" },',
    '  ];',
    '',
    '  const css = `',
    '    @page { size: legal portrait; margin: 1.2cm; }',
    '    * { box-sizing: border-box; }',
    '    body { font-family: "Times New Roman", serif; font-size: 10px; color: #000; margin: 0; }',
    '    .wrap { width: 100%; }',
    '    h1 { font-size: 13px; font-weight: bold; text-align: center; margin: 0; line-height: 1.4; }',
    '    .sub { text-align: center; font-size: 11px; margin: 0; line-height: 1.4; }',
    '    .row3 { display: flex; gap: 6px; margin-top: 6px; align-items: flex-start; }',
    '    .col { flex: 0 0 auto; }',
    '    table { border-collapse: collapse; }',
    '    td, th { border: 1px solid #000; padding: 2px 3px; text-align: center; vertical-align: middle; }',
    '    .age { width: 96px; } .cnt { width: 38px; } .sum { width: 70px; }',
    '    .sumTbl td, .sumTbl th { height: 22px; }',
    '    .cat { font-weight: bold; }',
    '    .lh { background:#fff; }',
    '    .ket-box { margin-top: 8px; border: 1px solid #000; min-height: 70px; }',
    '    .ket-head { text-align: center; font-weight: bold; border-bottom: 1px solid #000; padding: 3px; }',
    '    .ket-body { padding: 4px 6px; min-height: 56px; }',
    '    .foot { margin-top: 14px; text-align: center; }',
    '    .foot p { margin: 2px 0; line-height: 1.6; }',
    '    .sig { margin-top: 26px; }',
    '    @media print { .noprint { display: none; } }',
    '  `;',
    '',
    '  return (',
    '    <div className="wrap" style={{ maxWidth: "21cm", margin: "0 auto" }}>',
    '      <PrintOnLoad />',
    '      <style dangerouslySetInnerHTML={{ __html: css }} />',
    '      <h1>LAPORAN&nbsp;&nbsp;DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK</h1>',
    '      <p className="sub">DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR</p>',
    '      <p className="sub">RT. {noRt || "…."} , RW. {noRw || "…."} TAHUN {year}</p>',
    '',
    '      <div className="row3">',
    '        {/* LEFT AGE TABLE: 0-11 BLN + usia 1-38 */}',
    '        <div className="col">',
    '          <table>',
    '            <thead><tr><th className="age">USIA</th><th className="cnt">L</th><th className="cnt">P</th></tr></thead>',
    '            <tbody>',
    '              {leftRows.map((r, i) => (',
    '                <tr key={i}><td>{r}</td><td>{show(b(r).L)}</td><td>{show(b(r).P)}</td></tr>',
    '              ))}',
    '            </tbody>',
    '          </table>',
    '        </div>',
    '',
    '        {/* RIGHT AGE TABLE: usia 39-74 + 75+ + JUMLAH */}',
    '        <div className="col">',
    '          <table>',
    '            <thead><tr><th className="age">USIA</th><th className="cnt">L</th><th className="cnt">P</th></tr></thead>',
    '            <tbody>',
    '              {rightRows.map((r, i) => (',
    '                <tr key={i}><td>{r}</td><td>{show(b(r).L)}</td><td>{show(b(r).P)}</td></tr>',
    '              ))}',
    '              <tr><td className="cat">JUMLAH</td><td>{show(grandL)}</td><td>{show(grandP)}</td></tr>',
    '            </tbody>',
    '          </table>',
    '        </div>',
    '',
    '        {/* SUMMARY TABLE: 8 section */}',
    '        <div className="col">',
    '          <table className="sumTbl">',
    '            <thead><tr><th className="age">PENDUDUK</th><th className="cnt">L</th><th className="cnt">P</th><th className="sum">JUMLAH</th></tr></thead>',
    '            <tbody>',
    '              {summary.map((s, i) => (',
    '                <tr key={i}>',
    '                  <td className="cat">{s.label}</td>',
    '                  <td>{s.L}</td><td>{s.P}</td><td>{s.J}</td>',
    '                </tr>',
    '              ))}',
    '            </tbody>',
    '          </table>',
    '        </div>',
    '      </div>',
    '',
    '      {/* KETERANGAN box */}',
    '      <div className="ket-box">',
    '        <div className="ket-head">KETERANGAN PERUBAHAN PENDUDUK</div>',
    '        <div className="ket-body">&nbsp;</div>',
    '      </div>',
    '',
    '      {/* FOOTER */}',
    '      <div className="foot sig">',
    '        <p>LAPORAN PADA TANGGAL, &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - {year}</p>',
    '        <p>KETUA RT. {noRt || "…."} , RW. {noRw || "…."}</p>',
    '        <p style={{ marginTop: 34 }}>( ………………………………………………… )</p>',
    '      </div>',
    '    </div>',
    '  );',
    '}',
    ''
  ].join("\n");
}
