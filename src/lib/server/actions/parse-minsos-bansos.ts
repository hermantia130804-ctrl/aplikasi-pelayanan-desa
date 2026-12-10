"use server";

/**
 * Server action: panggil MINSOS (Sociomile chatbot) pakai NIK kepala keluarga,
 * lalu parse response text untuk ekstrak:
 *   - Desil (1-5 → "DESIL N", 6+ → "DESIL 6-10")
 *   - Jenis Bantuan (BPNT/Sembako → "BPNT", PKH → "PKH", BLT → "BLT")
 *   - Jenis BPJS (PBI → "PBI", MANDIRI → "MANDIRI", dst)
 *
 * Hasil parsing dipakai untuk auto-fill kolom desil/bantuan/bpjs di tabel bansos,
 * menggantikan aksi lama yang mengalihkan user ke https://cekbansos.kemensos.go.id.
 *
 * Catatan: parseMinsosText (sync function) dipisahkan ke file utils/parse-minsos.ts
 * karena file "use server" hanya boleh berisi async functions.
 */

import { fetchDetailBansosByNik } from "../services/sociomile-bansos";
import { parseMinsosText } from "../utils/parse-minsos";

export type ParsedMinsosResult = {
  ok: boolean;
  desil?: string;
  bantuan?: string[];
  bpjs?: string;
  rawDetail?: string;
  error?: string;
};

/**
 * Server action: panggil MINSOS dengan NIK, parse response, return structured result.
 */
export async function parseMinsosBansosAction(nik: string): Promise<ParsedMinsosResult> {
  const trimmed = (nik || "").trim();
  if (!/^\d{16}$/.test(trimmed)) {
    return { ok: false, error: "NIK harus 16 digit angka." };
  }

  try {
    const rawDetail = await fetchDetailBansosByNik(trimmed);
    const parsed = parseMinsosText(rawDetail);
    return {
      ok: true,
      desil: parsed.desil,
      bantuan: parsed.bantuan,
      bpjs: parsed.bpjs,
      rawDetail,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/nik.*(salah|ditolak|tidak ditemukan)|input.*16.*digit.*nik/i.test(msg)) {
      return { ok: false, error: "NIK tidak ditemukan di database Kemensos. Periksa kembali NIK kepala keluarga." };
    }
    if (/HTTP|tidak memberikan balasan|Tidak terjangkau|fetch failed|network/i.test(msg)) {
      return { ok: false, error: "Layanan MINSOS sedang tidak tersedia (bot offline / gangguan jaringan). Coba lagi nanti." };
    }
    if (/batas|maksimal.*5.*nik|limit.*tercapai|MINSOS membatasi/i.test(msg)) {
      return { ok: false, error: "Batas pengecekan MINSOS tercapai. Coba lagi beberapa saat." };
    }
    return { ok: false, error: "Gagal memeriksa bansos via MINSOS. Silakan coba lagi." };
  }
}
