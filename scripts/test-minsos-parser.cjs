/**
 * Test parser MINSOS — verifikasi ekstraksi desil/bantuan/bpjs dari text response.
 * Versi lengkap dengan banyak format MINSOS response yang mungkin.
 * Jalankan: node scripts/test-minsos-parser.cjs
 */

function parseMinsosText(text) {
  // ===== Desil =====
  let desil = "";
  const desilMatch = text.match(/desil[^0-9]{0,40}(\d{1,2})/i);
  if (desilMatch) {
    const num = parseInt(desilMatch[1], 10);
    if (num >= 1 && num <= 5) {
      desil = `DESIL ${num}`;
    } else if (num >= 6 && num <= 10) {
      desil = "DESIL 6-10";
    }
  }
  if (!desil && /desil\s*6\s*[-–\/]?\s*10/i.test(text)) {
    desil = "DESIL 6-10";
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

// ============ Format desil yang mungkin di MINSOS response ============

// Test 1: "Desil: 3" (format colon)
assert(parseMinsosText("Desil: 3, BPNT, PBI").desil === "DESIL 3",
  `Test 1 "Desil: 3" (got "${parseMinsosText("Desil: 3, BPNT, PBI").desil}")`);

// Test 2: "Desil 3" (tanpa colon)
assert(parseMinsosText("Desil 3, BPNT").desil === "DESIL 3",
  `Test 2 "Desil 3"`);

// Test 3: "desil Anda adalah 3" (ada text di antara)
assert(parseMinsosText("Saat ini desil Anda adalah 3 dan menerima BPNT").desil === "DESIL 3",
  `Test 3 "desil Anda adalah 3"`);

// Test 4: "status desil saat ini 3"
assert(parseMinsosText("Status desil saat ini 3").desil === "DESIL 3",
  `Test 4 "status desil saat ini 3"`);

// Test 5: "terdaftar di desil 3"
assert(parseMinsosText("Anda terdaftar di desil 3").desil === "DESIL 3",
  `Test 5 "terdaftar di desil 3"`);

// Test 6: "desil ke-3" (ada "ke-" di antara)
assert(parseMinsosText("Peserta desil ke-3").desil === "DESIL 3",
  `Test 6 "desil ke-3"`);

// Test 7: "Desil: 1"
assert(parseMinsosText("Desil: 1, PKH").desil === "DESIL 1",
  `Test 7 "Desil: 1"`);

// Test 8: Desil 5 (maximum for single desil)
assert(parseMinsosText("Desil: 5").desil === "DESIL 5",
  `Test 8 "Desil: 5"`);

// Test 9: Desil 6 (>= 6 → DESIL 6-10)
assert(parseMinsosText("Desil: 6").desil === "DESIL 6-10",
  `Test 9 "Desil: 6"`);

// Test 10: Desil 7
assert(parseMinsosText("Desil: 7").desil === "DESIL 6-10",
  `Test 10 "Desil: 7"`);

// Test 11: Desil 10
assert(parseMinsosText("Desil: 10").desil === "DESIL 6-10",
  `Test 11 "Desil: 10"`);

// Test 12: "desil 6-10" eksplisit
assert(parseMinsosText("Peserta desil 6-10").desil === "DESIL 6-10",
  `Test 12 "desil 6-10" eksplisit`);

// Test 13: "desil 6 s/d 10"
assert(parseMinsosText("desil 6 s/d 10").desil === "DESIL 6-10",
  `Test 13 "desil 6 s/d 10"`);

// Test 14: Tidak ada desil di text
assert(parseMinsosText("Tidak ada info desil. BPNT saja.").desil === "",
  `Test 14 no desil → ""`);

// Test 15: Case insensitive "DESIL: 2"
assert(parseMinsosText("DESIL: 2, pkh").desil === "DESIL 2",
  `Test 15 case insensitive "DESIL: 2"`);

// ============ Bantuan & BPJS tests ============

// Test 16: BPNT + Sembako
const r16 = parseMinsosText("Menerima BPNT (Sembako), Desil 3, BPJS PBI");
assert(r16.desil === "DESIL 3" && r16.bantuan.includes("BPNT") && r16.bpjs === "PBI",
  `Test 16 BPNT+Sembako+PBI`);

// Test 17: PKH
const r17 = parseMinsosText("PKH (Program Keluarga Harapan), Desil 1");
assert(r17.bantuan.includes("PKH") && r17.desil === "DESIL 1",
  `Test 17 PKH`);

// Test 18: Multiple bantuan (BPNT + PKH)
const r18 = parseMinsosText("Menerima BPNT dan PKH. Desil 2.");
assert(r18.bantuan.length === 2 && r18.bantuan.includes("BPNT") && r18.bantuan.includes("PKH"),
  `Test 18 BPNT + PKH multiple`);

// Test 19: BLT
const r19 = parseMinsosText("BLT BBM. Desil 4.");
assert(r19.bantuan.includes("BLT"),
  `Test 19 BLT`);

// Test 20: BPJS Mandiri
assert(parseMinsosText("BPJS Mandiri").bpjs === "MANDIRI",
  `Test 20 BPJS Mandiri`);

// Test 21: BPJS Ketenagakerjaan
assert(parseMinsosText("BPJS Ketenagakerjaan aktif").bpjs === "KETENAGAKERJAAN",
  `Test 21 BPJS Ketenagakerjaan`);

// Test 22: No bantuan
const r22 = parseMinsosText("NIK tidak terdaftar bantuan. Desil 5.");
assert(r22.bantuan.length === 1 && r22.bantuan[0] === "TIDAK",
  `Test 22 no bantuan → ["TIDAK"]`);

// Test 23: Empty text
const r23 = parseMinsosText("");
assert(r23.desil === "" && r23.bantuan.length === 1 && r23.bantuan[0] === "TIDAK" && r23.bpjs === "TIDAK",
  `Test 23 empty text`);

// ============ Realistic MINSOS response samples ============

// Test 24: Sample response format 1
const sample1 = `Berdasarkan data Kemensos, NIK 3201234567890001:
- Desil: 3
- Bantuan: BPNT (Sembako), PKH
- BPJS: PBI`;
const r24 = parseMinsosText(sample1);
assert(r24.desil === "DESIL 3" && r24.bantuan.includes("BPNT") && r24.bantuan.includes("PKH") && r24.bpjs === "PBI",
  `Test 24 realistic sample 1`);

// Test 25: Sample response format 2 (natural language)
const sample2 = `Berdasarkan data kami, Anda saat ini terdaftar pada desil 3 dan menerima bantuan BPNT (sembako). Anda juga terdaftar sebagai peserta BPJS PBI.`;
const r25 = parseMinsosText(sample2);
assert(r25.desil === "DESIL 3" && r25.bantuan.includes("BPNT") && r25.bpjs === "PBI",
  `Test 25 natural language sample 2`);

// Test 26: Sample response format 3 (Tidak ada bantuan)
const sample3 = `Berdasarkan data kami, NIK 3201234567890001 saat ini terdaftar pada desil 7 namun tidak menerima bantuan sosial apapun. Tidak terdaftar BPJS.`;
const r26 = parseMinsosText(sample3);
assert(r26.desil === "DESIL 6-10" && r26.bantuan[0] === "TIDAK" && r26.bpjs === "TIDAK",
  `Test 26 no bantuan, desil 7`);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
