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
 * Komponen ini hanya render di sisi client (no SSR), jadi aman untuk splash.
 */
export function SplashScreen() {
  const [show, setShow] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    // Cek apakah sudah ditampilkan di session ini
    if (typeof window === "undefined") return;
    const already = sessionStorage.getItem("splash-shown");
    if (already === "1") return;

    setShow(true);
    document.body.style.overflow = "hidden"; // lock scroll saat splash aktif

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

  if (!show) return null;

  // Generate 12 partikel dengan posisi & delay acak
  const particles = Array.from({ length: 12 }, (_, i) => {
    const left = Math.random() * 100;
    const delay = Math.random() * 6;
    const duration = 6 + Math.random() * 4;
    const size = 2 + Math.random() * 3;
    return (
      <span
        key={i}
        className="splash-particle"
        style={{
          left: `${left}%`,
          bottom: "-10px",
          width: `${size}px`,
          height: `${size}px`,
          animationDelay: `${delay}s`,
          animationDuration: `${duration}s`,
        }}
      />
    );
  });

  return (
    <div
      className={`splash-overlay ${fading ? "is-fading" : ""}`}
      onClick={handleSkip}
      role="dialog"
      aria-label="Selamat Datang"
      aria-modal="true"
    >
      {/* Partikel latar */}
      {particles}

      {/* Konten tengah */}
      <div className="relative z-10 flex flex-col items-center px-6">
        {/* Logo 3D */}
        <div className={`splash-logo-wrapper ${fading ? "" : "is-breathing"}`}>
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

        {/* Teks */}
        <div className="splash-text-wrapper">
          <h1 className="splash-text-main">
            Selamat Datang
          </h1>
          <h2 className="splash-text-main" style={{ fontSize: "clamp(1.25rem, 3.5vw, 2rem)", marginTop: "0.25rem" }}>
            di Desa Sukamaju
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
