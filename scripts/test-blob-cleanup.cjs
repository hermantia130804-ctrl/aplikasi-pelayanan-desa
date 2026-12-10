/**
 * Test helper blob-cleanup: verifikasi isVercelBlobUrl dan logic delete.
 * Jalankan: node scripts/test-blob-cleanup.cjs
 */

const { isVercelBlobUrl } = require("../src/lib/server/utils/blob-url-check.ts");

let pass = 0, fail = 0;
function assert(cond, label) {
  if (cond) { pass++; console.log(`PASS: ${label}`); }
  else { fail++; console.log(`FAIL: ${label}`); }
}

// ============ isVercelBlobUrl tests ============

// Test 1: Vercel Blob URL valid
assert(isVercelBlobUrl("https://abc123.public.blob.vercel-storage.com/foto-kk/uuid.jpg") === true,
  "Test 1: Vercel Blob URL detected");

// Test 2: base64 data URL (bukan Vercel)
assert(isVercelBlobUrl("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ...") === false,
  "Test 2: base64 data URL NOT Vercel");

// Test 3: URL non-Vercel (mis. https://example.com)
assert(isVercelBlobUrl("https://example.com/foto.jpg") === false,
  "Test 3: regular URL NOT Vercel");

// Test 4: null input
assert(isVercelBlobUrl(null) === false,
  "Test 4: null NOT Vercel");

// Test 5: undefined input
assert(isVercelBlobUrl(undefined) === false,
  "Test 5: undefined NOT Vercel");

// Test 6: empty string
assert(isVercelBlobUrl("") === false,
  "Test 6: empty string NOT Vercel");

// Test 7: Vercel Blob URL dengan path panjang
assert(isVercelBlobUrl("https://xyz.public.blob.vercel-storage.com/foto-kk/abc-def-ghi.jpg") === true,
  "Test 7: Vercel Blob URL long path detected");

// Test 8: URL yang mirip tapi bukan Vercel (mis. AWS S3)
assert(isVercelBlobUrl("https://bucket.s3.amazonaws.com/foto.jpg") === false,
  "Test 8: AWS S3 URL NOT Vercel");

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
