"use server";

import { ApiError } from "next/dist/server/api-utils";
import status from "http-status";
import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "../services/session";

const getSession = async () => {
  const s = await findCurrentSessionService();
  if (!s?.user) throw new ApiError(status.UNAUTHORIZED, "Anda belum masuk.");
  return s;
};

interface KKSearchResult {
  noKk: string;
  namaKK: string;
  alamat: string;
  noRt: string;
  noRw: string;
  jumlahAnggota: number;
}

interface KKMember {
  nik: string;
  namaLengkap: string;
  jenisKelamin: string;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  pendidikan: string;
  pekerjaan: string;
  golonganDarah: string;
  statusPerkawinan: string;
  tanggalPerkawinan: string;
  statusKeluarga: string;
  kewarganegaraan: string;
  namaAyah: string;
  namaIbu: string;
}

interface KKData {
  noKk: string;
  namaKK: string;
  alamat: string;
  noRt: string;
  noRw: string;
  members: KKMember[];
}

export async function kkWargaRTAction(operation: string, payload?: unknown) {
  try {
    const session = await getSession();
    const isStaff = session.user.role === "ADMIN" || session.user.role === "PETUGAS";
    const me = await prisma.user.findUnique({
      where: { userId: session.user.userId },
      select: { noRt: true, noRw: true },
    });

    const p = (payload ?? {}) as { filterRt?: string; filterRw?: string; q?: string; noKk?: string };
    const filterRt = typeof p.filterRt === "string" ? p.filterRt : undefined;
    const filterRw = typeof p.filterRw === "string" ? p.filterRw : undefined;

    // Filter wilayah: RT lock ke noRt/noRw sendiri, staff bisa filter bebas
    const whereWilayah: Record<string, unknown> = isStaff
      ? {}
      : (me?.noRt && me?.noRw ? { noRt: me.noRt, noRw: me.noRw } : { userId: session.user.userId });
    if (isStaff) {
      if (filterRt && filterRt !== "SEMUA") whereWilayah.noRt = String(filterRt);
      if (filterRw && filterRw !== "SEMUA") whereWilayah.noRw = String(filterRw);
    }

    // ===== SEARCH: cari KK unik berdasarkan noKk atau nama kepala keluarga =====
    if (operation === "search") {
      const allWarga = await prisma.dataWarga.findMany({
        where: whereWilayah,
        select: { noKk: true, namaLengkap: true, alamat: true, noRt: true, noRw: true, statusKeluarga: true },
      });
      const kkMap = new Map<string, KKSearchResult>();
      for (const w of allWarga) {
        if (!w.noKk) continue;
        if (!kkMap.has(w.noKk)) {
          const isKK = (w.statusKeluarga || "").toUpperCase() === "KEPALA KELUARGA";
          kkMap.set(w.noKk, {
            noKk: w.noKk,
            namaKK: isKK ? w.namaLengkap : "",
            alamat: w.alamat || "",
            noRt: w.noRt || "",
            noRw: w.noRw || "",
            jumlahAnggota: 1,
          });
        } else {
          const entry = kkMap.get(w.noKk)!;
          entry.jumlahAnggota++;
          if (!entry.namaKK && (w.statusKeluarga || "").toUpperCase() === "KEPALA KELUARGA") {
            entry.namaKK = w.namaLengkap;
          }
        }
      }
      let results = Array.from(kkMap.values());
      // Sort: namaKK ascending
      results.sort((a, b) => a.namaKK.localeCompare(b.namaKK));
      // Filter by query (batasi panjang query agar tidak query gede tak terkontrol)
      const q = typeof p.q === "string" ? p.q.trim().slice(0, 100) : "";
      if (q) {
        const ql = q.toLowerCase();
        results = results.filter(r =>
          r.noKk.includes(q) ||
          r.namaKK.toLowerCase().includes(ql) ||
          r.alamat.toLowerCase().includes(ql)
        );
      }
      return { status: 200, data: results.slice(0, 500) };
    }

    // ===== LOAD KK: load semua anggota keluarga dari noKk tertentu =====
    if (operation === "loadKK") {
      const noKk = typeof p.noKk === "string" ? p.noKk.trim() : "";
      if (!noKk || noKk.length < 6) throw new ApiError(status.BAD_REQUEST, "No KK tidak valid");
      const members = await prisma.dataWarga.findMany({
        where: { ...whereWilayah, noKk: String(noKk) },
      });
      if (members.length === 0) {
        throw new ApiError(status.NOT_FOUND, "Data KK tidak ditemukan di wilayah Anda");
      }
      // Sort di JS: Kepala Keluarga di baris pertama, sisanya urut tanggalLahir asc.
      // (orderBy alfabetis statusKeluarga di Prisma tidak menjamin KK di baris 1.)
      members.sort((a, b) => {
        const aKK = (a.statusKeluarga || "").toUpperCase() === "KEPALA KELUARGA";
        const bKK = (b.statusKeluarga || "").toUpperCase() === "KEPALA KELUARGA";
        if (aKK !== bKK) return aKK ? -1 : 1;
        const at = a.tanggalLahir?.getTime() || 0;
        const bt = b.tanggalLahir?.getTime() || 0;
        return at - bt;
      });
      const kk = members.find(m => (m.statusKeluarga || "").toUpperCase() === "KEPALA KELUARGA");
      const kkData: KKData = {
        noKk: String(noKk),
        namaKK: kk?.namaLengkap || members[0]?.namaLengkap || "",
        alamat: kk?.alamat || members[0]?.alamat || "",
        noRt: kk?.noRt || members[0]?.noRt || "",
        noRw: kk?.noRw || members[0]?.noRw || "",
        members: members.map(m => ({
          nik: m.nik,
          namaLengkap: m.namaLengkap,
          jenisKelamin: m.jenisKelamin,
          tempatLahir: m.tempatLahir,
          tanggalLahir: m.tanggalLahir.toISOString(),
          agama: m.agama,
          pendidikan: m.pendidikan,
          pekerjaan: m.pekerjaan,
          golonganDarah: m.golonganDarah ? String(m.golonganDarah) : "TIDAK_TAHU",
          statusPerkawinan: m.statusPerkawinan ? String(m.statusPerkawinan) : "BELUM_KAWIN",
          tanggalPerkawinan: (() => {
            const raw = (m as any).tanggalPerkawinan ?? (m as any).tglPerkawinan ?? (m as any).tglKawin ?? (m as any).tanggalKawin ?? (m as any).tanggalPernikahan ?? null;
            if (!raw) return "";
            if (raw instanceof Date) return raw.toISOString();
            return String(raw);
          })(),
          statusKeluarga: m.statusKeluarga,
          kewarganegaraan: m.kewarganegaraan,
          namaAyah: m.namaAyah,
          namaIbu: m.namaIbu,
        })),
      };
      return { status: 200, data: kkData };
    }

    return { status: 400, error: "Operasi tidak dikenal" };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.statusCode, error: error.message };
    console.error("ERROR ASLI (kkWargaRT):", error);
    return { status: 500, error: "Terjadi kesalahan pada server" };
  }
}
