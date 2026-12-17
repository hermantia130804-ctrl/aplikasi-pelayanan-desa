import { prisma } from "@/lib/prisma";
import { BeritaMedia } from "@/components/berita-media";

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

  const formatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "long", year: "numeric",
  });

  return (
    <main className="min-h-screen bg-[#f8faf5]">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold text-emerald-800 mb-1">📰 Berita Desa</h1>
        <div className="h-1 w-16 bg-emerald-600 rounded mb-8" />

        {beritaList.length === 0 ? (
          <p className="text-center text-muted-foreground py-12">Belum ada berita.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {beritaList.map((b) => {
              const ytId = extractYoutubeId(b.youtubeId);
              return (
                <article key={b.beritaId} className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                  <BeritaMedia
                    judul={b.judul}
                    ytId={ytId}
                    tiktokId={b.tiktokId}
                    instagramUrl={b.instagramUrl}
                    gambarUrl={b.gambarUrl}
                  />
                  <div className="p-4">
                    <span className="inline-block bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full mb-2">
                      Kegiatan
                    </span>
                    <h3 className="font-bold text-base mb-1">{b.judul}</h3>
                    <p className="text-sm text-muted-foreground line-clamp-3 whitespace-pre-line">{b.isi}</p>
                    <div className="text-xs text-gray-400 mt-3">
                      🗓️ {formatter.format(b.tanggalKegiatan)}
                      {b.penulis?.name && <span> · Oleh: {b.penulis.name}</span>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
