import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: "*",
            allow: "/",
            disallow: ["/admin", "/rt", "/petugas", "/masyarakat", "/api", "/dashboard", "/pengaturan", "/pengguna", "/data-warga", "/permohonan-kk", "/permohonan-ktp", "/permohonan-skl", "/permohonan-skm", "/permohonan-sktm", "/permohonan-skk", "/permohonan-sku", "/permohonan-skd", "/permohonan-pindah", "/kelola-cek-bansos", "/kelola-lampid", "/kelola-perbaikan-desil", "/migrasi-ktp", "/berita-kegiatan", "/struktur-organisasi"],
        },
        sitemap: "https://aplikasi-pelayanan-desa-main.vercel.app/sitemap.xml",
    };
}
