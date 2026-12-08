"use server";

// (#BYPASS-LIMIT) Catatan perubahan:
// Rate-limit aplikasi (sebelumnya LIMIT=5 per IP per 15 menit) DIHAPUS.
// Limit 5 NIK yang sebenarnya berasal dari MINSOS dan dilacak per `user_phone`;
// karena sociomile-bansos.ts kini pakai phone acak per request, limit MINSOS tidak
// terpicu, sehingga tidak perlu lagi ada batas dari sisi aplikasi.
//
// Untuk revert: kembalikan file orig download/minsos-bypass/orig/cek-bansos-publik.ts.orig

export type CekBansosPublikResult = {
    ok: boolean;
    detail?: string;
    error?: string;
};

/**
 * Cek bantuan + desil publik via chatbot Sociomile (MINSOS).
 * Dipanggil dari popup CekBansosDialog (Beranda publik, tanpa login).
 *
 * Validasi NIK 16 digit. Hasil = jawaban terakhir bot (detail bansos),
 * atau pesan error jelas (NIK salah / layanan offline).
 *
 * Tanpa rate-limit aplikasi (lihat catatan #BYPASS-LIMIT di atas).
 */
export async function cekBansosPublikAction(nik: string): Promise<CekBansosPublikResult> {
    // Validasi NIK: harus 16 digit angka (defense-in-depth; client juga validasi).
    const trimmed = (nik || "").trim();
    if (!/^\d{16}$/.test(trimmed)) {
        return { ok: false, error: "NIK harus 16 digit angka." };
    }

    try {
        const { fetchDetailBansosByNik } = await import("@/lib/server/services/sociomile-bansos");
        const detail = await fetchDetailBansosByNik(trimmed);
        return { ok: true, detail };
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        // NIK ditolak bot -> pesan jelas ke user.
        if (/nik.*(salah|ditolak|tidak ditemukan)|input.*16.*digit.*nik/i.test(msg)) {
            return { ok: false, error: "NIK tidak ditemukan di database Kemensos. Periksa kembali NIK Anda." };
        }
        // Sociomile gangguan / offline / network.
        if (/HTTP|tidak memberikan balasan|Tidak terjangkau|fetch failed|network/i.test(msg)) {
            return { ok: false, error: "Layanan cek bansos sedang tidak tersedia (bot offline / gangguan jaringan). Coba lagi nanti." };
        }
        // MINSOS membatasi (seharusnya tidak terjadi karena phone acak, tetapi antisipasi).
        if (/batas|maksimal.*5.*nik|limit.*tercapai|MINSOS membatasi/i.test(msg)) {
            return { ok: false, error: "Batas pengecekan dari MINSOS tercapai. Silakan coba lagi beberapa saat." };
        }
        return { ok: false, error: "Gagal memeriksa bansos. Silakan coba lagi." };
    }
}
