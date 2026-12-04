import { differenceInMonths, differenceInYears, parseISO, format } from "date-fns";

export function hitungUmur(tanggalLahir: string | Date, refDate?: Date) {
  const birth = typeof tanggalLahir === "string" ? parseISO(tanggalLahir) : tanggalLahir;
  const ref = refDate || new Date();
  const months = differenceInMonths(ref, birth);
  if (months < 12) return { umurTahun: 0, umurBulan: months, label: "0-11 BLN", isBayi: true };
  const years = differenceInYears(ref, birth);
  return { umurTahun: years, umurBulan: 0, label: String(years), isBayi: false };
}

export function isWajibKTP(tanggalLahir: string | Date, refDate?: Date, punyaKTP?: string | null): boolean {
  const birth = typeof tanggalLahir === "string" ? parseISO(tanggalLahir) : tanggalLahir;
  const ref = refDate || new Date();
  const years = differenceInYears(ref, birth);
  if (years !== 17) return false;
  if (punyaKTP === "PUNYA") return false;
  return true;
}

export function formatTanggal(date: string | Date): string {
  const d = typeof date === "string" ? parseISO(date) : date;
  return format(d, "dd-MM-yyyy");
}

export function isTanggalLahirInvalid(tanggalLahir: string | Date): boolean {
  const d = typeof tanggalLahir === "string" ? parseISO(tanggalLahir) : tanggalLahir;
  if (d.getFullYear() === 1970 && d.getMonth() === 0 && d.getDate() === 1) return true;
  if (d < new Date(1930, 0, 1)) return true;
  return false;
}
export function validateNIK(nik: string): boolean { return /^\d{16}$/.test(nik); }
export function validateNoKK(nkk: string): boolean { return /^\d{16}$/.test(nkk); }
export function toUpperCase(str: string): string { return str.toUpperCase().trim(); }

// Auto-fill KTP status: jika umur >= 19 tahun, otomatis "PUNYA"
// (sesuai aturan: warga 19+ wajib punya KTP)
export function autoKtpStatus(tanggalLahir: string | Date): string {
  const { umurTahun } = hitungUmur(tanggalLahir);
  return umurTahun >= 19 ? "PUNYA" : "BELUM";
}

// ===== Auto-promote Kepala Keluarga =====
// Dipanggil saat KEPALA KELUARGA dihapus (delete manual atau MATI/PINDAH).
// Urutan prioritas pengganti:
//   1. ISTRI (statusKeluarga === "ISTRI") — istri jadi KK
//   2. Jika tidak ada istri, ANAK tertua (statusKeluarga === "ANAK", urut tanggalLahir asc)
//   3. Jika tidak ada anak, anggota tersisa pertama (apapun statusnya)
//
// Parameter: prisma client, noKk dari KK yang dihapus
// Return: nik anggota yang di-promote (atau null jika KK kosong / tidak ada yang promote)
export async function autoPromoteKepalaKeluarga(
  prismaClient: {
    dataWarga: {
      findMany: (args: { where: Record<string, unknown>; orderBy?: unknown[] }) => Promise<Array<Record<string, unknown>>>;
      update: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<unknown>;
    };
  },
  noKk: string,
): Promise<string | null> {
  if (!noKk) return null;

  // Ambil semua anggota tersisa di KK ini (setelah KK lama dihapus)
  const tersisa = await prismaClient.dataWarga.findMany({
    where: { noKk },
    orderBy: [{ tanggalLahir: "asc" }],
  });

  if (tersisa.length === 0) return null; // KK kosong

  // 1. Cari ISTRI
  const istri = tersisa.find((w) => {
    const sk = String(w.statusKeluarga ?? "").toUpperCase();
    return sk === "ISTRI" || sk === "SUAMI";
  });
  if (istri) {
    await prismaClient.dataWarga.update({
      where: { dataWargaId: String(istri.dataWargaId) },
      data: { statusKeluarga: "KEPALA KELUARGA" },
    });
    return String(istri.nik);
  }

  // 2. Cari ANAK tertua
  const anak = tersisa.find((w) => {
    const sk = String(w.statusKeluarga ?? "").toUpperCase();
    return sk === "ANAK";
  });
  if (anak) {
    await prismaClient.dataWarga.update({
      where: { dataWargaId: String(anak.dataWargaId) },
      data: { statusKeluarga: "KEPALA KELUARGA" },
    });
    return String(anak.nik);
  }

  // 3. Anggota tersisa pertama (apapun statusnya) — promote jadi KK
  const pengganti = tersisa[0];
  await prismaClient.dataWarga.update({
    where: { dataWargaId: String(pengganti.dataWargaId) },
    data: { statusKeluarga: "KEPALA KELUARGA" },
  });
  return String(pengganti.nik);
}

// ===== Urutkan anggota keluarga by status priority =====
// KEPALA KELUARGA = urutan 1, ISTRI/SUAMI = urutan 2, sisanya urutan lain
export function urutkanAnggotaKK<T extends { statusKeluarga?: string; tanggalLahir?: string | Date }>(
  anggota: T[],
): T[] {
  const priority = (sk: string): number => {
    const u = String(sk ?? "").toUpperCase();
    if (u === "KEPALA KELUARGA") return 0;
    if (u === "ISTRI" || u === "SUAMI") return 1;
    if (u === "ANAK") return 2;
    if (u === "MENANTU") return 3;
    if (u === "CUCU") return 4;
    if (u === "MERTUA") return 5;
    if (u === "ORANG TUA") return 6;
    return 7; // LAINNYA dll
  };
  return [...anggota].sort((a, b) => {
    const pa = priority(String(a.statusKeluarga));
    const pb = priority(String(b.statusKeluarga));
    if (pa !== pb) return pa - pb;
    // Same priority: sort by tanggalLahir ascending (oldest first)
    const da = a.tanggalLahir ? new Date(a.tanggalLahir).getTime() : 0;
    const db = b.tanggalLahir ? new Date(b.tanggalLahir).getTime() : 0;
    return da - db;
  });
}

