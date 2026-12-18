import { z } from "zod";

const baseBeritaSchema = z.object({
  judul: z.string().min(5, "Judul minimal 5 karakter").max(200),
  isi: z.string().min(20, "Isi berita minimal 20 karakter"),
  gambarUrl: z.string().optional(),
  driveImageUrl: z.string().optional(),   // Google Drive image share URL (auto-parsed server-side → /api/drive-image)
  youtubeUrl: z.string().optional(),      // full YouTube URL (auto-parsed to ID server-side)
  sosmedUrl: z.string().optional(),       // TikTok or Instagram URL (auto-parsed server-side)
  driveUrl: z.string().optional(),        // Google Drive video share URL (auto-parsed to ID server-side)
  tanggalKegiatan: z.coerce.date(),
});

export const createBeritaSchema = baseBeritaSchema.refine(
  (d) => !!d.gambarUrl || !!d.driveImageUrl || !!d.youtubeUrl || !!d.sosmedUrl || !!d.driveUrl,
  { message: "Wajib mengisi salah satu: gambar, link gambar Google Drive, link YouTube, link TikTok/Instagram, atau link Google Drive", path: ["isi"] }
);

export type TCreateBeritaSchema = z.infer<typeof createBeritaSchema>;

export const updateBeritaSchema = baseBeritaSchema.partial();
export type TUpdateBeritaSchema = z.infer<typeof updateBeritaSchema>;
