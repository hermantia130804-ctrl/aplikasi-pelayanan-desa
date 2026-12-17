"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { PlayCircle, Newspaper } from "lucide-react";

export type BeritaItem = {
    beritaId: string;
    judul: string;
    isi: string;
    tanggal: string; // ISO date string
    ytId: string | null;
    tiktokId: string | null;
    instagramUrl: string | null;
    gambarUrl: string | null;
};

const extractIgCode = (url: string | null): string | null => {
    if (!url) return null;
    const m = url.match(/instagram\.com\/(?:p|reel|tv|reels)\/([\w-]+)/);
    return m?.[1] ?? null;
};

/**
 * Grid berita dengan logika "hanya SATU video yang boleh berjalan".
 *
 * Prinsip: hanya kartu AKTIF yang memasang iframe video (click-to-load).
 * - YouTube : thumbnail + tombol play → klik = iframe autoplay.
 * - Instagram: preview + tombol play → klik = iframe embed.
 * - TikTok   : player resmi (thumbnail asli, play native 1x klik).
 *
 * Karena iframe hanya ada di kartu aktif, berpindah video (YouTube ↔ Instagram
 * ↔ TikTok) otomatis MENGHENTIKAN video sebelumnya: iframe lama di-unmount,
 * kartunya kembali ke preview/thumbnail dengan tombol play.
 *
 * Klik dua kali (double-click) pada kartu berita = mode layar penuh sesuai
 * device (Fullscreen API). Klik dua kali lagi = kembali normal (juga Esc).
 */
export function BeritaGrid({ items }: { items: BeritaItem[] }) {
    const [activeId, setActiveId] = useState<string | null>(null);
    const [ttKeys, setTtKeys] = useState<Record<string, number>>({});
    const tiktokRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());

    const reportPlaying = useCallback((id: string) => {
        setActiveId((cur) => (cur === id ? cur : id));
    }, []);

    const activeIdRef = useRef<string | null>(null);
    activeIdRef.current = activeId;

    // ===== Deteksi dari TikTok player API (postMessage resmi) =====
    useEffect(() => {
        const onMsg = (e: MessageEvent) => {
            const d = e.data as { type?: string; value?: number | string; "x-tiktok-player"?: boolean } | null;
            if (!d || d["x-tiktok-player"] !== true) return;
            let cardId: string | null = null;
            for (const [id, el] of tiktokRefs.current) {
                if (el.contentWindow === e.source) { cardId = id; break; }
            }
            if (!cardId) return;
            if (d.type === "onStateChange" && d.value === 1) {
                // TikTok mulai diputar → jadikan video aktif (yang lain berhenti)
                reportPlaying(cardId);
            } else if (d.type === "onStateChange" && d.value === 0) {
                // TikTok selesai → remount supaya tombol play muncul lagi
                setTtKeys((prev) => ({ ...prev, [cardId as string]: (prev[cardId as string] ?? 0) + 1 }));
            }
        };
        window.addEventListener("message", onMsg);
        return () => window.removeEventListener("message", onMsg);
    }, [reportPlaying]);

    // ===== Deteksi klik di dalam iframe TikTok (play native) =====
    // Klik pada iframe memindahkan fokus ke iframe → event 'focus' capture.
    useEffect(() => {
        const onFocusCapture = (e: FocusEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t || t.tagName !== "IFRAME") return;
            for (const [id, el] of tiktokRefs.current) {
                if (el === t) { reportPlaying(id); return; }
            }
        };
        document.addEventListener("focus", onFocusCapture, true);
        return () => document.removeEventListener("focus", onFocusCapture, true);
    }, [reportPlaying]);

    // ===== Instagram aktif + klik di luar iframe-nya → kembali ke preview =====
    // IG tidak bisa di-pause lewat API (cross-origin), jadi satu-satunya cara
    // menghentikannya adalah melepas iframe (unmount) → tombol play muncul lagi.
    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            const id = activeIdRef.current;
            if (!id) return;
            const ig = items.find((it) => it.beritaId === id && it.instagramUrl && !it.ytId && !it.tiktokId);
            if (!ig) return;
            const t = e.target as HTMLElement | null;
            if (t && t.closest(`[data-berita-card="${id}"]`)) return; // klik di kartunya sendiri
            setActiveId(null); // lepas iframe → video IG berhenti, preview kembali
        };
        document.addEventListener("click", onDocClick, true);
        return () => document.removeEventListener("click", onDocClick, true);
    }, [items]);

    // ===== Saat satu video aktif → hentikan semua TikTok lain =====
    useEffect(() => {
        if (activeId === null) return;
        tiktokRefs.current.forEach((el, id) => {
            if (id !== activeId) {
                try { el.contentWindow?.postMessage({ type: "pause", value: undefined, "x-tiktok-player": true }, "*"); } catch { /* noop */ }
            }
        });
    }, [activeId]);

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((b) => (
                <BeritaCard
                    key={b.beritaId}
                    item={b}
                    isActive={activeId === b.beritaId}
                    onPlaying={reportPlaying}
                    ttKey={ttKeys[b.beritaId] ?? 0}
                    tiktokRefs={tiktokRefs}
                />
            ))}
        </div>
    );
}

