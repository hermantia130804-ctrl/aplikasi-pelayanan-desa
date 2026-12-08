/**
 * Jabatan petugas & pemetaan tugas (sumber kebijakan notifikasi).
 * Aturan: petugas dengan jabatan yang daftar jenisnya memuat jenis permohonan
 * akan menerima notifikasi. ADMIN selalu menerima notifikasi (ditangani di
 * `notifikasiPetugasBaru`).
 * String jenis HARUS cocok dengan yang dipakai di pemanggilan notifikasiPetugasBaru
 * (mis. "KTP", "KK", "SKL", "SKTM", "SKK", "SKU", "SKD", "Perbaikan Desil",
 * "Cek Status Bansos").
 */
export const JABATAN_PETUGAS = [
  "Kasi Pemerintahan",
  "Kasi Kesejahteraan",
  "Kasi Pelayanan",
  "Kepala Desa",
  "Sekretaris Desa",
  "Global",
] as const;

export type TJabatanPetugas = (typeof JABATAN_PETUGAS)[number];

export const TUGAS_JABATAN: Record<string, string[]> = {
  "Kasi Pemerintahan": ["KTP", "KK", "SKL", "SKTM", "SKK", "SKU", "SKD"],
  "Kasi Kesejahteraan": ["Perbaikan Desil", "Cek Status Bansos"],
  "Kasi Pelayanan": [],
  "Kepala Desa": [],
  "Sekretaris Desa": [],
  "Global": [],
};

// Jabatan yang TIDAK menerima notifikasi email (Kepala Desa & Sekretaris Desa)
export const JABATAN_TANPA_NOTIF = ["Kepala Desa", "Sekretaris Desa"];

