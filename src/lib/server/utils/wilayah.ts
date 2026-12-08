"use server";

/**
 * Helper wilayah: bangun filter Prisma `where` untuk model yang punya kolom
 * noRt & noRw (DataWarga, PendudukSementara, PenerimaSembako) supaya
 * konsisten untuk semua role: ADMIN, PETUGAS, RT, KETUA_RW, KEPALA_DUSUN,
 * serta PETUGAS ber-jabatan "Kepala Desa"/"Sekretaris Desa" (yang tetap
 * punya isStaff=true).
 *
 * Aturan:
 *   ADMIN / PETUGAS         -> bebas (boleh filter via filterRt/filterRw)
 *   KETUA_RW (punya noRw)   -> semua RT di RW-nya; filterRt boleh persempit
 *   KEPALA_DUSUN (punya namaDusun) -> semua RT/RW yang RT-nya di dusunnya;
 *                              filterRt / filterRw boleh persempit lebih lanjut
 *   RT (punya noRt & noRw)  -> terkunci ke RT-nya sendiri (abaikan filterRt/filterRw)
 *   lainnya                 -> { userId } (data milik sendiri)
 */

import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "../services/session";

export interface WilayahResult {
  where: Record<string, unknown>;
  isStaff: boolean;
  isKetuaRW: boolean;
  isKepalaDusun: boolean;
  isReadOnly: boolean;
  me: {
    noRt: string | null;
    noRw: string | null;
    namaDusun: string | null;
    userId: string;
  } | null;
}

/**
 * Bangun where-wilayah untuk model ber-kolom noRt/noRw.
 */
export async function buildWilayahWhere(filterRt?: string, filterRw?: string): Promise<WilayahResult> {
  const session = await findCurrentSessionService();
  const role = session?.user?.role;
  const isStaff = role === "ADMIN" || role === "PETUGAS";
  const isKetuaRW = role === "KETUA_RW";
  const isKepalaDusun = role === "KEPALA_DUSUN";
  const isReadOnly = isKetuaRW || isKepalaDusun;

  const me = session?.user?.userId
    ? await prisma.user.findUnique({
        where: { userId: session.user.userId },
        select: { noRt: true, noRw: true, namaDusun: true, userId: true },
      })
    : null;

  const userId = session?.user?.userId as string;

  let where: Record<string, unknown>;
  if (isStaff) {
    where = {};
    if (filterRt && filterRt !== "SEMUA") where.noRt = String(filterRt);
    if (filterRw && filterRw !== "SEMUA") where.noRw = String(filterRw);
  } else if (isKepalaDusun && me?.namaDusun) {
    // Cari semua pasangan RT/RW yang user-nya (RT) punya namaDusun sama.
    const rtUsers = await prisma.user.findMany({
      where: { role: "RT", namaDusun: me.namaDusun },
      select: { noRt: true, noRw: true },
    });
    const pairs = rtUsers
      .filter(u => u.noRt && u.noRw)
      .map(u => ({ noRt: u.noRt as string, noRw: u.noRw as string }));

    if (filterRt && filterRt !== "SEMUA") {
      const matchingPairs = pairs.filter(p => p.noRt === String(filterRt));
      if (filterRw && filterRw !== "SEMUA") {
        where = { noRt: String(filterRt), noRw: String(filterRw) };
      } else if (matchingPairs.length > 0) {
        where = { OR: matchingPairs };
      } else {
        where = { userId: "__NONE__" };
      }
    } else if (filterRw && filterRw !== "SEMUA") {
      where = { noRw: String(filterRw) };
    } else if (pairs.length > 0) {
      where = { OR: pairs };
    } else {
      where = { userId };
    }
  } else if (isKetuaRW && me?.noRw) {
    where = { noRw: me.noRw };
    if (filterRt && filterRt !== "SEMUA") where.noRt = String(filterRt);
  } else if (me?.noRt && me?.noRw) {
    where = { noRt: me.noRt, noRw: me.noRw };
  } else {
    where = { userId };
  }

  return { where, isStaff, isKetuaRW, isKepalaDusun, isReadOnly, me };
}

/**
 * Bangun filter `where` Prisma untuk model TANPA kolom noRt/noRw (mis. SuratPengantar,
 * Kejadian) — di-filter via NIK atau noKk yang lookup ke DataWarga/PendudukSementara
 * sesuai wilayah user.
 */
export async function buildWilayahNikLookup(
  filterRt?: string,
  filterRw?: string,
): Promise<{
  where: Record<string, unknown>;
  nikSet: Set<string>;
  kkSet: Set<string>;
  isStaff: boolean;
  isKetuaRW: boolean;
  isKepalaDusun: boolean;
  isReadOnly: boolean;
  me: { noRt: string | null; noRw: string | null; namaDusun: string | null; userId: string } | null;
}> {
  const w = await buildWilayahWhere(filterRt, filterRw);
  const { where: wWilayah, isStaff } = w;

  const [wargaNIK, semNIK] = await Promise.all([
    prisma.dataWarga.findMany({ where: wWilayah, select: { nik: true, noKk: true } }),
    prisma.pendudukSementara.findMany({ where: wWilayah, select: { nik: true, noKk: true } }),
  ]);
  const nikSet = new Set<string>();
  const kkSet = new Set<string>();
  for (const x of [...wargaNIK, ...semNIK]) {
    if (x.nik) nikSet.add(x.nik);
    if (x.noKk) kkSet.add(x.noKk);
  }

  let where: Record<string, unknown>;
  if (isStaff && nikSet.size === 0) {
    where = {};
  } else if (nikSet.size > 0) {
    where = { nik: { in: Array.from(nikSet) } };
  } else {
    where = { nik: "__NONE__" };
  }

  return { where, nikSet, kkSet, isStaff: w.isStaff, isKetuaRW: w.isKetuaRW, isKepalaDusun: w.isKepalaDusun, isReadOnly: w.isReadOnly, me };
}
