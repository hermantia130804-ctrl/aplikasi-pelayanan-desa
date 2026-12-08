/**
 * Test end-to-end KK Warga & Surat Pengantar untuk KETUA_RW & KEPALA_DUSUN.
 * Jalankan: node scripts/test-kk-surat.cjs
 */

const ALL_USERS = [
  { userId: "rt-001-001", role: "RT", noRt: "001", noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rt-002-001", role: "RT", noRt: "002", noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rt-001-002", role: "RT", noRt: "001", noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "rw-001", role: "KETUA_RW", noRt: null, noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rw-002", role: "KETUA_RW", noRt: null, noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "kd-cibodas", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CIBODAS" },
  { userId: "kd-cemplang", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CEMPLANG" },
];

const ALL_WARGA = [
  { dataWargaId: "w1", noRt: "001", noRw: "001", nik: "111", noKk: "kk1", userId: "rt-001-001", namaLengkap: "Andi", alamat: "X", statusKeluarga: "KEPALA KELUARGA", jenisKelamin: "LAKI-LAKI" },
  { dataWargaId: "w2", noRt: "002", noRw: "001", nik: "112", noKk: "kk2", userId: "rt-002-001", namaLengkap: "Budi", alamat: "Y", statusKeluarga: "KEPALA KELUARGA", jenisKelamin: "LAKI-LAKI" },
  { dataWargaId: "w3", noRt: "001", noRw: "002", nik: "113", noKk: "kk3", userId: "rt-001-002", namaLengkap: "Citra", alamat: "Z", statusKeluarga: "KEPALA KELUARGA", jenisKelamin: "PEREMPUAN" },
];

const ALL_SURAT = [
  { id: 1, nomorSurat: "001", namaPemohon: "ANDI", nik: "111", tujuan: "SKTM" },
  { id: 2, nomorSurat: "002", namaPemohon: "BUDI", nik: "112", tujuan: "SKU" },
  { id: 3, nomorSurat: "003", namaPemohon: "CITRA", nik: "113", tujuan: "SKD" },
];

const mockPrisma = {
  user: {
    findUnique: async ({ where }) => {
      const u = ALL_USERS.find(x => x.userId === where.userId);
      return u ? { userId: u.userId, noRt: u.noRt, noRw: u.noRw, namaDusun: u.namaDusun } : null;
    },
    findMany: async ({ where }) => {
      let r = ALL_USERS;
      if (where.role) r = r.filter(u => u.role === where.role);
      if (where.namaDusun) r = r.filter(u => u.namaDusun === where.namaDusun);
      return r.map(u => ({ noRt: u.noRt, noRw: u.noRw }));
    },
  },
  dataWarga: {
    findMany: async ({ where }) => {
      let r = ALL_WARGA;
      if (where.noRt) r = r.filter(w => w.noRt === where.noRt);
      if (where.noRw) r = r.filter(w => w.noRw === where.noRw);
      if (where.OR && Array.isArray(where.OR)) {
        r = r.filter(w => where.OR.some(c => w.noRt === c.noRt && w.noRw === c.noRw));
      }
      if (where.nik && where.nik.in && Array.isArray(where.nik.in)) {
        r = r.filter(w => where.nik.in.includes(w.nik));
      }
      if (where.userId && where.userId === "__NONE__") return [];
      return r;
    },
  },
  pendudukSementara: { findMany: async () => [] },
  suratPengantar: {
    findMany: async ({ where }) => {
      let r = ALL_SURAT;
      if (where.nik && where.nik.in) r = r.filter(s => where.nik.in.includes(s.nik));
      return r;
    },
  },
};

let currentUser = null;

async function buildWilayahWhereLogic(filterRt, filterRw) {
  const role = currentUser?.role;
  const isStaff = role === "ADMIN" || role === "PETUGAS";
  const isKetuaRW = role === "KETUA_RW";
  const isKepalaDusun = role === "KEPALA_DUSUN";
  const me = currentUser ? await mockPrisma.user.findUnique({ where: { userId: currentUser.userId } }) : null;
  const userId = currentUser?.userId;
  let where;
  if (isStaff) {
    where = {};
    if (filterRt && filterRt !== "SEMUA") where.noRt = String(filterRt);
    if (filterRw && filterRw !== "SEMUA") where.noRw = String(filterRw);
  } else if (isKepalaDusun && me?.namaDusun) {
    const rtUsers = await mockPrisma.user.findMany({ where: { role: "RT", namaDusun: me.namaDusun } });
    const pairs = rtUsers.filter(u => u.noRt && u.noRw).map(u => ({ noRt: u.noRt, noRw: u.noRw }));
    if (filterRt && filterRt !== "SEMUA") {
      const matchingPairs = pairs.filter(p => p.noRt === String(filterRt));
      if (filterRw && filterRw !== "SEMUA") where = { noRt: String(filterRt), noRw: String(filterRw) };
      else if (matchingPairs.length > 0) where = { OR: matchingPairs };
      else where = { userId: "__NONE__" };
    } else if (filterRw && filterRw !== "SEMUA") {
      where = { noRw: String(filterRw) };
    } else if (pairs.length > 0) where = { OR: pairs };
    else where = { userId };
  } else if (isKetuaRW && me?.noRw) {
    where = { noRw: me.noRw };
    if (filterRt && filterRt !== "SEMUA") where.noRt = String(filterRt);
  } else if (me?.noRt && me?.noRw) {
    where = { noRt: me.noRt, noRw: me.noRw };
  } else {
    where = { userId };
  }
  return { where, isStaff };
}

async function buildWilayahNikLookupLogic(filterRt, filterRw) {
  const w = await buildWilayahWhereLogic(filterRt, filterRw);
  const { where: wWilayah, isStaff } = w;
  const [wargaNIK, semNIK] = await Promise.all([
    mockPrisma.dataWarga.findMany({ where: wWilayah }),
    mockPrisma.pendudukSementara.findMany({ where: wWilayah }),
  ]);
  const nikSet = new Set();
  for (const x of [...wargaNIK, ...semNIK]) if (x.nik) nikSet.add(x.nik);
  let where;
  if (isStaff && nikSet.size === 0) where = {};
  else if (nikSet.size > 0) where = { nik: { in: Array.from(nikSet) } };
  else where = { nik: "__NONE__" };
  return { where };
}

async function suratListLogic(filterRt, filterRw) {
  const { where } = await buildWilayahNikLookupLogic(filterRt, filterRw);
  return await mockPrisma.suratPengantar.findMany({ where });
}

async function kkSearchLogic(filterRt, filterRw) {
  const wil = await buildWilayahWhereLogic(filterRt, filterRw);
  const allWarga = await mockPrisma.dataWarga.findMany({ where: wil.where });
  const kkMap = new Map();
  for (const w of allWarga) {
    if (!w.noKk) continue;
    if (!kkMap.has(w.noKk)) {
      const isKK = (w.statusKeluarga || "").toUpperCase() === "KEPALA KELUARGA";
      kkMap.set(w.noKk, { noKk: w.noKk, namaKK: isKK ? w.namaLengkap : "" });
    }
  }
  return Array.from(kkMap.values());
}

const scenarios = [
  { label: "RT.001/RW.001 — surat: nik 111", userIdx: 0, type: "surat", check: (r) => r.length === 1 && r[0].nik === "111" },
  { label: "RT.001/RW.001 — kk: kk1", userIdx: 0, type: "kk", check: (r) => r.length === 1 && r[0].noKk === "kk1" },
  { label: "KETUA_RW RW.001 — surat: nik 111, 112", userIdx: 3, type: "surat", check: (r) => r.length === 2 && r.map(x => x.nik).sort().join(",") === "111,112" },
  { label: "KETUA_RW RW.001 — kk: kk1, kk2", userIdx: 3, type: "kk", check: (r) => r.length === 2 && r.map(x => x.noKk).sort().join(",") === "kk1,kk2" },
  { label: "KEPALA_DUSUN CIBODAS — surat: nik 111, 112", userIdx: 5, type: "surat", check: (r) => r.length === 2 && r.map(x => x.nik).sort().join(",") === "111,112" },
  { label: "KEPALA_DUSUN CIBODAS — kk: kk1, kk2", userIdx: 5, type: "kk", check: (r) => r.length === 2 && r.map(x => x.noKk).sort().join(",") === "kk1,kk2" },
  { label: "KEPALA_DUSUN CEMPLANG — surat: nik 113", userIdx: 6, type: "surat", check: (r) => r.length === 1 && r[0].nik === "113" },
  { label: "KEPALA_DUSUN CEMPLANG — kk: kk3", userIdx: 6, type: "kk", check: (r) => r.length === 1 && r[0].noKk === "kk3" },
];

async function run() {
  let pass = 0, fail = 0;
  for (const s of scenarios) {
    currentUser = ALL_USERS[s.userIdx];
    try {
      const r = s.type === "surat" ? await suratListLogic() : await kkSearchLogic();
      const ok = s.check(r);
      if (ok) {
        pass++;
        console.log(`PASS: ${s.label}`);
        console.log(`       result = ${JSON.stringify(r.map(x => s.type === "surat" ? x.nik : x.noKk))}`);
      } else {
        fail++;
        console.log(`FAIL: ${s.label}`);
        console.log(`       result = ${JSON.stringify(r)}`);
      }
    } catch (e) {
      fail++;
      console.log(`ERROR: ${s.label} -> ${e?.message || e}`);
      console.log(e?.stack);
    }
  }
  console.log(`\n${pass} pass, ${fail} fail`);
  process.exit(fail > 0 ? 1 : 0);
}

run();
