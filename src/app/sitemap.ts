import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
    const base = "https://aplikasi-pelayanan-desa-main.vercel.app";
    const now = new Date();
    return [
        { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
        { url: `${base}/masuk`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
        { url: `${base}/daftar`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
        { url: `${base}/hubungi-kami`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
        { url: `${base}/tentang`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
        { url: `${base}/layanan-masyarakat`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
        { url: `${base}/beranda-masyarakat`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    ];
}
