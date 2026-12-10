/**
 * Helper sync untuk cek URL Vercel Blob.
 * Dipisahkan dari blob-cleanup.ts (yang "use server") karena file
 * "use server" hanya boleh berisi async functions.
 */

/**
 * Cek apakah URL adalah Vercel Blob URL.
 * Vercel Blob URL format: https://<random>.public.blob.vercel-storage.com/<path>
 */
export function isVercelBlobUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return /\.public\.blob\.vercel-storage\.com/i.test(url);
}
