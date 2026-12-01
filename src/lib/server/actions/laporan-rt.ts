"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "next/dist/server/api-utils";
import status from "http-status";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "../services/session";
import { hitungUmur, isWajibKTP } from "../utils/kependudukan";

const BULAN_NAMES = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
];

const getSession = async () => {
  const s = await findCurrentSessionService();
  if (!s?.user) throw new ApiError(status.UNAUTHORIZED, "Anda belum masuk.");
  return s;
};

export async function laporanRTAction(operation: string, payload?: unknown) {
  try {
    const session = await getSession();
    const isStaff = session.user.role === "ADMIN" || session.user.role === "PETUGAS";
    const me = await prisma.user.findUnique({ where: { userId: session.user.userId }, select: { noRt: true, noRw: true } });
    const rtLabel = `RT ${me?.noRt || "001"} RW ${me?.noRw || "002"}`;
    // FIX multi-RT Skema B (noRt bisa berulang per RW): turunkan rtId dari GABUNGAN
    // noRt + noRw supaya unik per kombinasi RT/RW.
    const parseNum = (v: string | null | undefined): number => {
      const n = parseInt(String(v ?? "").replace(/\D/g, ""), 10);
      return isNaN(n) ? 0 : n;
    };
    const rtNum = parseNum(me?.noRt);
    const rwNum = parseNum(me?.noRw);
    const rtId = (rtNum * 100 + rwNum) || 1;

    // Filter wilayah global (dari dropdown di page shell). Hanya staff yang boleh memilih.
    const p = (payload ?? {}) as { filterRt?: string; filterRw?: string; [k: string]: unknown };
    const filterRt = typeof p.filterRt === "string" ? p.filterRt : undefined;
    const filterRw = typeof p.filterRw === "string" ? p.filterRw : undefined;
    // Bangun whereWilayah untuk DataWarga & PendudukSementara di generateReportData
    const whereWilayah: Record<string, unknown> = isStaff
      ? {}
      : (me?.noRt && me?.noRw ? { noRt: me.noRt, noRw: me.noRw } : { userId: session.user.userId });
    if (isStaff) {
      if (filterRt && filterRt !== "SEMUA") whereWilayah.noRt = String(filterRt);
      if (filterRw && filterRw !== "SEMUA") whereWilayah.noRw = String(filterRw);
    }

    // ===== GENERATE (port: GET /api/laporan) =====
    if (operation === "generate") {
      const { bulan: bIn, tahun: tIn } = (payload ?? {}) as { bulan?: number; tahun?: number };
      const now = new Date();
      const bulan = bIn ?? now.getMonth() + 1;
      const tahun = tIn ?? now.getFullYear();
      const data = await generateReportData(bulan, tahun, whereWilayah, rtLabel);
      return { status: 200, data };
    }

    // ===== LIST SAVED (port: GET /api/laporan/save) =====
    if (operation === "listSaved") {
      const saved = await prisma.laporanBulanan.findMany({
        where: { rtId },
        orderBy: [{ tahun: "desc" }, { bulan: "desc" }],
      });
      const result = saved.map(s => ({
        id: s.id,
        bulan: s.bulan,
        tahun: s.tahun,
        keterangan: s.keterangan || "",
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      }));
      return { status: 200, data: result };
    }

    // ===== SAVE (port: POST /api/laporan/save) =====
    if (operation === "save") {
      if (!isStaff && session.user.role !== "RT") throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      const { bulan: bIn, tahun: tIn, keterangan } = (payload ?? {}) as { bulan?: number; tahun?: number; keterangan?: string };
      const now = new Date();
      const bulan = bIn ?? now.getMonth() + 1;
      const tahun = tIn ?? now.getFullYear();
      const reportData = await generateReportData(bulan, tahun, whereWilayah, rtLabel);

      const saved = await prisma.laporanBulanan.upsert({
        where: { rtId_bulan_tahun: { rtId, bulan, tahun } },
        create: { rtId, bulan, tahun, data: JSON.stringify(reportData), keterangan: keterangan || null },
        update: { data: JSON.stringify(reportData), keterangan: keterangan || null },
      });
      revalidatePath("/data-warga");
      return { status: 200, id: saved.id, message: `Laporan ${bulan}/${tahun} berhasil disimpan` };
    }

    // ===== SIMPAN KETERANGAN (port: PATCH /api/laporan/save) =====
    if (operation === "saveKeterangan") {
      if (!isStaff && session.user.role !== "RT") throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      const { id, bulan: bIn, tahun: tIn, keterangan } = (payload ?? {}) as { id?: number; bulan?: number; tahun?: number; keterangan?: string };

      let record: { id: number } | null = null;
      if (id) {
        record = await prisma.laporanBulanan.findUnique({ where: { id } });
      } else if (bIn && tIn) {
        record = await prisma.laporanBulanan.findUnique({
          where: { rtId_bulan_tahun: { rtId, bulan: bIn, tahun: tIn } },
        });
      }

      if (!record) {
        const bulan = bIn ?? new Date().getMonth() + 1;
        const tahun = tIn ?? new Date().getFullYear();
        const reportData = await generateReportData(bulan, tahun, whereWilayah, rtLabel);
        record = await prisma.laporanBulanan.create({
          data: { rtId, bulan, tahun, data: JSON.stringify(reportData), keterangan: keterangan || null },
        });
      } else {
        record = await prisma.laporanBulanan.update({
          where: { id: record.id },
          data: { keterangan: keterangan || null },
        });
      }
      revalidatePath("/data-warga");
      return { status: 200, message: "Keterangan berhasil disimpan" };
    }

    // ===== DELETE SAVED (port: DELETE /api/laporan/save?id=) =====
    if (operation === "deleteSaved") {
      if (!isStaff && session.user.role !== "RT") throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      const { id } = (payload ?? {}) as { id?: number };
      if (!id) throw new ApiError(status.BAD_REQUEST, "ID tidak valid");
      const record = await prisma.laporanBulanan.findUnique({ where: { id } });
      if (!record) throw new ApiError(status.NOT_FOUND, "Laporan tidak ditemukan.");
      await prisma.laporanBulanan.delete({ where: { id } });
      revalidatePath("/data-warga");
      return { status: 200, message: "Laporan berhasil dihapus" };
    }

    // ===== EXPORT EXCEL — match template TEMPLET LAMPIT RT.xlsx persis =====
    if (operation === "export") {
      const { bulan: bIn, tahun: tIn, keterangan: ketIn } = (payload ?? {}) as { bulan?: number; tahun?: number; keterangan?: string };
      const now = new Date();
      const bulan = bIn ?? now.getMonth() + 1;
      const tahun = tIn ?? now.getFullYear();
      const data = await generateReportData(bulan, tahun, whereWilayah, rtLabel);

      // Ambil keterangan dari saved record (kalau ada)
      const saved = await prisma.laporanBulanan.findUnique({
        where: { rtId_bulan_tahun: { rtId, bulan, tahun } },
      }).catch(() => null);
      const keteranganText = ketIn || saved?.keterangan || "";

      const base64 = await buildLaporanExcelBase64(data, keteranganText);
      return { status: 200, data: base64, filename: `Laporan_Bulanan_${BULAN_NAMES[bulan - 1]}_${tahun}.xlsx` };
    }

    return { status: 400, error: "Operasi tidak dikenal" };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.statusCode, error: error.message };
    console.error("ERROR ASLI (laporanRT):", error);
    return { status: 500, error: "Terjadi kesalahan pada server" };
  }
}

