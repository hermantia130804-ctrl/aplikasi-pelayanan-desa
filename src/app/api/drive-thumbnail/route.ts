import { NextRequest } from "next/server";

/**
 * Proxy thumbnail video Google Drive.
 *
 * Kenapa lewat server (bukan langsung <img src="drive.google.com/thumbnail...">):
 * - Link thumbnail Drive melakukan REDIRECT 302 ke lh3.googleusercontent.com,
 *   yang sering di-rate-limit (HTTP 429) bila diminta langsung dari browser
 *   pengunjung → gambar gagal muncul (layar kosong/hitam).
 * - Dengan proxy ini, fetch dilakukan dari server (sekali, lalu di-cache
 *   agresif lewat header Cache-Control) sehingga jauh lebih andal.
 * - File yang tidak dibagikan publik mengembalikan HTML (bukan gambar) dari
 *   Drive → endpoint ini membalas 502, dan kartu berita otomatis jatuh ke
 *   player /preview (lihat berita-media.tsx).
 *
 * Contoh pemakaian: /api/drive-thumbnail?id=FILE_ID
 */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!/^[\w-]{20,}$/.test(id)) {
        return new Response("File ID Google Drive tidak valid", { status: 400 });
    }

    try {
        const upstream = await fetch(`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1000`, {
            redirect: "follow",
            cache: "no-store",
            headers: { "User-Agent": "Mozilla/5.0 (compatible; BeritaDesaApp)" },
        });

        const contentType = upstream.headers.get("content-type") ?? "";
        if (!upstream.ok || !contentType.startsWith("image/")) {
            // Bukan gambar (mis. halaman login untuk file privat) atau gagal
            return new Response(null, { status: 502 });
        }

        const body = await upstream.arrayBuffer();
        return new Response(body, {
            status: 200,
            headers: {
                "Content-Type": contentType,
                // Cache agresif: thumbnail video praktis tidak berubah
                "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
            },
        });
    } catch {
        return new Response(null, { status: 502 });
    }
}
