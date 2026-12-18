"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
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
            <div className={`mb-6 grid gap-2 ${daftarAktif ? "grid-cols-2" : "grid-cols-1"}`}>
                <Button
                    variant={tab === "masuk" ? "default" : "outline"}
                    onClick={() => setTab("masuk")}
                >
                    Masuk
                </Button>
                {daftarAktif && (
                    <Button
                        variant={tab === "daftar" ? "default" : "outline"}
                        onClick={() => setTab("daftar")}
                    >
                        Daftar
                    </Button>
                )}
            </div>
            {tab === "masuk" ? <SignInForm /> : <SignUpForm />}
        </div>
    );
}