// ===== Build Excel laporan bulanan (RT) sebagai base64 string =====
// Layout mengikuti template "TEMPLET LAMPIT RT.xlsx" persis:
//   - Row 1-3: judul + desa + RT/RW/tahun
//   - Row 5-6: header USIA|L|P (kiri & kanan) + PENDUDUK header
//   - Row 7-45: tabel umur kiri (0-11 BLN + 1-38) dan kanan (39-75+ + JUMLAH)
//   - 8 summary sections (PENDUDUK, WAJIB KTP, KK, SEMENTARA, LAHIR, MATI, PINDAH, DATANG)
//     tiap section 6 baris: header(2) + JUMLAH(3) + L/P(1) + data(2)
//     K JUMLAH header merge K{r}:K{r+2}, K formula merge K{r+3}:K{r+4}
//   - Row 47-48: KETERANGAN PERUBAHAN PENDUDUK header (merged A47:G48)
//   - Row 49-51: body keterangan (merged A49:G51)
//   - Row 52: kosong (tanpa border)
//   - Row 53-57: signature kanan
async function buildLaporanExcelBase64(
  data: Awaited<ReturnType<typeof generateReportData>>,
  keteranganText: string,
): Promise<string> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Laporan", { views: [{ showGridLines: false }] });

  const COLOR_BORDER = "FF000000";
  const thinSide = { style: "thin" as const, color: { argb: COLOR_BORDER } };
  const thinBorder = { top: thinSide, left: thinSide, right: thinSide, bottom: thinSide };

  // Column widths sesuai template
  ws.getColumn(1).width = 9.14;   // A: USIA left
  ws.getColumn(2).width = 5;      // B: L left
  ws.getColumn(3).width = 5;      // C: P left
  ws.getColumn(4).width = 1.86;   // D: spacer
  ws.getColumn(5).width = 9.14;   // E: USIA right
  ws.getColumn(6).width = 5;      // F: L right
  ws.getColumn(7).width = 5;      // G: P right
  ws.getColumn(8).width = 2.14;   // H: spacer
  ws.getColumn(9).width = 10.71;  // I: Summary label
  ws.getColumn(10).width = 10.86; // J: Summary P
  ws.getColumn(11).width = 8.57;  // K: JUMLAH

  const setCell = (row: number, col: number, val: string | number, opts?: { bold?: boolean; border?: boolean; align?: "center" | "left" }) => {
    const cell = ws.getCell(row, col);
    cell.value = val;
    cell.alignment = { horizontal: opts?.align ?? "center", vertical: "middle" };
    cell.font = { bold: opts?.bold ?? false, size: 8 };
    if (opts?.border !== false) cell.border = thinBorder;
  };
  const merge = (r1: number, c1: number, r2: number, c2: number) => ws.mergeCells(r1, c1, r2, c2);

  // Row 1-3: Title
  merge(1, 1, 1, 11);
  setCell(1, 1, "LAPORAN  DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK", { bold: true, border: false });
  merge(2, 1, 2, 11);
  setCell(2, 1, "DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR", { border: false });
  merge(3, 1, 3, 11);
  setCell(3, 1, `${data.rtLabel} TAHUN ${data.tahun}`, { border: false });

  // Row 5-6: Headers
  merge(5, 1, 6, 1); setCell(5, 1, "USIA", { bold: true });
  merge(5, 2, 6, 2); setCell(5, 2, "L", { bold: true });
  merge(5, 3, 6, 3); setCell(5, 3, "P", { bold: true });
  merge(5, 5, 6, 5); setCell(5, 5, "USIA", { bold: true });
  merge(5, 6, 6, 6); setCell(5, 6, "L", { bold: true });
  merge(5, 7, 6, 7); setCell(5, 7, "P", { bold: true });
  merge(5, 9, 6, 10); setCell(5, 9, "PENDUDUK", { bold: true });
  // K5:K7 JUMLAH header — di-handle oleh summary loop PENDUDUK di bawah

  // 8 summary sections — start row tiap 6 baris (5, 11, 17, 23, 29, 35, 41, 47)
  const summaries = [
    { name: "PENDUDUK", key: "penduduk" as const, startRow: 5 },
    { name: "WAJIB KTP 17+", key: "wajibKTP" as const, startRow: 11 },
    { name: "KARTU KELUARGA", key: "kartuKeluarga" as const, startRow: 17 },
    { name: "PENDUDUK SEMENTARA", key: "pendudukSementara" as const, startRow: 23 },
    { name: "LAHIR", key: "lahir" as const, startRow: 29 },
    { name: "MATI", key: "mati" as const, startRow: 35 },
    { name: "PINDAH", key: "pindah" as const, startRow: 41 },
    { name: "DATANG", key: "datang" as const, startRow: 47 },
  ];

  // Left table data (rows 7-45: 0-11 BLN + umur 1-38 = 39 baris)
  for (let i = 0; i < data.leftAges.length; i++) {
    const row = 7 + i;
    const item = data.leftAges[i];
    setCell(row, 1, item.label);
    setCell(row, 2, item.l);
    setCell(row, 3, item.p);
  }

  // Right table data (rows 7-43: umur 39-75+, row 44-45: JUMLAH merged)
  const rightNoJumlah = data.rightAges.filter(r => r.label !== "JUMLAH");
  for (let i = 0; i < rightNoJumlah.length; i++) {
    const row = 7 + i;
    setCell(row, 5, rightNoJumlah[i].label);
    setCell(row, 6, rightNoJumlah[i].l);
    setCell(row, 7, rightNoJumlah[i].p);
  }
  // Row 44-45: JUMLAH (merged tiap kolom E/F/G)
  merge(44, 5, 45, 5); setCell(44, 5, "JUMLAH", { bold: true });
  // F44 = SUM(B7:B45, F7:F43) — total L
  ws.getCell(44, 6).value = { formula: "SUM(B7:B45,F7:F43)" };
  ws.getCell(44, 6).font = { bold: true, size: 8 };
  ws.getCell(44, 6).alignment = { horizontal: "center", vertical: "middle" };
  ws.getCell(44, 6).border = thinBorder;
  merge(44, 6, 45, 6);
  // G44 = SUM(C7:C45, G7:G43) — total P
  ws.getCell(44, 7).value = { formula: "SUM(C7:C45,G7:G43)" };
  ws.getCell(44, 7).font = { bold: true, size: 8 };
  ws.getCell(44, 7).alignment = { horizontal: "center", vertical: "middle" };
  ws.getCell(44, 7).border = thinBorder;
  merge(44, 7, 45, 7);

  // ===== Summary sections =====
  // Pattern tiap section (start row r):
  //   I{r}:J{r+1} merged = section name header (2 rows)
  //   K{r}:K{r+2} merged = "JUMLAH" header (3 rows)
  //   I{r+2}=L, J{r+2}=P (1 row, di tengah)
  //   I{r+3}:I{r+4} merged = data L value (2 rows)
  //   J{r+3}:J{r+4} merged = data P value (2 rows)
  //   K{r+3}:K{r+4} merged = SUM formula (2 rows)
  // Pola: merge dulu, set master cell dengan full thinBorder, ExcelJS auto-handle perimeter.
  for (let s = 0; s < summaries.length; s++) {
    const sec = summaries[s];
    const r = sec.startRow;
    const d = data.summary[sec.key];

    // Header label: merge I{r}:J{r+1} (2 rows)
    try { merge(r, 9, r + 1, 10); } catch {}
    setCell(r, 9, sec.name, { bold: true });
    // K JUMLAH header: merge K{r}:K{r+2} (3 rows)
    try { merge(r, 11, r + 2, 11); } catch {}
    setCell(r, 11, "JUMLAH", { bold: true });
    // L/P sub-header at row r+2
    setCell(r + 2, 9, "L", { bold: true });
    setCell(r + 2, 10, "P", { bold: true });
    // Data: merge I{r+3}:I{r+4}, J{r+3}:J{r+4} (2 rows each)
    try { merge(r + 3, 9, r + 4, 9); } catch {}
    setCell(r + 3, 9, d.l, { bold: true });
    try { merge(r + 3, 10, r + 4, 10); } catch {}
    setCell(r + 3, 10, d.p, { bold: true });
    // K formula: merge K{r+3}:K{r+4} (2 rows) + SUM formula
    try { merge(r + 3, 11, r + 4, 11); } catch {}
    const kCell = ws.getCell(r + 3, 11);
    kCell.value = { formula: `SUM(I${r + 3}:J${r + 4})` };
    kCell.font = { bold: true, size: 8 };
    kCell.alignment = { horizontal: "center", vertical: "middle" };
    kCell.border = thinBorder;
    // K{r+4} tidak di-set eksplisit — ExcelJS auto-handle border bawah dari merged cell
    // (pola sama dengan K5:K7 yang sudah benar di template)
  }

  // ===== KETERANGAN PERUBAHAN PENDUDUK =====
  // Template: A47:G48 (header 2 rows) + A49:G51 (body 3 rows) + row 52 kosong (tanpa border)
  // Pola: merge dulu, set master cell dengan full thinBorder, ExcelJS auto-handle perimeter
  try { merge(47, 1, 48, 7); } catch {}
  const ketHdrCell = ws.getCell(47, 1);
  ketHdrCell.value = "KETERANGAN PERUBAHAN PENDUDUK";
  ketHdrCell.font = { bold: true, size: 8 };
  ketHdrCell.alignment = { horizontal: "center", vertical: "middle" };
  ketHdrCell.border = thinBorder;

  try { merge(49, 1, 51, 7); } catch {}
  const ketBodyCell = ws.getCell(49, 1);
  ketBodyCell.value = keteranganText || "";
  ketBodyCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
  ketBodyCell.font = { size: 8 };
  ketBodyCell.border = thinBorder;

  // Signature (right side, rows 53-57)
  try { merge(53, 7, 53, 11); } catch {}
  setCell(53, 7, `CIBUNGBULANG, ${new Date().getDate()} ${BULAN_NAMES[data.bulan - 1]} ${data.tahun}`, { border: false });
  try { merge(54, 7, 54, 11); } catch {}
  setCell(54, 7, `KETUA ${data.rtLabel}`, { border: false });
  try { merge(57, 7, 57, 11); } catch {}
  setCell(57, 7, `( ................................................ )`, { border: false });

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer).toString("base64");
}

