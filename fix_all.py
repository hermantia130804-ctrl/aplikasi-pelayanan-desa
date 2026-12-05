#!/usr/bin/env python3
"""fix_all.py - SATU file fix untuk aplikasi pelayanan desa.

Fix 2 masalah sekaligus:
  1. "Vercel Blob: Access denied" saat hapus foto (cek bansos, perbaikan desil,
     berita, struktur organisasi, permohonan KK/KTP) -> foto tidak terhapus di server.
  2. Kamera langsung diblok browser tanpa prompt -> getUserMedia dipanggil di
     useEffect (bukan user gesture) + deteksi HTTPS/iframe.

=====================================================================
CARA PAKAI (3 langkah, tidak bisa salah taruh file):
=====================================================================

  1. Download file INI SAJA (fix_all.py). Simpan di mana saja (mis. ~/Downloads).

  2. Buka Terminal, MASUK ke root folder repo aplikasi Anda:
       cd /path/ke/aplikasi-pelayanan-desa

  3. Jalankan (sebut path lengkap ke fix_all.py):
       python3 /path/ke/fix_all.py
     Kalau "python3" tidak dikenal, coba: python /path/ke/fix_all.py

Kalau muncul error "bukan root repo", sebut path repo eksplisit:
       python3 /path/ke/fix_all.py /path/ke/aplikasi-pelayanan-desa

=====================================================================
SETELAH SCRIPT JALAN (manual, tidak bisa otomatis):
=====================================================================
  - Set env BLOB_READ_WRITE_TOKEN di Vercel (Project Settings -> Environment
    Variables = token Blob dari dashboard Vercel -> Storage -> Blob).
  - git add -A && git commit -m "fix: Blob token + kamera" && git push origin main
  - Redeploy di Vercel.
  - Akses via HTTPS (bukan http). Dev dari HP: next dev --experimental-https.
  - Login ulang.

Tidak ada file pendamping. Script ini self-contained (semua konten file di-embed).
Script idempoten: jalankan ulang aman. Backup .bak dibuat utk file yg ditimpa.
"""
import sys
import re
import shutil
from pathlib import Path

# =========================================================================
# Konten file yg akan ditulis ke repo Anda (embed -> tidak butuh file lain).
# Pakai raw string r'''...''' agar backslash & kutip tidak rusak.
# =========================================================================

BLOB_TS = r'''import { put as _put, del as _del } from "@vercel/blob";

/**
 * Wrapper put/del @vercel/blob dengan token yang BENAR & konsisten.
 *
 * BUG (sebelumnya): upload (put) memakai env BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN
 * (nama tidak standar), sedangkan delete (del) TIDAK pass token sama sekali.
 * del() lalu membaca env standar BLOB_READ_WRITE_TOKEN yang tidak diset ->
 * gagal: "Access denied, please provide a valid token for this resource".
 * Akibatnya hapus pengajuan (cek bansos, perbaikan desil, berita, struktur,
 * permohonan) tidak benar-benar menghapus foto di server Vercel Blob.
 *
 * Sekarang: SEMUA put/del memakai token dari BLOB_READ_WRITE_TOKEN (standar
 * Vercel). Fallback ke nama lama agar tidak break saat env var belum diganti.
 * Token di-spread SETELAH options user, jadi token lama di put() (jika masih
 * ada) otomatis di-override dengan token yang benar.
 */
const TOKEN = process.env.BLOB_READ_WRITE_TOKEN ?? process.env.BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN;

type PutOpts = Parameters<typeof _put>[2];
type DelOpts = Parameters<typeof _del>[1];

export function put(pathname: string, body: BodyInit, options?: PutOpts) {
  return _put(pathname, body, { ...(options ?? ({} as PutOpts)), token: TOKEN } as PutOpts);
}

export function del(url: string | string[], options?: DelOpts) {
  return _del(url, { ...(options ?? ({} as DelOpts)), token: TOKEN } as DelOpts);
}
'''

