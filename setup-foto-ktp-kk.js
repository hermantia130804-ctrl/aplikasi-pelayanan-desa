#!/usr/bin/env node
/**
 * setup-foto-ktp-kk.js — Patch "Foto KTP KK + Kartu KK" per kelompok KK
 * di tab Penduduk Sementara (akun RT). Base64 di DB, kompres client-side, lightbox.
 *
 * Idempoten: aman dijalankan berulang. Tidak auto-push.
 * Setelah jalankan: npx prisma generate && npx prisma db push && npm run build
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const log = (m) => console.log(m);
let okCount = 0, skipCount = 0, failCount = 0;
const step = (name, status, detail) => {
  const icon = status === "ok" ? "v" : status === "skip" ? "-" : "x";
  log("  " + icon + " " + name + (detail ? " — " + detail : ""));
  if (status === "ok") okCount++; else if (status === "skip") skipCount++; else failCount++;
};

log("=== setup-foto-ktp-kk.js — Foto KTP KK + Kartu KK (base64, per kelompok KK) ===");

const schemaPath = path.join(ROOT, "prisma", "schema.prisma");
const dwsPath = path.join(ROOT, "src", "components", "data-warga-sementara.tsx");
const actionPath = path.join(ROOT, "src", "lib", "server", "actions", "penduduk-sementara-rt.ts");
const newCompPath = path.join(ROOT, "src", "components", "foto-ktp-kk-keluarga.tsx");

if (!fs.existsSync(schemaPath) || !fs.existsSync(dwsPath) || !fs.existsSync(actionPath)) {
  log("ERROR: jalankan di root repo aplikasi-pelayanan-desa.");
  log("  butuh: prisma/schema.prisma, src/components/data-warga-sementara.tsx, src/lib/server/actions/penduduk-sementara-rt.ts");
  process.exit(1);
}

function read(p) { return fs.readFileSync(p, "utf8"); }
function write(p, c) { fs.writeFileSync(p, c, "utf8"); }

// ============================================================
// 1. NEW component: src/components/foto-ktp-kk-keluarga.tsx
// ============================================================
log("\n[1] Komponen baru src/components/foto-ktp-kk-keluarga.tsx");
if (fs.existsSync(newCompPath)) {
  step("file sudah ada", "skip", "tidak ditimpa");
} else {
  const comp = buildComponentSource();
  write(newCompPath, comp);
  step("tulis file baru", "ok");
}

// ============================================================
// 2. Schema: + fotoKtpKk + fotoKartuKk di model PendudukSementara
// ============================================================
log("\n[2] schema.prisma — tambah field fotoKtpKk + fotoKartuKk");
{
  let schema = read(schemaPath);
  if (schema.includes("@map(\"foto_ktp_kk\")")) {
    step("field fotoKtpKk sudah ada", "skip");
  } else if (!schema.includes("@@map(\"penduduk_sementara\")")) {
    step("anchor @@map(\"penduduk_sementara\") tidak ketemu", "fail");
  } else {
    schema = schema.replace(
      '@@map("penduduk_sementara")',
      'fotoKtpKk           String?  @map("foto_ktp_kk")\n  fotoKartuKk         String?  @map("foto_kartu_kk")\n  @@map("penduduk_sementara")'
    );
    write(schemaPath, schema);
    step("tambah 2 field sebelum @@map(\"penduduk_sementara\")", "ok");
  }
}

// ============================================================
// 3. data-warga-sementara.tsx: + field di type Penduduk
// ============================================================
log("\n[3] data-warga-sementara.tsx — tambah field di interface Penduduk");
{
  let c = read(dwsPath);
  if (c.includes("fotoKtpKk?: string | null;")) {
    step("field fotoKtpKk? sudah ada", "skip");
  } else {
    const re = /(fotoKk\?: string \| null;)[ \t]*\r?\n(\s*\})/;
    if (!re.test(c)) {
      step("anchor fotoKk?: ... } tidak ketemu", "fail");
    } else {
      c = c.replace(re, "$1\n  fotoKtpKk?: string | null;\n  fotoKartuKk?: string | null;\n$2");
      write(dwsPath, c);
      step("tambah fotoKtpKk? + fotoKartuKk? setelah fotoKk?", "ok");
    }
  }
}

// ============================================================
// 4. data-warga-sementara.tsx: + import FotoKtpKkKeluarga
// ============================================================
log("\n[4] data-warga-sementara.tsx — import FotoKtpKkKeluarga");
{
  let c = read(dwsPath);
  if (c.includes("foto-ktp-kk-keluarga")) {
    step("import sudah ada", "skip");
  } else {
    const anchor = "import { FotoKepalaKeluarga } from '@/components/foto-kepala-keluarga';";
    if (!c.includes(anchor)) {
      step("anchor import FotoKepalaKeluarga tidak ketemu", "fail");
    } else {
      c = c.replace(anchor, anchor + "\nimport { FotoKtpKkKeluarga } from '@/components/foto-ktp-kk-keluarga';");
      write(dwsPath, c);
      step("tambah import setelah FotoKepalaKeluarga", "ok");
    }
  }
}

// ============================================================
// 5. server action: + operation "updateFotoKtpKk"
// ============================================================
log("\n[5] penduduk-sementara-rt.ts — operation updateFotoKtpKk");
{
  let c = read(actionPath);
  if (c.includes('operation === "updateFotoKtpKk"')) {
    step("operation updateFotoKtpKk sudah ada", "skip");
  } else {
    const anchor = '    return { status: 400, error: "Operasi tidak dikenal" };';
    if (!c.includes(anchor)) {
      step("anchor fallback return tidak ketemu", "fail");
    } else {
      const block = '    // ===== UPDATE FOTO KTP KK / KARTU KK (base64) =====\n' +
        '    if (operation === "updateFotoKtpKk") {\n' +
        '      const { id, field, value } = (payload ?? {}) as { id?: string; field?: string; value?: string };\n' +
        '      if (!id) throw new ApiError(status.BAD_REQUEST, "ID diperlukan");\n' +
        '      if (field !== "fotoKtpKk" && field !== "fotoKartuKk") throw new ApiError(status.BAD_REQUEST, "Field tidak valid");\n' +
        '      const existing = await prisma.pendudukSementara.findUnique({ where: { pendudukSementaraId: id } });\n' +
        '      if (!existing) throw new ApiError(status.NOT_FOUND, "Data tidak ditemukan.");\n' +
        '      const bolehKelola = isStaff || existing.userId === session.user.userId || (!!me?.noRt && !!me?.noRw && existing.noRt === me.noRt && existing.noRw === me.noRw);\n' +
        '      if (!bolehKelola) throw new ApiError(status.FORBIDDEN, "Akses ditolak.");\n' +
        '      const data: { fotoKtpKk?: string | null; fotoKartuKk?: string | null } = {};\n' +
        '      if (field === "fotoKtpKk") data.fotoKtpKk = value || null;\n' +
        '      else data.fotoKartuKk = value || null;\n' +
        '      await prisma.pendudukSementara.update({ where: { pendudukSementaraId: id }, data });\n' +
        '      revalidatePath("/data-warga");\n' +
        '      revalidatePath("/dashboard");\n' +
        '      revalidatePath("/");\n' +
        '      return { status: 200, message: "Foto berhasil disimpan" };\n' +
        '    }\n\n';
      c = c.replace(anchor, block + anchor);
      write(actionPath, c);
      step("tambah operation updateFotoKtpKk sebelum fallback return", "ok");
    }
  }
}

// ============================================================
// 6. data-warga-sementara.tsx: render <FotoKtpKkKeluarga/> di bawah anggota terakhir
// ============================================================
log("\n[6] data-warga-sementara.tsx — render FotoKtpKkKeluarga di bawah anggota terakhir per KK");
{
  let c = read(dwsPath);
  if (c.includes("<FotoKtpKkKeluarga")) {
    step("render <FotoKtpKkKeluarga> sudah ada", "skip");
  } else {
    const mapMatch = c.match(/group\.anggota\.map\s*\(\s*a\s*=>\s*\(/);
    if (!mapMatch) {
      step("anchor group.anggota.map tidak ketemu", "fail");
    } else {
      const mapStart = mapMatch.index;
      const mapClose = c.indexOf("))}", mapStart);
      const divClose = c.indexOf("</div>", mapClose);
      if (mapClose === -1 || divClose === -1 || divClose > mapClose + 200) {
        step("anchor penutup map/div tidak ketemu", "fail");
      } else {
        const insertPoint = mapClose + 3;
        const insertion =
          "\n                        {group.kepala && (\n" +
          "                          <FotoKtpKkKeluarga\n" +
          "                            recordId={group.kepala.pendudukSementaraId}\n" +
          "                            fotoKtpKk={group.kepala.fotoKtpKk}\n" +
          "                            fotoKartuKk={group.kepala.fotoKartuKk}\n" +
          "                            namaKepala={group.kepala.namaLengkap}\n" +
          "                            canEdit={isAdmin}\n" +
          "                            onUpdated={() => fetchPenduduk()}\n" +
          "                          />\n" +
          "                        )}";
        c = c.slice(0, insertPoint) + insertion + c.slice(insertPoint);
        write(dwsPath, c);
        step("sisip <FotoKtpKkKeluarga/> setelah anggota.map, sebelum </div>", "ok");
      }
    }
  }
}

// ============================================================
// Summary
// ============================================================
log("\n" + "=".repeat(72));
log("SELESAI. OK=" + okCount + " SKIP=" + skipCount + " FAIL=" + failCount);
if (failCount > 0) {
  log("\nAda langkah FAIL — paste output ini ke saya, saya kirim perbaikan.");
} else {
  log("\nLANGKAH BERIKUTNYA (wajib, jangan skip):");
  log("  1. npx prisma generate          (regenerate client dgn field baru)");
  log("  2. npx prisma db push           (buat kolom foto_ktp_kk + foto_kartu_kk di DB)");
  log("  3. npm run build                (PASTIKAN kompil sukses sebelum push!)");
  log("  4. git add -A && git commit -m \"feat: foto KTP KK + Kartu KK (base64, per kelompok KK)\" && git push origin main");
  log("\nSetelah deploy:");
  log("  RT: buka Kelola Data Warga -> Penduduk Sementara -> klik KK -> anggota terbuka ->");
  log("      2 thumbnail di bawah anggota terakhir (KTP Kepala Keluarga + Kartu Keluarga).");
  log("  Klik thumbnail (ada foto) -> perbesar. Klik tombol kamera/galeri -> upload.");
}

// ============================================================
// Component source (dipisah agar mudah dibaca)
// ============================================================
function buildComponentSource() {
  return [
    '"use client";',
    '',
    'import { useState, useRef, useEffect, useCallback, type ChangeEvent } from "react";',
    'import { Camera, Image as ImageIcon, X, Loader2, FileImage, Trash2 } from "lucide-react";',
    'import { sementaraRTAction } from "@/lib/server/actions/penduduk-sementara-rt";',
    'import { toast } from "sonner";',
    '',
    '/**',
    ' * Kompres gambar ke base64 data URL (tanpa upload ke storage eksternal):',
    ' * - Resize max 1000x1000px (maintain aspect ratio)',
    ' * - Convert ke JPEG quality 0.7',
    ' * - Hasil: base64 ~150-300KB (cukup tajam untuk KTP/KK, simpan langsung di DB)',
    ' */',
    'async function compressToDataUrl(file: File | Blob, maxDim = 1000, quality = 0.7): Promise<string> {',
    '  const img = new Image();',
    '  const url = URL.createObjectURL(file);',
    '  try {',
    '    await new Promise<void>((resolve, reject) => {',
    '      img.onload = () => resolve();',
    '      img.onerror = () => reject(new Error("Gagal load gambar"));',
    '      img.src = url;',
    '    });',
    '  } finally {',
    '    URL.revokeObjectURL(url);',
    '  }',
    '  let { naturalWidth: width, naturalHeight: height } = img;',
    '  if (width > maxDim || height > maxDim) {',
    '    const ratio = Math.min(maxDim / width, maxDim / height);',
    '    width = Math.round(width * ratio);',
    '    height = Math.round(height * ratio);',
    '  }',
    '  const canvas = document.createElement("canvas");',
    '  canvas.width = width;',
    '  canvas.height = height;',
    '  const ctx = canvas.getContext("2d");',
    '  if (!ctx) throw new Error("Canvas tidak didukung");',
    '  ctx.drawImage(img, 0, 0, width, height);',
    '  return canvas.toDataURL("image/jpeg", quality);',
    '}',
    '',
    'type FotoSlot = "fotoKtpKk" | "fotoKartuKk";',
    '',
    'interface FotoKtpKkKeluargaProps {',
    '  recordId: string;',
    '  fotoKtpKk?: string | null;',
    '  fotoKartuKk?: string | null;',
    '  namaKepala: string;',
    '  canEdit?: boolean;',
    '  onUpdated?: () => void;',
    '}',
    '',
    '/**',
    ' * 2 foto dokumen per kelompok KK (KTP Kepala Keluarga + Kartu Keluarga).',
    ' * Thumbnail gaya profil, klik perbesar, upload kamera HP / galeri, kompres -> base64 -> DB.',
    ' * Dipasang di data-warga-sementara.tsx, di bawah anggota terakhir per KK.',
    ' */',
    'export function FotoKtpKkKeluarga({',
    '  recordId,',
    '  fotoKtpKk,',
    '  fotoKartuKk,',
    '  namaKepala,',
    '  canEdit = false,',
    '  onUpdated,',
    '}: FotoKtpKkKeluargaProps) {',
    '  const [ktpFoto, setKtpFoto] = useState<string | null | undefined>(fotoKtpKk);',
    '  const [kkFoto, setKkFoto] = useState<string | null | undefined>(fotoKartuKk);',
    '  const [enlarged, setEnlarged] = useState<FotoSlot | null>(null);',
    '  const [uploading, setUploading] = useState<FotoSlot | null>(null);',
    '  const cameraInputRef = useRef<HTMLInputElement>(null);',
    '  const galleryInputRef = useRef<HTMLInputElement>(null);',
    '  const activeSlotRef = useRef<FotoSlot | null>(null);',
    '',
    '  useEffect(() => { setKtpFoto(fotoKtpKk); }, [fotoKtpKk]);',
    '  useEffect(() => { setKkFoto(fotoKartuKk); }, [fotoKartuKk]);',
    '',
    '  const saveFoto = useCallback(async (slot: FotoSlot, dataUrl: string) => {',
    '    setUploading(slot);',
    '    try {',
    '      const r = await sementaraRTAction("updateFotoKtpKk", {',
    '        id: recordId, field: slot, value: dataUrl,',
    '      });',
    '      if (r.status === 200) {',
    '        if (slot === "fotoKtpKk") setKtpFoto(dataUrl); else setKkFoto(dataUrl);',
    '        toast.success(slot === "fotoKtpKk" ? "Foto KTP KK disimpan" : "Foto Kartu KK disimpan");',
    '        onUpdated?.();',
    '      } else {',
    '        toast.error(r.error || "Gagal menyimpan foto");',
    '      }',
    '    } catch {',
    '      toast.error("Terjadi kesalahan");',
    '    } finally {',
    '      setUploading(null);',
    '      activeSlotRef.current = null;',
    '    }',
    '  }, [recordId, onUpdated]);',
    '',
    '  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {',
    '    const slot = activeSlotRef.current;',
    '    const file = e.target.files?.[0];',
    '    if (!file || !slot) { e.target.value = ""; return; }',
    '    if (!file.type.startsWith("image/")) {',
    '      toast.error("File harus berupa gambar");',
    '      e.target.value = "";',
    '      return;',
    '    }',
    '    setUploading(slot);',
    '    try {',
    '      const dataUrl = await compressToDataUrl(file, 1000, 0.7);',
    '      await saveFoto(slot, dataUrl);',
    '    } catch {',
    '      toast.error("Gagal memproses gambar");',
    '      setUploading(null);',
    '    } finally {',
    '      e.target.value = "";',
    '    }',
    '  };',
    '',
    '  const openCamera = (slot: FotoSlot) => { activeSlotRef.current = slot; cameraInputRef.current?.click(); };',
    '  const openGallery = (slot: FotoSlot) => { activeSlotRef.current = slot; galleryInputRef.current?.click(); };',
    '  const hapusFoto = async (slot: FotoSlot) => {',
    '    setUploading(slot);',
    '    try {',
    '      const r = await sementaraRTAction("updateFotoKtpKk", { id: recordId, field: slot, value: "" });',
    '      if (r.status === 200) {',
    '        if (slot === "fotoKtpKk") setKtpFoto(null); else setKkFoto(null);',
    '        toast.success("Foto dihapus");',
    '        onUpdated?.();',
    '      } else { toast.error(r.error || "Gagal menghapus"); }',
    '    } catch { toast.error("Gagal menghapus"); }',
    '    finally { setUploading(null); }',
    '  };',
    '',
    '  const renderSlot = (slot: FotoSlot, label: string, foto: string | null | undefined) => (',
    '    <div className="flex flex-col items-center gap-1">',
    '      <button',
    '        type="button"',
    '        onClick={(e) => {',
    '          e.stopPropagation();',
    '          if (foto) setEnlarged(slot);',
    '          else if (canEdit) openCamera(slot);',
    '        }}',
    '        className="relative rounded-lg overflow-hidden border-2 border-emerald-500/30 hover:border-emerald-500/60 transition-colors bg-emerald-50"',
    '        style={{ width: 84, height: 56 }}',
    '        title={foto ? "Klik untuk perbesar" : canEdit ? "Klik untuk foto" : "Belum ada foto"}',
    '      >',
    '        {foto ? (',
    '          <img src={foto} alt={label} className="w-full h-full object-cover" />',
    '        ) : (',
    '          <div className="w-full h-full flex flex-col items-center justify-center text-emerald-500">',
    '            <FileImage className="h-5 w-5" />',
    '            <span className="text-[9px] mt-0.5">Foto</span>',
    '          </div>',
    '        )}',
    '        {uploading === slot && (',
    '          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">',
    '            <Loader2 className="h-4 w-4 animate-spin text-white" />',
    '          </div>',
    '        )}',
    '      </button>',
    '      <span className="text-[10px] text-muted-foreground text-center leading-tight w-20 truncate" title={label}>',
    '        {label}',
    '      </span>',
    '      {canEdit && (',
    '        <div className="flex gap-1.5">',
    '          <button type="button" onClick={(e) => { e.stopPropagation(); openCamera(slot); }} className="text-emerald-600 hover:text-emerald-700" title="Ambil dari kamera">',
    '            <Camera className="h-3.5 w-3.5" />',
    '          </button>',
    '          <button type="button" onClick={(e) => { e.stopPropagation(); openGallery(slot); }} className="text-emerald-600 hover:text-emerald-700" title="Pilih dari galeri">',
    '            <ImageIcon className="h-3.5 w-3.5" />',
    '          </button>',
    '          {foto && (',
    '            <button type="button" onClick={(e) => { e.stopPropagation(); hapusFoto(slot); }} className="text-red-500 hover:text-red-600" title="Hapus foto">',
    '              <Trash2 className="h-3.5 w-3.5" />',
    '            </button>',
    '          )}',
    '        </div>',
    '      )}',
    '    </div>',
    '  );',
    '',
    '  const enlargedFoto = enlarged === "fotoKtpKk" ? ktpFoto : enlarged === "fotoKartuKk" ? kkFoto : null;',
    '',
    '  return (',
    '    <>',
    '      <div className="flex gap-3 px-3 py-2 border-t border-gray-200 bg-white items-start" onClick={(e) => e.stopPropagation()}>',
    '        {renderSlot("fotoKtpKk", "KTP Kepala Keluarga", ktpFoto)}',
    '        {renderSlot("fotoKartuKk", "Kartu Keluarga", kkFoto)}',
    '      </div>',
    '',
    '      {enlargedFoto && (',
    '        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setEnlarged(null)}>',
    '          <button className="absolute top-4 right-4 text-white/80 hover:text-white" onClick={() => setEnlarged(null)}>',
    '            <X className="h-8 w-8" />',
    '          </button>',
    '          <img',
    '            src={enlargedFoto}',
    '            alt={enlarged === "fotoKtpKk" ? "KTP Kepala Keluarga" : "Kartu Keluarga"}',
    '            className="max-w-full max-h-full rounded-lg object-contain"',
    '            onClick={(e) => e.stopPropagation()}',
    '          />',
    '          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/80 text-sm">{namaKepala}</p>',
    '        </div>',
    '      )}',
    '',
    '      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />',
    '      <input ref={galleryInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />',
    '    </>',
    '  );',
    '}',
    ''
  ].join('\n');
}