// ===== Shared generator (port: generateReportData asli + fallback getJk dari GET /api/laporan) =====
async function generateReportData(bulan: number, tahun: number, whereUser: Record<string, unknown>, rtLabel: string) {
  const refDate = new Date(tahun, bulan - 1, 15);
  const startDate = new Date(tahun, bulan - 1, 1);
  const endDate = new Date(tahun, bulan, 0, 23, 59, 59);

  const allPenduduk = await prisma.dataWarga.findMany({ where: whereUser });
  const allSementara = await prisma.pendudukSementara.findMany({ where: whereUser });

  // Kejadian tidak punya kolom RT/RW. Jika whereUser berisi noRt/noRw (filter admin), kunci via No. KK
  // milik RT tersebut. Selain itu, fallback ke perilaku asli (userId atau {}).
  const { noRt: fRt, noRw: fRw, ...sisa } = whereUser;
  let kejadianWhere: Record<string, unknown> = { ...sisa };
  if (fRt || fRw) {
    const cond: Record<string, unknown> = {};
    if (fRt) cond.noRt = fRt;
    if (fRw) cond.noRw = fRw;
    const [kkTetap, kkSem] = await Promise.all([
      prisma.dataWarga.findMany({ where: cond, select: { noKk: true }, distinct: ["noKk"] }),
      prisma.pendudukSementara.findMany({ where: cond, select: { noKk: true }, distinct: ["noKk"] }),
    ]);
    const kkSet = new Set<string>();
    for (const k of [...kkTetap, ...kkSem]) if (k.noKk) kkSet.add(k.noKk);
    if (kkSet.size > 0) {
      // admin with filter -> only matching KK; non-staff (RT lock) -> matching KK OR own userId (data ia buat sendiri)
      if (sisa.userId) {
        kejadianWhere = { OR: [{ userId: sisa.userId }, { noKk: { in: Array.from(kkSet) } }] };
      } else {
        kejadianWhere = { noKk: { in: Array.from(kkSet) } };
      }
    }
  }
  kejadianWhere.tanggal = { gte: startDate, lte: endDate };
  const kejadian = await prisma.kejadian.findMany({ where: kejadianWhere });

  let bayiL = 0, bayiP = 0;
  const leftAgeMap: Record<number, { l: number; p: number }> = {};
  for (let i = 1; i <= 38; i++) leftAgeMap[i] = { l: 0, p: 0 };
  const rightAgeMap: Record<string, { l: number; p: number }> = {};
  for (let i = 39; i <= 74; i++) rightAgeMap[String(i)] = { l: 0, p: 0 };
  rightAgeMap['75+'] = { l: 0, p: 0 };

  for (const p of allPenduduk) {
    const { umurTahun, isBayi } = hitungUmur(p.tanggalLahir, refDate);
    const isL = p.jenisKelamin === 'LAKI-LAKI';
    if (isBayi) {
      if (isL) bayiL++; else bayiP++;
    } else if (umurTahun >= 1 && umurTahun <= 38) {
      if (isL) leftAgeMap[umurTahun].l++; else leftAgeMap[umurTahun].p++;
    } else if (umurTahun >= 39 && umurTahun <= 74) {
      if (isL) rightAgeMap[String(umurTahun)].l++; else rightAgeMap[String(umurTahun)].p++;
    } else if (umurTahun >= 75) {
      if (isL) rightAgeMap['75+'].l++; else rightAgeMap['75+'].p++;
    }
  }

  const leftAges: { label: string; l: number; p: number }[] = [];
  leftAges.push({ label: '0-11 BLN', l: bayiL, p: bayiP });
  for (let i = 1; i <= 38; i++) {
    leftAges.push({ label: String(i), l: leftAgeMap[i].l, p: leftAgeMap[i].p });
  }

  let totalLeftL = 0, totalLeftP = 0;
  for (const a of leftAges) { totalLeftL += a.l; totalLeftP += a.p; }

  const rightAges: { label: string; l: number; p: number }[] = [];
  for (let i = 39; i <= 74; i++) {
    rightAges.push({ label: String(i), l: rightAgeMap[String(i)].l, p: rightAgeMap[String(i)].p });
  }
  rightAges.push({ label: '75+', l: rightAgeMap['75+'].l, p: rightAgeMap['75+'].p });
  let totalRightL = 0, totalRightP = 0;
  for (const a of rightAges) { totalRightL += a.l; totalRightP += a.p; }
  rightAges.push({ label: 'JUMLAH', l: totalRightL, p: totalRightP });

  const pendudukL = allPenduduk.filter(p => p.jenisKelamin === 'LAKI-LAKI').length;
  const pendudukP = allPenduduk.filter(p => p.jenisKelamin === 'PEREMPUAN').length;

  const wajibKTPAll = allPenduduk.filter(p => isWajibKTP(p.tanggalLahir, refDate, p.punyaKtp));
  const wajibKTPL = wajibKTPAll.filter(p => p.jenisKelamin === 'LAKI-LAKI').length;
  const wajibKTPP = wajibKTPAll.filter(p => p.jenisKelamin === 'PEREMPUAN').length;

  const kkL = allPenduduk.filter(p => p.statusKeluarga === 'KEPALA KELUARGA' && p.jenisKelamin === 'LAKI-LAKI').length;
  const kkP = allPenduduk.filter(p => p.statusKeluarga === 'KEPALA KELUARGA' && p.jenisKelamin === 'PEREMPUAN').length;

  const activeSementara = allSementara.filter(p => {
    if (!p.tanggalKeluar) return p.tanggalMasuk <= endDate;
    return p.tanggalMasuk <= endDate && p.tanggalKeluar >= startDate;
  });
  const sementaraL = activeSementara.filter(p => p.jenisKelamin === 'LAKI-LAKI').length;
  const sementaraP = activeSementara.filter(p => p.jenisKelamin === 'PEREMPUAN').length;

  // Fallback jenis kelamin kejadian via NIK (dari GET /api/laporan asli)
  const emptyGenderKejadian = kejadian.filter(k => !k.jenisKelamin && k.nik);
  const nikList = [...new Set(emptyGenderKejadian.map(k => k.nik!))];
  const genderLookup: Record<string, string> = {};
  if (nikList.length > 0) {
    const pendudukList = await prisma.dataWarga.findMany({
      where: { nik: { in: nikList } },
      select: { nik: true, jenisKelamin: true },
    });
    for (const p of pendudukList) genderLookup[p.nik] = p.jenisKelamin;
  }
  const getJk = (k: { jenisKelamin: string; nik: string | null }): string => {
    if (k.jenisKelamin === 'LAKI-LAKI' || k.jenisKelamin === 'PEREMPUAN') return k.jenisKelamin;
    if (k.nik && genderLookup[k.nik]) return genderLookup[k.nik];
    return '';
  };

  const kejadianSummary: Record<string, { l: number; p: number }> = {};
  for (const type of ['LAHIR', 'MATI', 'PINDAH', 'DATANG']) {
    const filtered = kejadian.filter(k => k.jenisKejadian === type);
    kejadianSummary[type] = {
      l: filtered.filter(k => getJk(k) === 'LAKI-LAKI').length,
      p: filtered.filter(k => getJk(k) === 'PEREMPUAN').length,
    };
  }

  return {
    bulan,
    tahun,
    rtLabel,
    leftAges,
    rightAges,
    totalLeftL,
    totalLeftP,
    summary: {
      penduduk: { l: pendudukL, p: pendudukP },
      wajibKTP: { l: wajibKTPL, p: wajibKTPP },
      kartuKeluarga: { l: kkL, p: kkP },
      pendudukSementara: { l: sementaraL, p: sementaraP },
      lahir: kejadianSummary['LAHIR'],
      mati: kejadianSummary['MATI'],
      pindah: kejadianSummary['PINDAH'],
      datang: kejadianSummary['DATANG'],
    },
  };
}
