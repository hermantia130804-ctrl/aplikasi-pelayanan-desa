/**
 * Test listRT operation untuk KETUA_RW dan KEPALA_DUSUN.
 * Jalankan: node scripts/test-list-rt.cjs
 */

const ALL_USERS = [
  { userId: "rt-001-001", role: "RT", noRt: "001", noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rt-002-001", role: "RT", noRt: "002", noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rt-001-002", role: "RT", noRt: "001", noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "rt-002-002", role: "RT", noRt: "002", noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "rt-001-003", role: "RT", noRt: "001", noRw: "003", namaDusun: "CIBULUH" },
  { userId: "rw-001", role: "KETUA_RW", noRt: null, noRw: "001", namaDusun: "CIBODAS" },
  { userId: "rw-002", role: "KETUA_RW", noRt: null, noRw: "002", namaDusun: "CEMPLANG" },
  { userId: "kd-cibodas", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CIBODAS" },
  { userId: "kd-cemplang", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CEMPLANG" },
  { userId: "kd-cibuluh", role: "KEPALA_DUSUN", noRt: null, noRw: null, namaDusun: "CIBULUH" },
];

const ALL_WARGA = [
  { noRt: "001", noRw: "001" },
  { noRt: "002", noRw: "001" },
  { noRt: "001", noRw: "002" },
  { noRt: "002", noRw: "002" },
  { noRt: "001", noRw: "003" },
];

const mockPrisma = {
  user: {
    findUnique: async ({ where }) => {
      const u = ALL_USERS.find(x => x.userId === where.userId);
      return u ? { userId: u.userId, noRt: u.noRt, noRw: u.noRw, namaDusun: u.namaDusun, role: u.role } : null;
    },
    findMany: async ({ where }) => {
      let r = ALL_USERS;
      if (where.role) r = r.filter(u => u.role === where.role);
      if (where.namaDusun) r = r.filter(u => u.namaDusun === where.namaDusun);
      return r.map(u => ({ noRt: u.noRt, noRw: u.noRw }));
    },
  },
  dataWarga: {
    findMany: async () => {
      const map = new Map();
      for (const w of ALL_WARGA) {
        const k = `${w.noRt}-${w.noRw}`;
        if (!map.has(k)) map.set(k, { noRt: w.noRt, noRw: w.noRw });
      }
      return Array.from(map.values());
    },
  },
  pendudukSementara: { findMany: async () => [] },
};

let currentUser = null;

async function listRTLogic() {
  const role = currentUser.role;
  const isStaff = role === "ADMIN" || role === "PETUGAS";
  const isKetuaRW = role === "KETUA_RW";
  const isKepalaDusun = role === "KEPALA_DUSUN";
  const me = await mockPrisma.user.findUnique({ where: { userId: currentUser.userId } });

  const [warga, sem, akun] = await Promise.all([
    mockPrisma.dataWarga.findMany({ distinct: ["noRt", "noRw"] }),
    mockPrisma.pendudukSementara.findMany({ distinct: ["noRt", "noRw"] }),
    mockPrisma.user.findMany({ where: { role: "RT" } }),
  ]);
  let map = new Map();
  for (const x of [...warga, ...sem, ...akun]) {
    const rt = x.noRt; const rw = x.noRw;
    if (rt && rw) map.set(`${rt}-${rw}`, { noRt: rt, noRw: rw });
  }
  let data = Array.from(map.values()).sort((a, b) => a.noRt.localeCompare(b.noRt) || a.noRw.localeCompare(b.noRw));

  if (isKetuaRW && me?.noRw) {
    data = data.filter(d => d.noRw === me.noRw);
  }
  if (isKepalaDusun && me?.namaDusun) {
    const rtUsers = await mockPrisma.user.findMany({
      where: { role: "RT", namaDusun: me.namaDusun },
    });
    const dusunRWs = new Set(rtUsers.map(u => u.noRw).filter(Boolean));
    const rwMap = new Map();
    for (const rw of dusunRWs) {
      rwMap.set(rw, { noRt: "", noRw: rw });
    }
    data = Array.from(rwMap.values()).sort((a, b) => a.noRw.localeCompare(b.noRw));
  }
  return data;
}

const scenarios = [
  {
    label: "KETUA_RW RW.001 — dropdown berisi RT di RW.001 saja",
    userIdx: 5,
    check: (data) => {
      const allRw001 = data.every(d => d.noRw === "001");
      const hasRt001 = data.some(d => d.noRt === "001" && d.noRw === "001");
      const hasRt002 = data.some(d => d.noRt === "002" && d.noRw === "001");
      return allRw001 && hasRt001 && hasRt002;
    },
  },
  {
    label: "KEPALA_DUSUN CIBODAS — dropdown berisi RW.001 saja (noRt kosong)",
    userIdx: 7,
    check: (data) => {
      const allRwOnly = data.every(d => d.noRt === "");
      const onlyRw001 = data.length === 1 && data[0].noRw === "001";
      return allRwOnly && onlyRw001;
    },
  },
  {
    label: "KEPALA_DUSUN CEMPLANG — dropdown berisi RW.002 saja",
    userIdx: 8,
    check: (data) => {
      const allRwOnly = data.every(d => d.noRt === "");
      const onlyRw002 = data.length === 1 && data[0].noRw === "002";
      return allRwOnly && onlyRw002;
    },
  },
  {
    label: "KEPALA_DUSUN CIBULUH — dropdown berisi RW.003 saja",
    userIdx: 9,
    check: (data) => {
      const allRwOnly = data.every(d => d.noRt === "");
      const onlyRw003 = data.length === 1 && data[0].noRw === "003";
      return allRwOnly && onlyRw003;
    },
  },
];

async function run() {
  let pass = 0, fail = 0;
  for (const s of scenarios) {
    currentUser = ALL_USERS[s.userIdx];
    try {
      const data = await listRTLogic();
      const ok = s.check(data);
      if (ok) {
        pass++;
        console.log(`PASS: ${s.label}`);
        console.log(`       data = ${JSON.stringify(data)}`);
      } else {
        fail++;
        console.log(`FAIL: ${s.label}`);
        console.log(`       got = ${JSON.stringify(data)}`);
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
