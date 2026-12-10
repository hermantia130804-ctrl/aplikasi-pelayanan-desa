"use server";

/**
 * Helper: hapus Vercel Blob berdasarkan URL kalau URL tersebut adalah Vercel Blob URL.
 * Aman dipanggil dengan URL non-Vercel (akan return tanpa error).
 *
 * Dipakai saat:
 *   - Record penduduk dihapus → fotoKk blob juga dihapus (cascade delete)
 *   - Foto kepala keluarga diganti/dihapus → blob lama dihapus
 *   - deleteAll → semua fotoKk blob dihapus dulu sebelum DB row dihapus
 */

import { del } from "@vercel/blob";
import { isVercelBlobUrl } from "./blob-url-check";

/**
 * Hapus blob dari Vercel kalau URL adalah Vercel Blob URL.
 * Kalau bukan Vercel URL (mis. base64 data URL), tidak lakukan apa-apa.
 * Kalau gagal hapus (network/token error), log warning — jangan throw
 * supaya operasi utama (delete record) tidak gagal.
 */
export async function deleteFotoBlobIfVercel(url: string | null | undefined): Promise<void> {
  if (!isVercelBlobUrl(url)) return;
  try {
    await del(url, { token: process.env.BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN });
    console.log(`[blob-cleanup] Blob dihapus: ${url}`);
  } catch (e) {
    // Jangan throw — operasi utama harus tetap jalan
    console.warn(`[blob-cleanup] Gagal hapus blob ${url}:`, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Hapus multiple blobs sekaligus (lebih efisien daripada panggil del() satu-satu).
 */
export async function deleteFotoBlobsIfVercel(urls: (string | null | undefined)[]): Promise<void> {
  const vercelUrls = urls.filter(isVercelBlobUrl);
  if (vercelUrls.length === 0) return;
  try {
    await del(vercelUrls, { token: process.env.BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN });
    console.log(`[blob-cleanup] ${vercelUrls.length} blob dihapus batch`);
  } catch (e) {
    console.warn(`[blob-cleanup] Gagal hapus batch (${vercelUrls.length} blob):`, e instanceof Error ? e.message : String(e));
  }
}
