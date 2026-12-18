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
    driveId: string | null;
    gambarUrl: string | null;
};

const extractIgCode = (url: string | null): string | null => {
    if (!url) return null;
    const m = url.match(/instagram\.com\/(?:p|reel|tv|reels)\/([\w-]+)/);
    return m?.[1] ?? null;
};

/**
 * Grid berita — logika "hanya SATU video yang boleh berjalan".
 *
 * TAMPILAN (seperti semula, thumbnail/preview asli selalu terlihat):
 * - YouTube  : thumbnail asli + tombol play → 1x klik langsung autoplay.
 * - Instagram: iframe embed resmi SELALU terpasang (preview postingan asli),
 *              play native 1x klik di dalam embed.
 * - TikTok   : player resmi /player/v1, play native 1x klik.
 *
 * ATURAN BERHENTI OTOMATIS:
 * - Memutar video di kartu mana pun → video di kartu lain dihentikan
 *   (YouTube/TikTok di-pause/unmount, Instagram iframe di-remount kembali
 *   ke preview — satu-satunya cara menghentikan IG karena cross-origin).
 * - Mengklik kartu berita mana pun → video kartu lain ikut berhenti.
 * - Mengklik di luar semua kartu → semua video berhenti.
 * - TikTok selesai → player di-remount, tombol play muncul lagi.
 *
 * GOOGLE DRIVE (khusus):
 * - Player /preview Google Drive (iframe) punya UI bawaan besar & mengganggu
 *   di HP (tombol pause + panel kontrol di TENGAH layar) dan TIDAK BISA
 *   autoplay → harus klik 2x. Karena itu Drive TIDAK memakai iframe /preview,
 *   melainkan <video> NATIVE yang men-streaming file lewat proxy
 *   /api/drive-file → 1x klik kartu = LANGSUNG AUTOPLAY dengan kontrol
 *   native HP yang bersih (dan rasio asli video, tanpa bar hitam).
 * - Kartu menampilkan THUMBNAIL asli dari Drive lewat proxy
 *   /api/drive-thumbnail (TANPA tombol besar di tengah — cukup badge kecil
 *   di pojok), dengan kotak media mengikuti rasio asli → tidak terpotong.
 * - Jika thumbnail gagal dimuat (file belum publik) ATAU streaming video
 *   gagal (privat / Drive membalas HTML), kartu otomatis jatuh ke player
 *   /preview agar video tetap bisa diputar.
 *
 * Klik dua kali pada kartu = layar penuh; klik dua kali lagi = normal (Esc juga).
 */
