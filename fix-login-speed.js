#!/usr/bin/env node
/**
 * fix-login-speed.js — Fix "RT/warga telat masuk setelah login berhasil".
 * Approach A (pilihan user): ganti router.push(target) -> window.location.href = target
 * di src/components/sign-in-form.tsx.
 *
 * Kenapa: signInAction return {status:OK} tanpa redirect() server-side -> client
 * router.push(target) -> Next.js App Router sajikan router CACHE versi STALE
 * (pre-login) -> jeda sampai revalidate -> "telat masuk".
 * window.location.href = target = full-page nav -> bypass router cache ->
 * dashboard render fresh pakai session baru -> langsung masuk.
 *
 * Idempoten. TIDAK auto-commit (review diff dulu).
 */
const fs = require("fs");
const path = require("path");

const REL = "src/components/sign-in-form.tsx";
const full = path.join(process.cwd(), REL);

if (!fs.existsSync(full)) {
  console.error("x file tidak ada: " + REL);
  console.error("  Cari file form sign-in Anda, lalu ganti router.push(...) -> window.location.href = ... manual.");
  process.exit(1);
}

let raw = fs.readFileSync(full, "utf8");
const hadCRLF = raw.includes("\r\n");
let content = hadCRLF ? raw.replace(/\r\n/g, "\n") : raw;

// Sudah di-fix?
if (!/router\.push\s*\(/.test(content) && /window\.location\.(href|replace)\s*=/.test(content)) {
  console.log("[sudah] " + REL + " sudah pakai window.location (bukan router.push). Tidak ada perubahan.");
  process.exit(0);
}

const before = (content.match(/router\.push\s*\(/g) || []).length;
if (before === 0) {
  console.log("! tidak ada router.push(...) di " + REL);
  console.log("  Mungkin form pakai redirect() server-side atau nama lain. Tidak diubah.");
  process.exit(0);
}

// router.push(TARGET) -> window.location.href = TARGET   (TARGET bisa string/variabel/template literal tanpa tanda kurung di dalam)
let next = content.replace(/router\.push\(([^()]*?)\)/g, "window.location.href = $1");

if (next === content) {
  console.log("! regex tidak match (mungkin argumen router.push mengandung tanda kurung). Periksa manual.");
  process.exit(0);
}

const replaced = before - (next.match(/router\.push\s*\(/g) || []).length;
if (hadCRLF) next = next.replace(/\n/g, "\r\n");
fs.writeFileSync(full, next);

console.log("v " + REL + ": " + replaced + " router.push(...) -> window.location.href = ...");
console.log("  Efek: setelah login sukses -> full-page nav -> bypass router cache -> dashboard langsung render pakai session baru (cepat masuk).");
console.log("\nSelanjutnya (review diff, lalu commit):");
console.log("  git add " + REL);
console.log("  git commit -m \"fix: login masuk cepat (router.push -> window.location.href, bypass router cache)\"");
console.log("  git push origin main");
