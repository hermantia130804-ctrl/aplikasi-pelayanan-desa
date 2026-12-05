import { del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";

const hapusBlobs = async (urls: (string | null | undefined)[]) => {
  const list = urls.filter((u): u is string => Boolean(u) && u.startsWith("http"));
  if (!list.length) return;
  try {
    await del(list, {
      token: process.env.BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN,
    });
    console.log(`[DELETE] ${list.length} file blob dihapus`);
  } catch (e) {
    console.error("[DELETE] Gagal hapus file blob (baris tetap dihapus):", e);
  }
};

/**
 * Menghapus permohonan BESERTA file dokumennya di Vercel Blob.
 * Dipanggil oleh action delete (khusus admin).
 */
export const deletePermohonanWithFiles = async (jenis: string, id: string) => {
  switch (jenis) {
    case "KTP": {
      const d = await prisma.permohonanKTP.findUnique({ where: { permohonanKtpId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKK, d.dokumenPengantar]);
      await prisma.permohonanKTP.delete({ where: { permohonanKtpId: id } });
      return;
    }
    case "KK": {
      const d = await prisma.permohonanKK.findUnique({ where: { permohonanKKId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKTP, d.dokumenAkta, d.dokumenPengantar]);
      await prisma.permohonanKK.delete({ where: { permohonanKKId: id } });
      return;
    }
    case "SKL": {
      const d = await prisma.permohonanSKL.findUnique({ where: { permohonanSKLId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKK, d.dokumenPengantar, d.dokumenSuratLahir]);
      await prisma.permohonanSKL.delete({ where: { permohonanSKLId: id } });
      return;
    }
    case "SKTM": {
      const d = await prisma.permohonanSKTM.findUnique({ where: { permohonanSKTMId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKK, d.dokumenKTP, d.dokumenPengantar]);
      await prisma.permohonanSKTM.delete({ where: { permohonanSKTMId: id } });
      return;
    }
    case "SKK": {
      await prisma.permohonanSKK.delete({ where: { permohonanSKKId: id } });
      return;
    }
    case "SKU": {
      const d = await prisma.permohonanSKU.findUnique({ where: { permohonanSKUId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKK, d.dokumenKTP, d.dokumenSP, d.dokumenUsaha]);
      await prisma.permohonanSKU.delete({ where: { permohonanSKUId: id } });
      return;
    }
    case "SKD": {
      const d = await prisma.permohonanSKD.findUnique({ where: { permohonanSKDId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKK, d.dokumenKTP, d.dokumenSP]);
      await prisma.permohonanSKD.delete({ where: { permohonanSKDId: id } });
      return;
    }
    case "PINDAH": {
      const d = await prisma.permohonanPindah.findUnique({ where: { permohonanPindahId: id } });
      if (!d) return;
      await hapusBlobs([d.dokumenKK, d.dokumenKTP, d.dokumenSP]);
      await prisma.permohonanPindah.delete({ where: { permohonanPindahId: id } });
      return;
    }
    default:
      throw new Error(`Jenis permohonan tidak dikenal: ${jenis}`);
  }
};

/**
 * AUTO-DELETE: Hapus permohonan yang sudah ditindak lanjut (DISETUJUI/DITOLAK)
 * dan belum dihapus dalam 5 hari sejak tindak lanjut.
 *
 * Dipanggil saat:
 * - Admin/petugas membuka halaman permohonan (lazy cleanup)
 * - Dashboard dibuka
 *
 * Logic:
 * - Cari semua permohonan dengan status != DIAJUKAN (sudah ditindak lanjut)
 * - Filter: updatedAt < (now - 5 hari)
 * - Hapus record + file dokumen (via deletePermohonanWithFiles)
 *
 * Return: jumlah record yang dihapus (untuk logging)
 */
export const autoDeleteOldPermohonan = async (): Promise<number> => {
  const threshold = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // 5 hari yang lalu
  let totalDeleted = 0;

  try {
    // KTP: status DISETUJUI atau DITOLAK, updatedAt < 5 hari
    const oldKTP = await prisma.permohonanKTP.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanKtpId: true },
    });
    for (const r of oldKTP) {
      try { await deletePermohonanWithFiles("KTP", r.permohonanKtpId); totalDeleted++; } catch {}
    }

    // KK
    const oldKK = await prisma.permohonanKK.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanKKId: true },
    });
    for (const r of oldKK) {
      try { await deletePermohonanWithFiles("KK", r.permohonanKKId); totalDeleted++; } catch {}
    }

    // SKL
    const oldSKL = await prisma.permohonanSKL.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanSKLId: true },
    });
    for (const r of oldSKL) {
      try { await deletePermohonanWithFiles("SKL", r.permohonanSKLId); totalDeleted++; } catch {}
    }

    // SKTM
    const oldSKTM = await prisma.permohonanSKTM.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanSKTMId: true },
    });
    for (const r of oldSKTM) {
      try { await deletePermohonanWithFiles("SKTM", r.permohonanSKTMId); totalDeleted++; } catch {}
    }

    // SKK
    const oldSKK = await prisma.permohonanSKK.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanSKKId: true },
    });
    for (const r of oldSKK) {
      try { await deletePermohonanWithFiles("SKK", r.permohonanSKKId); totalDeleted++; } catch {}
    }

    // SKU
    const oldSKU = await prisma.permohonanSKU.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanSKUId: true },
    });
    for (const r of oldSKU) {
      try { await deletePermohonanWithFiles("SKU", r.permohonanSKUId); totalDeleted++; } catch {}
    }

    // SKD
    const oldSKD = await prisma.permohonanSKD.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanSKDId: true },
    });
    for (const r of oldSKD) {
      try { await deletePermohonanWithFiles("SKD", r.permohonanSKDId); totalDeleted++; } catch {}
    }

    // PINDAH
    const oldPindah = await prisma.permohonanPindah.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { permohonanPindahId: true },
    });
    for (const r of oldPindah) {
      try { await deletePermohonanWithFiles("PINDAH", r.permohonanPindahId); totalDeleted++; } catch {}
    }

    // Perbaikan Desil
    const oldDesil = await prisma.perbaikanDesil.findMany({
      where: { statusPermohonan: { in: ["DISETUJUI", "DITOLAK"] }, updatedAt: { lt: threshold } },
      select: { perbaikanDesilId: true },
    });
    for (const r of oldDesil) {
      try { await prisma.perbaikanDesil.delete({ where: { perbaikanDesilId: r.perbaikanDesilId } }); totalDeleted++; } catch {}
    }

    // Cek Bansos
    const oldBansos = await prisma.cekBansos.findMany({
      where: { statusPermohonan: { in: ["SELESAI"] }, updatedAt: { lt: threshold } },
      select: { cekBansosId: true },
    });
    for (const r of oldBansos) {
      try { await prisma.cekBansos.delete({ where: { cekBansosId: r.cekBansosId } }); totalDeleted++; } catch {}
    }

    if (totalDeleted > 0) {
      console.log(`[AUTO-DELETE] ${totalDeleted} permohonan lama dihapus (lebih dari 5 hari sejak tindak lanjut)`);
    }
  } catch (error) {
    console.error("[AUTO-DELETE] Error:", error);
  }

  return totalDeleted;
};