export function BeritaGrid({ items }: { items: BeritaItem[] }) {
    const [activeId, setActiveId] = useState<string | null>(null);
    const [ttKeys, setTtKeys] = useState<Record<string, number>>({});
    const [igKeys, setIgKeys] = useState<Record<string, number>>({});
    const tiktokRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());
    const igRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());
    const driveRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());
    // Kartu IG yang videonya pernah benar-benar diputar (klik di dalam iframe)
    const playedIgsRef = useRef<Set<string>>(new Set());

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

    // ===== Deteksi klik di dalam iframe video (TikTok / Instagram / YouTube) =====
    // Klik di dalam iframe cross-origin TIDAK naik ke kartu (tidak memicu onClick
    // kartu), jadi frame video dideteksi lewat DUA mekanisme:
    //   a) event 'focus' capture pada elemen iframe
    //   b) window 'blur' + document.activeElement (teknik klasik, lebih andal:
    //      saat pengguna mengklik di dalam video, window utama kehilangan fokus
    //      dan activeElement berpindah ke iframe)
    // Hasilnya: klik pada frame video = klik pada kartu bersangkutan
    // → video kartu lain berhenti, kartu ini menjadi aktif.
    const findCardByIframe = (el: HTMLElement | null): string | null => {
        if (!el || el.tagName !== "IFRAME") return null;
        for (const [id, e] of tiktokRefs.current) { if (e === el) return id; }
        for (const [id, e] of igRefs.current) { if (e === el) return id; }
        for (const [id, e] of driveRefs.current) { if (e === el) return id; }
        return null;
    };

    const playIframeCard = useCallback((cardId: string) => {
        const it = items.find((i) => i.beritaId === cardId);
        if (it?.instagramUrl) playedIgsRef.current.add(cardId); // tandai pernah diputar
        reportPlaying(cardId);
    }, [items, reportPlaying]);

    useEffect(() => {
        const onFocusCapture = (e: FocusEvent) => {
            const id = findCardByIframe(e.target as HTMLElement | null);
            if (id) playIframeCard(id);
        };
        const onWinBlur = () => {
            const id = findCardByIframe(document.activeElement as HTMLElement | null);
            if (id) playIframeCard(id);
        };
        document.addEventListener("focus", onFocusCapture, true);
        window.addEventListener("blur", onWinBlur);
        return () => {
            document.removeEventListener("focus", onFocusCapture, true);
            window.removeEventListener("blur", onWinBlur);
        };
    }, [playIframeCard]);

    // ===== Satu video aktif → hentikan semua video lain =====
    // - TikTok lain: pause via API resmi (atau SEMUA TikTok jika tidak ada yang aktif)
    // - Instagram lain yang PERNAH diputar: iframe di-remount → kembali ke preview
    useEffect(() => {
        tiktokRefs.current.forEach((el, id) => {
            if (id !== activeId) {
                try { el.contentWindow?.postMessage({ type: "pause", value: undefined, "x-tiktok-player": true }, "*"); } catch { /* noop */ }
            }
        });
        setIgKeys((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const it of items) {
                if (
                    it.instagramUrl &&
                    it.beritaId !== activeId &&
                    playedIgsRef.current.has(it.beritaId) // hanya yang pernah diputar
                ) {
                    playedIgsRef.current.delete(it.beritaId); // reset: bisa diputar ulang nanti
                    next[it.beritaId] = (prev[it.beritaId] ?? 0) + 1;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
        // Google Drive: kartu tidak aktif → otomatis kembali ke thumbnail
        // (lihat efek isActive di BeritaCard → iframe /preview di-unmount,
        // video benar-benar berhenti tanpa perlu API apa pun).
    }, [activeId, items]);

    // ===== Klik di luar semua kartu → semua video berhenti =====
    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            const t = e.target as HTMLElement | null;
            if (t && t.closest("[data-berita-card]")) return;
            if (activeIdRef.current !== null) setActiveId(null);
        };
        document.addEventListener("click", onDocClick, true);
        return () => document.removeEventListener("click", onDocClick, true);
    }, []);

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
                    igRefs={igRefs}
                    driveRefs={driveRefs}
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
    igKey,
    ttKey,
    tiktokRefs,
    igRefs,
    driveRefs,
}: {
    item: BeritaItem;
    isActive: boolean;
    onPlaying: (id: string) => void;
    igKey: number;
    ttKey: number;
    tiktokRefs: React.RefObject<Map<string, HTMLIFrameElement>>;
    igRefs: React.RefObject<Map<string, HTMLIFrameElement>>;
    driveRefs: React.RefObject<Map<string, HTMLIFrameElement>>;
}) {
    const [ytPlaying, setYtPlaying] = useState(false);
    const [drivePlaying, setDrivePlaying] = useState(false);
    const [drivePosterError, setDrivePosterError] = useState(false);
    // Streaming native <video> gagal (file privat / Drive balas HTML) →
    // jatuh ke player /preview sebagai fallback terakhir
    const [driveVideoError, setDriveVideoError] = useState(false);
    // Rasio asli thumbnail/video Drive (mis. 4/3) — dipakai agar kotak media
    // mengikuti bentuk asli video sehingga TIDAK ada bar hitam samping/atas.
    const [driveRatio, setDriveRatio] = useState<number | null>(null);
    const driveImgRef = useRef<HTMLImageElement | null>(null);
    const { ref: cardRef, isFs, toggle } = useFullscreen();

    // YouTube & Google Drive berhenti (kembali ke thumbnail/poster) saat
    // kartu ini tidak aktif. Untuk Drive, iframe /preview di-unmount →
    // video benar-benar berhenti.
    useEffect(() => {
        if (!isActive) {
            setYtPlaying(false);
            setDrivePlaying(false);
            setDriveVideoError(false);
        }
    }, [isActive]);

    // Thumbnail Drive bisa saja SUDAH gagal/sukses memuat sebelum handler
    // onError/onLoad React terpasang (gambar dirender saat SSR, event terjadi
    // sebelum hidrasi). Cek sekali saat mount.
    useEffect(() => {
        const el = driveImgRef.current;
        if (!el) return;
        if (el.complete && el.naturalWidth === 0) setDrivePosterError(true);
        else if (el.complete && el.naturalWidth > 0) setDriveRatio(el.naturalWidth / el.naturalHeight);
    }, []);

    const onDriveImgLoad = () => {
        const el = driveImgRef.current;
        if (el && el.naturalWidth > 0) setDriveRatio(el.naturalWidth / el.naturalHeight);
    };

    const igCode = extractIgCode(item.instagramUrl);

    // Klik di mana saja pada kartu (termasuk area di sekitar frame video) →
    // stop semua video di kartu lain DAN langsung menjalankan video kartu ini
    // (untuk YouTube; IG/TikTok memakai play native di dalam embed-nya).
    const onCardClick = () => {
        onPlaying(item.beritaId);
        if (item.ytId) setYtPlaying(true);
        if (item.driveId) setDrivePlaying(true);
    };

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
    } else if (item.driveId && drivePlaying && isActive && !driveVideoError) {
        // Google Drive sedang diputar: <video> NATIVE streaming lewat proxy
        // /api/drive-file → 1x klik kartu = LANGSUNG play (autoplay), kontrol
        // native HP yang bersih (bukan UI besar Drive di tengah layar),
        // fullscreen tetap bisa lewat tombol native di dalam <video>.
        // Kotak mengikuti rasio asli (dari thumbnail/metadata video).
        media = isFs ? (
            <div className="flex h-[62vh] w-full items-center justify-center overflow-hidden bg-black">
                <div className="h-full max-w-full" style={{ aspectRatio: String(driveRatio ?? 16 / 9) }}>
                    <video
                        src={`/api/drive-file?id=${item.driveId}`}
                        title={item.judul}
                        controls
                        autoPlay
                        playsInline
                        preload="metadata"
                        className="h-full w-full"
                        onLoadedMetadata={(e) => {
                            const v = e.currentTarget;
                            if (v.videoWidth > 0) setDriveRatio(v.videoWidth / v.videoHeight);
                        }}
                        onError={() => setDriveVideoError(true)}
                    />
                </div>
            </div>
        ) : (
            <div className="w-full bg-black" style={{ aspectRatio: String(driveRatio ?? 16 / 9) }}>
                <video
                    src={`/api/drive-file?id=${item.driveId}`}
                    title={item.judul}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    className="h-full w-full"
                    onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        if (v.videoWidth > 0) setDriveRatio(v.videoWidth / v.videoHeight);
                    }}
                    onError={() => setDriveVideoError(true)}
                />
            </div>
        );
    } else if (item.driveId && drivePlaying && isActive && driveVideoError) {
        // Fallback terakhir: streaming gagal (privat/Drive balas HTML) →
        // pakai player /preview resmi Drive agar video tetap bisa diputar.
        media = (
            <div className="w-full bg-black" style={{ aspectRatio: String(driveRatio ?? 16 / 9) }}>
                <iframe
                    ref={(el) => {
                        if (el) driveRefs.current?.set(item.beritaId, el);
                        else driveRefs.current?.delete(item.beritaId);
                    }}
                    src={`https://drive.google.com/file/d/${item.driveId}/preview`}
                    title={item.judul}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    className="h-full w-full border-0"
                />
            </div>
        );
    } else if (item.driveId) {
        // Google Drive: thumbnail ASLI dari Drive sebagai poster + tombol play.
        // Kotak poster mengikuti rasio asli thumbnail (dari onLoad) → gambar
        // penuh terlihat, TIDAK TERPOTONG dan TANPA bar hitam. Jika thumbnail
        // gagal dimuat (file belum publik), otomatis jatuh ke player /preview.
        media = isFs ? (
            <div className="group flex h-[62vh] w-full items-center justify-center overflow-hidden bg-black">
                <div className="relative h-full max-w-full" style={{ aspectRatio: String(driveRatio ?? 16 / 9) }}>
                    {drivePosterError ? (
                        <iframe
                            ref={(el) => {
                                if (el) driveRefs.current?.set(item.beritaId, el);
                                else driveRefs.current?.delete(item.beritaId);
                            }}
                            src={`https://drive.google.com/file/d/${item.driveId}/preview`}
                            title={item.judul}
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            className="h-full w-full border-0"
                        />
                    ) : (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                ref={driveImgRef}
                                src={`/api/drive-thumbnail?id=${item.driveId}`}
                                alt={item.judul}
                                onLoad={onDriveImgLoad}
                                onError={() => setDrivePosterError(true)}
                                className="h-full w-full object-contain"
                                loading="lazy"
                            />
                            <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                                <PlayCircle className="size-3.5" /> Video
                            </span>
                        </>
                    )}
                </div>
            </div>
        ) : (
            <div
                className="group relative block w-full overflow-hidden bg-black"
                style={{ aspectRatio: String(driveRatio ?? 16 / 9) }}
            >
                {drivePosterError ? (
                    <iframe
                        ref={(el) => {
                            if (el) driveRefs.current?.set(item.beritaId, el);
                            else driveRefs.current?.delete(item.beritaId);
                        }}
                        src={`https://drive.google.com/file/d/${item.driveId}/preview`}
                        title={item.judul}
                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                        className="h-full w-full border-0"
                    />
                ) : (
                    <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            ref={driveImgRef}
                            src={`/api/drive-thumbnail?id=${item.driveId}`}
                            alt={item.judul}
                            onLoad={onDriveImgLoad}
                            onError={() => setDrivePosterError(true)}
                            className="h-full w-full object-contain"
                            loading="lazy"
                        />
                        <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                            <PlayCircle className="size-3.5" /> Video
                        </span>
                    </>
                )}
            </div>
        );
    } else if (igCode) {
        // Instagram: iframe embed SELALU terpasang — preview postingan asli
        // (bukan logo), play native 1x klik di dalam embed. Saat video lain
        // aktif, igKey bertambah → iframe di-remount → video IG berhenti.
        media = (
            <div className={isFs ? "h-[62vh] bg-white flex items-center justify-center" : "bg-white min-h-[400px] flex items-center justify-center"}>
                <iframe
                    key={igKey}
                    ref={(el) => {
                        if (el) igRefs.current?.set(item.beritaId, el);
                        else igRefs.current?.delete(item.beritaId);
                    }}
                    src={`https://www.instagram.com/${igCode.startsWith("/") ? igCode : `/p/${igCode}`}/embed/captioned`}
                    title={item.judul}
                    allow="encrypted-media; picture-in-picture; fullscreen"
                    className="w-full min-h-[400px] border-0"
                />
            </div>
        );
    } else if (item.gambarUrl) {
        // Gambar berita (upload blob / link gambar Google Drive):
        // ditampilkan pada rasio ASLINYA — tidak terpotong, tanpa bar hitam.
        media = isFs ? (
            <div className="flex h-[62vh] w-full items-center justify-center overflow-hidden bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.gambarUrl} alt={item.judul} className="max-h-full max-w-full object-contain" loading="lazy" />
            </div>
        ) : (
            <div className="overflow-hidden bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.gambarUrl} alt={item.judul} className="w-full" loading="lazy" />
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
            onClick={onCardClick}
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
