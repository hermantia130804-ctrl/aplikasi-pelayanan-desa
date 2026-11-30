"use client";

import { useState, useRef, useEffect, useCallback, type ChangeEvent } from "react";
import { Camera, Image as ImageIcon, X, Loader2, FileImage, Trash2 } from "lucide-react";
import { sementaraRTAction } from "@/lib/server/actions/penduduk-sementara-rt";
import { toast } from "sonner";

/**
 * Kompres gambar ke base64 data URL (tanpa upload ke storage eksternal):
 * - Resize max 1000x1000px (maintain aspect ratio)
 * - Convert ke JPEG quality 0.7
 * - Hasil: base64 ~150-300KB (cukup tajam untuk KTP/KK, simpan langsung di DB)
 */
async function compressToDataUrl(file: File | Blob, maxDim = 1000, quality = 0.7): Promise<string> {
  const img = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Gagal load gambar"));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  let { naturalWidth: width, naturalHeight: height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung");
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

type FotoSlot = "fotoKtpKk" | "fotoKartuKk";

interface FotoKtpKkKeluargaProps {
  recordId: string;
  fotoKtpKk?: string | null;
  fotoKartuKk?: string | null;
  namaKepala: string;
  canEdit?: boolean;
  onUpdated?: () => void;
}

/**
 * 2 foto dokumen per kelompok KK (KTP Kepala Keluarga + Kartu Keluarga).
 * Thumbnail gaya profil, klik perbesar, upload kamera HP / galeri, kompres -> base64 -> DB.
 * Dipasang di data-warga-sementara.tsx, di bawah anggota terakhir per KK.
 */
export function FotoKtpKkKeluarga({
  recordId,
  fotoKtpKk,
  fotoKartuKk,
  namaKepala,
  canEdit = false,
  onUpdated,
}: FotoKtpKkKeluargaProps) {
  const [ktpFoto, setKtpFoto] = useState<string | null | undefined>(fotoKtpKk);
  const [kkFoto, setKkFoto] = useState<string | null | undefined>(fotoKartuKk);
  const [enlarged, setEnlarged] = useState<FotoSlot | null>(null);
  const [uploading, setUploading] = useState<FotoSlot | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const activeSlotRef = useRef<FotoSlot | null>(null);

  useEffect(() => { setKtpFoto(fotoKtpKk); }, [fotoKtpKk]);
  useEffect(() => { setKkFoto(fotoKartuKk); }, [fotoKartuKk]);

  const saveFoto = useCallback(async (slot: FotoSlot, dataUrl: string) => {
    setUploading(slot);
    try {
      const r = await sementaraRTAction("updateFotoKtpKk", {
        id: recordId, field: slot, value: dataUrl,
      });
      if (r.status === 200) {
        if (slot === "fotoKtpKk") setKtpFoto(dataUrl); else setKkFoto(dataUrl);
        toast.success(slot === "fotoKtpKk" ? "Foto KTP KK disimpan" : "Foto Kartu KK disimpan");
        onUpdated?.();
      } else {
        toast.error(r.error || "Gagal menyimpan foto");
      }
    } catch {
      toast.error("Terjadi kesalahan");
    } finally {
      setUploading(null);
      activeSlotRef.current = null;
    }
  }, [recordId, onUpdated]);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const slot = activeSlotRef.current;
    const file = e.target.files?.[0];
    if (!file || !slot) { e.target.value = ""; return; }
    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar");
      e.target.value = "";
      return;
    }
    setUploading(slot);
    try {
      const dataUrl = await compressToDataUrl(file, 1000, 0.7);
      await saveFoto(slot, dataUrl);
    } catch {
      toast.error("Gagal memproses gambar");
      setUploading(null);
    } finally {
      e.target.value = "";
    }
  };

  const openCamera = (slot: FotoSlot) => { activeSlotRef.current = slot; cameraInputRef.current?.click(); };
  const openGallery = (slot: FotoSlot) => { activeSlotRef.current = slot; galleryInputRef.current?.click(); };
  const hapusFoto = async (slot: FotoSlot) => {
    setUploading(slot);
    try {
      const r = await sementaraRTAction("updateFotoKtpKk", { id: recordId, field: slot, value: "" });
      if (r.status === 200) {
        if (slot === "fotoKtpKk") setKtpFoto(null); else setKkFoto(null);
        toast.success("Foto dihapus");
        onUpdated?.();
      } else { toast.error(r.error || "Gagal menghapus"); }
    } catch { toast.error("Gagal menghapus"); }
    finally { setUploading(null); }
  };

  const renderSlot = (slot: FotoSlot, label: string, foto: string | null | undefined) => (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (foto) setEnlarged(slot);
          else if (canEdit) openCamera(slot);
        }}
        className="relative rounded-lg overflow-hidden border-2 border-emerald-500/30 hover:border-emerald-500/60 transition-colors bg-emerald-50"
        style={{ width: 84, height: 56 }}
        title={foto ? "Klik untuk perbesar" : canEdit ? "Klik untuk foto" : "Belum ada foto"}
      >
        {foto ? (
          <img src={foto} alt={label} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-emerald-500">
            <FileImage className="h-5 w-5" />
            <span className="text-[9px] mt-0.5">Foto</span>
          </div>
        )}
        {uploading === slot && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-white" />
          </div>
        )}
      </button>
      <span className="text-[10px] text-muted-foreground text-center leading-tight w-20 truncate" title={label}>
        {label}
      </span>
      {canEdit && (
        <div className="flex gap-1.5">
          <button type="button" onClick={(e) => { e.stopPropagation(); openCamera(slot); }} className="text-emerald-600 hover:text-emerald-700" title="Ambil dari kamera">
            <Camera className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); openGallery(slot); }} className="text-emerald-600 hover:text-emerald-700" title="Pilih dari galeri">
            <ImageIcon className="h-3.5 w-3.5" />
          </button>
          {foto && (
            <button type="button" onClick={(e) => { e.stopPropagation(); hapusFoto(slot); }} className="text-red-500 hover:text-red-600" title="Hapus foto">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  const enlargedFoto = enlarged === "fotoKtpKk" ? ktpFoto : enlarged === "fotoKartuKk" ? kkFoto : null;

  return (
    <>
      <div className="flex gap-3 px-3 py-2 border-t border-gray-200 bg-white items-start" onClick={(e) => e.stopPropagation()}>
        {renderSlot("fotoKtpKk", "KTP Kepala Keluarga", ktpFoto)}
        {renderSlot("fotoKartuKk", "Kartu Keluarga", kkFoto)}
      </div>

      {enlargedFoto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setEnlarged(null)}>
          <button className="absolute top-4 right-4 text-white/80 hover:text-white" onClick={() => setEnlarged(null)}>
            <X className="h-8 w-8" />
          </button>
          <img
            src={enlargedFoto}
            alt={enlarged === "fotoKtpKk" ? "KTP Kepala Keluarga" : "Kartu Keluarga"}
            className="max-w-full max-h-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/80 text-sm">{namaKepala}</p>
        </div>
      )}

      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />
      <input ref={galleryInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />
    </>
  );
}
