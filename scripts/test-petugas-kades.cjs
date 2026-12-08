/**
 * Test PETUGAS dengan jabatan Kepala Desa / Sekertaris Desa.
 * Jalankan: node scripts/test-petugas-kades.cjs
 */

const ALL_USERS = [
  { userId: "kades", role: "PETUGAS", noRt: null, noRw: null, namaDusun: null },
  { userId: "sekdes", role: "PETUGAS", noRt: null, noRw: null, namaDusun: null },
];

const ALL_WARGA = [
  { dataWargaId: "w1", noRt: "001", noRw: "001", nik: "111", noKk: "kk1", userId: "rt-001-001" },
  { dataWargaId: "w2", noRt: "002", noRw: "001", nik: "112", noKk: "kk2", userId: "rt-002-001" },
  { dataWargaId: "w3", noRt: "001", noRw: "002", nik: "113", noKk: "kk3", userId: "rt-001-002" },
];

const mockPrisma = {
  user: {
    findUnique: async ({ where }) => {
      const u = ALL_USERS.find(x => x.userId === where.userId);
      return u ? { userId: u.userId, noRt: u.noRt, noRw: u.noRw, namaDusun: u.namaDusun } : null;
    },
    findMany: async () => [],
  },
  dataWarga: {
    findMany: async ({ where }) => {
      let r = ALL_WARGA;
      if (where.noRt) r = r.filter(w => w.noRt === where.noRt);
      if (where.noRw) r = r.filter(w => w.noRw === where.noRw);
      return r;
    },
  },
};

let currentUser = null;

async function buildWilayahWhereLogic(filterRt, filterRw) {
  const role = currentUser?.role;
  const isStaff = role === "ADMIN" || role === "PETUGAS";
  const me = currentUser ? await mockPrisma.user.findUnique({ where: { userId: currentUser.userId } }) : null;
  let where;
  if (isStaff) {
    where = {};
    if (filterRt && filterRt !== "SEMUA") where.noRt = String(filterRt);
    if (filterRw && filterRw !== "SEMUA") where.noRw = String(filterRw);
  } else if (me?.noRt && me?.noRw) {
    where = { noRt: me.noRt, noRw: me.noRw };
  } else {
    where = { userId: currentUser?.userId };
  }
  return { where, isStaff };
}

async function run() {
  let pass = 0, fail = 0;
  for (const u of ALL_USERS) {
    currentUser = u;
    try {
      const r = await buildWilayahWhereLogic(undefined, undefined);
      const warga = await mockPrisma.dataWarga.findMany({ where: r.where });
      const ok = r.isStaff === true && Object.keys(r.where).length === 0 && warga.length === 3;
      if (ok) {
        pass++;
        console.log(`PASS: PETUGAS (${u.userId}) — isStaff=true, where={}, lihat semua ${warga.length} warga`);
      } else {
        fail++;
        console.log(`FAIL: PETUGAS (${u.userId}) — isStaff=${r.isStaff}, where=${JSON.stringify(r.where)}, warga count=${warga.length}`);
      }
    } catch (e) {
      fail++;
      console.log(`ERROR: ${u.userId} -> ${e?.message || e}`);
    }
  }
  for (const u of ALL_USERS) {
    currentUser = u;
    try {
      const r = await buildWilayahWhereLogic("001", "001");
      const warga = await mockPrisma.dataWarga.findMany({ where: r.where });
      const ok = r.isStaff === true && r.where.noRt === "001" && r.where.noRw === "001" && warga.length === 1 && warga[0].nik === "111";
      if (ok) {
        pass++;
        console.log(`PASS: PETUGAS (${u.userId}) + filter RT.001/RW.001 — 1 warga (nik 111)`);
      } else {
        fail++;
        console.log(`FAIL: PETUGAS (${u.userId}) + filter — where=${JSON.stringify(r.where)}, warga=${JSON.stringify(warga)}`);
      }
    } catch (e) {
      fail++;
      console.log(`ERROR: ${u.userId} filter -> ${e?.message || e}`);
    }
  }
  console.log(`\n${pass} pass, ${fail} fail`);
  process.exit(fail > 0 ? 1 : 0);
}

run();