CAMERA_HELPER = r'''/**
 * Helper client-side untuk mengecek apakah kamera BISA diakses di konteks saat ini.
 *
 * Gejala "kamera langsung diblok browser, TIDAK muncul prompt izin" di SEMUA
 * browser/device = konteks tidak aman (HTTP) atau halaman di-embed iframe.
 * getUserMedia WAJIB berjalan di secure context (HTTPS / localhost); di luar itu
 * browser menolak tanpa prompt. Helper ini mendeteksi kondisi tsb dan mengembalikan
 * pesan yang langsung bisa ditindaklanjuti user.
 */

/**
 * Cek pra-syarat kamera sebelum getUserMedia dipanggil.
 * Return string pesan error jika konteks tidak memenuhi, atau null jika OK.
 */
export function cekIzinKamera(): string | null {
  if (typeof window === "undefined") return null;

  // 1. Secure context — HTTPS atau localhost. Di luar itu getUserMedia ditolak
  //    tanpa prompt oleh semua browser modern.
  if (!window.isSecureContext) {
    return (
      "Kamera hanya bisa diakses lewat HTTPS (bukan http://). " +
      "Buka situs via alamat https://… — kalau dev lokal diakses dari HP, " +
      "jalankan: next dev --experimental-https, lalu buka https://<IP-LAN>:3000."
    );
  }

  // 2. Iframe — getUserMedia diblok di iframe kecuali tag <iframe> punya
  //    allow="camera". Kalau app dibuka di dalam iframe (mis. preview pane),
  //    kamera langsung ditolak tanpa prompt.
  if (window.self !== window.top) {
    return (
      "Kamera diblok karena halaman dibuka di dalam iframe. " +
      "Buka halaman langsung di tab baru (klik kanan link → Open in new tab) lalu coba lagi."
    );
  }

  // 3. API tidak ada (browser sangat lama / konteks tidak aman pd beberapa browser).
  if (!navigator.mediaDevices?.getUserMedia) {
    return "Browser tidak mendukung akses kamera. Pakai Chrome/Safari/Firefox versi baru via HTTPS.";
  }

  return null;
}

/**
 * Petakan error getUserMedia ke pesan yang bisa ditindaklanjuti user.
 * Cek pra-syarat konteks DULU (HTTP/iframe) sebelum mapping error runtime.
 */
export function pesanErrorKamera(e: unknown): string {
  const blok = cekIzinKamera();
  if (blok) return blok;

  const err = e as DOMException | undefined;
  const nama = err?.name;

  if (nama === "NotAllowedError" || nama === "SecurityError") {
    return (
      "Akses kamera ditolak browser. Izinkan: klik ikon gembok di address bar → " +
      "Camera → Allow, lalu muat ulang halaman."
    );
  }
  if (nama === "NotFoundError" || nama === "DevicesNotFoundError") {
    return "Kamera tidak ditemukan di perangkat ini.";
  }
  if (nama === "NotReadableError" || nama === "TrackStartError") {
    return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi lain (mis. Zoom/Google Meet) lalu coba lagi.";
  }
  if (nama === "OverconstrainedError") {
    return "Kamera tidak punya mode yg diminta. Coba kamera belakang/depan lain.";
  }
  if (e instanceof Error && e.message) return e.message;
  return "Tidak dapat membuka kamera.";
}
'''

