import { NextRequest } from "next/server";

/**
 * Proxy STREAM video Google Drive → native <video> player.
 *
 * Kenapa ini dibuat:
 * - Player /preview Google Drive (iframe) punya UI bawaan yang besar &
 *   mengganggu di HP (tombol pause besar + panel kontrol di TENGAH layar),
 *   dan TIDAK BISA autoplay → wajib klik 2x (klik kartu + klik play Drive).
 * - Dengan proxy ini, file video publik di-STREAM langsung dari Drive ke
 *   browser lewat <video controls autoplay playsinline> NATIVE:
 *   1x klik kartu → langsung play, kontrol native HP yang bersih.
 *
 * Dukungan RANGE (penting):
 * - Header "Range" dari browser diteruskan ke Drive dan status 206 +
 *   "Content-Range" dibalikkan apa adanya → seek (geser posisi) tetap bekerja.
 *
 * Fallback:
 * - File privat / gagal (Drive membalas HTML, bukan video) → endpoint ini
 *   membalas 502 → kartu berita otomatis jatuh ke player /preview
 *   (lihat berita-media.tsx).
 *
 * Contoh pemakaian: /api/drive-file?id=FILE_ID
 */
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!/^[\w-]{20,}$/.test(id)) {
        return new Response("File ID Google Drive tidak valid", { status: 400 });
    }

    const range = req.headers.get("range") ?? undefined;

    try {
        const upstream = await fetch(
            `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`,
            {
                redirect: "follow",
                cache: "no-store",
                headers: {
                    // Range diteruskan supaya seek/posisi video bekerja
                    ...(range ? { Range: range } : {}),
                    "User-Agent": "Mozilla/5.0 (compatible; BeritaDesaApp)",
                },
            }
        );

        const contentType = upstream.headers.get("content-type") ?? "";
        // Drive membalas HTML bila file privat / butuh konfirmasi virus-scan
        // yang gagal → bukan video, jatuh ke fallback
        if (!upstream.ok || contentType.startsWith("text/html")) {
            return new Response(null, { status: 502 });
        }

        const headers = new Headers();
        headers.set("Content-Type", contentType || "video/mp4");
        const len = upstream.headers.get("content-length");
        if (len) headers.set("Content-Length", len);
        const contentRange = upstream.headers.get("content-range");
        if (contentRange) headers.set("Content-Range", contentRange);
        headers.set("Accept-Ranges", "bytes");
        headers.set("Cache-Control", "public, max-age=86400, s-maxage=604800");

        // Body di-stream langsung (tanpa buffer) supaya video besar tetap mulai cepat
        return new Response(upstream.body, { status: upstream.status, headers });
    } catch {
        return new Response(null, { status: 502 });
    }
}
