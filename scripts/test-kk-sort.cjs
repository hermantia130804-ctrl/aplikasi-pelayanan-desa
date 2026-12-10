/**
 * Test logika urutan anggota KK di group.
 * Verifikasi: KEPALA KELUARGA urutan 1, ISTRI urutan 2, ANAK urutan selanjutnya.
 *
 * Jalankan: node scripts/test-kk-sort.cjs
 */

// Mock Penduduk
function makePenduduk(nik, nama, statusKeluarga, tanggalLahir) {
  return { nik, namaLengkap: nama, statusKeluarga, tanggalLahir };
}

// Salin logika groupByKK + sort dari data-warga-penduduk.tsx
function groupByKK(data) {
  const map = new Map();
  for (const p of data) {
    let group = map.get(p.noKk);
    if (!group) {
      group = { noKk: p.noKk, kepala: null, anggota: [] };
      map.set(p.noKk, group);
    }
    if (p.statusKeluarga === 'KEPALA KELUARGA') {
      group.kepala = p;
    } else {
      group.anggota.push(p);
    }
  }
  const groups = Array.from(map.values());
  // Sort KK by kepala nama A-Z
  groups.sort((a, b) => {
    const nameA = a.kepala?.namaLengkap || '';
    const nameB = b.kepala?.namaLengkap || '';
    return nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
  });
  // Sort anggota by status priority
  const statusPriority = (sk) => {
    const u = String(sk ?? '').toUpperCase();
    if (u === 'ISTRI' || u === 'SUAMI') return 0;
    if (u === 'ANAK') return 1;
    if (u === 'MENANTU') return 2;
    if (u === 'CUCU') return 3;
    if (u === 'MERTUA') return 4;
    if (u === 'ORANG TUA') return 5;
    return 6;
  };
  for (const group of groups) {
    group.anggota.sort((a, b) => {
      const pa = statusPriority(a.statusKeluarga);
      const pb = statusPriority(b.statusKeluarga);
      if (pa !== pb) return pa - pb;
      const da = a.tanggalLahir ? new Date(a.tanggalLahir).getTime() : 0;
      const db = b.tanggalLahir ? new Date(b.tanggalLahir).getTime() : 0;
      if (da !== db) return da - db;
      return (a.namaLengkap || '').localeCompare(b.namaLengkap || '', 'id', { sensitivity: 'base' });
    });
  }
  return groups;
}

let pass = 0, fail = 0;
function assert(cond, label) {
  if (cond) { pass++; console.log(`PASS: ${label}`); }
  else { fail++; console.log(`FAIL: ${label}`); }
}

// === Test 1: KK dengan kepala, istri, anak — urutan harus KK, ISTRI, ANAK tertua, ANAK muda ===
const data1 = [
  makePenduduk("111", "Adik", "ANAK", "2015-05-10"),
  makePenduduk("112", "Kakak", "ANAK", "2010-03-05"),
  makePenduduk("113", "Ibu Siti", "ISTRI", "1985-07-20"),
  makePenduduk("114", "Bapak Andi", "KEPALA KELUARGA", "1980-01-15"),
].map(p => ({ ...p, noKk: "KK001" }));

const groups1 = groupByKK(data1);
const g1 = groups1[0];
assert(g1.kepala?.nik === "114", "Test 1: Kepala keluarga = Bapak Andi (urutan 1)");
assert(g1.anggota.length === 3, "Test 1: Ada 3 anggota non-kepala");
assert(g1.anggota[0].nik === "113" && g1.anggota[0].statusKeluarga === "ISTRI", "Test 1: Anggota urutan 1 = Istri (Ibu Siti)");
assert(g1.anggota[1].nik === "112" && g1.anggota[1].statusKeluarga === "ANAK", "Test 1: Anggota urutan 2 = Anak tertua (Kakak)");
assert(g1.anggota[2].nik === "111" && g1.anggota[2].statusKeluarga === "ANAK", "Test 1: Anggota urutan 3 = Anak muda (Adik)");

