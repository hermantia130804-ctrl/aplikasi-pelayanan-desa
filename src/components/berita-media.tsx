"use client";

import Script from "next/script";
import { useState } from "react";
import { PlayCircle, RotateCcw, Newspaper } from "lucide-react";

type BeritaMediaProps = {
    judul: string;
    ytId: string | null;
    tiktokId: string | null;
    instagramUrl: string | null;
    gambarUrl: string | null;
};

/**
 * Media berita dengan tombol play (tanpa autoplay saat halaman dibuka).
 * Semua tipe video bisa diputar ulang setelah selesai:
 * - YouTube/TikTok: pakai player bawaan dengan kontrol penuh (tombol replay tersedia)
 * - Instagram: embed bisa dimuat ulang lewat tombol "Putar Ulang"
 */
export function BeritaMedia({ judul, ytId, tiktokId, instagramUrl, gambarUrl }: BeritaMediaProps) {
    const [playing, setPlaying] = useState<"youtube" | "tiktok" | "instagram" | null>(null);
    const [igKey, setIgKey] = useState(0);

    // ===== Thumbnail sebelum diputar =====
    if (playing === null) {
        // YouTube: pakai thumbnail resmi dari i.ytimg.com
        if (ytId) {
            return (
                <button type="button" onClick={() => setPlaying("youtube")} className="group relative block w-full aspect-video overflow-hidden bg-black" aria-label={`Putar video: ${judul}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`} alt={judul} className="w-full h-full object-cover" loading="lazy" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/50">
                        <PlayCircle className="size-14 text-white drop-shadow-lg transition-transform group-hover:scale-110" />
                    </span>
                </button>
            );
        }

        // TikTok / Instagram: poster gradien + tombol play
        if (tiktokId || instagramUrl) {
            const label = tiktokId ? "Video TikTok" : "Video Instagram";
            return (
                <button
                    type="button"
                    onClick={() => { setPlaying(tiktokId ? "tiktok" : "instagram"); setIgKey((k) => k + 1); }}
                    className="group relative flex w-full aspect-video flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900"
                    aria-label={`Putar ${label}: ${judul}`}
                >
                    <PlayCircle className="size-14 text-white drop-shadow-lg transition-transform group-hover:scale-110" />
                    <span className="text-sm font-semibold text-white/90">{label}</span>
                </button>
            );
        }

        // Gambar biasa
        if (gambarUrl) {
            return (
                <div className="aspect-video overflow-hidden bg-gray-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={gambarUrl} alt={judul} className="w-full h-full object-cover" loading="lazy" />
                </div>
            );
        }

        // Tanpa media
        return (
            <div className="aspect-video bg-indigo-100 flex items-center justify-center">
                <Newspaper className="size-12 text-indigo-300" />
            </div>
        );
    }

    // ===== Sedang diputar =====
    return (
        <div>
            {playing === "youtube" && (
                <div className="aspect-video bg-black">
                    <iframe
                        key="yt"
                        src={`https://www.youtube.com/embed/${ytId}?autoplay=1&playsinline=1&rel=0`}
                        title={judul}
                        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen; autoplay"
                        allowFullScreen
                        className="w-full h-full border-0"
                    />
                </div>
            )}

            {playing === "tiktok" && (
                <div className="aspect-video bg-black">
                    <iframe
                        key="tt"
                        src={`https://www.tiktok.com/embed/v2/${tiktokId}`}
                        title={judul}
                        allow="encrypted-media; picture-in-picture; fullscreen"
                        allowFullScreen
                        className="w-full h-full border-0"
                    />
                </div>
            )}

            {playing === "instagram" && (
                <div className="bg-white min-h-[400px] flex flex-col items-center justify-center gap-3">
                    <Script src="https://www.instagram.com/embed.js" strategy="afterInteractive" />
                    <blockquote
                        key={igKey}
                        className="instagram-media"
                        data-instgrm-permalink={instagramUrl}
                        data-instgrm-version="14"
                        style={{ maxWidth: "100%", minWidth: "288px" }}
                    >
                        <a href={instagramUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="block p-4 text-gray-500">
                            Lihat postingan ini di Instagram
                        </a>
                    </blockquote>
                    <button
                        type="button"
                        onClick={() => { setPlaying(null); setTimeout(() => { setPlaying("instagram"); setIgKey((k) => k + 1); }, 50); }}
                        className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                    >
                        <RotateCcw className="size-4" /> Putar Ulang
                    </button>
                </div>
            )}

            {/* Tombol kembali ke thumbnail (ganti video) */}
            <button
                type="button"
                onClick={() => setPlaying(null)}
                className="mt-0 flex w-full items-center justify-center gap-2 bg-slate-100 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200"
            >
                <RotateCcw className="size-3.5" /> Kembali ke daftar media
            </button>
        </div>
    );
}