SELFIE_TSX = r'''"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, RefreshCw, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadFotoProfilAction } from "@/lib/server/actions/upload-foto-profil";
import { toast } from "sonner";
import { cekIzinKamera, pesanErrorKamera } from "@/lib/client/camera-permission";

interface SelfieCameraProps {
  onCaptured: (url: string) => void;
  onCancel: () => void;
}

/**
 * Buka kamera depan (selfie) via getUserMedia, tangkap frame ke canvas,
 * unggah via uploadFotoProfilAction, lalu kembalikan URL foto.
 *
 * getUserMedia dipanggil dari onClick tombol "Buka Kamera" (user gesture langsung),
 * BUKAN dari useEffect. Ini wajib di iOS Safari & browser mobile ketat — kalau
 * dipanggil di useEffect (di luar gesture), browser blok tanpa prompt walau HTTPS.
 * Fallback: jika kamera tidak tersedia/ditolak, sediakan pemilih file (capture=input).
 */
export function SelfieCamera({ onCaptured, onCancel }: SelfieCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // "siap" = menunggu user klik "Buka Kamera" (gesture). Jangan auto-start di useEffect.
  const [status, setStatus] = useState<"siap" | "membuka" | "aktif" | "error" | "mengunggah">("siap");
  const [pesanError, setPesanError] = useState("");

  // Hanya untuk cleanup stream saat unmount — TIDAK memanggil getUserMedia.
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  // Dipanggil dari onClick tombol "Buka Kamera" → user gesture langsung.
  const mulai = async () => {
    const blok = cekIzinKamera();
    if (blok) {
      setPesanError(blok);
      setStatus("error");
      return;
    }
    setStatus("membuka");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setStatus("aktif");
    } catch (e) {
      setPesanError(pesanErrorKamera(e));
      setStatus("error");
    }
  };

  const ambilFoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    setStatus("mengunggah");
    try {
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak didukung.");
      // Mirror agar sesuai preview selfie.
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      const blob: Blob = await new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal membuat gambar."))), "image/jpeg", 0.9)
      );
      const file = new File([blob], "selfie.jpg", { type: "image/jpeg" });
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadFotoProfilAction(formData);
      if (res.url) {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        onCaptured(res.url);
      } else {
        toast.error(res.error || "Gagal mengunggah foto.");
        setStatus("aktif");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mengambil foto.");
      setStatus("aktif");
    }
  };

  const pilihDariGaleri = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus("mengunggah");
    (async () => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await uploadFotoProfilAction(formData);
        if (res.url) {
          streamRef.current?.getTracks().forEach((t) => t.stop());
          onCaptured(res.url);
        } else {
          toast.error(res.error || "Gagal mengunggah foto.");
          setStatus("error");
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal mengunggah.");
        setStatus("error");
      } finally {
        e.target.value = "";
      }
    })();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl bg-background p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Camera className="h-5 w-5" /> Ambil Foto Selfie
          </h3>
          <Button variant="ghost" size="icon" onClick={onCancel} disabled={status === "mengunggah"}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-xl bg-black">
          {status !== "error" ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
              style={{ transform: "scaleX(-1)" }}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm text-muted-foreground">
              <Camera className="h-8 w-8" />
              <p>Kamera tidak tersedia.</p>
              <p className="text-xs">{pesanError}</p>
            </div>
          )}
          {status === "siap" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white">
              <Camera className="h-8 w-8" />
              <span className="text-sm">Tekan tombol di bawah untuk membuka kamera</span>
            </div>
          )}
          {status === "membuka" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white">
              <Loader2 className="h-8 w-8 animate-spin" />
              <span className="text-sm">Membuka kamera…</span>
            </div>
          )}
          {status === "mengunggah" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white">
              <Loader2 className="h-8 w-8 animate-spin" />
              <span className="text-sm">Mengunggah foto…</span>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {status === "siap" && (
            <>
              <Button onClick={mulai} className="w-full">
                <Camera className="mr-2 h-4 w-4" /> Buka Kamera
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Kamera butuh izin browser. Kalau diblok, buka via HTTPS &amp; izinkan di ikon gembok.
              </p>
              <Button variant="outline" onClick={onCancel} className="w-full">Batal</Button>
            </>
          )}
          {(status === "membuka" || status === "aktif" || status === "mengunggah") && (
            <>
              <Button onClick={ambilFoto} disabled={status !== "aktif"} className="w-full">
                {status === "mengunggah" ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Mengunggah…</>
                ) : (
                  <><Camera className="mr-2 h-4 w-4" /> Ambil Foto</>
                )}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Posisikan wajah di lingkaran, lalu tekan &quot;Ambil Foto&quot;.
              </p>
            </>
          )}
          {status === "error" && (
            <>
              <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <RefreshCw className="h-4 w-4" /> Pilih Foto dari Galeri
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pilihDariGaleri} className="hidden" />
              </label>
              <Button variant="outline" onClick={() => { setPesanError(""); setStatus("siap"); }} className="w-full">
                Coba Kamera Lagi
              </Button>
              <Button variant="ghost" onClick={onCancel} className="w-full">Batal</Button>
            </>
          )}
          {status === "aktif" && (
            <Button variant="ghost" onClick={onCancel} className="w-full text-xs">Batal</Button>
          )}
        </div>
      </div>
    </div>
  );
}
'''

