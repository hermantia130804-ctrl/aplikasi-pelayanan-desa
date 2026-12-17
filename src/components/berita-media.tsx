"use client";

import { useEffect, useRef, useState } from "react";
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
 * - YouTube: thumbnail + tombol play (autoplay hanya SETELAH diklik)
 * - TikTok: player resmi /player/v1 (thumbnail asli, play native 1x klik);
 *   mulai/selesai dideteksi lewat postMessage onStateChange.
 *   Saat video selesai (value 0) player di-remount → tombol play muncul lagi.
 * - Instagram: iframe /embed (preview postingan asli, play native 1x klik).
 *   Klik pada video dideteksi lewat window-blur + activeElement (iframe fokus).
 *   Jika video sudah aktif lalu diklik lagi (mis. setelah selesai) → di-reset,
 *   sehingga tombol play muncul lagi dan bisa diputar ulang.
 */
export function BeritaGrid({ items }: { items: BeritaItem[] }) {
    const [activeId, setActiveId] = useState<string | null>(null);
    const [igKeys, setIgKeys] = useState<Record<string, number>>({});
    const [ttKeys, setTtKeys] = useState<Record<string, number>>({});
    const tiktokRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());
    const allIframeRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());

    const reportPlaying = (id: string) => {
        setActiveId((cur) => (cur === id ? cur : id));
    };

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
    }, [items]);

    // ===== Deteksi klik di dalam iframe (Instagram / YouTube native) =====
    // Setiap klik di dalam iframe membuat elemen iframe menerima fokus.
    // Event 'focus' dengan capture terpicu SETIAP kali klik (termasuk klik ulang
    // pada iframe yang sama, mis. setelah video selesai).
    useEffect(() => {
        const onFocusCapture = (e: FocusEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t || t.tagName !== "IFRAME") return;
            let cardId: string | null = null;
            for (const [id, el] of allIframeRefs.current) {
                if (el === t) { cardId = id; break; }
            }
            if (!cardId) return;
            if (activeIdRef.current === cardId) {
                // Klik lagi pada video IG yang sedang aktif (mis. setelah selesai) → reset
                for (const it of items) {
                    if (it.beritaId === cardId && it.instagramUrl) {
                        setIgKeys((prev) => ({ ...prev, [cardId as string]: (prev[cardId as string] ?? 0) + 1 }));
                    }
                }
            } else {
                reportPlaying(cardId);
            }
        };
        document.addEventListener("focus", onFocusCapture, true);
        return () => document.removeEventListener("focus", onFocusCapture, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items]);

    // ===== Instagram: tombol play muncul lagi setelah video habis =====
    // IG tidak bisa mendeteksi "video selesai" (cross-origin). Solusinya:
    // saat user klik di halaman (di luar video IG) dan video IG sedang aktif,
    // iframe di-reset → kembali ke preview dengan tombol play → bisa diputar ulang.
    useEffect(() => {
        const onWinFocus = () => {
            const id = activeIdRef.current;
            if (!id) return;
            for (const it of items) {
                if (it.beritaId === id && it.instagramUrl) {
                    setIgKeys((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
                }
            }
        };
        window.addEventListener("focus", onWinFocus);
        return () => window.removeEventListener("focus", onWinFocus);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items]);

    // ===== Saat satu video aktif → hentikan semua video lain =====
    useEffect(() => {
        if (activeId === null) return;
        // pause semua TikTok lain via API resmi
        tiktokRefs.current.forEach((el, id) => {
            if (id !== activeId) {
                try { el.contentWindow?.postMessage({ type: "pause", value: undefined, "x-tiktok-player": true }, "*"); } catch { /* noop */ }
            }
        });
        // reset semua Instagram lain → kembali ke preview (video berhenti)
        setIgKeys((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const it of items) {
                if (it.instagramUrl && it.beritaId !== activeId) {
                    next[it.beritaId] = (prev[it.beritaId] ?? 0) + 1;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeId]);

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((b) => (
                <BeritaCard
                    key={b.beritaId}
                    item={b}
                    isActive={activeId === b.beritaId}
                    onPlaying={reportPlaying}
                    igKey={igKeys[b.beritaId] ?? 0}
                    ttKey={ttKeys[b.beritaId] ?? 0}
                    tiktokRefs={tiktokRefs}
                    allIframeRefs={allIframeRefs}
                />
            ))}
        </div>
    );
}

function BeritaCard({
    item,
    isActive,
    onPlaying,
    igKey,
    ttKey,
    tiktokRefs,
    allIframeRefs,
}: {
    item: BeritaItem;
    isActive: boolean;
    onPlaying: (id: string) => void;
    igKey: number;
    ttKey: number;
    tiktokRefs: React.RefObject<Map<string, HTMLIFrameElement>>;
    allIframeRefs: React.RefObject<Map<string, HTMLIFrameElement>>;
}) {
    const [ytPlaying, setYtPlaying] = useState(false);

    // YouTube berhenti (kembali ke thumbnail) saat video lain yang aktif
    useEffect(() => {
        if (!isActive) setYtPlaying(false);
    }, [isActive]);

    const igCode = extractIgCode(item.instagramUrl);

    // ===== Media =====
    let media: React.ReactNode;

    if (ytPlaying && item.ytId) {
        media = (
            <div className="aspect-video bg-black">
                <iframe
                    ref={(el) => {
                        if (el) allIframeRefs.current?.set(item.beritaId, el);
                        else allIframeRefs.current?.delete(item.beritaId);
                    }}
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
            <div className="aspect-video bg-black">
                <iframe
                    key={ttKey}
                    ref={(el) => {
                        if (el) {
                            tiktokRefs.current?.set(item.beritaId, el);
                            allIframeRefs.current?.set(item.beritaId, el);
                        } else {
                            tiktokRefs.current?.delete(item.beritaId);
                            allIframeRefs.current?.delete(item.beritaId);
                        }
                    }}
                    src={`https://www.tiktok.com/player/v1/${item.tiktokId}?autoplay=0&loop=0&rel=0`}
                    title={item.judul}
                    allow="encrypted-media; picture-in-picture; fullscreen"
                    className="w-full h-full border-0"
                />
            </div>
        );
    } else if (igCode) {
        // Instagram: iframe embed — preview postingan asli + play native (1x klik)
        media = (
            <div className="bg-white min-h-[400px] flex items-center justify-center">
                <iframe
                    key={igKey}
                    ref={(el) => {
                        if (el) allIframeRefs.current?.set(item.beritaId, el);
                        else allIframeRefs.current?.delete(item.beritaId);
                    }}
                    src={`https://www.instagram.com/${igCode.startsWith("/") ? igCode : `/p/${igCode}`}/embed/captioned`}
                    title={item.judul}
                    allow="encrypted-media; picture-in-picture; fullscreen"
                    className="w-full min-h-[400px] border-0"
                />
            </div>
        );
    } else if (item.gambarUrl) {
        media = (
            <div className="aspect-video overflow-hidden bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.gambarUrl} alt={item.judul} className="w-full h-full object-cover" loading="lazy" />
            </div>
        );
    } else {
        media = (
            <div className="aspect-video bg-indigo-100 flex items-center justify-center">
                <Newspaper className="size-12 text-indigo-300" />
            </div>
        );
    }

    return (
        <article className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
            {media}
            <div className="p-4">
                <span className="inline-block bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full mb-2">
                    Kegiatan
                </span>
                <h3 className="font-bold text-base mb-1">{item.judul}</h3>
                <p className="text-sm text-muted-foreground line-clamp-3 whitespace-pre-line">{item.isi}</p>
                <div className="text-xs text-gray-400 mt-3">
                    🗓️ {new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(item.tanggal))}
                </div>
            </div>
        </article>
    );
}
