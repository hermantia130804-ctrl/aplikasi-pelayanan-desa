"use server";

import status from "http-status";
import { revalidatePath } from "next/cache";
import { ApiError } from "next/dist/server/api-utils";
import { del } from "@vercel/blob";
import { errorHandler } from "../services/error";
import {
  createBeritaService,
  deleteBeritaService,
  findBeritaByIdService,
  findManyBeritaService,
  updateBeritaService,
  buatSlug,
} from "../services/berita-kegiatan";
import { findCurrentSessionService } from "../services/session";
import { createBeritaSchema, updateBeritaSchema } from "@/lib/validators/berita";

// Parse media URLs to extract IDs for embedding.
// YouTube: https://www.youtube.com/watch?v=ID, https://youtu.be/ID, https://www.youtube.com/shorts/ID
// TikTok: https://www.tiktok.com/@user/video/1234567890
// Instagram reel: https://www.instagram.com/reel/CODE/
// Instagram post: https://www.instagram.com/p/CODE/
// Google Drive video: https://drive.google.com/file/d/FILE_ID/view?usp=sharing
// Google Drive image: sama formatnya — gambarUrl diarahkan ke proxy /api/drive-image
const DRIVE_ID_RE = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]{20,})/;

function extractDriveFileId(url?: string): string | null {
    if (!url) return null;
    const u = url.trim();
    const m = u.match(DRIVE_ID_RE);
    if (m) return m[1];
    // Jika sudah berupa FILE_ID langsung
    if (/^[\w-]{20,}$/.test(u)) return u;
    return null;
}

function parseMediaUrls(youtubeUrl?: string, sosmedUrl?: string, driveUrl?: string): {
  youtubeId: string | null;
  tiktokId: string | null;
  instagramUrl: string | null;
  driveId: string | null;
} {
  let youtubeId: string | null = null;
  let tiktokId: string | null = null;
  let instagramUrl: string | null = null;
  let driveId: string | null = null;

  if (youtubeUrl) {
    // Extract YouTube video ID from various URL formats
    const m = youtubeUrl.match(/(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
    if (m) youtubeId = m[1];
    // If already just an 11-char ID, use as-is
    else if (/^[\w-]{11}$/.test(youtubeUrl.trim())) youtubeId = youtubeUrl.trim();
  }

  if (sosmedUrl) {
    const u = sosmedUrl.trim();
    if (/tiktok\.com/i.test(u)) {
      const m = u.match(/\/video\/(\d+)/);
      if (m) tiktokId = m[1];
    } else if (/instagram\.com/i.test(u)) {
      const m = u.match(/instagram\.com\/(?:reel|p|tv)\/([\w-]+)/);
      if (m) instagramUrl = `https://www.instagram.com/${u.includes("/reel/") ? "reel" : "p"}/${m[1]}/`;
    }
  }

  if (driveUrl) {
    const m = extractDriveFileId(driveUrl);
    if (m) driveId = m;
  }

  return { youtubeId, tiktokId, instagramUrl, driveId };
}

/**
 * Tentukan gambarUrl final:
 * - Jika petugas menempel LINK GAMBAR Google Drive → pakai proxy
 *   /api/drive-image?id=FILE_ID (lebih andal daripada direct link).
 * - Jika tidak → pakai hasil upload blob (gambarUrl) seperti biasa.
 */
function resolveGambarUrl(gambarUrl?: string, driveImageUrl?: string): string | null {
    const driveImageId = extractDriveFileId(driveImageUrl);
    if (driveImageId) return `/api/drive-image?id=${driveImageId}`;
    return gambarUrl ?? null;
}

const requireStaff = async () => {
  const session = await findCurrentSessionService();
  if (!session?.user) throw new ApiError(status.UNAUTHORIZED, "Anda belum masuk.");
  if (session.user.role !== "ADMIN" && session.user.role !== "PETUGAS") {
    throw new ApiError(status.FORBIDDEN, "Hanya admin dan petugas yang dapat mengelola berita");
  }
  return session;
};

export const createBeritaAction = async (payload: unknown) => {
  try {
    const session = await requireStaff();
    const parsed = createBeritaSchema.parse(payload);
    const slug = buatSlug(parsed.judul, parsed.tanggalKegiatan);
    const { youtubeId, tiktokId, instagramUrl, driveId } = parseMediaUrls(parsed.youtubeUrl, parsed.sosmedUrl, parsed.driveUrl);

    const data = await createBeritaService(session.user.userId, {
      judul: parsed.judul,
      slug,
      isi: parsed.isi,
      gambarUrl: resolveGambarUrl(parsed.gambarUrl, parsed.driveImageUrl),
      youtubeId,
      tiktokId,
      instagramUrl,
      driveId,
      tanggalKegiatan: parsed.tanggalKegiatan,
    });

    revalidatePath("/berita");
    revalidatePath("/berita-kegiatan");
    revalidatePath("/beranda-masyarakat");
    return { status: status.OK, message: "Berita kegiatan berhasil dipublikasikan", data };
  } catch (error) {
    return errorHandler(error);
  }
};

export const updateBeritaAction = async (id: string, payload: unknown) => {
  try {
    await requireStaff();
    const parsed = updateBeritaSchema.parse(payload);
    const { youtubeId, tiktokId, instagramUrl, driveId } = parseMediaUrls(parsed.youtubeUrl, parsed.sosmedUrl, parsed.driveUrl);
    const data = await updateBeritaService(id, {
      judul: parsed.judul,
      isi: parsed.isi,
      gambarUrl: resolveGambarUrl(parsed.gambarUrl, parsed.driveImageUrl),
      youtubeId,
      tiktokId,
      instagramUrl,
      driveId,
      tanggalKegiatan: parsed.tanggalKegiatan,
    });
    revalidatePath("/berita");
    revalidatePath("/berita-kegiatan");
    revalidatePath("/beranda-masyarakat");
    return { status: status.OK, message: "Berita kegiatan berhasil diperbarui", data };
  } catch (error) {
    return errorHandler(error);
  }
};

export const deleteBeritaAction = async (id: string) => {
  try {
    await requireStaff();

    // Hapus gambar dari Blob juga (hanya blob upload; gambar proxy Drive
    // tidak menyimpan berkas di Blob sehingga tidak perlu dihapus)
    const berita = await findBeritaByIdService(id);
    if (berita?.gambarUrl && !berita.gambarUrl.startsWith("/api/")) {
      try { await del(berita.gambarUrl); } catch (e) { console.error(e); }
    }

    await deleteBeritaService(id);
    revalidatePath("/berita");
    revalidatePath("/berita-kegiatan");
    revalidatePath("/beranda-masyarakat");
    return { status: status.OK, message: "Berita kegiatan berhasil dihapus" };
  } catch (error) {
    return errorHandler(error);
  }
};

export const findBeritaByIdAction = async (id: string) => {
  try {
    await requireStaff();
    const data = await findBeritaByIdService(id);
    return { status: status.OK, data };
  } catch (error) {
    return errorHandler(error);
  }
};

export const findManyBeritaAction = async () => {
  try {
    await requireStaff();
    const data = await findManyBeritaService();
    return { status: status.OK, data };
  } catch (error) {
    return errorHandler(error);
  }
};