function useFullscreen() {
    const [isFs, setIsFs] = useState(false);
    const ref = useRef<HTMLElement | null>(null);

    useEffect(() => {
        const onChange = () => setIsFs(document.fullscreenElement === ref.current);
        document.addEventListener("fullscreenchange", onChange);
        return () => document.removeEventListener("fullscreenchange", onChange);
    }, []);

    const toggle = useCallback(() => {
        const el = ref.current;
        if (!el) return;
        const anyEl = el as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
        const anyDoc = document as Document & { webkitExitFullscreen?: () => Promise<void>; webkitFullscreenElement?: Element | null };
        if (document.fullscreenElement || anyDoc.webkitFullscreenElement) {
            if (document.exitFullscreen) void document.exitFullscreen();
            else anyDoc.webkitExitFullscreen?.();
        } else {
            if (el.requestFullscreen) void el.requestFullscreen();
            else anyEl.webkitRequestFullscreen?.();
        }
    }, []);

    return { ref, isFs, toggle };
}

function BeritaCard({
    item,
    isActive,
    onPlaying,
    ttKey,
    tiktokRefs,
}: {
    item: BeritaItem;
    isActive: boolean;
    onPlaying: (id: string) => void;
    ttKey: number;
    tiktokRefs: React.RefObject<Map<string, HTMLIFrameElement>>;
}) {
    const [ytPlaying, setYtPlaying] = useState(false);
    const [igPlaying, setIgPlaying] = useState(false);
    const { ref: cardRef, isFs, toggle } = useFullscreen();

    const igCode = extractIgCode(item.instagramUrl);

    // Kartu tidak aktif → video berhenti (iframe dilepas, kembali ke preview)
    useEffect(() => {
        if (!isActive) {
            setYtPlaying(false);
            setIgPlaying(false);
        }
    }, [isActive]);

    // ===== Media =====
    let media: React.ReactNode;

    if (ytPlaying && item.ytId && isActive) {
        media = (
            <div className={isFs ? "h-[62vh] bg-black" : "aspect-video bg-black"}>
                <iframe
                    src={`https://www.youtube.com/embed/${item.ytId}?autoplay=1&playsinline=1&rel=0&enablejsapi=1`}
                    title={item.judul}
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen; autoplay"
                    allowFullScreen
                    className="w-full h-full border-0"
                />
            </div>
        );
    } else if (item.ytId) {
        media = (
            <button
                type="button"
                onClick={() => { onPlaying(item.beritaId); setYtPlaying(true); }}
                className="group relative block w-full aspect-video overflow-hidden bg-black"
                aria-label={`Putar video: ${item.judul}`}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${item.ytId}/hqdefault.jpg`} alt={item.judul} className="w-full h-full object-cover" loading="lazy" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/50">
                    <PlayCircle className="size-14 text-white drop-shadow-lg transition-transform group-hover:scale-110" />
                </span>
            </button>
        );
    } else if (item.tiktokId) {
        // TikTok: player resmi — thumbnail asli + play native (1x klik langsung jalan)
        media = (
            <div className={isFs ? "h-[62vh] bg-black" : "aspect-video bg-black"}>
                <iframe
                    key={ttKey}
                    ref={(el) => {
                        if (el) tiktokRefs.current?.set(item.beritaId, el);
                        else tiktokRefs.current?.delete(item.beritaId);
                    }}
                    src={`https://www.tiktok.com/player/v1/${item.tiktokId}?autoplay=0&loop=0&rel=0`}
                    title={item.judul}
                    allow="encrypted-media; picture-in-picture; fullscreen"
                    className="w-full h-full border-0"
                />
            </div>
        );
    } else if (igCode) {
        if (igPlaying && isActive) {
            // Instagram: iframe embed dipasang HANYA saat kartu aktif (klik play)
            media = (
                <div className={isFs ? "h-[62vh] bg-white flex items-center justify-center" : "bg-white min-h-[400px] flex items-center justify-center"}>
                    <iframe
                        src={`https://www.instagram.com/${igCode.startsWith("/") ? igCode : `/p/${igCode}`}/embed/captioned`}
                        title={item.judul}
                        allow="encrypted-media; picture-in-picture; fullscreen"
                        className="w-full min-h-[400px] border-0"
                    />
                </div>
            );
        } else {
            // Preview Instagram + tombol play (iframe belum dipasang)
            media = (
                <button
                    type="button"
                    onClick={() => { onPlaying(item.beritaId); setIgPlaying(true); }}
                    className="group relative flex w-full min-h-[400px] flex-col items-center justify-center gap-3 overflow-hidden"
                    style={{ background: "linear-gradient(45deg, #f9ce34 0%, #ee2a7b 50%, #6228d7 100%)" }}
                    aria-label={`Putar video Instagram: ${item.judul}`}
                >
                    <svg viewBox="0 0 24 24" className="size-12 text-white/90" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="5" />
                        <circle cx="12" cy="12" r="4.2" />
                        <circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none" />
                    </svg>
                    <span className="text-sm font-semibold text-white/95">Instagram</span>
                    <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
                        <PlayCircle className="size-14 text-white drop-shadow-lg transition-transform group-hover:scale-110" />
                    </span>
                </button>
            );
        }
    } else if (item.gambarUrl) {
        media = (
            <div className={isFs ? "h-[62vh] overflow-hidden bg-gray-100" : "aspect-video overflow-hidden bg-gray-100"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.gambarUrl} alt={item.judul} className="w-full h-full object-cover" loading="lazy" />
            </div>
        );
    } else {
        media = (
            <div className={isFs ? "h-[62vh] bg-indigo-100 flex items-center justify-center" : "aspect-video bg-indigo-100 flex items-center justify-center"}>
                <Newspaper className="size-12 text-indigo-300" />
            </div>
        );
    }

    return (
        <article
            ref={cardRef as React.RefObject<HTMLElement>}
            data-berita-card={item.beritaId}
            onDoubleClick={toggle}
            title="Klik dua kali untuk layar penuh / normal"
            className={
                isFs
                    ? "bg-white rounded-xl overflow-auto shadow-lg cursor-zoom-out flex flex-col"
                    : "bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
            }
        >
            {media}
            <div className={isFs ? "p-6 max-w-3xl w-full mx-auto" : "p-4"}>
                <span className="inline-block bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full mb-2">
                    Kegiatan
                </span>
                <h3 className={isFs ? "font-bold text-xl mb-2" : "font-bold text-base mb-1"}>{item.judul}</h3>
                {/* Isi berita ditampilkan FULL (fleksibel mengikuti panjang teks) */}
                <p className={`text-sm text-muted-foreground whitespace-pre-line ${isFs ? "text-base leading-relaxed" : ""}`}>
                    {item.isi}
                </p>
                <div className="text-xs text-gray-400 mt-3">
                    🗓️ {new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(item.tanggal))}
                </div>
                {isFs && (
                    <button
                        type="button"
                        onClick={toggle}
                        className="mt-4 text-sm font-medium text-emerald-700 underline underline-offset-2"
                    >
                        ✕ Tutup layar penuh
                    </button>
                )}
            </div>
        </article>
    );
}
