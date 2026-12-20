"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

/**
 * SplashScreen — animasi pembuka "Selamat Datang di Desa Sukamaju"
 * dengan logo 3D glass/metalik + teks berkilau.
 *
 * Behavior:
 *   - Tampil sekali per browser session (pakai sessionStorage)
 *   - Auto-dismiss setelah 3.5 detik (fade out 0.6 detik)
 *   - Click di mana saja untuk skip
 *   - Tidak mengubah warna dasar logo (hanya tambah layer gloss + shadow di atasnya)
 *
 * PENTING: default `show = true` supaya SSR langsung render splash overlay.
 * Sebelumnya `show = false` → SSR render beranda dulu → client hydrate → splash
 * muncul belakangan (beranda kelihatan dulu sebelum splash). Dengan `show = true`,
 * splash sudah ada di HTML response dari server → browser langsung tampil splash
 * tanpa flash beranda.
 *
 * useEffect cek sessionStorage: kalau sudah pernah tampil di session ini,
 * langsung set `show = false` (splash hilang cepat, tidak ada animasi).
 */
export function SplashScreen() {
  // Default true supaya SSR + initial client render langsung tampilkan splash.
  // useEffect akan cek sessionStorage dan hide kalau sudah pernah tampil.
  const [show, setShow] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Cek apakah sudah ditampilkan di session ini
    const already = sessionStorage.getItem("splash-shown");
    if (already === "1") {
      // Sudah pernah tampil di session ini → hide splash cepat (tanpa animasi).
      setShow(false);
      document.body.style.overflow = "";
      return;
    }

    // Belum pernah tampil → lock scroll + set timer untuk fade out.
    document.body.style.overflow = "hidden";

    const startFadeTimer = setTimeout(() => {
      setFading(true);
    }, 3500); // tampil 3.5 detik, lalu fade out

    const removeTimer = setTimeout(() => {
      setShow(false);
      document.body.style.overflow = "";
      sessionStorage.setItem("splash-shown", "1");
    }, 4200); // 3.5s + 0.7s fade out

    return () => {
      clearTimeout(startFadeTimer);
      clearTimeout(removeTimer);
      document.body.style.overflow = "";
    };
  }, []);

  // Skip handler
  const handleSkip = () => {
    setFading(true);
    setTimeout(() => {
      setShow(false);
      document.body.style.overflow = "";
      sessionStorage.setItem("splash-shown", "1");
    }, 600);
  };

  // Generate particles di client-side only (useEffect) supaya tidak hydration mismatch.
  // Kalau di-generate saat render, server & client punya random value beda → error hydration.
  const [particles, setParticles] = useState<Array<{ left: number; delay: number; duration: number; size: number }>>([]);
  useEffect(() => {
    if (!show) return;
    setParticles(
      Array.from({ length: 12 }, () => ({
        left: Math.random() * 100,
        delay: Math.random() * 6,
        duration: 6 + Math.random() * 4,
        size: 2 + Math.random() * 3,
      }))
    );
  }, [show]);

  if (!show) return null;

  return (
    <div
      className={`splash-overlay ${fading ? "is-fading" : ""}`}
      onClick={handleSkip}
      role="dialog"
      aria-label="Selamat Datang"
      aria-modal="true"
    >
      {/* Partikel latar — di-render dari state (client-only) supaya tidak hydration mismatch */}
      {particles.map((p, i) => (
        <span
          key={i}
          className="splash-particle"
          style={{
            left: `${p.left}%`,
            bottom: "-10px",
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}

      {/* Konten tengah */}
      <div className="relative z-10 flex flex-col items-center px-6">
        {/* Logo 3D — wrapper untuk animasi masuk (zoom+bounce), inner untuk animasi swing */}
        <div className="splash-logo-wrapper">
          <div className="splash-logo-inner">
            <div className="splash-logo-glow" />
            <Image
              src="/logo-kab-bogor.png"
              alt="Logo Kab. Bogor"
              width={180}
              height={180}
              className="splash-logo-3d"
              priority
            />
            <div className="splash-logo-gloss" />
            <div className="splash-logo-shine" />
          </div>
        </div>

        {/* Teks — 3 baris: Selamat Datang / di Desa Digital / Desa Sukamaju */}
        <div className="splash-text-wrapper">
          <h1 className="splash-text-main">
            Selamat Datang
          </h1>
          <h2 className="splash-text-main" style={{ fontSize: "clamp(1.25rem, 3.5vw, 2rem)", marginTop: "0.25rem" }}>
            di Desa Digital
          </h2>
          <h2 className="splash-text-main" style={{ fontSize: "clamp(1.25rem, 3.5vw, 2rem)", marginTop: "0.25rem" }}>
            Desa Sukamaju
          </h2>
          <p className="splash-text-sub">
            Kec. Cibungbulang · Kab. Bogor
          </p>
        </div>
      </div>

      {/* Hint skip */}
      <div className="splash-skip-hint" onClick={handleSkip}>
        Klik untuk lewati →
      </div>
    </div>
  );
}
