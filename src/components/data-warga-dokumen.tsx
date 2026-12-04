'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Plus, Pencil, Trash2, FileText, Search, Printer, Eye, ImageDown, Users } from 'lucide-react';
import { toast } from 'sonner';
import { suratPengantarRTAction } from '@/lib/server/actions/surat-pengantar-rt';
import { kkWargaRTAction } from '@/lib/server/actions/kk-warga-rt';

// Adapter: endpoint asli (/api/surat-pengantar) -> server action (pola modul lain)
const apiFetch = async (path: string, init?: RequestInit): Promise<Response> => {
  const method = (init?.method ?? "GET").toUpperCase();
  const u = new URL(path, "http://x");
  const mk = (status: number, payload: unknown): Response =>
    new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;

  if (path.startsWith("/api/surat-pengantar")) {
    const wilRaw = u.searchParams.get("wil") ?? "";
    const [fRt, fRw] = wilRaw && wilRaw !== "SEMUA" ? wilRaw.split("|") : [undefined, undefined];
    if (method === "GET") { const r = await suratPengantarRTAction("list", { filterRt: fRt || undefined, filterRw: fRw || undefined }); return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error }); }
    if (method === "POST") { const r = await suratPengantarRTAction("create", body); return mk(r.status ?? 500, r); }
    if (method === "PUT") { const r = await suratPengantarRTAction("update", body); return mk(r.status ?? 500, r); }
    if (method === "DELETE") { const r = await suratPengantarRTAction("delete", { id: parseInt(u.searchParams.get("id") || "0") }); return mk(r.status ?? 500, r); }
  }

  if (path.startsWith("/api/kk-warga/search")) {
    const wilRaw = u.searchParams.get("wil") ?? "";
    const [fRt, fRw] = wilRaw && wilRaw !== "SEMUA" ? wilRaw.split("|") : [undefined, undefined];
    const q = u.searchParams.get("q") || undefined;
    const r = await kkWargaRTAction("search", { q, filterRt: fRt || undefined, filterRw: fRw || undefined });
    return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
  }

  if (path.startsWith("/api/kk-warga/load")) {
    const wilRaw = u.searchParams.get("wil") ?? "";
    const [fRt, fRw] = wilRaw && wilRaw !== "SEMUA" ? wilRaw.split("|") : [undefined, undefined];
    const noKk = u.searchParams.get("noKk") || undefined;
    const r = await kkWargaRTAction("loadKK", { noKk, filterRt: fRt || undefined, filterRw: fRw || undefined });
    return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
  }

  return mk(404, { error: "Endpoint tidak dikenal" });
};
import { formatTanggal } from '@/lib/server/utils/kependudukan';

interface SuratPengantar {
  id: number;
  nomorSurat: string;
  namaPemohon: string;
  nik: string;
  tujuan: string;
  keterangan: string | null;
  ketuaRW: string | null;
  createdAt: string;
}

interface TabDokumenRTProps {
  isAdmin?: boolean;
  isActive?: boolean;
  wilayah?: string;
  rtInfo?: {
    namaRT: string;
    rw: string;
    kelurahan: string;
    kecamatan: string;
    kabupaten: string;
    provinsi: string;
    ketuaRT: string | null;
  } | null;
}

