"use client";

import { useState } from "react";
import { SignInForm } from "@/components/sign-in-form";
import { SignUpForm } from "@/components/sign-up-form";

type AuthTabsProps = {
    initialTab?: "masuk" | "daftar";
    /** false = admin menonaktifkan pendaftaran → tab Daftar disembunyikan (login tetap ada) */
    daftarAktif?: boolean;
};

export function AuthTabs({ initialTab = "masuk", daftarAktif = true }: AuthTabsProps) {
    const [tab, setTab] = useState<"masuk" | "daftar">(daftarAktif ? initialTab : "masuk");

    return (
        <div className="w-full">
            {/* Tab teks tipis (bukan tombol) supaya tidak menyerupai tombol submit "Masuk" di bawahnya */}
            <div className={`mb-6 flex items-center justify-center gap-8 border-b ${daftarAktif ? "" : "hidden"}`}>
                <button
                    type="button"
                    onClick={() => setTab("masuk")}
                    className={`-mb-px border-b-2 px-1 pb-2.5 pt-1 text-sm font-semibold transition-colors ${
                        tab === "masuk"
                            ? "border-primary text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                >
                    Masuk
                </button>
                {daftarAktif && (
                    <button
                        type="button"
                        onClick={() => setTab("daftar")}
                        className={`-mb-px border-b-2 px-1 pb-2.5 pt-1 text-sm font-semibold transition-colors ${
                            tab === "daftar"
                                ? "border-primary text-foreground"
                                : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                    >
                        Daftar
                    </button>
                )}
            </div>
            {tab === "masuk" ? <SignInForm /> : <SignUpForm />}
        </div>
    );
}
