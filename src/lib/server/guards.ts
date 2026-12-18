import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "@/lib/server/services/session";
import { redirect } from "next/navigation";
import { PATHS } from "@/constants/paths";
import { deleteSessionTokenCookie } from "@/lib/server/utils/session";
import { ApiError } from "next/dist/server/api-utils";

// Keamanan (#15): cek tidak hanya role, tapi juga status === ACTIVE dan
// verifiedAt !== null. Tanpa ini, user INACTIVE (mis. di-nonaktifkan admin
// setelah insiden) atau user belum verifikasi email tetap bisa membuka
// halaman admin selama cookie session valid. Jika gagal, bersihkan cookie
// agar middleware tidak terus mengizinkan akses berdasarkan cookie basi.
const requireStaffPage = async (requireFullAdmin: boolean) => {
  const session = await findCurrentSessionService();
  if (!session?.user) {
    redirect(PATHS.SIGN_IN);
  }
  const user = await prisma.user.findUnique({ where: { userId: session.user.userId } });
  if (!user || user.status !== "ACTIVE" || !user.verifiedAt) {
    // Akun tidak aktif / belum verifikasi → blokir & bersihkan cookie.
    await deleteSessionTokenCookie();
    redirect(PATHS.SIGN_IN);
  }
  const ok = requireFullAdmin
    ? user.role === "ADMIN"
    : user.role === "ADMIN" || user.role === "PETUGAS" || user.role === "KETUA_RW" || user.role === "KEPALA_DUSUN";
  if (!ok) redirect("/dashboard");
  return session;
};

export const requireAdminPage = async () => requireStaffPage(false);

// Khusus aksi berbahaya (hapus/kelola pengguna): tetap admin penuh
export const requireFullAdminPage = async () => requireStaffPage(true);

// Guard aksi (server action, bukan redirect): sesi valid + status ACTIVE +
// verified + role termasuk daftar yang diizinkan. TIDAK redirect — lempar
// ApiError supaya server action mengembalikan pesan yang rapi di klien.
export const requireStaffLike = async (roles: string[]) => {
  const session = await findCurrentSessionService();
  if (!session?.user) {
    throw new ApiError(401, "Sesi berakhir. Silakan login ulang.");
  }
  const user = await prisma.user.findUnique({ where: { userId: session.user.userId } });
  if (!user || user.status !== "ACTIVE" || !user.verifiedAt) {
    throw new ApiError(401, "Akun tidak aktif. Silakan login ulang.");
  }
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "Anda tidak memiliki akses untuk aksi ini.");
  }
  return session;
};

// (#TUGAS) Guard tugas petugas: cek apakah petugas ditugaskan modul ini.
// ADMIN selalu diizinkan. PETUGAS dicek berdasarkan tugasPetugas (JSON array checkbox).
// Jika tidak ditugaskan → return { authorized: false } (layout akan tampilkan pesan akses ditolak).
// Parameter tugas bisa string tunggal atau array (untuk modul yang punya beberapa sub-tugas).
export const requireTugasPage = async (tugas: string | string[]) => {
  const session = await requireStaffPage(false);
  const user = await prisma.user.findUnique({ where: { userId: session.user.userId } });
  if (!user) redirect(PATHS.SIGN_IN);

  // ADMIN selalu diizinkan
  if (user.role === "ADMIN") return { authorized: true };

  // PETUGAS: cek tugasPetugas checkbox list
  if (user.role === "PETUGAS") {
    try {
      const tugasList: string[] = JSON.parse(user.tugasPetugas ?? "[]");
      const tugasArr = Array.isArray(tugas) ? tugas : [tugas];
      const hasAny = tugasArr.some((t) => tugasList.includes(t));
      return { authorized: hasAny };
    } catch {
      return { authorized: false };
    }
  }

  // Role lain (RT, USER): diizinkan (mereka punya pembatasan sendiri)
  return { authorized: true };
};


