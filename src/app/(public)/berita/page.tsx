import { prisma } from "@/lib/prisma";
import { Script } from "next/script";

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
    orderBy: { tanggalKegiatan: "desc" },
    include: { penulis: { select: { name: true } } },
  });

  const formatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "long", year: "numeric",
  });

  return (
    <main className="min-h-screen bg-[#f8faf5]">
      <Script src="https://www.tiktok.com/embed.js" strategy="lazyOnload" />
      <Script src="https://www.instagram.com/embed.js" strategy="lazyOnload" />

      <div className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-bold text-emerald-800 mb-1">📰 Berita Desa</h1>
        <div className="h-1 w-16 bg-emerald-600 rounded mb-8" />

        {beritaList.length === 0 ? (
          <p className="text-center text-muted-foreground py-12">Belum ada berita.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {beritaList.map((b) => {
              const ytId = extractYoutubeId(b.youtubeId);
              let media: React.ReactNode;
              if (ytId) {
                // YouTube — NO autoplay (user requirement)
                media = (
                  <div className="aspect-video bg-black">
                    <iframe
                      src={`https://www.youtube.com/embed/${ytId}`}
                      title={b.judul}
                      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                      className="w-full h-full border-0"
                      loading="lazy"
                    />
                  </div>
                );
              } else if (b.tiktokId) {
                media = (
                  <div className="bg-white min-h-[400px] flex items-center justify-center">
                    <blockquote
                      className="tiktok-embed"
                      cite={`https://www.tiktok.com/@desasukamaju2013/video/${b.tiktokId}`}
                      data-video-id={b.tiktokId}
                      style={{ maxWidth: "100%", minWidth: "288px" }}
                    >
                      <section>
                        <a target="_blank" rel="noopener noreferrer" href={`https://www.tiktok.com/@desasukamaju2013/video/${b.tiktokId}`}>
                          Lihat di TikTok
                        </a>
                      </section>
                    </blockquote>
                  </div>
                );
              } else if (b.instagramUrl) {
                media = (
                  <div className="bg-white min-h-[400px] flex items-center justify-center">
                    <blockquote
                      className="instagram-media"
                      data-instgrm-permalink={b.instagramUrl}
                      data-instgrm-version="14"
                      style={{ maxWidth: "100%", minWidth: "288px" }}
                    >
                      <a href={b.instagramUrl} target="_blank" rel="noopener noreferrer" className="block p-4 text-gray-500">
                        Lihat postingan ini di Instagram
                      </a>
                    </blockquote>
                  </div>
                );
              } else if (b.gambarUrl) {
                media = (
                  <div className="aspect-video overflow-hidden bg-gray-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.gambarUrl} alt={b.judul} className="w-full h-full object-cover" loading="lazy" />
                  </div>
                );
              } else {
                media = (
                  <div className="aspect-video bg-indigo-100 flex items-center justify-center text-5xl">
                    📰
                  </div>
                );
              }

              return (
                <article key={b.beritaId} className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                  {media}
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
