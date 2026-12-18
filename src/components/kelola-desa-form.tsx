"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Save } from "lucide-react";
import { updateDesaProfilAction, setPendaftaranAktifAction } from "@/lib/server/actions/desa";
import type { TDesaProfil } from "@/lib/server/services/desa";

type Props = {
    initialProfil: TDesaProfil;
    isAdmin: boolean;
    initialPendaftaranAktif: boolean;
};

export function KelolaDesaForm({ initialProfil, isAdmin, initialPendaftaranAktif }: Props) {
    const router = useRouter();
    const [profil, setProfil] = useState<TDesaProfil>(initialProfil);
    const [pendaftaranAktif, setPendaftaranAktif] = useState(initialPendaftaranAktif);
    const [saving, setSaving] = useState(false);
    const [toggling, setToggling] = useState(false);
    const [pending, startTransition] = useTransition();

    const set = (k: keyof TDesaProfil) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setProfil((p) => ({ ...p, [k]: e.target.value }));

    const simpan = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        startTransition(async () => {
            try {
                const res = await updateDesaProfilAction({
                    alamat: profil.alamat,
                    jamLayanan: profil.jamLayanan,
                    teleponWa: profil.teleponWa,
                    email: profil.email,
                });
                if (res.status === 200) {
                    toast.success(res.message || "Profil desa berhasil disimpan");
                    router.refresh();
                } else {
                    toast.error(res.message || "Gagal menyimpan profil desa");
                }
            } catch {
                toast.error("Terjadi kesalahan saat menyimpan");
            } finally {
                setSaving(false);
            }
        });
    };

    const togglePendaftaran = () => {
        const target = !pendaftaranAktif;
        const konfirmasi = target
            ? "Aktifkan kembali halaman DAFTAR AKUN?"
            : "Nonaktifkan halaman DAFTAR AKUN?\n\nPengunjung baru tidak bisa mendaftar. Halaman LOGIN tetap aktif dan pengguna yang sudah punya akun tetap bisa masuk.";
        if (!window.confirm(konfirmasi)) return;
        setToggling(true);
        startTransition(async () => {
            try {
                const res = await setPendaftaranAktifAction(target);
                if (res.status === 200) {
                    setPendaftaranAktif(target);
                    toast.success(res.message || "Pengaturan disimpan");
                } else {
                    toast.error(res.message || "Gagal mengubah pengaturan");
                }
            } catch {
                toast.error("Terjadi kesalahan saat mengubah pengaturan");
            } finally {
                setToggling(false);
            }
        });
    };

    return (
        <div className="flex flex-col gap-6">
            <form onSubmit={simpan} className="flex flex-col gap-5 rounded-xl border bg-card p-4 shadow-sm md:p-6">
                <h2 className="font-semibold">Profil Desa</h2>

                <div className="flex flex-col gap-2">
                    <Label htmlFor="alamat">Alamat Kantor Desa</Label>
                    <Textarea
                        id="alamat"
                        value={profil.alamat}
                        onChange={set("alamat")}
                        rows={3}
                        placeholder={"Kantor Desa Sukamaju\nJl. ..."}
                        required
                    />
                    <p className="text-xs text-muted-foreground">Boleh beberapa baris (tekan Enter untuk baris baru).</p>
                </div>

                <div className="flex flex-col gap-2">
                    <Label htmlFor="jamLayanan">Jam Layanan</Label>
                    <Textarea
                        id="jamLayanan"
                        value={profil.jamLayanan}
                        onChange={set("jamLayanan")}
                        rows={3}
                        placeholder={"Senin - Jumat: 08.00 - 14.00 WIB\nSabtu - Minggu: Libur"}
                        required
                    />
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="teleponWa">Nomor Telepon / WhatsApp</Label>
                        <Input
                            id="teleponWa"
                            value={profil.teleponWa}
                            onChange={set("teleponWa")}
                            placeholder="+62 8xx-xxxx-xxxx"
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="email">Email</Label>
                        <Input
                            id="email"
                            type="email"
                            value={profil.email}
                            onChange={set("email")}
                            placeholder="desa@contoh.or.id"
                        />
                    </div>
                </div>

                <div>
                    <Button type="submit" disabled={saving || pending}>
                        <Save className="size-4 mr-1" />
                        {saving || pending ? "Menyimpan..." : "Simpan"}
                    </Button>
                </div>
            </form>

            {isAdmin && (
                <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm md:p-6">
                    <h2 className="font-semibold">Pendaftaran Akun</h2>
                    <p className="text-sm text-muted-foreground">
                        Aktif/nonaktifkan halaman <b>Daftar Akun</b> untuk pengunjung baru.
                        Halaman <b>Login tetap aktif</b> — pengguna lama selalu bisa masuk.
                    </p>
                    <div className="flex items-center gap-4">
                        <span
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${
                                pendaftaranAktif
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-red-100 text-red-800"
                            }`}
                        >
                            {pendaftaranAktif ? "AKTIF — pendaftaran terbuka" : "NONAKTIF — pendaftaran ditutup"}
                        </span>
                        <Button
                            type="button"
                            variant={pendaftaranAktif ? "destructive" : "default"}
                            onClick={togglePendaftaran}
                            disabled={toggling || pending}
                        >
                            {toggling
                                ? "Memproses..."
                                : pendaftaranAktif
                                  ? "Nonaktifkan Daftar Akun"
                                  : "Aktifkan Daftar Akun"}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