export default function TabDokumenRT({ isAdmin = true, isActive = false, rtInfo, wilayah = 'SEMUA' }: TabDokumenRTProps) {
  const wilQ = wilayah && wilayah !== 'SEMUA' ? `?wil=${encodeURIComponent(wilayah)}` : '';
  const [suratList, setSuratList] = useState<SuratPengantar[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [previewSurat, setPreviewSurat] = useState<SuratPengantar | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  // ===== Sub-tab: "KK Warga" | "Surat Pengantar" =====
  const [subTab, setSubTab] = useState<'kk' | 'surat'>('surat');

  // ===== KK Warga state =====
  const [kkSearch, setKkSearch] = useState('');
  const [kkList, setKkList] = useState<Array<{ noKk: string; namaKK: string; alamat: string; noRt: string; noRw: string; jumlahAnggota: number }>>([]);
  const [kkLoading, setKkLoading] = useState(false);
  const [kkSelected, setKkSelected] = useState<{ noKk: string; namaKK: string; alamat: string; noRt: string; noRw: string; members: Array<Record<string, string>> } | null>(null);
  const [kkLoadLoading, setKkLoadLoading] = useState(false);
  const [kkError, setKkError] = useState('');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState({
    nomorSurat: '',
    namaPemohon: '',
    nik: '',
    tujuan: '',
    keterangan: '',
    ketuaRW: '',
  });
  const [formError, setFormError] = useState('');

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<SuratPengantar | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/surat-pengantar${wilQ}`);
      if (res.ok) {
        const data = await res.json();
        setSuratList(data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [wilQ]);

  // ===== KK Warga: search & load =====
  const searchKK = useCallback(async (q?: string) => {
    setKkLoading(true);
    setKkError('');
    try {
      const qParam = q ? `&q=${encodeURIComponent(q)}` : '';
      const res = await apiFetch(`/api/kk-warga/search?${wilQ.replace('?', '')}${qParam}`);
      if (res.ok) {
        const data = await res.json();
        setKkList(data);
      } else {
        setKkList([]);
      }
    } catch (error) {
      console.error(error);
      setKkError('Gagal mencari data KK');
    } finally {
      setKkLoading(false);
    }
  }, [wilQ]);

  const loadKK = async (noKk: string) => {
    setKkLoadLoading(true);
    setKkError('');
    try {
      const res = await apiFetch(`/api/kk-warga/load?${wilQ.replace('?', '')}&noKk=${encodeURIComponent(noKk)}`);
      if (res.ok) {
        const data = await res.json();
        setKkSelected(data);
      } else {
        const err = await res.json();
        setKkError(err.error || 'Data KK tidak ditemukan');
        setKkSelected(null);
      }
    } catch (error) {
      console.error(error);
      setKkError('Gagal memuat data KK');
      setKkSelected(null);
    } finally {
      setKkLoadLoading(false);
    }
  };

  // Load KK list when sub-tab switched to KK
  useEffect(() => {
    if (subTab === 'kk' && kkList.length === 0 && !kkLoading) {
      searchKK();
    }
  }, [subTab]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (isActive) fetchData();
  }, [isActive, fetchData]);

  const openAdd = () => {
    setFormError('');
    setEditingId(null);
    setFormData({
      nomorSurat: '',
      namaPemohon: '',
      nik: '',
      tujuan: '',
      keterangan: '',
      ketuaRW: '',
    });
    setShowForm(true);
  };

  const openEdit = (s: SuratPengantar) => {
    setFormError('');
    setEditingId(s.id);
    setFormData({
      nomorSurat: s.nomorSurat,
      namaPemohon: s.namaPemohon,
      nik: s.nik,
      tujuan: s.tujuan,
      keterangan: s.keterangan || '',
      ketuaRW: s.ketuaRW || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    setFormError('');

    if (!formData.nomorSurat.trim()) { setFormError('Nomor surat wajib diisi'); return; }
    if (!formData.namaPemohon.trim()) { setFormError('Nama pemohon wajib diisi'); return; }
    if (!formData.nik.trim()) { setFormError('NIK wajib diisi'); return; }
    if (formData.nik.trim().length !== 16) { setFormError('NIK harus 16 digit'); return; }
    if (!formData.tujuan.trim()) { setFormError('Tujuan surat wajib diisi'); return; }

    try {
      const isEdit = !!editingId;
      const method = isEdit ? 'PUT' : 'POST';
      const body: any = { ...formData };
      if (isEdit) body.id = editingId;

      const res = await apiFetch('/api/surat-pengantar', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        toast.success(`Surat pengantar ${isEdit ? 'diperbarui' : 'ditambahkan'}`);
        setShowForm(false);
        fetchData();
      } else {
        const err = await res.json();
        setFormError(err.error || 'Gagal menyimpan');
      }
    } catch {
      setFormError('Terjadi kesalahan');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiFetch(`/api/surat-pengantar?id=${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setDeleteTarget(null);
        fetchData();
        toast.success('Surat pengantar berhasil dihapus');
      } else {
        const err = await res.json();
        toast.error(err.error || 'Gagal menghapus');
      }
    } catch {
      toast.error('Terjadi kesalahan koneksi');
    }
  };

  // Helper untuk format tanggal
  const getTanggalHariIni = () => {
    const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const today = new Date();
    return `${today.getDate()} ${bulan[today.getMonth()]} ${today.getFullYear()}`;
  };

  // Cetak surat
  const handleCetakSurat = (surat: SuratPengantar) => {
    const kelurahan = rtInfo?.kelurahan || 'SUKAMAJU';
    const kecamatan = rtInfo?.kecamatan || 'CIBUNGBULANG';
    const kabupaten = rtInfo?.kabupaten || 'BOGOR';
    const provinsi = rtInfo?.provinsi || 'JAWA BARAT';
    const namaRT = rtInfo?.namaRT || '001';
    const rw = rtInfo?.rw || '002';
    const ketuaRT = rtInfo?.ketuaRT || '...........................';

    const printContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Surat Pengantar - ${surat.namaPemohon}</title>
        <style>
          @page { size: A4; margin: 2cm 2.5cm; }
          body { font-family: 'Times New Roman', serif; padding: 20px 30px; margin: 0; font-size: 12pt; line-height: 1.6; color: #000; }
          .kop-title { font-size: 14pt; font-weight: bold; text-align: center; margin: 0; }
          .kop-subtitle { font-size: 12pt; font-weight: bold; text-align: center; margin: 3px 0; }
          .kop-address { font-size: 10pt; text-align: center; margin: 0; }
          .garis { border-top: 3px double #000; margin: 10px 0; }
          .judul { text-align: center; font-size: 14pt; font-weight: bold; text-decoration: underline; margin: 20px 0 10px; }
          .nomor { text-align: center; font-size: 12pt; margin-bottom: 20px; }
          .isi { text-align: justify; font-size: 12pt; margin-bottom: 15px; }
          table { width: 100%; font-size: 12pt; margin: 15px 0; }
          td { padding: 3px 5px; vertical-align: top; }
          td.label { width: 150px; }
          td.titik { width: 20px; }
          .penutup { text-align: justify; font-size: 12pt; margin: 20px 0; }
          .ttd-wrapper { display: flex; justify-content: space-between; margin-top: 40px; padding: 0 20px; }
          .ttd-box { text-align: center; min-width: 180px; }
          .ttd-jabatan { font-size: 11pt; margin-bottom: 5px; }
          .ttd-nama { font-size: 12pt; font-weight: bold; margin-top: 70px; }
          .mengetahui { text-align: center; margin-top: 50px; }
        </style>
      </head>
      <body>
        <p class="kop-title">RUKUN TETANGGA ${namaRT} / RW. ${rw}</p>
        <p class="kop-subtitle">DESA ${kelurahan}</p>
        <p class="kop-address">KECAMATAN ${kecamatan} - KABUPATEN ${kabupaten}</p>
        <p class="kop-address">PROVINSI ${provinsi}</p>
        <div class="garis"></div>
        <p class="judul">SURAT PENGANTAR</p>
        <p class="nomor">Nomor: ${surat.nomorSurat}</p>
        <p class="isi">Yang bertanda tangan di bawah ini, Ketua RT ${namaRT} RW ${rw} Desa ${kelurahan}, Kecamatan ${kecamatan}, Kabupaten ${kabupaten}, menerangkan dengan sebenarnya bahwa:</p>
        <table>
          <tr><td class="label">Nama</td><td class="titik">:</td><td><strong>${surat.namaPemohon}</strong></td></tr>
          <tr><td class="label">NIK</td><td class="titik">:</td><td>${surat.nik}</td></tr>
          <tr><td class="label">Maksud / Tujuan</td><td class="titik">:</td><td><strong>${surat.tujuan}</strong></td></tr>
          ${surat.keterangan ? `<tr><td class="label">Keterangan</td><td class="titik">:</td><td>${surat.keterangan}</td></tr>` : ''}
        </table>
        <p class="penutup">Demikian Surat Pengantar ini kami buat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.</p>
        <div class="ttd-wrapper">
          <div class="ttd-box">
            <p class="ttd-jabatan">Yang Bersangkutan</p>
            <p class="ttd-nama">${surat.namaPemohon}</p>
          </div>
          <div class="ttd-box">
            <p class="ttd-jabatan">${kelurahan}, ${getTanggalHariIni()}</p>
            <p class="ttd-jabatan">Ketua RT ${namaRT} / RW ${rw}</p>
            <p class="ttd-nama">${ketuaRT}</p>
          </div>
        </div>
        <div class="mengetahui">
          <p>Mengetahui,</p>
          <p>Ketua RW ${rw}</p>
          <p class="ttd-nama" style="margin-top: 70px; display: inline-block;">${surat.ketuaRW || '.........................'}</p>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Popup blocker aktif. Izinkan popup untuk domain ini, lalu klik Cetak lagi.');
      return;
    }
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();

    // Robust print: tunggu font + gambar load, baru buka dialog print. Fallback 3 detik.
    const triggerPrint = async () => {
      try {
        const doc = printWindow.document;
        const fontReady = (doc.fonts && doc.fonts.ready) ? doc.fonts.ready : Promise.resolve();
        const imgs = Array.from(doc.images || []);
        const imgReady = Promise.all(imgs.map(img => img.complete
          ? Promise.resolve()
          : new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); })));
        await Promise.race([
          Promise.all([fontReady, imgReady]),
          new Promise(r => setTimeout(r, 3000)),
        ]);
      } catch (_) { /* print anyway */ }
      try { printWindow.focus(); printWindow.print(); }
      catch (_) { /* user bisa Ctrl+P manual */ }
    };
    printWindow.onafterprint = () => { try { printWindow.close(); } catch (_) {} };
    triggerPrint();
  };

  // Download JPG - Ukuran A4 dengan kualitas tinggi
  const handleDownloadJPG = async () => {
    if (!previewSurat) {
      toast.error('Gagal mengambil data surat');
      return;
    }

    try {
      const surat = previewSurat;
      const kelurahan = rtInfo?.kelurahan || 'SUKAMAJU';
      const kecamatan = rtInfo?.kecamatan || 'CIBUNGBULANG';
      const kabupaten = rtInfo?.kabupaten || 'BOGOR';
      const provinsi = rtInfo?.provinsi || 'JAWA BARAT';
      const namaRT = rtInfo?.namaRT || '001';
      const rw = rtInfo?.rw || '002';
      const ketuaRT = rtInfo?.ketuaRT || '...........................';

      // Dimensi A4 @ 96dpi
      const a4W = 794;
      const a4H = 1123;
      const scale = 2; // untuk kualitas lebih tinggi

      // Buat canvas langsung dengan ukuran A4
      const canvas = document.createElement('canvas');
      canvas.width = a4W * scale;
      canvas.height = a4H * scale;
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        toast.error('Gagal membuat canvas');
        return;
      }

      // Background putih
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Set scale
      ctx.scale(scale, scale);
      
      // Font settings
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'top';
      
      // Margin
      const marginLeft = 70;
      const marginRight = 70;
      const marginTop = 60;
      const contentWidth = a4W - marginLeft - marginRight;
      
      let y = marginTop;
      
      // KOP SURAT
      ctx.font = 'bold 14pt "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText(`RUKUN TETANGGA ${namaRT} / RW.${rw}`, a4W / 2, y);
      y += 22;
      
      ctx.font = 'bold 12pt "Times New Roman", serif';
      ctx.fillText(`DESA ${kelurahan}`, a4W / 2, y);
      y += 18;
      
      ctx.font = '11pt "Times New Roman", serif';
      ctx.fillText(`KECAMATAN ${kecamatan} - KABUPATEN ${kabupaten}`, a4W / 2, y);
      y += 16;
      
      ctx.fillText(`PROVINSI ${provinsi}`, a4W / 2, y);
      y += 20;
      
      // Garis double
      ctx.beginPath();
      ctx.moveTo(marginLeft, y);
      ctx.lineTo(a4W - marginRight, y);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(marginLeft, y + 4);
      ctx.lineTo(a4W - marginRight, y + 4);
      ctx.lineWidth = 1;
      ctx.stroke();
      y += 25;
      
      // JUDUL SURAT (tanpa underline)
      ctx.font = 'bold 14pt "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText('SURAT PENGANTAR', a4W / 2, y);
      y += 25;
      
      ctx.font = '11pt "Times New Roman", serif';
      ctx.fillText(`Nomor: ${surat.nomorSurat}`, a4W / 2, y);
      y += 30;
      
      // ISI SURAT - Paragraf pembuka
      ctx.font = '12pt "Times New Roman", serif';
      ctx.textAlign = 'left';
      const isiText = `Yang bertanda tangan di bawah ini, Ketua RT ${namaRT} RW ${rw} Desa ${kelurahan}, Kecamatan ${kecamatan}, Kabupaten ${kabupaten}, menerangkan dengan sebenarnya bahwa:`;
      const lines = wrapTextLines(ctx, isiText, contentWidth);
      lines.forEach((line: string, index: number) => {
        ctx.fillText(line, marginLeft, y + (index * 18));
      });
      y += lines.length * 18 + 15;
      
      // TABEL DATA
      ctx.textAlign = 'left';
      const tableX = marginLeft + 30;
      
      ctx.font = '12pt "Times New Roman", serif';
      ctx.fillText('Nama', tableX, y);
      ctx.fillText(':', tableX + 120, y);
      ctx.font = 'bold 12pt "Times New Roman", serif';
      ctx.fillText(surat.namaPemohon, tableX + 140, y);
      y += 22;
      
      ctx.font = '12pt "Times New Roman", serif';
      ctx.fillText('NIK', tableX, y);
      ctx.fillText(':', tableX + 120, y);
      ctx.fillText(surat.nik, tableX + 140, y);
      y += 22;
      
      ctx.fillText('Maksud / Tujuan', tableX, y);
      ctx.fillText(':', tableX + 120, y);
      ctx.font = 'bold 12pt "Times New Roman", serif';
      ctx.fillText(surat.tujuan, tableX + 140, y);
      y += 22;
      
      if (surat.keterangan) {
        ctx.font = '12pt "Times New Roman", serif';
        ctx.fillText('Keterangan', tableX, y);
        ctx.fillText(':', tableX + 120, y);
        ctx.fillText(surat.keterangan, tableX + 140, y);
        y += 22;
      }
      y += 20;
      
      // PENUTUP
      ctx.font = '12pt "Times New Roman", serif';
      ctx.textAlign = 'left';
      const penutupText = 'Demikian Surat Pengantar ini kami buat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.';
      const penutupLines = wrapTextLines(ctx, penutupText, contentWidth);
      penutupLines.forEach((line: string, index: number) => {
        ctx.fillText(line, marginLeft, y + (index * 18));
      });
      y += penutupLines.length * 18 + 40;
      
      // TANDA TANGAN - 2 kolom
      const colWidth = contentWidth / 2 - 20;
      const leftColX = marginLeft + colWidth / 2;
      const rightColX = a4W / 2 + 20 + colWidth / 2;
      
      // Baris pertama - sejajar
      ctx.font = '12pt "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${kelurahan}, ${getTanggalHariIni()}`, rightColX, y);
      y += 20;
      
      // Baris kedua - sejajar
      ctx.fillText('Yang Bersangkutan,', leftColX, y);
      ctx.fillText(`Ketua RT ${namaRT} / RW ${rw}`, rightColX, y);
      
      // Nama sejajar di bawah
      ctx.font = 'bold 12pt "Times New Roman", serif';
      ctx.fillText(surat.namaPemohon, leftColX, y + 50);
      ctx.fillText(ketuaRT, rightColX, y + 50);
      
      y += 110;
      
      // Mengetahui
      ctx.textAlign = 'center';
      ctx.font = '12pt "Times New Roman", serif';
      ctx.fillText('Mengetahui,', a4W / 2, y);
      y += 18;
      ctx.fillText(`Ketua RW ${rw}`, a4W / 2, y);
      y += 70;
      
      ctx.font = 'bold 12pt "Times New Roman", serif';
      ctx.fillText(surat.ketuaRW || '.............................', a4W / 2, y);
      
      // Download
      const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `Surat_Pengantar_${surat.namaPemohon.replace(/\s+/g, '_')}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success('File JPG berhasil diunduh');
    } catch (error) {
      console.error('Error exporting JPG:', error);
      toast.error('Gagal mengexport ke JPG');
    }
  };

  // Helper function untuk wrap text - returns array of lines
  const wrapTextLines = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? currentLine + ' ' + word : word;
      const metrics = ctx.measureText(testLine);
      
      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    
    if (currentLine) {
      lines.push(currentLine);
    }
    
    return lines;
  };

  // Filter by search
  const filtered = suratList.filter(s => {
    const q = search.toLowerCase();
    return (
      s.nomorSurat.toLowerCase().includes(q) ||
      s.namaPemohon.toLowerCase().includes(q) ||
      s.nik.includes(q) ||
      s.tujuan.toLowerCase().includes(q)
    );
  });

  // ===== KK Warga: format helpers & constants =====
  const formatEnumKK = (val: string): string => {
    if (!val || val === 'undefined') return '-';
    return val.replace(/_/g, ' ');
  };
  const formatTglKK = (iso: string): string => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  };
  const formatGolDarahKK = (val: string): string => {
    if (!val || val === 'TIDAK_TAHU' || val === 'undefined') return 'TIDAK TAHU';
    return val.replace(/_/g, '').replace('PLUS', '+').replace('MIN', '-');
  };
  const formatTanggalLahirKK = (iso: string): string => {
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  };

  const GARUDA_KK_IMG = "data:image/png;base64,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";
  const QR_KK_IMG = "data:image/png;base64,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x+f367ouHwFXUUkpRXKNY/U+5w8EDsBa+v1+b2afgwF80datW99//315s6amhlL659KlCxcuxNw4hBBKKFIvXdcxDbhtW7W1tcxxsrOzNUVNJBJYEIUxhqaSvNy8iuyK4uK9RUVFPp+vY8eOmq6tXr16U1GRqqp+v/+bOV/n5eeZpsmYY9uO7djIFyHGr1279txzz1VVdc7XX1sNlYIpzs/5i1rJ9Y1dKz4hJC0oAQAisVhNVY0QoGm0pro2FMow/D4zkQyFgthOptf/S0hfG3EQigpss2lzUWVlJQiia+qKFcu9o/9zyZLqykoBgjPepWuXcDgDbbSbNm2KRCJeOQCRZfv2bcuWLTMtmxJo0aJFx44d8RfXtZkIEIbPOKb/MbquYa3ieXPnrVu7FuWjE088EdNgEI+TqnAdlxHw7KutrZs16yvTNM8991wsbSrZC9wnRx511P3336/qmpU0Heb06d1bCHHd9dedcsqwTp06OY7zx++/P/Dgg0KIeCLBHGfatGlHHHHE0089nUwmP/jwg969ex9zzDEbN24E1/FL0wwh4PMvv1Qpveii8Xfffc8dd9yxdevWF1968cgjj6SKwhmLRCKXX3H5ASZ85MiR3377bVVNVauWbbp3637jTTd26dLllltuWbt2raqqtm3fcuutZ591Fip4VUUhDaqFEMaYz+ebOXPmSy+9hNrs1Cx51hn5qnffeff22241DL9pJk444YRNmzYJISglmq7JxT0wbjTAEgkHaS5E4jQi3QGrad/2P5YskQ+iFTlNQk4b6nXXXSdc09W3334LruTYslUrKRMxxvLz6/3cf/7pZ3Fw6St2udyeN48IfnqzH9vQWPbjjz96R7t48WL50xVXXAEA55x7TloPMvD11NNOA4DbbrstkUg89fTTAKAbeigUCgYCiqKoqlpYWNCqVat27dp17NSpc+fOXbt1a9WqlaZpo0aPsixr166dPr//ovGpvLfoFoHminffffcvv/3JJ5+E+oQfV0hvLVx0xLZnnn1OTviQIUP+ss8DwGHV0iEAboJ5xS1TIzykIkVlgXDOMaV4Kuump3uUClON0aFKUTE0tF5G9hrtBcRiMTT+xGKxUDBUVVWNb9d0zevq5a3kTt0wy/37969bt66qqmrw4MFCiIWLFm7fvr137949evRwHIcQIIRSQrlgjsNM05w1a1Zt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"
const OCR_FONT_B64 = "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";

  const renderKKTable = (kk: { noKk: string; namaKK: string; alamat: string; noRt: string; noRw: string; members: Array<Record<string, string>> }) => {
    const members = kk.members || [];
    const rows = [...members, ...Array(Math.max(0, 10 - members.length)).fill(null)].slice(0, 10);
    const cellL = 'border border-gray-700 px-1 py-0.5 text-[10px] text-left';
    const cellC = 'border border-gray-700 px-1 py-0.5 text-[10px] text-center';
    const hdr = 'border border-gray-700 px-1 py-0.5 text-[8px] font-bold bg-gray-200 text-center';
    const num = 'border border-gray-700 px-1 py-0.5 text-[7px] bg-gray-300 text-center font-normal';
    const labelClass = 'font-normal inline-block min-w-[150px]';
    return (
      <div className="overflow-x-auto w-full">
        <div className="bg-white p-3 text-black" style={{ fontFamily: 'Calibri, Arial, sans-serif', width: '100%', minWidth: '900px' }}>
          <style>{`@font-face { font-family: 'OCR A Extended'; src: url(data:font/woff2;base64,${OCR_FONT_B64}) format('woff2'); }`}</style>
          <div className="flex gap-2 items-start mb-1">
            <div className="flex flex-col items-center shrink-0" style={{ width: '115px' }}>
              <img src={GARUDA_KK_IMG} alt="Garuda" style={{ width: '100px', height: '112px' }} />
              <div className="text-[8px] font-bold text-center mt-1">REPUBLIK INDONESIA</div>
            </div>
            <div className="flex-1">
              <div className="text-center">
                <div className="text-[26px] font-bold tracking-wider">KARTU KELUARGA</div>
                <div className="text-[20px] mt-1" style={{fontFamily:"'OCR A Extended', monospace"}}>No. {kk.noKk}</div>
              </div>
              <div className="grid grid-cols-2 gap-x-7 gap-y-0 text-[9.5px] mt-1">
                <div><span className={labelClass}>Nama Kepala Keluarga</span> : <span className="font-bold">{kk.namaKK}</span></div>
                <div><span className={labelClass}>Desa/Kelurahan</span> : <span className="font-bold">{rtInfo?.kelurahan || 'SUKAMAJU'}</span></div>
                <div><span className={labelClass}>Alamat</span> : <span className="font-bold">{kk.alamat}</span></div>
                <div><span className={labelClass}>Kecamatan</span> : <span className="font-bold">{rtInfo?.kecamatan || 'CIBUNGBULANG'}</span></div>
                <div><span className={labelClass}>RT/RW</span> : <span className="font-bold">{kk.noRt} / {kk.noRw}</span></div>
                <div><span className={labelClass}>Kabupaten/Kota</span> : <span className="font-bold">{rtInfo?.kabupaten || 'BOGOR'}</span></div>
                <div><span className={labelClass}>Kode Pos</span> : <span className="font-bold">16630</span></div>
                <div><span className={labelClass}>Provinsi</span> : <span className="font-bold">{rtInfo?.provinsi || 'JAWA BARAT'}</span></div>
              </div>
            </div>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={hdr} style={{ width: '3%' }}>No.</th>
                <th className={hdr} style={{ width: '13%' }}>Nama Lengkap</th>
                <th className={hdr} style={{ width: '12%' }}>NIK</th>
                <th className={hdr} style={{ width: '8%' }}>Jenis Kelamin</th>
                <th className={hdr} style={{ width: '10%' }}>Tempat Lahir</th>
                <th className={hdr} style={{ width: '9%' }}>Tanggal Lahir</th>
                <th className={hdr} style={{ width: '7%' }}>Agama</th>
                <th className={hdr} style={{ width: '11%' }}>Pendidikan</th>
                <th className={hdr} style={{ width: '13%' }}>Jenis Pekerjaan</th>
                <th className={hdr} style={{ width: '7%' }}>Golongan Darah</th>
              </tr>
              <tr>
                <th className={num}>(1)</th>
                <th className={num} colSpan={2}>(2)</th>
                <th className={num}>(3)</th>
                <th className={num}>(4)</th>
                <th className={num}>(5)</th>
                <th className={num}>(6)</th>
                <th className={num}>(7)</th>
                <th className={num}>(8)</th>
                <th className={num}>(9)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m, i) => (
                <tr key={i}>
                  <td className={cellC}>{i + 1}</td>
                  <td className={cellL}>{m ? m.namaLengkap : '-'}</td>
                  <td className={cellL}>{m ? m.nik : '-'}</td>
                  <td className={cellL}>{m ? m.jenisKelamin : '-'}</td>
                  <td className={cellL}>{m ? m.tempatLahir : '-'}</td>
                  <td className={cellL}>{m ? formatTanggalLahirKK(m.tanggalLahir) : '-'}</td>
                  <td className={cellL}>{m ? formatEnumKK(m.agama) : '-'}</td>
                  <td className={cellL}>{m ? m.pendidikan : '-'}</td>
                  <td className={cellL}>{m ? m.pekerjaan : '-'}</td>
                  <td className={cellC}>{m ? formatGolDarahKK(m.golonganDarah) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={hdr} style={{ width: '3%' }} rowSpan={2}>No.</th>
                <th className={hdr} style={{ width: '9%' }}>Status Perkawinan</th>
                <th className={hdr} style={{ width: '8%' }}>Tanggal Perkawinan</th>
                <th className={hdr} style={{ width: '14%' }}>Status Hubungan Dalam Keluarga</th>
                <th className={hdr} style={{ width: '7%' }}>Kewarganegaraan</th>
                <th className={hdr} style={{ width: '18%' }} colSpan={2}>Dokumen Imigrasi</th>
                <th className={hdr} style={{ width: '41%' }} colSpan={2}>Nama Orang Tua</th>
              </tr>
              <tr>
                <th className={num}>(10)</th>
                <th className={num}>(11)</th>
                <th className={num}>(12)</th>
                <th className={num}>(13)</th>
                <th className={num}>No. Paspor</th>
                <th className={num}>No. KITAP</th>
                <th className={num}>Ayah</th>
                <th className={num}>Ibu</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m, i) => (
                <tr key={i}>
                  <td className={cellC}>{i + 1}</td>
                  <td className={cellL}>{m ? formatEnumKK(m.statusPerkawinan) : '-'}</td>
                  <td className={cellL}>{m ? formatTglKK(m.tanggalPerkawinan) : '-'}</td>
                  <td className={cellL}>{m ? formatEnumKK(m.statusKeluarga) : '-'}</td>
                  <td className={cellL}>{m ? m.kewarganegaraan : '-'}</td>
                  <td className={cellL}>-</td>
                  <td className={cellL}>-</td>
                  <td className={cellL}>{m ? m.namaAyah : '-'}</td>
                  <td className={cellL}>{m ? m.namaIbu : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="grid grid-cols-3 gap-3 mt-2 text-[9px]">
            <div className="text-left self-start">
              Dikeluarkan Tanggal: <span className="font-bold border border-gray-500 inline-block px-1">{new Date().getDate()}-{new Date().getMonth() + 1}-{new Date().getFullYear()}</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <div className="font-bold uppercase flex items-center justify-center" style={{minHeight:'30px'}}>Kepala Keluarga</div>
              <div style={{height:'100px'}} />
              <div className="font-bold underline">{kk.namaKK}</div>
              <div className="text-[6px] mt-0.5">Tanda Tangan/Cap Jempol</div>
            </div>
            <div className="flex flex-col items-center text-center">
              <div className="font-bold uppercase flex items-center justify-center text-center leading-tight" style={{minHeight:'30px'}}>KEPALA UPT KEPENDUDUKAN DAN PENCATATAN SIPIL WILAYAH III KAB.BOGOR</div>
              <div style={{height:'100px'}} className="flex items-center justify-center"><img src={QR_KK_IMG} alt="QR" style={{ width: '96px', height: '96px' }} /></div>
              <div className="font-bold underline">IR. TATENG SUHENDI, MM</div>
              <div className="text-[7px]">NIP. 196507082007011006</div>
            </div>
          </div>
          <div className="text-center text-[6.5px] mt-1">
            Dokumen ini telah ditandatangani secara elektronik menggunakan sertifikat elektronik yang diterbitkan oleh Balai Sertifikasi Elektronik (BSrE), BSSN
          </div>
        </div>
      </div>
    );
  };


  const cetakKK = (kk: { noKk: string; namaKK: string; alamat: string; noRt: string; noRw: string; members: Array<Record<string, string>> }, rtInfo: TabDokumenRTProps['rtInfo']) => {
    const members = kk.members || [];
    const rows = [...members, ...Array(Math.max(0, 10 - members.length)).fill(null)].slice(0, 10);
    const today = new Date();
    const tglCetak = `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(2, '0')}-${today.getFullYear()}`;
    const fmtEnum = (val: string) => {
      if (!val || val === 'undefined') return '-';
      return val.replace(/_/g, ' ');
    };
    const fmtGolDarah = (val: string) => {
      if (!val || val === 'TIDAK_TAHU' || val === 'undefined') return 'TIDAK TAHU';
      return val.replace(/_/g, '').replace('PLUS', '+').replace('MIN', '-');
    };
    const fmtTglKawin = (iso: string) => {
      if (!iso) return '-';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '-';
      return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    };
    const fmtTglLahir = (iso: string) => {
      const d = new Date(iso);
      return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    };
    let tableARows = '';
    for (let i = 0; i < 10; i++) {
      const m = rows[i];
      tableARows += `<tr><td class="c">${i + 1}</td><td class="l">${m ? m.namaLengkap : '-'}</td><td class="l">${m ? m.nik : '-'}</td><td class="l">${m ? m.jenisKelamin : '-'}</td><td class="l">${m ? m.tempatLahir : '-'}</td><td class="l">${m ? fmtTglLahir(m.tanggalLahir) : '-'}</td><td class="l">${m ? fmtEnum(m.agama) : '-'}</td><td class="l">${m ? m.pendidikan : '-'}</td><td class="l">${m ? m.pekerjaan : '-'}</td><td class="l">${m ? fmtGolDarah(m.golonganDarah) : '-'}</td></tr>`;
    }
    let tableBRows = '';
    for (let i = 0; i < 10; i++) {
      const m = rows[i];
      tableBRows += `<tr><td class="c">${i + 1}</td><td class="l">${m ? fmtEnum(m.statusPerkawinan) : '-'}</td><td class="l">${m ? fmtTglKawin(m.tanggalPerkawinan) : '-'}</td><td class="l">${m ? fmtEnum(m.statusKeluarga) : '-'}</td><td class="l">${m ? m.kewarganegaraan : '-'}</td><td class="l">-</td><td class="l">-</td><td class="l">${m ? m.namaAyah : '-'}</td><td class="l">${m ? m.namaIbu : '-'}</td></tr>`;
    }
    const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8"><title>KK ${kk.noKk}</title>
<style>
  @page { size: legal landscape; margin: 10mm; }
  @media print { @page { size: legal landscape; margin: 10mm; } }
  @font-face { font-family: 'OCR A Extended'; src: url(data:font/woff2;base64,${OCR_FONT_B64}) format('woff2'); font-weight: normal; font-style: normal; }
  * { margin:0; padding:0; box-sizing:border-box; }
  html, body { font-family: 'Calibri','Arial',sans-serif; color:#000; font-size:10pt; }
  .page { width:100%; }
  /* HEADER */
  .header-zone { display:flex; align-items:flex-start; gap:8px; }
  .garuda-block { width:115px; flex-shrink:0; display:flex; flex-direction:column; align-items:center; }
  .garuda-logo { width:115px; height:130px; }
  .garuda-block .ri { font-size:8pt; font-weight:bold; text-align:center; line-height:1.1; margin-top:2px; }
  .right-zone { flex:1; }
  .title-block { text-align:center; }
  .kk-title { font-size:26pt; font-weight:bold; letter-spacing:5px; }
  .no-kk { font-size:20pt; font-family:'OCR A Extended','Courier New',monospace; font-weight:normal; margin-top:2px; letter-spacing:1px; }
  .info-block { display:grid; grid-template-columns:1fr 1fr; gap:0 28px; font-size:9.5pt; margin-top:3px; }
  .info-block .label { font-weight:normal; display:inline-block; min-width:150px; }
  .info-block .val { font-weight:bold; }
  /* TABLES */
  table { width:100%; border-collapse:collapse; }
  th, td { border:1px solid #000; padding:1px 3px; font-size:8pt; line-height:1.1; }
  th { font-weight:bold; text-align:center; background:#e0e0e0; }
  td.c { text-align:center; }
  td.l { text-align:left; }
  th.num { font-size:6pt; font-weight:normal; background:#d0d0d0; }
  /* FOOTER */
  .footer { display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; margin-top:4px; font-size:9pt; }
  .footer-left { text-align:left; align-self:start; }
  .footer-center, .footer-right { display:flex; flex-direction:column; align-items:center; text-align:center; }
  .sig-heading { font-weight:bold; text-transform:uppercase; min-height:30px; display:flex; align-items:center; justify-content:center; line-height:1.1; }
  .sig-space { height:100px; display:flex; align-items:center; justify-content:center; }
  .name { font-weight:bold; text-decoration:underline; }
  .qr { width:96px; height:96px; }
  .caption { font-size:6pt; margin-top:2px; }
  .nip { font-size:7pt; margin-top:1px; }
  .date-box { display:inline-block; border:1px solid #000; padding:1px 4px; font-weight:bold; }
  .bottom-strip { margin-top:4px; padding:2px; font-size:6.5pt; text-align:center; }
  /* WATERMARK - print only */
  .watermark { display:none; }
  @media print {
    .watermark {
      display: block;
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-35deg);
      font-size: 96pt;
      font-weight: bold;
      color: #9a9a9a;
      opacity: 0.28;
      white-space: nowrap;
      z-index: 0;
      pointer-events: none;
      letter-spacing: 6px;
      font-family: 'Arial','Helvetica',sans-serif;
    }
    .page { position: relative; z-index: 1; }
  }
</style></head>
<body>
<div class="watermark">APLIKASI DESA SUKAMAJU</div>
<div class="page">
  <div class="header-zone">
    <div class="garuda-block">
      <img src="${GARUDA_KK_IMG}" class="garuda-logo"/>
      <div class="ri">REPUBLIK INDONESIA</div>
    </div>
    <div class="right-zone">
      <div class="title-block">
        <div class="kk-title">KARTU KELUARGA</div>
        <div class="no-kk">No. ${kk.noKk}</div>
      </div>
      <div class="info-block">
        <div><span class="label">Nama Kepala Keluarga</span> : <span class="val">${kk.namaKK}</span></div>
        <div><span class="label">Desa/Kelurahan</span> : <span class="val">${rtInfo?.kelurahan || 'SUKAMAJU'}</span></div>
        <div><span class="label">Alamat</span> : <span class="val">${kk.alamat}</span></div>
        <div><span class="label">Kecamatan</span> : <span class="val">${rtInfo?.kecamatan || 'CIBUNGBULANG'}</span></div>
        <div><span class="label">RT/RW</span> : <span class="val">${kk.noRt} / ${kk.noRw}</span></div>
        <div><span class="label">Kabupaten/Kota</span> : <span class="val">${rtInfo?.kabupaten || 'BOGOR'}</span></div>
        <div><span class="label">Kode Pos</span> : <span class="val">16630</span></div>
        <div><span class="label">Provinsi</span> : <span class="val">${rtInfo?.provinsi || 'JAWA BARAT'}</span></div>
      </div>
    </div>
  </div>
  <table>
    <thead>
      <tr><th style="width:3%">No.</th><th style="width:13%">Nama Lengkap</th><th style="width:12%">NIK</th><th style="width:8%">Jenis Kelamin</th><th style="width:10%">Tempat Lahir</th><th style="width:9%">Tanggal Lahir</th><th style="width:7%">Agama</th><th style="width:11%">Pendidikan</th><th style="width:13%">Jenis Pekerjaan</th><th style="width:7%">Golongan Darah</th></tr>
      <tr><th class="num">(1)</th><th class="num" colspan="2">(2)</th><th class="num">(3)</th><th class="num">(4)</th><th class="num">(5)</th><th class="num">(6)</th><th class="num">(7)</th><th class="num">(8)</th><th class="num">(9)</th></tr>
    </thead>
    <tbody>${tableARows}</tbody>
  </table>
  <table>
    <thead>
      <tr>
        <th style="width:3%" rowspan="2">No.</th>
        <th style="width:9%">Status Perkawinan</th>
        <th style="width:8%">Tanggal Perkawinan</th>
        <th style="width:14%">Status Hubungan Dalam Keluarga</th>
        <th style="width:7%">Kewarganegaraan</th>
        <th style="width:18%" colspan="2">Dokumen Imigrasi</th>
        <th style="width:41%" colspan="2">Nama Orang Tua</th>
      </tr>
      <tr>
        <th class="num">(10)</th><th class="num">(11)</th><th class="num">(12)</th><th class="num">(13)</th>
        <th class="num">No. Paspor</th><th class="num">No. KITAP</th><th class="num">Ayah</th><th class="num">Ibu</th>
      </tr>
    </thead>
    <tbody>${tableBRows}</tbody>
  </table>
  <div class="footer">
    <div class="footer-left">Dikeluarkan Tanggal: <span class="date-box">${tglCetak}</span></div>
    <div class="footer-center"><div class="sig-heading">Kepala Keluarga</div><div class="sig-space"></div><div class="name">${kk.namaKK}</div><div class="caption">Tanda Tangan/Cap Jempol</div></div>
    <div class="footer-right"><div class="sig-heading" style="flex-direction:column;gap:0;line-height:1.15;"><span>KEPALA UPT KEPENDUDUKAN DAN</span><span>PENCATATAN SIPIL WILAYAH III KAB.BOGOR</span></div><div class="sig-space"><img src="${QR_KK_IMG}" class="qr"/></div><div class="name">IR. TATENG SUHENDI, MM</div><div class="nip">NIP. 196507082007011006</div></div>
  </div>
  <div class="bottom-strip">Dokumen ini telah ditandatangani secara elektronik menggunakan sertifikat elektronik yang diterbitkan oleh Balai Sertifikasi Elektronik (BSrE), BSSN</div>
</div>
</body></html>`;
    const printWindow = window.open('', '_blank', 'width=1200,height=800');
    if (!printWindow) { toast.error('Popup diblokir browser. Izinkan popup untuk domain ini, lalu klik Cetak KK lagi.'); return; }
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();

    // Robust print: tunggu font OCR A Extended (woff2 base64) + gambar (Garuda, QR) selesai load,
    // baru buka dialog print. Fallback 3 detik kalau fonts.ready hang.
    const triggerPrint = async () => {
      try {
        const doc = printWindow.document;
        const fontReady = (doc.fonts && doc.fonts.ready) ? doc.fonts.ready : Promise.resolve();
        const imgs = Array.from(doc.images || []);
        const imgReady = Promise.all(imgs.map(img => img.complete
          ? Promise.resolve()
          : new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); })));
        await Promise.race([
          Promise.all([fontReady, imgReady]),
          new Promise(r => setTimeout(r, 3000)),
        ]);
      } catch (_) { /* print anyway */ }
      try { printWindow.focus(); printWindow.print(); }
      catch (_) { /* user bisa Ctrl+P manual */ }
    };
    // Tutup window setelah print selesai (Chrome/Firefox/Edge).
    printWindow.onafterprint = () => { try { printWindow.close(); } catch (_) {} };
    triggerPrint();
  };




  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-tab navigation: KK Warga (kiri) | Surat Pengantar (kanan) */}
      <div className="flex gap-1 border-b border-gray-200 pb-px">
        <button
          onClick={() => setSubTab('kk')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            subTab === 'kk'
              ? 'bg-emerald-600 text-white'
              : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Users className="h-4 w-4" />
          KK Warga
        </button>
        <button
          onClick={() => setSubTab('surat')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            subTab === 'surat'
              ? 'bg-emerald-600 text-white'
              : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
          }`}
        >
          <FileText className="h-4 w-4" />
          Surat Pengantar
        </button>
      </div>

      {/* ===== KK WARGA VIEW ===== */}
      {subTab === 'kk' && (
        <div className="space-y-3">
          {/* KK Search */}
          <div className="flex gap-2 items-end">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                className="pl-9 text-sm"
                placeholder="Cari nomor KK atau nama kepala keluarga..."
                value={kkSearch}
                onChange={e => setKkSearch(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') searchKK(kkSearch); }}
              />
            </div>
            <Button size="sm" onClick={() => searchKK(kkSearch)} disabled={kkLoading} className="bg-emerald-600 hover:bg-emerald-700">
              {kkLoading ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : 'Cari'}
            </Button>
          </div>

          {kkError && <div className="text-xs text-red-500">{kkError}</div>}

          {/* KK List */}
          {!kkSelected && (
            <div className="max-h-[calc(100vh-280px)] overflow-y-auto space-y-1.5">
              {kkList.length === 0 && !kkLoading && (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  {kkSearch ? 'Tidak ditemukan KK yang cocok' : 'Belum ada data KK. Klik "Cari" untuk memuat semua KK.'}
                </div>
              )}
              {kkList.map(kk => (
                <Card key={kk.noKk} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => loadKK(kk.noKk)}>
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <Badge variant="secondary" className="text-[10px] px-2 py-0 bg-emerald-50 text-emerald-700 border-emerald-200">
                            {kk.noKk}
                          </Badge>
                          <Badge variant="outline" className="text-[10px] px-2 py-0">
                            {kk.jumlahAnggota} anggota
                          </Badge>
                        </div>
                        <p className="text-sm font-medium truncate">{kk.namaKK || '(tanpa kepala keluarga)'}</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {kk.alamat} · RT {kk.noRt} / RW {kk.noRw}
                        </p>
                      </div>
                      <Button size="sm" variant="ghost" className="shrink-0 text-emerald-600" disabled={kkLoadLoading}>
                        <Eye className="h-3.5 w-3.5 mr-1" /> Lihat KK
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* KK Detail View */}
          {kkSelected && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setKkSelected(null)}>
                    ← Kembali ke daftar KK
                  </Button>
                </div>
                <Button size="sm" variant="outline" onClick={() => cetakKK(kkSelected, rtInfo)} className="border-emerald-400 text-emerald-700 hover:bg-emerald-50">
                  <Printer className="h-4 w-4 mr-1" /> Cetak KK
                </Button>
              </div>
              <div className="overflow-x-auto">{renderKKTable(kkSelected)}</div>
            </div>
          )}
        </div>
      )}

      {/* ===== SURAT PENGANTAR VIEW (existing) ===== */}
      {subTab === 'surat' && (
        <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-emerald-800">Dokumen RT</h2>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={openAdd} className="bg-emerald-600 hover:bg-emerald-700">
            <Plus className="h-4 w-4 mr-1" /> Tambah Surat Pengantar
          </Button>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input
          className="pl-9 text-sm"
          placeholder="Cari nomor surat, nama, NIK, tujuan..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Stats */}
      <div className="flex gap-3 justify-center text-sm">
        <Badge variant="outline" className="text-xs px-3 py-1">Total Surat: {suratList.length}</Badge>
        {search && (
          <Badge variant="outline" className="text-xs px-3 py-1">Ditemukan: {filtered.length}</Badge>
        )}
      </div>

      {/* List */}
      <div className="max-h-[calc(100vh-320px)] overflow-y-auto">
        <div className="space-y-2">
          {filtered.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">
              {search ? 'Tidak ditemukan surat yang cocok' : 'Belum ada data surat pengantar'}
            </div>
          )}
          {filtered.map(s => (
            <Card key={s.id}>
              <CardContent className="p-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="secondary" className="text-[10px] px-2 py-0 bg-emerald-50 text-emerald-700 border-emerald-200">
                        {s.nomorSurat}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium truncate">{s.namaPemohon}</p>
                    <p className="text-[10px] text-muted-foreground">
                      NIK: {s.nik}
                    </p>
                    <p className="text-[10px] text-muted-foreground font-medium">
                      Tujuan: {s.tujuan}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {formatTanggal(s.createdAt)}
                      {s.keterangan && ` · ${s.keterangan}`}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0 ml-2">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-purple-500" onClick={() => setPreviewSurat(s)} title="Preview & Download JPG">
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-blue-500" onClick={() => handleCetakSurat(s)} title="Cetak">
                      <Printer className="h-3.5 w-3.5" />
                    </Button>
                    {isAdmin && (
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => openEdit(s)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {isAdmin && (
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500" onClick={() => setDeleteTarget(s)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Edit Surat Pengantar' : 'Tambah Surat Pengantar'}
            </DialogTitle>
          </DialogHeader>

          {formError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-2 rounded">
              {formError}
            </div>
          )}

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Nomor Surat *</Label>
              <Input
                className="text-sm uppercase"
                placeholder="Contoh: 001/SP/RT001/V/2026"
                value={formData.nomorSurat}
                onChange={e => setFormData({ ...formData, nomorSurat: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Nama Pemohon *</Label>
              <Input
                className="text-sm uppercase"
                placeholder="NAMA PEMOHON"
                value={formData.namaPemohon}
                onChange={e => setFormData({ ...formData, namaPemohon: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">NIK Pemohon *</Label>
              <Input
                className="text-sm"
                placeholder="16 digit NIK"
                value={formData.nik}
                onChange={e => setFormData({ ...formData, nik: e.target.value.replace(/[^0-9]/g, '').slice(0, 16) })}
                maxLength={16}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Tujuan *</Label>
              <Input
                className="text-sm uppercase"
                placeholder="TUJUAN SURAT"
                value={formData.tujuan}
                onChange={e => setFormData({ ...formData, tujuan: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Keterangan</Label>
              <Input
                className="text-sm uppercase"
                placeholder="Keterangan tambahan (opsional)"
                value={formData.keterangan}
                onChange={e => setFormData({ ...formData, keterangan: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Nama Ketua RW</Label>
              <Input
                className="text-sm uppercase"
                placeholder="Nama Ketua RW (opsional)"
                value={formData.ketuaRW}
                onChange={e => setFormData({ ...formData, ketuaRW: e.target.value.toUpperCase() })}
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button onClick={handleSubmit} className="flex-1 bg-emerald-600 hover:bg-emerald-700">
              {editingId ? 'Update' : 'Simpan'}
            </Button>
            <Button variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Surat Pengantar?</AlertDialogTitle>
            <AlertDialogDescription>
              Yakin ingin menghapus surat <strong>{deleteTarget?.nomorSurat}</strong> atas nama <strong>{deleteTarget?.namaPemohon}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Preview Dialog */}
      <Dialog open={!!previewSurat} onOpenChange={() => setPreviewSurat(null)}>
        <DialogContent className="max-w-5xl h-[95vh] flex flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Preview Surat Pengantar</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-gray-100 rounded-lg p-4 flex justify-center items-start">
            {previewSurat && (
              <div
                ref={previewRef}
                className="bg-white shadow-lg"
                style={{
                  fontFamily: '"Times New Roman", Times, serif',
                  // A4 UKURAN: 210mm x 297mm = 794px x 1123px @ 96dpi
                  width: '794px',
                  height: '1123px',
                  color: '#000000',
                  fontSize: '12pt',
                  lineHeight: 1.5,
                  padding: '80px 90px 60px 90px',
                  boxSizing: 'border-box',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                }}
              >
                {/* KOP SURAT - Posisi Tengah */}
                <div style={{ textAlign: 'center', marginBottom: '5px' }}>
                  <p style={{ fontSize: '14pt', fontWeight: 'bold', margin: 0, whiteSpace: 'nowrap' }}>
                    RUKUN TETANGGA {rtInfo?.namaRT || '001'} / RW.{rtInfo?.rw || '002'}
                  </p>
                  <p style={{ fontSize: '12pt', fontWeight: 'bold', margin: '2px 0' }}>
                    DESA {rtInfo?.kelurahan || 'SUKAMAJU'}
                  </p>
                  <p style={{ fontSize: '11pt', margin: '1px 0' }}>
                    KECAMATAN {rtInfo?.kecamatan || 'CIBUNGBULANG'} - KABUPATEN {rtInfo?.kabupaten || 'BOGOR'}
                  </p>
                  <p style={{ fontSize: '11pt', margin: 0 }}>
                    PROVINSI {rtInfo?.provinsi || 'JAWA BARAT'}
                  </p>
                </div>

                {/* GARIS PEMBATAS DOUBLE */}
                <div style={{ 
                  borderTop: '3px double #000000',
                  margin: '8px 0 12px 0',
                }}></div>

                {/* JUDUL SURAT */}
                <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                  <p style={{ fontSize: '14pt', fontWeight: 'bold', textDecoration: 'underline', margin: '0 0 2px 0' }}>
                    SURAT PENGANTAR
                  </p>
                  <p style={{ fontSize: '11pt', margin: 0 }}>
                    Nomor: {previewSurat.nomorSurat}
                  </p>
                </div>

                {/* ISI SURAT - Tanpa indent */}
                <p style={{ textAlign: 'justify', fontSize: '12pt', margin: '0 0 8px 0' }}>
                  Yang bertanda tangan di bawah ini, Ketua RT {rtInfo?.namaRT || '001'} RW {rtInfo?.rw || '002'} Desa {rtInfo?.kelurahan || 'SUKAMAJU'}, Kecamatan {rtInfo?.kecamatan || 'CIBUNGBULANG'}, Kabupaten {rtInfo?.kabupaten || 'BOGOR'}, menerangkan dengan sebenarnya bahwa:
                </p>

                {/* TABEL DATA - Dengan indent sedikit */}
                <table style={{ width: '100%', fontSize: '12pt', margin: '5px 0 10px 30px', borderCollapse: 'collapse' }}>
                  <tbody>
                    <tr>
                      <td style={{ width: '140px', verticalAlign: 'top', padding: '1px 0' }}>Nama</td>
                      <td style={{ width: '15px', verticalAlign: 'top', padding: '1px 0' }}>:</td>
                      <td style={{ verticalAlign: 'top', padding: '1px 0', fontWeight: 'bold' }}>{previewSurat.namaPemohon}</td>
                    </tr>
                    <tr>
                      <td style={{ verticalAlign: 'top', padding: '1px 0' }}>NIK</td>
                      <td style={{ verticalAlign: 'top', padding: '1px 0' }}>:</td>
                      <td style={{ verticalAlign: 'top', padding: '1px 0' }}>{previewSurat.nik}</td>
                    </tr>
                    <tr>
                      <td style={{ verticalAlign: 'top', padding: '1px 0' }}>Maksud / Tujuan</td>
                      <td style={{ verticalAlign: 'top', padding: '1px 0' }}>:</td>
                      <td style={{ verticalAlign: 'top', padding: '1px 0', fontWeight: 'bold' }}>{previewSurat.tujuan}</td>
                    </tr>
                    {previewSurat.keterangan && (
                      <tr>
                        <td style={{ verticalAlign: 'top', padding: '1px 0' }}>Keterangan</td>
                        <td style={{ verticalAlign: 'top', padding: '1px 0' }}>:</td>
                        <td style={{ verticalAlign: 'top', padding: '1px 0' }}>{previewSurat.keterangan}</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* PENUTUP */}
                <p style={{ textAlign: 'justify', fontSize: '12pt', margin: '0 0 10px 0' }}>
                  Demikian Surat Pengantar ini kami buat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.
                </p>

                {/* AREA TANDA TANGAN */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                  {/* TANDA TANGAN 2 KOLOM */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
                    {/* KOLOM KIRI - Yang Bersangkutan */}
                    <div style={{ width: '40%', textAlign: 'center' }}>
                      <p style={{ fontSize: '12pt', margin: 0 }}>&nbsp;</p>
                      <p style={{ fontSize: '12pt', margin: '2px 0' }}>Yang Bersangkutan,</p>
                      <p style={{ fontSize: '12pt', fontWeight: 'bold', marginTop: '50px' }}>
                        {previewSurat.namaPemohon}
                      </p>
                    </div>
                    {/* KOLOM KANAN - Ketua RT */}
                    <div style={{ width: '40%', textAlign: 'center' }}>
                      <p style={{ fontSize: '12pt', margin: 0 }}>{rtInfo?.kelurahan || 'SUKAMAJU'}, {getTanggalHariIni()}</p>
                      <p style={{ fontSize: '12pt', margin: '2px 0' }}>Ketua RT {rtInfo?.namaRT || '001'} / RW {rtInfo?.rw || '002'}</p>
                      <p style={{ fontSize: '12pt', fontWeight: 'bold', marginTop: '50px' }}>
                        {rtInfo?.ketuaRT || '...........................'}
                      </p>
                    </div>
                  </div>

                  {/* MENGETAHUI - Ketua RW di tengah bawah */}
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ fontSize: '12pt', margin: 0 }}>Mengetahui,</p>
                    <p style={{ fontSize: '12pt', margin: 0 }}>Ketua RW {rtInfo?.rw || '002'}</p>
                    <p style={{ fontSize: '12pt', fontWeight: 'bold', marginTop: '50px' }}>
                      {previewSurat.ketuaRW || '.............................'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex gap-2 justify-end pt-2 shrink-0 bg-white border-t p-3">
            <Button variant="outline" onClick={() => setPreviewSurat(null)}>Tutup</Button>
            <Button variant="outline" className="bg-blue-50" onClick={() => previewSurat && handleCetakSurat(previewSurat)}>
              <Printer className="h-4 w-4 mr-2" /> Cetak
            </Button>
            <Button className="bg-green-600 hover:bg-green-700" onClick={handleDownloadJPG}>
              <ImageDown className="h-4 w-4 mr-2" /> Download JPG
            </Button>
          </div>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}

