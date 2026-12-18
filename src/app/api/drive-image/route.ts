import { NextRequest } from "next/server";

/**
 * Proxy GAMBAR berita dari Google Drive.
 *
 * Dipakai bersama field "Link Gambar Google Drive" pada form berita:
 * link Drive yang ditempel petugas diubah server menjadi URL
 * `/api/drive-image?id=FILE_ID` dan disimpan di kolom gambarUrl,
 * sehingga semua tampilan gambar berita (kartu publik, kelola berita)
 * bekerja tanpa perubahan tambahan.
 *
 * Kenapa lewat server (bukan langsung dari browser pengunjung):
 * - Link download Drive (`uc?export=download`) dan redirect
 *   lh3.googleusercontent.com sering di-rate-limit (HTTP 429) / diblokir
 *   bila diminta langsung dari browser pengunjung.
 * - Dengan proxy + header Cache-Control agresif, gambar diambil dari
 *   Google hanya sesekali dari server.
 *
 * Strategi fetch:
 * 1. Endpoint thumbnail Drive (cepat, tipe image/*, ukuran w1600)
 * 2. Jika bukan gambar → endpoint uc?export=download, lalu cek magic
 *    bytes file (JPEG/PNG/GIF/WEBP) karena Drive memakai
 *    content-type application/octet-stream
 * Jika keduanya bukan gambar (mis. file privat) → 502, dan form sudah
 * memperingatkan bahwa file harus di-share "Anyone with the link".
 */
export const dynamic = "force-dynamic";

const UA = "Mozilla/5.0 (compatible; BeritaDesaApp)";

/** Deteksi tipe gambar dari magic bytes (Drive kirim application/octet-stream) */
function sniffImageType(buf: ArrayBuffer): string | null {
    const b = new Uint8Array(buf.slice(0, 16));
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
    if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
    if (b.length >= 12 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
    return null;
}

export async function GET(req: NextRequest) {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!/^[\w-]{20,}$/.test(id)) {
        return new Response("File ID Google Drive tidak valid", { status: 400 });
    }

    try {
        // 1) Thumbnail endpoint (mengembalikan image/* untuk file gambar)
        const thumb = await fetch(
            `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1600`,
            { redirect: "follow", cache: "no-store", headers: { "User-Agent": UA } }
        );
        const thumbType = thumb.headers.get("content-type") ?? "";
        if (thumb.ok && thumbType.startsWith("image/")) {
            const body = await thumb.arrayBuffer();
            return new Response(body, {
                status: 200,
                headers: {
                    "Content-Type": thumbType,
                    "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
                },
            });
        }

        // 2) Direct download endpoint + verifikasi magic bytes
        const dl = await fetch(
            `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`,
            { redirect: "follow", cache: "no-store", headers: { "User-Agent": UA } }
        );
        if (dl.ok) {
            const body = await dl.arrayBuffer();
            const type = sniffImageType(body);
            if (type) {
                return new Response(body, {
                    status: 200,
                    headers: {
                        "Content-Type": type,
                        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
                    },
                });
            }
        }

        // Bukan gambar (file privat / dihapus / bukan berkas gambar)
        return new Response(null, { status: 502 });
    } catch {
        return new Response(null, { status: 502 });
    }
}
