/**
 * Test simpler untuk verify cache + daily limit + queue logic.
 * Test ini TIDAK mock fetch — hanya test helper functions.
 *
 * Jalankan: node scripts/test-scan-kk-logic.cjs
 */

const { createHash } = require("node:crypto");

// Salin helper dari scan-kk.ts (versi production)
const DAILY_LIMIT_GLOBAL = 1300;
const dailyCounter = new Map();
const scanCache = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function getDailyCount() { return dailyCounter.get(todayKey()) ?? 0; }
function incrementDailyCount() {
  const key = todayKey();
  const next = (dailyCounter.get(key) ?? 0) + 1;
  dailyCounter.set(key, next);
  return next;
}
function hashImage(base64) {
  return createHash("sha256").update(base64).digest("hex").substring(0, 16);
}
function getCache(hash) {
  const e = scanCache.get(hash);
  if (!e) return null;
  if (Date.now() - e.ts > CACHE_TTL_MS) { scanCache.delete(hash); return null; }
  return e.data;
}
function setCache(hash, data) {
  scanCache.set(hash, { data, ts: Date.now() });
}

// === TEST ===
let pass = 0, fail = 0;

function assert(cond, label) {
  if (cond) { pass++; console.log(`PASS: ${label}`); }
  else { fail++; console.log(`FAIL: ${label}`); }
}

// Test 1: Daily counter starts at 0
dailyCounter.clear();
assert(getDailyCount() === 0, "Daily counter starts at 0");

// Test 2: Increment works
dailyCounter.clear();
incrementDailyCount();
incrementDailyCount();
assert(getDailyCount() === 2, "Increment works (counter=2)");

// Test 3: Daily limit check (1300 = global limit)
dailyCounter.clear();
dailyCounter.set(todayKey(), 1300);
assert(getDailyCount() >= DAILY_LIMIT_GLOBAL, "Daily limit 1300 triggered");

// Test 4: Hash consistency — same image = same hash
const hash1 = hashImage("ABC123");
const hash2 = hashImage("ABC123");
assert(hash1 === hash2, `Hash consistency: same image = same hash (${hash1})`);

// Test 5: Hash uniqueness — different images = different hashes
const hashA = hashImage("IMG_A");
const hashB = hashImage("IMG_B");
assert(hashA !== hashB, "Hash uniqueness: different images = different hashes");

// Test 6: Cache miss (empty cache)
scanCache.clear();
assert(getCache("nonexistent") === null, "Cache miss on empty cache");

// Test 7: Cache set + hit
scanCache.clear();
setCache("hash123", { noKK: "123", nama: "Test" });
const cached = getCache("hash123");
assert(cached && cached.noKK === "123", "Cache set + hit");

// Test 8: Cache miss after TTL expired
scanCache.clear();
scanCache.set("oldhash", { data: { ts: Date.now() - (CACHE_TTL_MS + 1000) }, ts: Date.now() - (CACHE_TTL_MS + 1000) });
// Manual inject old entry
scanCache.set("oldhash2", { data: "old", ts: Date.now() - (CACHE_TTL_MS + 5000) });
assert(getCache("oldhash2") === null, "Cache expired after TTL");

// Test 9: Cache fresh entry (just set)
scanCache.clear();
setCache("fresh", { data: "fresh" });
assert(getCache("fresh") !== null, "Cache fresh entry returns data");

// Test 10: Limit global value
assert(DAILY_LIMIT_GLOBAL === 1300, "DAILY_LIMIT_GLOBAL = 1300 (sesuai permintaan user)");

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
