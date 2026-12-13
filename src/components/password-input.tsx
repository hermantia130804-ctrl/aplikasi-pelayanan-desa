"use client";

import { Eye, EyeOff, Check, X } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";

type PasswordInputProps = React.ComponentProps<"input"> & {
    placeholder?: string;
    /** Kalau true, tampilkan notifikasi syarat password di bawah input. */
    showRequirements?: boolean;
};

/**
 * Validasi syarat password:
 * - Minimal 8 karakter
 * - Huruf besar (A-Z)
 * - Huruf kecil (a-z)
 * - Angka (0-9)
 * - Simbol (!@#$%^&*...)
 */
function checkPasswordRequirements(password: string) {
    return {
        length: password.length >= 8,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /\d/.test(password),
        symbol: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password),
    };
}

const REQUIREMENT_LABELS: Array<{ key: keyof ReturnType<typeof checkPasswordRequirements>; label: string }> = [
    { key: "length", label: "Minimal 8 karakter" },
    { key: "uppercase", label: "Huruf besar (A-Z)" },
    { key: "lowercase", label: "Huruf kecil (a-z)" },
    { key: "number", label: "Angka (0-9)" },
    { key: "symbol", label: "Simbol (!@#$...)" },
];

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
    ({ placeholder = "••••••••", className, showRequirements = false, value, ...props }, ref) => {
        const [visible, setVisible] = React.useState(false);
        const passwordValue = String(value ?? "");

        const checks = checkPasswordRequirements(passwordValue);
        const allMet = Object.values(checks).every(Boolean);
        const hasValue = passwordValue.length > 0;

        return (
            <div className="relative">
                <Input
                    type={visible ? "text" : "password"}
                    placeholder={placeholder}
                    className="pr-10"
                    ref={ref}
                    value={value}
                    {...props}
                />
                <button
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    tabIndex={-1}
                    aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
                >
                    {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>

                {/* Notifikasi syarat password — tulisan merah kecil di bawah input */}
                {showRequirements && (
                    <div className="mt-1.5 space-y-0.5">
                        {REQUIREMENT_LABELS.map(({ key, label }) => {
                            const met = checks[key];
                            return (
                                <div
                                    key={key}
                                    className={`flex items-center gap-1 text-[10px] leading-tight ${
                                        met ? "text-emerald-600" : "text-red-500"
                                    }`}
                                >
                                    {met ? (
                                        <Check className="size-2.5 shrink-0" />
                                    ) : (
                                        <X className="size-2.5 shrink-0" />
                                    )}
                                    <span>{label}</span>
                                </div>
                            );
                        })}
                        {hasValue && allMet && (
                            <div className="text-[10px] text-emerald-600 font-medium pt-0.5">
                                ✓ Password memenuhi semua syarat
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    }
);
PasswordInput.displayName = "PasswordInput";
