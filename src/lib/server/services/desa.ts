import { prisma } from "@/lib/prisma";

/**
 * Profil desa (alamat, jam layanan, telp/WA, email) + pengaturan aplikasi.
 *
 * - desa_profil: HANYA SATU baris (id "utama"). Jika belum ada (mis. database
 *   baru), fallback ke nilai bawaan di bawah supaya halaman publik tetap tampil.
 * - pengaturan: key-value. Kunci "pendaftaran_aktif" ("true"/"false") mengatur
 *   apakah halaman DAFTAR AKUN terbuka. Halaman LOGIN selalu aktif.
 */

export type TDesaProfil = {
    alamat: string;
    jamLayanan: string;
    teleponWa: string;
    email: string;
};

export const DESA_PROFIL_DEFAULT: TDesaProfil = {
    alamat: "Kantor Desa Sukamaju\nJl. K.H Abdul Hamid\nKec. Cibungbulang, Kab. Bogor 16630",
    jamLayanan: "Senin - Jumat: 08.00 - 14.00 WIB\nSabtu - Minggu: Libur\nLayanan online: 24 jam",
    teleponWa: "+62 812-8569-9854",
    email: "",
};

export const getDesaProfilService = async (): Promise<TDesaProfil> => {
    try {
        const row = await prisma.desaProfil.findUnique({ where: { id: "utama" } });
        if (!row) return DESA_PROFIL_DEFAULT;
        return {
            alamat: row.alamat || DESA_PROFIL_DEFAULT.alamat,
            jamLayanan: row.jamLayanan || DESA_PROFIL_DEFAULT.jamLayanan,
            teleponWa: row.teleponWa || DESA_PROFIL_DEFAULT.teleponWa,
            email: row.email,
        };
    } catch {
        // Tabel belum ada / DB error → jangan bikin halaman publik crash
        return DESA_PROFIL_DEFAULT;
    }
};

export const updateDesaProfilService = async (payload: TDesaProfil) => {
    const data = await prisma.desaProfil.upsert({
        where: { id: "utama" },
        update: payload,
        create: { id: "utama", ...payload },
    });
    return data;
};

export const getPendaftaranAktifService = async (): Promise<boolean> => {
    try {
        const row = await prisma.pengaturan.findUnique({ where: { kunci: "pendaftaran_aktif" } });
        // Default: AKTIF (belum pernah diubah)
        return row ? row.nilai === "true" : true;
    } catch {
        // DB error → lebih aman biarkan aktif (login/daftar tetap jalan)
        return true;
    }
};

export const setPendaftaranAktifService = async (aktif: boolean) => {
    await prisma.pengaturan.upsert({
        where: { kunci: "pendaftaran_aktif" },
        update: { nilai: aktif ? "true" : "false" },
        create: { kunci: "pendaftaran_aktif", nilai: aktif ? "true" : "false" },
    });
    return aktif;
};
