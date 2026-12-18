"use server";

import status from "http-status";
import { revalidatePath } from "next/cache";
import { ApiError } from "next/dist/server/api-utils";
import { z } from "zod";
import { errorHandler } from "../services/error";
import { requireFullAdminPage, requireStaffLike } from "../guards";
import {
    getDesaProfilService,
    updateDesaProfilService,
    getPendaftaranAktifService,
    setPendaftaranAktifService,
} from "../services/desa";

/**
 * Kelola Desa:
 * - Profil desa (alamat, jam layanan, telp/WA, email): ADMIN + PETUGAS.
 * - Aktifkan/nonaktifkan halaman DAFTAR AKUN: ADMIN saja.
 *   Halaman LOGIN tidak pernah dinonaktifkan.
 */

const desaProfilSchema = z.object({
    alamat: z.string().max(500),
    jamLayanan: z.string().max(500),
    teleponWa: z.string().max(100),
    email: z
        .string()
        .max(200)
        .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
            message: "Format email tidak valid",
        }),
});

// ADMIN atau PETUGAS (status ACTIVE + verified) boleh edit profil desa
const requireAdminOrPetugas = async () => {
    return requireStaffLike(["ADMIN", "PETUGAS"]);
};

export const getDesaProfilAction = async () => {
    try {
        const data = await getDesaProfilService();
        return { status: status.OK, data };
    } catch (error) {
        return errorHandler(error);
    }
};

export const updateDesaProfilAction = async (payload: unknown) => {
    try {
        await requireAdminOrPetugas();
        const parsed = desaProfilSchema.parse(payload);
        const data = await updateDesaProfilService(parsed);
        // Halaman publik yang menampilkan profil desa harus ikut segar
        revalidatePath("/hubungi-kami");
        revalidatePath("/");
        revalidatePath("/kelola-desa");
        return { status: status.OK, message: "Profil desa berhasil disimpan", data };
    } catch (error) {
        return errorHandler(error);
    }
};

export const getPendaftaranAktifAction = async () => {
    try {
        const aktif = await getPendaftaranAktifService();
        return { status: status.OK, data: { aktif } };
    } catch (error) {
        return errorHandler(error);
    }
};

export const setPendaftaranAktifAction = async (aktif: boolean) => {
    try {
        await requireFullAdminPage(); // ADMIN saja
        await setPendaftaranAktifService(aktif);
        revalidatePath("/masuk");
        revalidatePath("/kelola-desa");
        return {
            status: status.OK,
            message: aktif
                ? "Halaman daftar akun di-AKTIFKAN"
                : "Halaman daftar akun di-NONAKTIFKAN (login tetap aktif)",
        };
    } catch (error) {
        return errorHandler(error);
    }
};
