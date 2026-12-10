#!/usr/bin/env node
/**
 * Cleanup script: hapus SEMUA blob di folder "foto-kk/" dari Vercel Blob storage.
 *
 * Jalankan SEKALI setelah deploy fitur "hapus foto kepala keluarga" untuk
 * membersihkan blob lama yang masih tersisa (orphaned) di Vercel.
 *
 * Cara pakai:
 *   1. Dapatkan BLOB token dari Vercel dashboard:
 *      Settings → Storage → Blob → pilih store → Copy Token
 *      (token format: vercel_blob_rw_xxxxx...)
 *   2. Jalankan:
 *        BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN="vercel_blob_rw_xxxxx" \
 *          node scripts/cleanup-vercel-blob-foto-kk.cjs
 *   3. Tunggu sampai selesai. Script akan list semua blob di folder foto-kk/,
 *      lalu delete satu per satu (atau batch) sambil cetak progress.
 *
 * Aman dijalankan ulang — kalau folder sudah kosong, script bilang "0 blob ditemukan".
 */

const token = process.env.BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.error("ERROR: Set env BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN dulu.");
  console.error("");
  console.error("Cara dapat token:");
  console.error("  1. Buka https://vercel.com/dashboard");
  console.error("  2. Pilih project Anda");
  console.error("  3. Settings → Storage → Blob");
  console.error("  4. Pilih store (atau buat baru kalau belum ada)");
  console.error("  5. Copy 'Read/Write Token'");
  console.error("  6. Jalankan:");
  console.error('     BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN="vercel_blob_rw_xxxxx..." \\');
  console.error("       node scripts/cleanup-vercel-blob-foto-kk.cjs");
  process.exit(1);
}

const { del, list } = require("@vercel/blob");

async function main() {
  console.log("=== Cleanup Vercel Blob: folder foto-kk/ ===");
  console.log("");

  // List semua blob di folder foto-kk/
  console.log("Mengambil daftar blob di folder 'foto-kk/'...");
  let allBlobs = [];
  let cursor = undefined;
  let hasMore = true;

  while (hasMore) {
    const result = await list({ prefix: "foto-kk/", cursor, limit: 1000 });
    allBlobs.push(...result.blobs);
    hasMore = result.hasMore ?? false;
    cursor = result.cursor ?? undefined;
    console.log(`  Terambil ${result.blobs.length} blob (total: ${allBlobs.length})...`);
  }

  console.log("");
  console.log(`Total blob ditemukan di folder foto-kk/: ${allBlobs.length}`);

  if (allBlobs.length === 0) {
    console.log("Tidak ada blob untuk dihapus. Storage sudah bersih.");
    return;
  }

  // Hitung total ukuran
  const totalSize = allBlobs.reduce((sum, b) => sum + (b.size || 0), 0);
  const totalMB = (totalSize / 1024 / 1024).toFixed(2);
  console.log(`Total ukuran yang akan dibebaskan: ${totalMB} MB`);
  console.log("");

  // Konfirmasi
  console.log("Menghapus semua blob dalam 3 detik... (Ctrl+C untuk batal)");
  await new Promise(r => setTimeout(r, 3000));

  // Delete batch (Vercel Blob mendukung delete multiple URLs sekaligus)
  const urls = allBlobs.map(b => b.url);
  const BATCH_SIZE = 100; // hapus 100 URL per request
  let deleted = 0;

  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    try {
      await del(batch, { token });
      deleted += batch.length;
      const pct = Math.round((deleted / urls.length) * 100);
      console.log(`  [${pct}%] ${deleted}/${urls.length} blob dihapus...`);
    } catch (e) {
      console.error(`  Gagal hapus batch ${i}-${i + batch.length}:`, e.message);
    }
  }

  console.log("");
  console.log(`=== SELESAI ===`);
  console.log(`Dihapus: ${deleted}/${urls.length} blob`);
  console.log(`Storage dibebaskan: ${totalMB} MB`);
  console.log("");
  console.log("Catatan: kolom fotoKk di DB mungkin masih referensi URL lama, tapi");
  console.log("blob-nya sudah hilang dari Vercel. Saat record dihapus/diupdate,");
  console.log("server action akan try-delete URL lama (no-op karena sudah hilang).");
}

main().catch(e => {
  console.error("FATAL:", e.message);
  process.exit(1);
});
