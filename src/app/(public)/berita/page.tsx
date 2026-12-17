import { prisma } from "@/lib/prisma";
import { BeritaGrid, type BeritaItem } from "@/components/berita-media";

// Helper: extract YouTube ID from various URL formats
function extractYoutubeId(url: string | null): string | null {
  if (!url) return null;
  // If it's just an 11-char ID (legacy data)
  if (/^[\w-]{11}$/.test(url)) return url;
  const m = url.match(/(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  return m?.[1] ?? null;
}

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Berita Desa | Desa Sukamaju",
  description: "Berita dan kegiatan terkini Desa Sukamaju",
};

export default async function BeritaPage() {
  const beritaList = await prisma.beritaKegiatan.findMany({
    orderBy: [{ createdAt: "desc" }, { tanggalKegiatan: "desc" }],
    include: { penulis: { select: { name: true } } },
  });

  const items: BeritaItem[] = beritaList.map((b) => ({
    beritaId: b.beritaId,
    judul: b.judul,
    isi: b.isi,
    tanggal: new Date(b.tanggalKegiatan).toISOString(),
    ytId: extractYoutubeId(b.youtubeId),
    tiktokId: b.tiktokId,
    instagramUrl: b.instagramUrl,
    driveId: b.driveId,
    gambarUrl: b.gambarUrl,
  }));

  return (
    <main className="min-h-screen bg-[#f8faf5]">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold text-emerald-800 mb-1">📰 Berita Desa</h1>
        <div className="h-1 w-16 bg-emerald-600 rounded mb-8" />

        {items.length === 0 ? (
          <p className="text-center text-muted-foreground py-12">Belum ada berita.</p>
        ) : (
          <BeritaGrid items={items} />
        )}
      </div>
    </main>
  );
}
