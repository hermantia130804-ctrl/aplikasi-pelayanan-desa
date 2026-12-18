import { Metadata } from "next";
import { KelolaDesaForm } from "@/components/kelola-desa-form";
import { getDesaProfilService, getPendaftaranAktifService } from "@/lib/server/services/desa";
import { findCurrentSessionService } from "@/lib/server/services/session";
import { redirect } from "next/navigation";
import { PATHS } from "@/constants/paths";

export const metadata: Metadata = { title: "Kelola Desa" };
export const dynamic = "force-dynamic";

export default async function KelolaDesaPage() {
    const session = await findCurrentSessionService();
    if (!session?.user) redirect(PATHS.SIGN_IN);
    const user = session.user;
    // ADMIN + PETUGAS boleh masuk; role lain ditolak
    const allowed = user.role === "ADMIN" || user.role === "PETUGAS";
    if (!allowed) redirect("/dashboard");

    const [profil, pendaftaranAktif] = await Promise.all([
        getDesaProfilService(),
        getPendaftaranAktifService(),
    ]);

    return (
        <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
                <div className="flex flex-col gap-6 py-4 md:py-6 px-4 lg:px-6">
                    <div className="flex flex-col gap-1">
                        <h1 className="text-2xl font-bold">Kelola Desa</h1>
                        <p className="text-sm text-muted-foreground">
                            Ubah alamat desa, jam layanan, nomor telepon/WA, dan email yang tampil
                            di halaman publik <b>Hubungi Kami</b>, section <b>Lokasi &amp; Kontak</b>{" "}
                            di Beranda, serta <b>footer</b> website.
                        </p>
                    </div>

                    <KelolaDesaForm
                        initialProfil={profil}
                        isAdmin={user.role === "ADMIN"}
                        initialPendaftaranAktif={pendaftaranAktif}
                    />
                </div>
            </div>
        </div>
    );
}