// === Test 2: Multiple KK, urut by nama kepala ===
const data2 = [
  makePenduduk("211", "Budi Jr", "ANAK", "2012-01-01"),
  makePenduduk("212", "Ibu Wati", "ISTRI", "1988-02-02"),
  makePenduduk("213", "Bapak Budi", "KEPALA KELUARGA", "1982-03-03"),
  makePenduduk("111", "Adik", "ANAK", "2015-05-10"),
  makePenduduk("113", "Ibu Siti", "ISTRI", "1985-07-20"),
  makePenduduk("114", "Bapak Andi", "KEPALA KELUARGA", "1980-01-15"),
];
data2[0].noKk = "KK002"; data2[1].noKk = "KK002"; data2[2].noKk = "KK002";
data2[3].noKk = "KK001"; data2[4].noKk = "KK001"; data2[5].noKk = "KK001";

const groups2 = groupByKK(data2);
assert(groups2.length === 2, "Test 2: 2 KK group terbentuk");
assert(groups2[0].kepala?.nik === "114", "Test 2: KK pertama = Bapak Andi (A-Z)");
assert(groups2[1].kepala?.nik === "213", "Test 2: KK kedua = Bapak Budi (A-Z)");

// === Test 3: KK dengan SUAMI (bukan ISTRI) + ANAK + MENANTU + CUCU ===
const data3 = [
  makePenduduk("311", "Cucu A", "CUCU", "2020-01-01"),
  makePenduduk("312", "Menantu", "MENANTU", "1990-01-01"),
  makePenduduk("313", "Anak 1", "ANAK", "1995-01-01"),
  makePenduduk("314", "Suami Jon", "SUAMI", "1985-01-01"),
  makePenduduk("315", "Ibu Menjaga", "KEPALA KELUARGA", "1986-01-01"),
].map(p => ({ ...p, noKk: "KK003" }));

const groups3 = groupByKK(data3);
const g3 = groups3[0];
assert(g3.kepala?.nik === "315", "Test 3: Kepala = Ibu Menjaga");
assert(g3.anggota[0].statusKeluarga === "SUAMI", "Test 3: Anggota urutan 1 = Suami");
assert(g3.anggota[1].statusKeluarga === "ANAK", "Test 3: Anggota urutan 2 = Anak");
assert(g3.anggota[2].statusKeluarga === "MENANTU", "Test 3: Anggota urutan 3 = Menantu");
assert(g3.anggota[3].statusKeluarga === "CUCU", "Test 3: Anggota urutan 4 = Cucu");

// === Test 4: Tie-breaker by tanggalLahir — multiple ANAK urut by tanggalLahir ascending ===
const data4 = [
  { ...makePenduduk("411", "Anak 3", "ANAK", "2018-01-01"), noKk: "KK004" },
  { ...makePenduduk("412", "Anak 1", "ANAK", "2008-01-01"), noKk: "KK004" },
  { ...makePenduduk("413", "Anak 2", "ANAK", "2013-01-01"), noKk: "KK004" },
  { ...makePenduduk("414", "Ibu", "ISTRI", "1985-01-01"), noKk: "KK004" },
  { ...makePenduduk("415", "Bapak", "KEPALA KELUARGA", "1980-01-01"), noKk: "KK004" },
];

const groups4 = groupByKK(data4);
const g4 = groups4[0];
assert(g4.anggota[0].statusKeluarga === "ISTRI", "Test 4: Anggota urutan 1 = Istri");
assert(g4.anggota[1].nik === "412", "Test 4: Anak urutan 2 = Anak 1 (tertua, 2008)");
assert(g4.anggota[2].nik === "413", "Test 4: Anak urutan 3 = Anak 2 (2013)");
assert(g4.anggota[3].nik === "411", "Test 4: Anak urutan 4 = Anak 3 (termuda, 2018)");

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
