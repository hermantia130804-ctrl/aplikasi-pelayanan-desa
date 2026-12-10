/**
 * Test parser MINSOS — verifikasi ekstraksi desil/bantuan/bpjs dari text response.
 * Jalankan: node scripts/test-minsos-parser.cjs
 */

// Salin parseMinsosText dari src/lib/server/utils/parse-minsos.ts
function parseMinsosText(text) {
  let desil = "";
  const desilMatch = text.match(/desil\s*:?\s*(\d{1,2})/i);
  if (desilMatch) {
    const num = parseInt(desilMatch[1], 10);
    if (num >= 1 && num <= 5) {
      desil = `DESIL ${num}`;
    } else if (num >= 6) {
      desil = "DESIL 6-10";
    }
  }

  const bantuan = [];
  if (/bpnt|sembako|bantuan pangan/i.test(text)) bantuan.push("BPNT");
  if (/pkh|keluarga harapan/i.test(text)) bantuan.push("PKH");
  if (/blt\s?(bbm)?|bantuan langsung tunai/i.test(text)) bantuan.push("BLT");
  if (bantuan.length === 0) bantuan.push("TIDAK");

  let bpjs = "TIDAK";
  if (/pbi|bpjs\s*pbi|peserta penerima/i.test(text)) bpjs = "PBI";
  else if (/mandiri/i.test(text)) bpjs = "MANDIRI";
  else if (/ketenagakerjaan/i.test(text)) bpjs = "KETENAGAKERJAAN";
  else if (/jkn[-\s]?kp/i.test(text)) bpjs = "JKN-KP";

  return { desil, bantuan, bpjs };
}

let pass = 0, fail = 0;
function assert(cond, label) {
  if (cond) { pass++; console.log(`PASS: ${label}`); }
  else { fail++; console.log(`FAIL: ${label}`); }
}

// Test 1: response dengan BPNT + Sembako + Desil 3 + PBI
const r1 = parseMinsosText(`
  Berdasarkan data Kemensos, NIK 1234567890123456 terdaftar:
  - Desil: 3
  - Bantuan: BPNT (Sembako)
  - BPJS: PBI (Peserta Penerima)
`);
assert(r1.desil === "DESIL 3", `Test 1 Desil = "DESIL 3" (got "${r1.desil}")`);
assert(r1.bantuan.includes("BPNT") && !r1.bantuan.includes("PKH"), `Test 1 Bantuan contains BPNT only (got ${JSON.stringify(r1.bantuan)})`);
assert(r1.bpjs === "PBI", `Test 1 BPJS = "PBI" (got "${r1.bpjs}")`);

// Test 2: response dengan PKH saja
const r2 = parseMinsosText(`
  NIK ini menerima PKH (Program Keluarga Harapan).
  Desil: 1
`);
assert(r2.desil === "DESIL 1", `Test 2 Desil = "DESIL 1" (got "${r2.desil}")`);
assert(r2.bantuan.includes("PKH"), `Test 2 Bantuan contains PKH (got ${JSON.stringify(r2.bantuan)})`);
assert(r2.bpjs === "TIDAK", `Test 2 BPJS = "TIDAK" (got "${r2.bpjs}")`);

// Test 3: BPNT + PKH (multiple bantuan)
const r3 = parseMinsosText(`
  Peserta BPNT dan PKH. Desil 2.
`);
assert(r3.desil === "DESIL 2", `Test 3 Desil = "DESIL 2" (got "${r3.desil}")`);
assert(r3.bantuan.length === 2 && r3.bantuan.includes("BPNT") && r3.bantuan.includes("PKH"),
  `Test 3 Bantuan = [BPNT, PKH] (got ${JSON.stringify(r3.bantuan)})`);

// Test 4: Desil 7 (>= 6, harus jadi DESIL 6-10)
const r4 = parseMinsosText(`Desil: 7`);
assert(r4.desil === "DESIL 6-10", `Test 4 Desil 7 → "DESIL 6-10" (got "${r4.desil}")`);

// Test 5: Desil 10 (maximum)
const r5 = parseMinsosText(`Desil: 10`);
assert(r5.desil === "DESIL 6-10", `Test 5 Desil 10 → "DESIL 6-10" (got "${r5.desil}")`);

// Test 6: Tidak ada desil di text
const r6 = parseMinsosText(`Tidak ada info desil. BPNT saja.`);
assert(r6.desil === "", `Test 6 No desil → "" (got "${r6.desil}")`);
assert(r6.bantuan.includes("BPNT"), `Test 6 Bantuan contains BPNT (got ${JSON.stringify(r6.bantuan)})`);

// Test 7: Tidak ada bantuan sama sekali
const r7 = parseMinsosText(`NIK tidak terdaftar bantuan apapun. Desil 5.`);
assert(r7.desil === "DESIL 5", `Test 7 Desil = "DESIL 5" (got "${r7.desil}")`);
assert(r7.bantuan.length === 1 && r7.bantuan[0] === "TIDAK",
  `Test 7 Bantuan = ["TIDAK"] (got ${JSON.stringify(r7.bantuan)})`);

// Test 8: BLT bantuan
const r8 = parseMinsosText(`Menerima BLT BBM. Desil 4.`);
assert(r8.bantuan.includes("BLT"), `Test 8 Bantuan contains BLT (got ${JSON.stringify(r8.bantuan)})`);
assert(r8.desil === "DESIL 4", `Test 8 Desil = "DESIL 4" (got "${r8.desil}")`);

// Test 9: BPJS Mandiri
const r9 = parseMinsosText(`BPJS Mandiri. Tidak ada bantuan.`);
assert(r9.bpjs === "MANDIRI", `Test 9 BPJS = "MANDIRI" (got "${r9.bpjs}")`);

// Test 10: BPJS Ketenagakerjaan
const r10 = parseMinsosText(`BPJS Ketenagakerjaan aktif.`);
assert(r10.bpjs === "KETENAGAKERJAAN", `Test 10 BPJS = "KETENAGAKERJAAN" (got "${r10.bpjs}")`);

// Test 11: text kosong
const r11 = parseMinsosText("");
assert(r11.desil === "" && r11.bantuan.length === 1 && r11.bantuan[0] === "TIDAK" && r11.bpjs === "TIDAK",
  `Test 11 Empty text → desil="", bantuan=["TIDAK"], bpjs="TIDAK" (got ${JSON.stringify(r11)})`);

// Test 12: format "Desil: 3" dengan colon
const r12 = parseMinsosText(`Desil: 3, BPNT, PBI`);
assert(r12.desil === "DESIL 3", `Test 12 "Desil: 3" format dengan colon (got "${r12.desil}")`);

// Test 13: case insensitive
const r13 = parseMinsosText(`DESIL: 2, pkh, bpjs pbi`);
assert(r13.desil === "DESIL 2", `Test 13 Case insensitive desil (got "${r13.desil}")`);
assert(r13.bantuan.includes("PKH"), `Test 13 Case insensitive PKH (got ${JSON.stringify(r13.bantuan)})`);
assert(r13.bpjs === "PBI", `Test 13 Case insensitive PBI (got "${r13.bpjs}")`);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
