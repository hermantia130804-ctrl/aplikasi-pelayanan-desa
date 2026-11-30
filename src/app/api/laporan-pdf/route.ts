import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "@/lib/server/services/session";
import { hitungUmur, isWajibKTP } from "@/lib/server/utils/kependudukan";
import LaporanLampitPDF from "@/components/laporan-lampit-pdf-document";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await findCurrentSessionService();
  if (!session?.user?.userId) return new NextResponse("Akses ditolak.", { status: 401 });
  const me: any = await prisma.user.findUnique({ where: { userId: session.user.userId } });
  if (!me) return new NextResponse("User tidak ditemukan.", { status: 404 });
  const noRt = String(me.noRt ?? ""); const noRw = String(me.noRw ?? "");
  const now = new Date(); const bulan = now.getMonth() + 1; const tahun = now.getFullYear();
  const refDate = new Date(tahun, bulan - 1, 15); const startDate = new Date(tahun, bulan - 1, 1); const endDate = new Date(tahun, bulan, 0, 23, 59, 59);
  const whereUser: any = { noRt, noRw };
  const allPenduduk: any[] = await prisma.dataWarga.findMany({ where: whereUser });
  const allSementara: any[] = await prisma.pendudukSementara.findMany({ where: whereUser });
  const cond: any = {}; if (noRt) cond.noRt = noRt; if (noRw) cond.noRw = noRw;
  const [kkTetap, kkSem] = await Promise.all([prisma.dataWarga.findMany({ where: cond, select: { noKk: true }, distinct: ["noKk"] }), prisma.pendudukSementara.findMany({ where: cond, select: { noKk: true }, distinct: ["noKk"] })]);
  const kkSet = new Set<string>(); for (const k of [...kkTetap, ...kkSem]) if (k.noKk) kkSet.add(k.noKk);
  let kejadianWhere: any = {}; if (kkSet.size > 0) kejadianWhere = { noKk: { in: Array.from(kkSet) } }; kejadianWhere.tanggal = { gte: startDate, lte: endDate };
  const kejadian: any[] = await prisma.kejadian.findMany({ where: kejadianWhere });
  let bayiL = 0, bayiP = 0; const leftAgeMap: any = {}; for (let i = 1; i <= 38; i++) leftAgeMap[i] = { l: 0, p: 0 };
  const rightAgeMap: any = {}; for (let i = 39; i <= 74; i++) rightAgeMap[String(i)] = { l: 0, p: 0 }; rightAgeMap["75+"] = { l: 0, p: 0 };
  for (const p of allPenduduk) { const { umurTahun, isBayi } = hitungUmur(p.tanggalLahir, refDate); const isL = p.jenisKelamin === "LAKI-LAKI";
    if (isBayi) { if (isL) bayiL++; else bayiP++; } else if (umurTahun >= 1 && umurTahun <= 38) { if (isL) leftAgeMap[umurTahun].l++; else leftAgeMap[umurTahun].p++; } else if (umurTahun >= 39 && umurTahun <= 74) { if (isL) rightAgeMap[String(umurTahun)].l++; else rightAgeMap[String(umurTahun)].p++; } else if (umurTahun >= 75) { if (isL) rightAgeMap["75+"].l++; else rightAgeMap["75+"].p++; } }
  const leftAges = [{ label: "0-11 BLN", l: bayiL, p: bayiP }, ...Array.from({ length: 38 }, (_, i) => ({ label: String(i + 1), l: leftAgeMap[i + 1].l, p: leftAgeMap[i + 1].p }))];
  const rightAges = [...Array.from({ length: 36 }, (_, i) => ({ label: String(i + 39), l: rightAgeMap[String(i + 39)].l, p: rightAgeMap[String(i + 39)].p })), { label: "75+", l: rightAgeMap["75+"].l, p: rightAgeMap["75+"].p }];
  const totalLeftL = leftAges.reduce((s, a) => s + a.l, 0); const totalLeftP = leftAges.reduce((s, a) => s + a.p, 0);
  const totalRightL = rightAges.reduce((s, a) => s + a.l, 0); const totalRightP = rightAges.reduce((s, a) => s + a.p, 0);
  const pendudukL = allPenduduk.filter((p) => p.jenisKelamin === "LAKI-LAKI").length; const pendudukP = allPenduduk.filter((p) => p.jenisKelamin === "PEREMPUAN").length;
  const wajibAll = allPenduduk.filter((p) => isWajibKTP(p.tanggalLahir, refDate, p.punyaKtp)); const wajibL = wajibAll.filter((p) => p.jenisKelamin === "LAKI-LAKI").length; const wajibP = wajibAll.filter((p) => p.jenisKelamin === "PEREMPUAN").length;
  const kkL = allPenduduk.filter((p) => p.statusKeluarga === "KEPALA KELUARGA" && p.jenisKelamin === "LAKI-LAKI").length; const kkP = allPenduduk.filter((p) => p.statusKeluarga === "KEPALA KELUARGA" && p.jenisKelamin === "PEREMPUAN").length;
  const activeSem = allSementara.filter((p) => { if (!p.tanggalKeluar) return p.tanggalMasuk <= endDate; return p.tanggalMasuk <= endDate && p.tanggalKeluar >= startDate; });
  const semL = activeSem.filter((p) => p.jenisKelamin === "LAKI-LAKI").length; const semP = activeSem.filter((p) => p.jenisKelamin === "PEREMPUAN").length;
  const kj = (type: string) => { const f = kejadian.filter((k) => k.jenisKejadian === type); return { l: f.filter((k) => k.jenisKelamin === "LAKI-LAKI").length, p: f.filter((k) => k.jenisKelamin === "PEREMPUAN").length }; };
  const lahir = kj("LAHIR"), mati = kj("MATI"), pindah = kj("PINDAH"), datang = kj("DATANG");
  const sections = [{ label: "PENDUDUK", l: pendudukL, p: pendudukP }, { label: "WAJIB KTP 17+", l: wajibL, p: wajibP }, { label: "KARTU KELUARGA", l: kkL, p: kkP }, { label: "PENDUDUK SEMENTARA", l: semL, p: semP }, { label: "LAHIR", l: lahir.l, p: lahir.p }, { label: "MATI", l: mati.l, p: mati.p }, { label: "PINDAH", l: pindah.l, p: pindah.p }, { label: "DATANG", l: datang.l, p: datang.p }];
  const pdfBuffer = await renderToBuffer(React.createElement(LaporanLampitPDF, { noRt, noRw, tahun, leftAges, rightAges, totalLeftL, totalLeftP, totalRightL, totalRightP, sections }));
  return new NextResponse(pdfBuffer, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="laporan-lampit-${tahun}.pdf"` } });
}
