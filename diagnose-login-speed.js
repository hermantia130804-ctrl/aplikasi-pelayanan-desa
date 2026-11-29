#!/usr/bin/env node
/**
 * diagnose-login-speed.js — READ-ONLY. Jalankan di root repo: node diagnose-login-speed.js
 *
 * Mencari penyebab "RT/warga telat masuk setelah login berhasil":
 *  1. signInAction: apakah panggil redirect() server-side, atau hanya return status?
 *     -> kalau hanya return status, client redirect pakai router cache (STALE) = delay.
 *  2. Form sign-in client: pakai router.push / window.location / redirect?
 *  3. Target redirect per role (warga/RT/petugas/admin).
 *  4. Dashboard RT/warga: apakah berat (banyak await Prisma)?
 */
const fs = require("fs");
const path = require("path");

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".next" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}
const read = (f) => fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null;
const ROOT = process.cwd();
const files = walk(path.join(ROOT, "src"));

console.log("=== Diagnostik kecepatan login (RT/warga telat masuk) ===\n");

// 1. signInAction
const authAction = files.find(f => /\/(actions\/)?auth\.(ts|tsx)$/.test(f));
if (authAction) {
  const c = read(authAction);
  console.log(`[file] signIn action: ${path.relative(ROOT, authAction)}`);
  const hasRedirect = /import\s*\{[^}]*\bredirect\b[^}]*\}\s*from\s*["']next\/navigation["']/.test(c) && /\bredirect\s*\(/.test(c);
  const hasReturnStatus = /return\s*\{\s*status:\s*status\.OK/.test(c) || /return\s*\{\s*status:\s*200/.test(c);
  console.log(`  redirect() server-side setelah setSession?  ${hasRedirect ? "[YA] bagus" : "[TIDAK] ← penyebab delay: action return status, client redirect pakai router cache (stale)"}`);
  console.log(`  return { status: OK } tanpa redirect?        ${hasReturnStatus ? "[YA] ← konfirmasi: client yang handle navigasi" : "[tidak]"}`);
} else {
  console.log("[MISS] file signIn action tidak ketemu (cari src/**/auth.ts)");
}

// 2. form sign-in client
const signInPages = files.filter(f => /sign-?in/i.test(f) && /\.(tsx)$/.test(f));
console.log(`\n[form] halaman/sign-in component ditemukan: ${signInPages.length}`);
for (const p of signInPages.slice(0, 4)) {
  const c = read(p);
  const rel = path.relative(ROOT, p);
  const methods = [];
  if (/\brouter\.push\s*\(/.test(c)) methods.push("router.push()");
  if (/\brouter\.replace\s*\(/.test(c)) methods.push("router.replace()");
  if (/window\.location\.(href|replace|assign)/.test(c)) methods.push("window.location (full nav)");
  if (/\bredirect\s*\(/.test(c)) methods.push("redirect()");
  console.log(`  ${rel}: navigasi pakai [${methods.join(", ") || "tidak ketemu"}]`);
  // ambil target redirect
  const m = c.match(/(?:router\.(?:push|replace)|window\.location\.(?:href|replace|assign)|redirect)\s*[=(]\s*["'`]([^"'`]+)["'`]/);
  if (m) console.log(`     target redirect: "${m[1]}"`);
}

// 3. role -> route (dari menu.ts / sidebar config)
const menuFile = files.find(f => /menu\.(ts|tsx)$/.test(f) || /sidebar/i.test(f));
if (menuFile) {
  const c = read(menuFile);
  const roles = [...new Set((c.match(/\b(ADMIN|PETUGAS|RT|USER|WARGA|R_WARGA|AP|RU|SUPER_ADMIN|ALL)\b/g) || []))];
  console.log(`\n[roles] terdeteksi di ${path.relative(ROOT, menuFile)}: ${roles.join(", ")}`);
}

// 4. dashboard RT/warga — cek berat (jumlah await/prisma findMany)
const dashCandidates = files.filter(f => /(dashboard|rt|warga|home|beranda|permohonan)/i.test(f) && /\.(tsx)$/.test(f) && /\/app\//.test(f));
console.log(`\n[dashboard] kandidat halaman berat (${dashCandidates.length}):`);
for (const p of dashCandidates.slice(0, 8)) {
  const c = read(p);
  const awaits = (c.match(/\bawait\b/g) || []).length;
  const prismaCalls = (c.match(/\bprisma\.\w+\.(findMany|findFirst|findUnique|aggregate|count)\b/g) || []).length;
  const hasLoading = fs.existsSync(p.replace(/page\.tsx$/, "loading.tsx"));
  const flag = (awaits >= 3 || prismaCalls >= 2) ? " [BERAT — pertimbangkan loading.tsx + optimize query]" : "";
  console.log(`  ${path.relative(ROOT, p)}: await=${awaits}, prismaFind=${prismaCalls}, loading.tsx=${hasLoading ? "ada" : "TIDAK ADA"}${flag}`);
}

console.log(`\n=== Kesimpulan & Fix ===`);
console.log("Penyebab paling umum di Next.js App Router: signInAction return {status:OK} tanpa redirect()");
console.log("-> client router.push(target) -> router cache sajikan versi STALE (pre-login) -> delay sampai revalidate.");
console.log("Fix (pilih SATU, urut paling cepat):");
console.log("  A. [client, 1 baris] di form sign-in, ganti router.push(target) -> window.location.href = target");
console.log("     (full-page nav bypass router cache -> render fresh pakai session baru -> langsung masuk).");
console.log("  B. [server, clean] di signInAction, setelah setSessionTokenCookie, panggil redirect(target)");
console.log("     dari next/navigation (role-based target). Redirect server-side bypass cache.");
console.log("Kalau dashboard RT/warga juga BERAT (await banyak), tambah loading.tsx + optimize Prisma query.");
