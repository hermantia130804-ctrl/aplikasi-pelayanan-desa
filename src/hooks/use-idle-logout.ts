"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

const IDLE_MS = 10 * 60 * 1000; // 10 menit
const WARNING_BEFORE_MS = 60 * 1000; // peringatan 1 menit sebelum logout
const CHECK_INTERVAL_MS = 5 * 1000; // cek tiap 5 detik

const EVENTS = [
    "mousemove",
    "mousedown",
    "keydown",
    "scroll",
    "touchstart",
    "touchmove",
    "touchend",
    "click",
    "wheel",
    "pointerdown",
];

export function useIdleLogout(enabled: boolean) {
    const lastActivityRef = useRef<number>(Date.now());
    const isLoggingOutRef = useRef(false);
    const warningShownRef = useRef(false);

    useEffect(() => {
        if (!enabled) return;

        const markActive = () => {
            if (isLoggingOutRef.current) return;
            lastActivityRef.current = Date.now();
            warningShownRef.current = false;
        };

        const doLogout = async () => {
            if (isLoggingOutRef.current) return;
            isLoggingOutRef.current = true;
            toast.info("Anda keluar otomatis karena tidak ada aktivitas selama 10 menit.");

            // Panggil API signout (lebih reliable dari server action dynamic import)
            try {
                await fetch("/api/auth/signout", { method: "POST" });
            } catch (e) {
                console.error("Idle logout: fetch signout gagal", e);
            }

            // SELALU redirect — tidak peduli fetch berhasil atau gagal
            window.location.href = "/masuk";
        };

        const checkIdle = () => {
            if (isLoggingOutRef.current) return;
            const now = Date.now();
            const idleFor = now - lastActivityRef.current;

            // Peringatan 1 menit sebelum logout
            if (
                idleFor >= IDLE_MS - WARNING_BEFORE_MS &&
                idleFor < IDLE_MS &&
                !warningShownRef.current
            ) {
                warningShownRef.current = true;
                toast.warning(
                    "Anda akan keluar otomatis dalam 1 menit karena tidak ada aktivitas. Klik di mana saja untuk memperpanjang sesi."
                );
            }

            // Idle lebih dari 10 menit -> logout
            if (idleFor >= IDLE_MS) {
                doLogout();
            }
        };

        // Pasang listener event user interaction
        EVENTS.forEach((e) => {
            window.addEventListener(e, markActive, { passive: true });
        });

        // Saat tab visible lagi (user balik dari background)
        const onVisibility = () => {
            if (document.visibilityState === "visible") {
                checkIdle();
            }
        };
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("focus", checkIdle);

        // Backup: pageshow (bfcache restoration)
        const onPageShow = (e: PageTransitionEvent) => {
            if (e.persisted) checkIdle();
        };
        window.addEventListener("pageshow", onPageShow);

        // Interval check
        const intervalId = window.setInterval(checkIdle, CHECK_INTERVAL_MS);

        return () => {
            window.clearInterval(intervalId);
            EVENTS.forEach((e) => window.removeEventListener(e, markActive));
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("focus", checkIdle);
            window.removeEventListener("pageshow", onPageShow);
        };
    }, [enabled]);
}

