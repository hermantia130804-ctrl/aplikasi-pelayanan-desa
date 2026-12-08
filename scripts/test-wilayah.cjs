/**
 * Test logika wilayah (buildWilayahWhere) untuk semua role.
 * Jalankan: node scripts/test-wilayah.cjs
 */

const ALL_USERS = [
  { userId: "rt-001-001", role: "RT", noRt: "001", noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rt-002-001", role: "RT", noRt: "002", noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rt-001-002", role: "RT", noRt: "001", noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "rt-002-002", role: "RT", noRt: "002", noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "rw-001", role: "KETUA_RW", noRt: null, noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rw-002", role: "KETUA_RW", noRt: null, noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "kd-cibodas", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CIBODAS" },
  { userId: "kd-cemplang", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CEMPLANG" },
];

const ALL_WARGA = [
  { dataWargaId: "w1", noRt: "001", noRw: "001", nik: "111", noKk: "kk1", userId: "rt-001-001" },
  { dataWargaId: "w2", noRt: "002", noRw: "001", nik: "112", noKk: "kk2", userId: "rt-002-001" },
  { dataWargaId: "w3", noRt: "001", noRw: "002", nik: "113", noKk: "kk3", userId: "rt-001-002" },
  { dataWargaId: "w4", noRt: "002", noRw: "002", nik: "114", noKk: "kk4", userId: "rt-002-002" },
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
        r = r.filter(w => where.OR.some(cond => w.noRt === cond.noRt && w.noRw === cond.noRw));
      }
      if (where.userId && where.userId === "__NONE__") return [];
      if (where.userId) r = r.filter(w => w.userId === where.userId);
      return r;
    },
  },
  pendudukSementara: { findMany: async () => [] },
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
  return { where, isStaff, isKetuaRW, isKepalaDusun, me };
}

const scenarios = [
  { label: "RT.001/RW.001 (CIBODAS) — terkunci RT sendiri", userIdx: 0, wantNiks: ["111"] },
  { label: "KETUA_RW RW.001 — semua RT di RW.001", userIdx: 4, wantNiks: ["111", "112"] },
  { label: "KETUA_RW RW.001 + filter RT.001 — persempit", userIdx: 4, filterRt: "001", wantNiks: ["111"] },
  { label: "KEPALA_DUSUN CIBODAS (no filter) — semua RT di dusunnya", userIdx: 6, wantNiks: ["111", "112"] },
  { label: "KEPALA_DUSUN CIBODAS + filter RT.001 — persempit", userIdx: 6, filterRt: "001", wantNiks: ["111"] },
  { label: "KEPALA_DUSUN CIBODAS + filter RW.001 — semua RT di RW.001", userIdx: 6, filterRw: "001", wantNiks: ["111", "112"] },
  { label: "KEPALA_DUSUN CEMPLANG + filter RW.002 — semua RT di RW.002", userIdx: 7, filterRw: "002", wantNiks: ["113", "114"] },
  { label: "KEPALA_DUSUN CEMPLANG (no filter) — semua RT di dusunnya", userIdx: 7, wantNiks: ["113", "114"] },
];

async function run() {
  let pass = 0, fail = 0;
  for (const s of scenarios) {
    currentUser = ALL_USERS[s.userIdx];
    try {
      const result = await buildWilayahWhereLogic(s.filterRt, s.filterRw);
      const warga = await mockPrisma.dataWarga.findMany({ where: result.where });
      const gotNiks = warga.map(w => w.nik).sort();
      const wantNiks = [...s.wantNiks].sort();
      const ok = JSON.stringify(gotNiks) === JSON.stringify(wantNiks);
      if (ok) {
        pass++;
        console.log(`PASS: ${s.label}`);
        console.log(`       where = ${JSON.stringify(result.where)}`);
        console.log(`       warga nik = ${gotNiks.join(", ")}`);
      } else {
        fail++;
        console.log(`FAIL: ${s.label}`);
        console.log(`       where = ${JSON.stringify(result.where)}`);
        console.log(`       got  = ${gotNiks.join(", ")}`);
        console.log(`       want = ${wantNiks.join(", ")}`);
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
