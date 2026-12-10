"use server";

import status from "http-status";
import { revalidatePath } from "next/cache";
import { ApiError } from "next/dist/server/api-utils";
import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "../services/session";
import { toUpperCase, validateNIK, validateNoKK } from "../utils/kependudukan";
import { buildWilayahWhere } from "../utils/wilayah";
import { deleteFotoBlobIfVercel, deleteFotoBlobsIfVercel } from "../utils/blob-cleanup";
import * as XLSX from "xlsx";

const getSession = async () => {
  const s = await findCurrentSessionService();
  if (!s?.user) throw new ApiError(status.UNAUTHORIZED, "Anda belum masuk.");
  return s;
};

function findColS(head1: string[], head2: string[], ...names: string[]): number {
  for (const n of names) {
    const i1 = head1.indexOf(n); if (i1 >= 0) return i1;
    const i2 = head2.indexOf(n); if (i2 >= 0) return i2;
  }
  for (const n of names) {
    const i1 = head1.findIndex(h => h.includes(n)); if (i1 >= 0) return i1;
    const i2 = head2.findIndex(h => h.includes(n)); if (i2 >= 0) return i2;
  }
  return -1;
}

export async function sementaraRTAction(operation: string, payload?: unknown) {
  try {
    const session = await getSession();
    const isStaff = session.user.role === "ADMIN" || session.user.role === "PETUGAS";
    const me = await prisma.user.findUnique({ where: { userId: session.user.userId } });
    const isRT = session.user.role === "RT";

    if (operation === "list") {
      const { search, statusKet, filterRt, filterRw } = (payload ?? {}) as { search?: string; statusKet?: string; filterRt?: string; filterRw?: string };
      // ADMIN/PETUGAS: bebas filter; KETUA_RW=RW-nya; KEPALA_DUSUN=dusunnya; RT terkunci.
      const wil = await buildWilayahWhere(filterRt, filterRw);
      const where: Record<string, unknown> = { ...wil.where };
      if (statusKet) where.statusKeterangan = statusKet;
      if (search) where.OR = [
        { namaLengkap: { contains: search, mode: "insensitive" } },
        { nik: { contains: search } },
        { noKk: { contains: search } },
        { alamatAsal: { contains: search, mode: "insensitive" } },
      ];
      const data = await prisma.pendudukSementara.findMany({ where, orderBy: [{ noKk: "asc" }, { createdAt: "asc" }] });
      return { status: 200, data };
    }

    if (operation === "create") {
      if (!isRT) throw new ApiError(status.FORBIDDEN, "Hanya Ketua RT yang dapat menginput.");
      if (!me?.noRt || !me.noRw) throw new ApiError(status.BAD_REQUEST, "Akun RT belum memiliki data wilayah.");
      const d = normalisasi((payload ?? {}) as Record<string, unknown>);
      if (!validateNIK(String(d.nik ?? ""))) throw new ApiError(status.BAD_REQUEST, "NIK harus 16 digit angka");
      if (!validateNoKK(String(d.noKk ?? ""))) throw new ApiError(status.BAD_REQUEST, "No. KK harus 16 digit angka");
      const dup = await prisma.pendudukSementara.findUnique({ where: { nik: String(d.nik) } });
      if (dup) throw new ApiError(status.BAD_REQUEST, "NIK sudah terdaftar");

      const data = await prisma.pendudukSementara.create({
        data: {
          userId: session.user.userId,
          noKk: String(d.noKk), nik: String(d.nik),
          namaLengkap: toUpperCase(String(d.namaLengkap ?? "")),
          jenisKelamin: toUpperCase(String(d.jenisKelamin ?? "")),
          statusKeluarga: toUpperCase(String(d.statusKeluarga ?? "LAINNYA")),
          tempatLahir: toUpperCase(String(d.tempatLahir ?? "-")),
          tanggalLahir: new Date(String(d.tanggalLahir)),
          agama: toUpperCase(String(d.agama ?? "ISLAM")),
          pendidikan: toUpperCase(String(d.pendidikan ?? "TIDAK/BELUM SEKOLAH")),
          pekerjaan: toUpperCase(String(d.pekerjaan ?? "BELUM/TIDAK BEKERJA")),
          statusPerkawinan: toUpperCase(String(d.statusPerkawinan ?? "BELUM MENIKAH")),
          statusKeterangan: toUpperCase(String(d.statusKeterangan ?? "KONTRAK")),
          alamatAsal: toUpperCase(String(d.alamatAsal ?? "")),
          noHp: (d.noHp as string) || null,
          namaPanggilan: d.namaPanggilan ? toUpperCase(String(d.namaPanggilan)) : null,
          bantuan: Array.isArray(d.bantuan) ? d.bantuan : [],
          bpjs: (d.bpjs as string) || null,
          alamat: toUpperCase(String(d.alamat || "KP. CEMPLANG")),
          noRt: me.noRt, noRw: me.noRw,
          tanggalMasuk: d.tanggalMasuk ? new Date(String(d.tanggalMasuk)) : new Date(),
          tanggalKeluar: d.tanggalKeluar ? new Date(String(d.tanggalKeluar)) : null,
          keterangan: (d.keterangan as string) || null,
        },
      });
      revalidatePath("/data-warga");
      // Revalidate beranda (dashboard + public) supaya statistik langsung update tanpa manual refresh
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: "Penduduk sementara berhasil disimpan", data };
    }

    if (operation === "update") {
      const { id, ...d } = (payload ?? {}) as Record<string, unknown>;
      if (!id) throw new ApiError(status.BAD_REQUEST, "ID diperlukan");
      const existing = await prisma.pendudukSementara.findUnique({ where: { pendudukSementaraId: String(id) } });
      if (!existing) throw new ApiError(status.NOT_FOUND, "Data tidak ditemukan.");
      const bolehKelola = isStaff || existing.userId === session.user.userId || (!!me?.noRt && !!me?.noRw && existing.noRt === me.noRt && existing.noRw === me.noRw);
      if (!bolehKelola) throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      if (d.nik && !validateNIK(String(d.nik))) throw new ApiError(status.BAD_REQUEST, "NIK harus 16 digit angka");
      if (d.noKk && !validateNoKK(String(d.noKk))) throw new ApiError(status.BAD_REQUEST, "No. KK harus 16 digit angka");

      const u: Record<string, unknown> = {};
      const NOT_NULL = ["statusKeterangan", "alamat", "alamatAsal"];
      const str = (k: string) => {
        if (d[k] === undefined) return;
        const v = toUpperCase(String(d[k]));
        if (NOT_NULL.includes(k) && v.trim() === "") return; // jangan kirim kosong ke kolom NOT NULL
        u[k] = v;
      };
      str("noKk"); str("nik"); str("namaLengkap"); str("jenisKelamin"); str("statusKeluarga"); str("tempatLahir"); str("agama"); str("pendidikan"); str("pekerjaan"); str("statusPerkawinan"); str("statusKeterangan"); str("alamatAsal"); str("alamat");
      if (d.tanggalLahir !== undefined) u.tanggalLahir = new Date(String(d.tanggalLahir));
      if (d.tanggalMasuk !== undefined) u.tanggalMasuk = new Date(String(d.tanggalMasuk));
      if (d.tanggalKeluar !== undefined) u.tanggalKeluar = d.tanggalKeluar ? new Date(String(d.tanggalKeluar)) : null;
      if (d.namaPanggilan !== undefined) u.namaPanggilan = d.namaPanggilan ? toUpperCase(String(d.namaPanggilan)) : null;
      if (d.noHp !== undefined) u.noHp = (d.noHp as string) || null;
      if (d.bantuan !== undefined) u.bantuan = Array.isArray(d.bantuan) ? d.bantuan : [];
      if (d.bpjs !== undefined) u.bpjs = (d.bpjs as string) || null;
      if (d.keterangan !== undefined) u.keterangan = (d.keterangan as string) || null;

      const data = await prisma.pendudukSementara.update({ where: { pendudukSementaraId: String(id) }, data: u });
      revalidatePath("/data-warga");
      // Revalidate beranda (dashboard + public) supaya statistik langsung update tanpa manual refresh
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: "Data berhasil diupdate", data };
    }

    if (operation === "delete") {
      const { id } = (payload ?? {}) as { id?: string };
      if (!id) throw new ApiError(status.BAD_REQUEST, "ID diperlukan");
      const existing = await prisma.pendudukSementara.findUnique({ where: { pendudukSementaraId: String(id) } });
      if (!existing) throw new ApiError(status.NOT_FOUND, "Data tidak ditemukan.");
      const bolehKelola = isStaff || existing.userId === session.user.userId || (!!me?.noRt && !!me?.noRw && existing.noRt === me.noRt && existing.noRw === me.noRw);
      if (!bolehKelola) throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      // Cascade: hapus foto kepala keluarga (fotoKk) dari Vercel Blob sebelum record dihapus.
      // Catatan: fotoKtpKk & fotoKartuKk adalah base64 di DB — ikut terhapus otomatis saat row dihapus.
      if (existing.fotoKk) {
        await deleteFotoBlobIfVercel(existing.fotoKk);
      }
      await prisma.pendudukSementara.delete({ where: { pendudukSementaraId: String(id) } });
      revalidatePath("/data-warga");
      // Revalidate beranda (dashboard + public) supaya statistik langsung update tanpa manual refresh
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: "Data berhasil dihapus" };
    }

    // ===== DELETE ALL (konfirmasi ketik HAPUS) =====
    if (operation === "deleteAll") {
      const { konfirmasi, filterRt, filterRw } = (payload ?? {}) as { konfirmasi?: string; filterRt?: string; filterRw?: string };
      if (konfirmasi !== "HAPUS") throw new ApiError(status.BAD_REQUEST, "Ketik HAPUS untuk konfirmasi.");
      // Hanya staff yang boleh reset semua. RT/KETUA_RW/KEPALA_DUSUN: kunci ke wilayahnya.
      const wil = await buildWilayahWhere(isStaff ? filterRt : undefined, isStaff ? filterRw : undefined);
      const where: Record<string, unknown> = { ...wil.where };
      // Cascade: ambil semua URL foto Kepala Keluarga (fotoKk) yang akan dihapus, lalu hapus blob-nya
      // dari Vercel SEBELUM deleteMany DB. fotoKtpKk & fotoKartuKk adalah base64 — ikut terhapus otomatis.
      const fotoRecords = await prisma.pendudukSementara.findMany({ where, select: { fotoKk: true } });
      const fotoUrls = fotoRecords.map(r => r.fotoKk).filter(Boolean) as string[];
      if (fotoUrls.length > 0) {
        await deleteFotoBlobsIfVercel(fotoUrls);
      }
      const jumlah = await prisma.pendudukSementara.count({ where });
      await prisma.pendudukSementara.deleteMany({ where });
      revalidatePath("/data-warga");
      // Revalidate beranda (dashboard + public) supaya statistik langsung update tanpa manual refresh
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: `Seluruh data penduduk sementara berhasil dihapus (${jumlah} orang, ${fotoUrls.length} foto dibersihkan dari Vercel)`, jumlah };
    }

    // ===== IMPORT EXCEL (v2: header dua tingkat, KONTRAN->KONTRAK, alamat asal dari keterangan) =====
    if (operation === "importExcel") {
      if (!isRT) throw new ApiError(status.FORBIDDEN, "Impor hanya dapat dilakukan oleh Ketua RT.");
      if (!me?.noRt || !me.noRw) throw new ApiError(status.BAD_REQUEST, "Akun RT belum memiliki data wilayah.");
      const fd = payload as FormData;
      const file = fd.get("file") as File | null;
      if (!file) throw new ApiError(status.BAD_REQUEST, "File diperlukan");

      const buffer = Buffer.from(await file.arrayBuffer());
      const wb = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: false });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }) as unknown[][];

      // Deteksi baris header: memuat NIK & (NO. KK atau NAMA)
      let headerIdx = 0;
      for (let i = 0; i < Math.min(rows.length, 10); i++) {
        const rs = rows[i].map(x => String(x || "").toUpperCase()).join("|");
        if (rs.includes("NIK") && (rs.includes("NAMA LENGKAP") || rs.includes("NO. KK") || rs.includes("NO KK"))) { headerIdx = i; break; }
      }
      const head1 = (rows[headerIdx] || []).map(x => String(x || "").toUpperCase().trim());
      const head2 = (rows[headerIdx + 1] || []).map(x => String(x || "").toUpperCase().trim());
      const head2Ada = head2.filter(h => h && h !== "L" && h !== "P").length >= 2;
      const kolom = (i: number) => (head2Ada && head2[i] ? head2[i] : head1[i] || "");

      const C = {
        noKk: findColS(head1, head2, "NO. KK", "NOKK", "NO KK"),
        nama: findColS(head1, head2, "NAMA", "NAMA LENGKAP"),
        nik: findColS(head1, head2, "NIK"),
        jk: findColS(head1, head2, "JK", "JENIS KELAMIN"),
        statusKeluarga: findColS(head1, head2, "STATUS KK", "STATUS KELUARGA"),
        tempat: findColS(head1, head2, "TEMPAT LAHIR", "TEMPAT", "TMPT LAHIR"),
        tglLahir: findColS(head1, head2, "TGL LAHIR", "TANGGAL LAHIR"),
        agama: findColS(head1, head2, "AGAMA"),
        pendidikan: findColS(head1, head2, "PENDIDIKAN"),
        pekerjaan: findColS(head1, head2, "PEKERJAAN", "JENIS PEKERJAAN"),
        kawin: findColS(head1, head2, "STATUS KAWIN", "SATAUS PERKAWINAN", "PERKAWINAN"),
        statusKet: findColS(head1, head2, "STATUS WARGA", "STATUS TINGGAL", "STATUS KETERANGAN"),
        ayah: findColS(head1, head2, "AYAH"),
        ibu: findColS(head1, head2, "IBU"),
        panggilan: findColS(head1, head2, "PANGGILAN"),
        ket: findColS(head1, head2, "KETERANGAN"),
      };

      const digitOnly = (v: unknown) => String(v ?? "").replace(/\D/g, "");
      const parseTgl = (raw: unknown): Date | null => {
        if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
        const str = String(raw ?? "").trim();
        if (!str) return null;
        const d = new Date(str);
        if (!isNaN(d.getTime()) && d.getFullYear() > 1900 && d.getFullYear() < 2100) return d;
        let m = str.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
        if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
        m = str.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
        if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
        return null;
      };
      const normStatus = (raw: unknown): string => {
        const v = toUpperCase(String(raw ?? "").trim());
        if (!v) return "KONTRAK";
        if (v.includes("KONTRAN") || v.includes("KONTRAK")) return "KONTRAK";
        if (v.includes("NUMPANG")) return "NUMPANG KELUARGA";
        if (v.includes("SEWA")) return "SEWA";
        if (v.includes("KOS")) return "KOS";
        return v;
      };

      let created = 0, skipped = 0;
      const errors: string[] = [];
      let lastNoKk = "";

      for (let i = headerIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || !r.some(x => String(x || "").trim())) continue;
        // Skip baris header kedua (Ayah/Ibu) dan baris ringkasan
        const rUpper = r.map(x => String(x || "").toUpperCase().trim());
        if (rUpper.includes("AYAH") || rUpper.includes("IBU")) continue;
        const nama = toUpperCase(String(r[C.nama] ?? "").trim());
        const nik = digitOnly(r[C.nik]).substring(0, 16);
        if (i < headerIdx + 5) console.log("DEBUG impor[" + i + "]: C=" + JSON.stringify(C) + " | r[5]=" + JSON.stringify(r[5]) + " | r[13]=" + JSON.stringify(r[13]) + " | r[14]=" + JSON.stringify(r[14]) + " | tempat=" + JSON.stringify(r[C.tempat]) + " | ayah=" + JSON.stringify(r[C.ayah]) + " | ibu=" + JSON.stringify(r[C.ibu]));

        // Carry-forward No. KK
        const kkBaru = digitOnly(r[C.noKk]);
        if (kkBaru.length >= 8) lastNoKk = kkBaru.padStart(16, "0").slice(-16);
        const noKk = lastNoKk;

        if (!nama) continue;
        if (!noKk || noKk.length !== 16) { skipped++; errors.push("Baris " + (i + 1) + " (" + nama + "): No. KK tidak valid"); continue; }
        if (!nik || nik.length !== 16) { skipped++; errors.push("Baris " + (i + 1) + " (" + nama + "): NIK tidak valid"); continue; }
        const dup = await prisma.pendudukSementara.findUnique({ where: { nik } });
        if (dup) { skipped++; continue; }
        const tglLahir = parseTgl(r[C.tglLahir]);
        if (!tglLahir) { errors.push("Baris " + (i + 1) + " (" + nama + "): tanggal lahir tidak valid"); continue; }

        const jk = toUpperCase(String(r[C.jk] ?? ""));
        const keterangan = r[C.ket] ? String(r[C.ket]).trim() : "";
        // Alamat asal: dari kolom Keterangan yang berawalan "Alamat Asal/Asat"
        let alamatAsal = "";
        if (/^ALAMAT AS/i.test(keterangan.toUpperCase())) alamatAsal = keterangan;
        try {
          await prisma.pendudukSementara.create({
            data: {
              userId: session.user.userId,
              noKk, nik, namaLengkap: nama,
              jenisKelamin: jk.includes("LAKI") || jk === "L" ? "LAKI-LAKI" : "PEREMPUAN",
              statusKeluarga: toUpperCase(String(r[C.statusKeluarga] ?? "LAINNYA")),
              tempatLahir: toUpperCase(String(r[C.tempat] ?? "-")),
              tanggalLahir: tglLahir,
              agama: toUpperCase(String(r[C.agama] ?? "ISLAM")),
              pendidikan: toUpperCase(String(r[C.pendidikan] ?? "TIDAK/BELUM SEKOLAH")),
              pekerjaan: toUpperCase(String(r[C.pekerjaan] ?? "BELUM/TIDAK BEKERJA")),
              statusPerkawinan: toUpperCase(String(r[C.kawin] ?? "BELUM MENIKAH")),
              statusKeterangan: normStatus(r[C.statusKet]),
              namaAyah: toUpperCase(String(r[C.ayah] ?? "-")),
              namaIbu: toUpperCase(String(r[C.ibu] ?? "-")),
              alamatAsal: toUpperCase(alamatAsal || "-"),
              noRt: me.noRt, noRw: me.noRw,
              tanggalMasuk: new Date(),
              keterangan: keterangan && !/^ALAMAT AS/i.test(keterangan.toUpperCase()) ? keterangan : null,
            },
          });
          created++;
        } catch (e) { errors.push("Baris " + (i + 1) + " (" + nama + "): " + (e instanceof Error ? e.message : String(e)).substring(0, 150)); }
      }
      revalidatePath("/data-warga");
      // Revalidate beranda (dashboard + public) supaya statistik langsung update tanpa manual refresh
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: "Impor selesai: " + created + " tersimpan, " + skipped + " dilewati", created, skipped, errors };
    }

    // ===== UPDATE FOTO KK — simpan URL foto kepala keluarga =====
    if (operation === "updateFotoKk") {
      const { id, fotoKk } = (payload ?? {}) as { id?: string; fotoKk?: string };
      if (!id) throw new ApiError(status.BAD_REQUEST, "ID diperlukan");
      const existing = await prisma.pendudukSementara.findUnique({ where: { pendudukSementaraId: id } });
      if (!existing) throw new ApiError(status.NOT_FOUND, "Data tidak ditemukan.");
      const bolehKelola = isStaff || existing.userId === session.user.userId || (!!me?.noRt && !!me?.noRw && existing.noRt === me.noRt && existing.noRw === me.noRw);
      if (!bolehKelola) throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      // Cascade: kalau foto lama diganti/dihapus, hapus blob lama dari Vercel supaya storage tidak penuh.
      if (existing.fotoKk && existing.fotoKk !== fotoKk) {
        await deleteFotoBlobIfVercel(existing.fotoKk);
      }
      await prisma.pendudukSementara.update({
        where: { pendudukSementaraId: id },
        data: { fotoKk: fotoKk || null },
      });
      revalidatePath("/data-warga");
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: "Foto kepala keluarga berhasil disimpan" };
    }

    // ===== UPDATE FOTO KTP KK / KARTU KK (base64) =====
    if (operation === "updateFotoKtpKk") {
      const { id, field, value } = (payload ?? {}) as { id?: string; field?: string; value?: string };
      if (!id) throw new ApiError(status.BAD_REQUEST, "ID diperlukan");
      if (field !== "fotoKtpKk" && field !== "fotoKartuKk") throw new ApiError(status.BAD_REQUEST, "Field tidak valid");
      const existing = await prisma.pendudukSementara.findUnique({ where: { pendudukSementaraId: id } });
      if (!existing) throw new ApiError(status.NOT_FOUND, "Data tidak ditemukan.");
      const bolehKelola = isStaff || existing.userId === session.user.userId || (!!me?.noRt && !!me?.noRw && existing.noRt === me.noRt && existing.noRw === me.noRw);
      if (!bolehKelola) throw new ApiError(status.FORBIDDEN, "Akses ditolak.");
      const data: { fotoKtpKk?: string | null; fotoKartuKk?: string | null } = {};
      if (field === "fotoKtpKk") data.fotoKtpKk = value || null;
      else data.fotoKartuKk = value || null;
      await prisma.pendudukSementara.update({ where: { pendudukSementaraId: id }, data });
      revalidatePath("/data-warga");
      revalidatePath("/dashboard");
      revalidatePath("/");
      return { status: 200, message: "Foto berhasil disimpan" };
    }

    return { status: 400, error: "Operasi tidak dikenal" };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.statusCode, error: error.message };
    console.error("ERROR ASLI (sementaraRT):", error);
    return { status: 500, error: "Terjadi kesalahan pada server." };
  }
}

function normalisasi(d: Record<string, unknown>): Record<string, unknown> {
  return { ...d,
    noKk: (d.noKk as string) ?? (d.noKK as string) ?? "",
    noHp: (d.noHp as string) ?? (d.noHP as string) ?? "",
    punyaKtp: (d.punyaKtp as string) ?? (d.punyaKTP as string) ?? "BELUM",
  };
}

// Alias kompatibilitas: foto-kepala-keluarga.tsx mengimpor nama ini.
export { sementaraRTAction as pendudukSementaraRTAction };