FOTO_KK_TSX = r'''"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Camera, Image as ImageIcon, X, Loader2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadFotoKkAction } from "@/lib/server/actions/upload-foto-kk";
import { pendudukRTAction } from "@/lib/server/actions/penduduk-rt";
import { pendudukSementaraRTAction } from "@/lib/server/actions/penduduk-sementara-rt";
import { toast } from "sonner";
import { cekIzinKamera, pesanErrorKamera } from "@/lib/client/camera-permission";

/**
 * Kompres gambar sebelum upload:
 * - Resize ke max 800×800px (maintain aspect ratio)
 * - Convert ke JPEG quality 0.8
 * - Hasil: ~50-100KB per foto (cukup kecil untuk Vercel Blob Hobby 1GB)
 */
async function compressImage(file: File | Blob, maxDim = 800, quality = 0.8): Promise<File> {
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

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      b => b ? resolve(b) : reject(new Error("Gagal kompres gambar")),
      "image/jpeg",
      quality
    )
  );
  return new File([blob], "foto-kk.jpg", { type: "image/jpeg" });
}

interface FotoKepalaKeluargaProps {
  recordId: string;
  fotoUrl?: string | null;
  namaKepala: string;
  canEdit?: boolean;
  onUpdated?: () => void;
  size?: number;
  source?: "penduduk" | "sementara";
}

/**
 * Component foto kepala keluarga:
 * - Bingkai bulat, tampil di dalam grup KK
 * - Klik foto untuk perbesar (modal full-size)
 * - Upload via kamera atau galeri (hanya jika canEdit)
 * - Hanya untuk KEPALA KELUARGA
 */
export function FotoKepalaKeluarga({
  recordId,
  fotoUrl,
  namaKepala,
  canEdit = false,
  onUpdated,
  size = 48,
  source = "penduduk",
}: FotoKepalaKeluargaProps) {
  const [showEnlarged, setShowEnlarged] = useState(false);
  const [showUploadMenu, setShowUploadMenu] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [currentFoto, setCurrentFoto] = useState(fotoUrl);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update currentFoto jika prop berubah
  useEffect(() => { setCurrentFoto(fotoUrl); }, [fotoUrl]);

  // Cleanup kamera saat unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, []);

  const inisial = namaKepala.trim().charAt(0).toUpperCase() || "?";

  const handleSaveFoto = useCallback(async (url: string) => {
    setUploading(true);
    try {
      const action = source === "sementara" ? pendudukSementaraRTAction : pendudukRTAction;
      const r = await action("updateFotoKk", { id: recordId, fotoKk: url });
      if (r.status === 200) {
        setCurrentFoto(url);
        toast.success("Foto kepala keluarga berhasil disimpan");
        onUpdated?.();
      } else {
        toast.error(r.error || "Gagal menyimpan foto");
      }
    } catch (e) {
      toast.error("Terjadi kesalahan");
    } finally {
      setUploading(false);
      setShowUploadMenu(false);
      setShowCamera(false);
    }
  }, [recordId, onUpdated, source]);

  // === Kamera ===
  const startCamera = async () => {
    setShowUploadMenu(false);
    // Cek pra-syarat konteks (HTTPS, iframe, dukungan browser) SEBELUM tampilkan modal.
    // Di HTTP / iframe, getUserMedia ditolak tanpa prompt — pesan ini menjelaskan.
    const blok = cekIzinKamera();
    if (blok) {
      toast.error(blok);
      return;
    }
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (e) {
      toast.error(pesanErrorKamera(e));
      setShowCamera(false);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setShowCamera(false);
  };

  const capturePhoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    setUploading(true);
    try {
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak didukung");
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      const blob: Blob = await new Promise((resolve, reject) =>
        canvas.toBlob(b => b ? resolve(b) : reject(new Error("Gagal membuat gambar")), "image/jpeg", 0.9)
      );
      // Kompres: resize max 800x800 + JPEG quality 0.8
      const compressedFile = await compressImage(blob, 800, 0.8);
      const formData = new FormData();
      formData.append("file", compressedFile);
      const res = await uploadFotoKkAction(formData);
      if (res.url) {
        stopCamera();
        await handleSaveFoto(res.url);
      } else {
        toast.error(res.error || "Gagal upload");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mengambil foto");
    } finally {
      setUploading(false);
    }
  };

  // === Galeri ===
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setShowUploadMenu(false);
    try {
      // Kompres: resize max 800x800 + JPEG quality 0.8
      const compressedFile = await compressImage(file, 800, 0.8);
      const formData = new FormData();
      formData.append("file", compressedFile);
      const res = await uploadFotoKkAction(formData);
      if (res.url) {
        await handleSaveFoto(res.url);
      } else {
        toast.error(res.error || "Gagal upload");
      }
    } catch (e) {
      toast.error("Terjadi kesalahan");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <>
      {/* Circular avatar */}
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (currentFoto) {
              setShowEnlarged(true);
            } else if (canEdit) {
              setShowUploadMenu(true);
            }
          }}
          className="rounded-full overflow-hidden border-2 border-emerald-500/30 hover:border-emerald-500/60 transition-colors"
          style={{ width: size, height: size }}
        >
          {currentFoto ? (
            <img src={currentFoto} alt={namaKepala} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-emerald-50 text-emerald-600">
              <User className="h-5 w-5" />
            </div>
          )}
        </button>

        {/* Badge edit indicator */}
        {canEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowUploadMenu(true);
            }}
            className="absolute -bottom-1 -right-1 rounded-full bg-emerald-500 text-white p-1 shadow-md hover:bg-emerald-600 transition-colors"
            style={{ width: size * 0.35, height: size * 0.35, minWidth: 18 }}
            title="Ubah foto"
          >
            <Camera className="h-3 w-3" />
          </button>
        )}

        {uploading && (
          <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-white" />
          </div>
        )}
      </div>

      {/* Upload menu popup */}
      {showUploadMenu && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={() => setShowUploadMenu(false)}>
          <div className="bg-white rounded-xl p-4 shadow-xl w-full max-w-xs" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Foto Kepala Keluarga</h3>
              <button onClick={() => setShowUploadMenu(false)} className="text-gray-400 hover:text-gray-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-2">
              <Button onClick={startCamera} className="w-full" variant="default">
                <Camera className="h-4 w-4 mr-2" /> Ambil dari Kamera
              </Button>
              <Button onClick={() => { setShowUploadMenu(false); fileInputRef.current?.click(); }} className="w-full" variant="outline">
                <ImageIcon className="h-4 w-4 mr-2" /> Pilih dari Galeri
              </Button>
              {currentFoto && (
                <Button
                  onClick={async () => {
                    setUploading(true);
                    setShowUploadMenu(false);
                    try {
                      const action = source === "sementara" ? pendudukSementaraRTAction : pendudukRTAction;
                      const r = await action("updateFotoKk", { id: recordId, fotoKk: "" });
                      if (r.status === 200) {
                        setCurrentFoto(null);
                        toast.success("Foto dihapus");
                        onUpdated?.();
                      }
                    } catch { toast.error("Gagal menghapus"); }
                    finally { setUploading(false); }
                  }}
                  className="w-full text-red-600"
                  variant="ghost"
                >
                  Hapus Foto
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Camera modal */}
      {showCamera && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm bg-white rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold flex items-center gap-2"><Camera className="h-4 w-4" /> Ambil Foto</h3>
              <button onClick={stopCamera} className="text-gray-400 hover:text-gray-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="relative mx-auto aspect-square w-full max-w-[280px] overflow-hidden rounded-full bg-black">
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" style={{ transform: "scaleX(-1)" }} />
            </div>
            <div className="mt-4 flex gap-2">
              <Button onClick={capturePhoto} disabled={uploading} className="flex-1">
                {uploading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Upload...</> : <><Camera className="h-4 w-4 mr-2" /> Ambil</>}
              </Button>
              <Button onClick={stopCamera} variant="outline">Batal</Button>
            </div>
          </div>
        </div>
      )}

      {/* Enlarge modal */}
      {showEnlarged && currentFoto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setShowEnlarged(false)}>
          <button className="absolute top-4 right-4 text-white/80 hover:text-white" onClick={() => setShowEnlarged(false)}>
            <X className="h-8 w-8" />
          </button>
          <img src={currentFoto} alt={namaKepala} className="max-w-full max-h-full rounded-lg object-contain" onClick={e => e.stopPropagation()} />
          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/80 text-sm">{namaKepala}</p>
        </div>
      )}

      {/* Hidden file input for gallery */}
      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileSelect} className="hidden" />
    </>
  );
}
'''

