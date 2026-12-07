"use server";

import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "../services/session";
import { ApiError } from "next/dist/server/api-utils";
import status from "http-status";

export async function progresPengajuanAction(operation: string) {
  try {
    const session = await findCurrentSessionService();
    if (!session?.user) throw new ApiError(status.UNAUTHORIZED, "Anda belum masuk.");
    const isStaff = session.user.role === "ADMIN" || session.user.role === "PETUGAS";
    if (!isStaff) throw new ApiError(status.FORBIDDEN, "Akses ditolak.");

    if (operation === "list") {
      // Ambil semua permohonan dengan status DIAJUKAN (belum ditindak lanjuti)
      const [ktp, kk, skl, sktm, skk, sku, skd, pindah, desil, bansos] = await Promise.all([
        prisma.permohonanKTP.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanKtpId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanKK.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanKKId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanSKL.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanSKLId: true, nomorPermohonan: true, nama: true, nikAyah: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanSKTM.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanSKTMId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanSKK.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanSKKId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanSKU.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanSKUId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanSKD.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanSKDId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.permohonanPindah.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { permohonanPindahId: true, nomorPermohonan: true, nama: true, nik: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.perbaikanDesil.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { perbaikanDesilId: true, nomorPermohonan: true, namaKk: true, nikKk: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
        prisma.cekBansos.findMany({ where: { statusPermohonan: "DIAJUKAN" }, select: { cekBansosId: true, nomorPermohonan: true, namaKepalaKeluarga: true, noKk: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
      ]);

      const all = [
        ...ktp.map(p => ({ jenis: "KTP", id: p.permohonanKtpId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...kk.map(p => ({ jenis: "KK", id: p.permohonanKKId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...skl.map(p => ({ jenis: "SKL", id: p.permohonanSKLId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nikAyah, tanggal: p.createdAt.toISOString() })),
        ...sktm.map(p => ({ jenis: "SKTM", id: p.permohonanSKTMId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...skk.map(p => ({ jenis: "SKK", id: p.permohonanSKKId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...sku.map(p => ({ jenis: "SKU", id: p.permohonanSKUId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...skd.map(p => ({ jenis: "SKD", id: p.permohonanSKDId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...pindah.map(p => ({ jenis: "PINDAH", id: p.permohonanPindahId, nomor: p.nomorPermohonan || "-", nama: p.nama, nik: p.nik, tanggal: p.createdAt.toISOString() })),
        ...desil.map(p => ({ jenis: "Desil", id: p.perbaikanDesilId, nomor: p.nomorPermohonan || "-", nama: p.namaKk, nik: p.nikKk, tanggal: p.createdAt.toISOString() })),
        ...bansos.map(p => ({ jenis: "Bansos", id: p.cekBansosId, nomor: p.nomorPermohonan || "-", nama: p.namaKepalaKeluarga, nik: p.noKk, tanggal: p.createdAt.toISOString() })),
      ].sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());

      return { status: 200, data: all };
    }

    return { status: 400, error: "Operasi tidak dikenal" };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.statusCode, error: error.message };
    console.error("ERROR (progresPengajuan):", error);
    return { status: 500, error: "Terjadi kesalahan pada server" };
  }
}