# =========================================================================
# File target: (konten, path_relatif_dari_root_repo)
# =========================================================================
WRITE_FILES = [
    (BLOB_TS, "src/lib/server/utils/blob.ts"),
    (CAMERA_HELPER, "src/lib/client/camera-permission.ts"),
    (SELFIE_TSX, "src/components/selfie-camera.tsx"),
    (FOTO_KK_TSX, "src/components/foto-kepala-keluarga.tsx"),
]

# 12 file yg import-nya @vercel/blob dialihkan ke helper.
BLOB_TARGETS = [
    "src/lib/server/actions/struktur-organisasi.ts",
    "src/lib/server/actions/cek-bansos.ts",
    "src/lib/server/actions/perbaikan-desil.ts",
    "src/lib/server/actions/berita.ts",
    "src/lib/server/actions/upload-gambar.ts",
    "src/lib/server/actions/upload-foto-struktur.ts",
    "src/lib/server/actions/upload-foto-profil.ts",
    "src/lib/server/actions/upload-foto-desil.ts",
    "src/lib/server/actions/upload-foto-cek-bansos.ts",
    "src/lib/server/actions/upload-foto-kk.ts",
    "src/lib/server/services/upload.ts",
    "src/lib/server/services/permohonan-delete.ts",
]

NEW_SRC = "@/lib/server/utils/blob"
OLD_SRC = "@vercel/blob"


def main():
    # Repo target: argumen, atau CWD (jalankan dari root repo).
    if len(sys.argv) > 1:
        repo = Path(sys.argv[1]).expanduser().resolve()
    else:
        repo = Path.cwd().resolve()

    if not (repo / "prisma" / "schema.prisma").exists():
        print("ERROR: bukan root repo (tidak ada prisma/schema.prisma di %s)." % repo)
        print("Jalankan dari root repo, atau: python3 fix_all.py /path/ke/repo")
        sys.exit(1)

    print("=" * 60)
    print("Repo target: %s" % repo)
    print("=" * 60)

    # [1/2] Tulis 4 file (blob.ts baru, camera-permission.ts baru,
    #      selfie-camera.tsx & foto-kepala-keluarga.tsx ditimpa).
    print("\n[1/2] Tulis file (blob helper, kamera helper, 2 komponen):")
    for content, rel in WRITE_FILES:
        dst = repo / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        # Backup kalau file sudah ada & berbeda (jangan timpa tanpa backup).
        if dst.exists() and dst.read_bytes() != content.encode("utf-8"):
            bak = dst.with_suffix(dst.suffix + ".bak")
            shutil.copy2(dst, bak)
            print("  BACKUP: %s -> %s" % (rel, bak.name))
        dst.write_text(content, encoding="utf-8")
        print("  OK   : %s" % rel)

    # [2/2] Alihkan import @vercel/blob -> helper di 12 file.
    print("\n[2/2] Update import @vercel/blob -> @/lib/server/utils/blob:")
    pattern = re.compile(
        r'(import\s+\{[^}]*\}\s+from\s+["\'])' + re.escape(OLD_SRC) + r'(["\'])'
    )
    changed = 0
    for rel in BLOB_TARGETS:
        f = repo / rel
        if not f.exists():
            print("  SKIP (tidak ada): %s" % rel)
            continue
        text = f.read_text(encoding="utf-8")
        new_text, n = pattern.subn(r"\1" + NEW_SRC + r"\2", text, count=1)
        if n == 0:
            if NEW_SRC in text:
                print("  SKIP (sudah pakai helper): %s" % rel)
            else:
                print("  WARN (tidak nemu import @vercel/blob): %s" % rel)
            continue
        f.write_text(new_text, encoding="utf-8")
        print("  OK   : %s" % rel)
        changed += 1

    print("\n" + "=" * 60)
    print("SELESAI. 4 file ditulis, %d import diubah." % changed)
    print("=" * 60)
    print("\nLANGKAH MANUAL BERIKUTNYA (tidak bisa otomatis):")
    print("  1. Set env BLOB_READ_WRITE_TOKEN di Vercel")
    print("     (Project Settings -> Environment Variables = token Blob Anda).")
    print("  2. git add -A")
    print("  3. git commit -m \"fix: Blob token + kamera\"")
    print("  4. git push origin main")
    print("  5. Redeploy di Vercel.")
    print("  6. Akses via HTTPS. Dev dari HP: next dev --experimental-https.")
    print("  7. Login ulang.")


if __name__ == "__main__":
    main()
