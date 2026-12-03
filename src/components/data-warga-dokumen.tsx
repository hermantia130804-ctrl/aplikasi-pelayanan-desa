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
      toast.error('Popup blocker aktif. Izinkan popup untuk mencetak.');
      return;
    }
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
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

  // ===== KK Warga: format helpers & render table & print =====
  const formatEnum = (val: string): string => {
    if (!val) return '-';
    return val.replace(/_/g, ' ');
  };
  const formatGolDarah = (val: string): string => {
    if (!val || val === 'TIDAK_TAHU') return 'TIDAK TAHU';
    return val.replace(/_/g, '').replace('PLUS', '+').replace('MIN', '-');
  };
  const formatTanggalLahir = (iso: string): string => {
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  };

  const renderKKTable = (kk: { noKk: string; namaKK: string; alamat: string; noRt: string; noRw: string; members: Array<Record<string, string>> }) => {
    const members = kk.members || [];
    // Pad to 10 rows with "-" placeholder
    const rows = [...members, ...Array(Math.max(0, 10 - members.length)).fill(null)].slice(0, 10);

    const cellClass = 'border border-gray-500 px-1 py-0.5 text-center text-[9px]';
    const headerClass = 'border border-gray-500 px-1 py-0.5 text-center text-[8px] font-bold bg-gray-100';

    return (
      <div className="border border-gray-500 p-2 bg-white overflow-x-auto">
        {/* Header KK */}
        <div className="flex items-center justify-between mb-2 pb-2 border-b border-gray-500">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 border border-gray-400 flex items-center justify-center text-[8px] text-gray-500 text-center">
              GARUDA<br/>PANCASILA
            </div>
            <div>
              <div className="text-[14px] font-bold">REPUBLIK INDONESIA</div>
              <div className="text-[18px] font-bold tracking-wide">KARTU KELUARGA</div>
              <div className="text-[12px] font-mono">No. {kk.noKk}</div>
            </div>
          </div>
        </div>

        {/* Info block */}
        <div className="grid grid-cols-2 gap-4 mb-2 text-[10px]">
          <div className="space-y-0.5">
            <div><span className="font-semibold">Nama Kepala Keluarga</span> : {kk.namaKK}</div>
            <div><span className="font-semibold">Alamat</span> : {kk.alamat}</div>
            <div><span className="font-semibold">RT/RW</span> : {kk.noRt} / {kk.noRw}</div>
            <div><span className="font-semibold">Kode Pos</span> : 16630</div>
          </div>
          <div className="space-y-0.5">
            <div><span className="font-semibold">Desa/Kelurahan</span> : {rtInfo?.kelurahan || 'SUKAMAJU'}</div>
            <div><span className="font-semibold">Kecamatan</span> : {rtInfo?.kecamatan || 'CIBUNGBULANG'}</div>
            <div><span className="font-semibold">Kabupaten/Kota</span> : {rtInfo?.kabupaten || 'BOGOR'}</div>
            <div><span className="font-semibold">Provinsi</span> : {rtInfo?.provinsi || 'JAWA BARAT'}</div>
          </div>
        </div>

        {/* Table A: columns 1-9 */}
        <table className="w-full border-collapse mb-1">
          <thead>
            <tr>
              <th className={headerClass} style={{ width: '3%' }}>No.</th>
              <th className={headerClass} style={{ width: '15%' }}>Nama Lengkap</th>
              <th className={headerClass} style={{ width: '12%' }}>NIK</th>
              <th className={headerClass} style={{ width: '8%' }}>Jenis Kelamin</th>
              <th className={headerClass} style={{ width: '10%' }}>Tempat Lahir</th>
              <th className={headerClass} style={{ width: '10%' }}>Tanggal Lahir</th>
              <th className={headerClass} style={{ width: '8%' }}>Agama</th>
              <th className={headerClass} style={{ width: '10%' }}>Pendidikan</th>
              <th className={headerClass} style={{ width: '12%' }}>Jenis Pekerjaan</th>
              <th className={headerClass} style={{ width: '7%' }}>Gol. Darah</th>
            </tr>
            <tr>
              <th className={headerClass}>(1)</th>
              <th className={headerClass} colSpan={2}>(2)</th>
              <th className={headerClass}>(3)</th>
              <th className={headerClass}>(4)</th>
              <th className={headerClass}>(5)</th>
              <th className={headerClass}>(6)</th>
              <th className={headerClass}>(7)</th>
              <th className={headerClass}>(8)</th>
              <th className={headerClass}>(9)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m, i) => (
              <tr key={i}>
                <td className={cellClass}>{i + 1}</td>
                <td className={cellClass}>{m ? m.namaLengkap : '-'}</td>
                <td className={cellClass}>{m ? m.nik : '-'}</td>
                <td className={cellClass}>{m ? m.jenisKelamin : '-'}</td>
                <td className={cellClass}>{m ? m.tempatLahir : '-'}</td>
                <td className={cellClass}>{m ? formatTanggalLahir(m.tanggalLahir) : '-'}</td>
                <td className={cellClass}>{m ? formatEnum(m.agama) : '-'}</td>
                <td className={cellClass}>{m ? m.pendidikan : '-'}</td>
                <td className={cellClass}>{m ? m.pekerjaan : '-'}</td>
                <td className={cellClass}>{m ? formatGolDarah(m.golonganDarah) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Table B: columns 10-17 */}
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={headerClass} style={{ width: '3%' }}>No.</th>
              <th className={headerClass} style={{ width: '10%' }}>Status Perkawinan</th>
              <th className={headerClass} style={{ width: '10%' }}>Tanggal Perkawinan</th>
              <th className={headerClass} style={{ width: '12%' }}>Status Hub. Dlm Keluarga</th>
              <th className={headerClass} style={{ width: '8%' }}>Kewarganegaraan</th>
              <th className={headerClass} style={{ width: '10%' }}>No. Paspor</th>
              <th className={headerClass} style={{ width: '10%' }}>No. KITAP</th>
              <th className={headerClass} style={{ width: '18%' }}>Nama Ayah</th>
              <th className={headerClass} style={{ width: '18%' }}>Nama Ibu</th>
            </tr>
            <tr>
              <th className={headerClass}></th>
              <th className={headerClass}>(10)</th>
              <th className={headerClass}>(11)</th>
              <th className={headerClass}>(12)</th>
              <th className={headerClass}>(13)</th>
              <th className={headerClass}>(14)</th>
              <th className={headerClass}>(15)</th>
              <th className={headerClass}>(16)</th>
              <th className={headerClass}>(17)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m, i) => (
              <tr key={i}>
                <td className={cellClass}>{i + 1}</td>
                <td className={cellClass}>{m ? formatEnum(m.statusPerkawinan) : '-'}</td>
                <td className={cellClass}>{m ? '-' : '-'}</td>
                <td className={cellClass}>{m ? formatEnum(m.statusKeluarga) : '-'}</td>
                <td className={cellClass}>{m ? m.kewarganegaraan : '-'}</td>
                <td className={cellClass}>{m ? '-' : '-'}</td>
                <td className={cellClass}>{m ? '-' : '-'}</td>
                <td className={cellClass}>{m ? m.namaAyah : '-'}</td>
                <td className={cellClass}>{m ? m.namaIbu : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const cetakKK = (kk: { noKk: string; namaKK: string; alamat: string; noRt: string; noRw: string; members: Array<Record<string, string>> }, rtInfo: TabDokumenRTProps['rtInfo']) => {
    const GARUDA_IMG = "data:image/png;base64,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";
    const QR_IMG = "data:image/jpeg;base64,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";
    const members = kk.members || [];
    const rows = [...members, ...Array(Math.max(0, 10 - members.length)).fill(null)].slice(0, 10);
    const today = new Date();
    const tglCetak = `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(2, '0')}-${today.getFullYear()}`;

    const fmtEnum = (val: string) => val ? val.replace(/_/g, ' ') : '-';
    const fmtGolDarah = (val: string) => {
      if (!val || val === 'TIDAK_TAHU') return 'TIDAK TAHU';
      return val.replace(/_/g, '').replace('PLUS', '+').replace('MIN', '-');
    };
    const fmtTglLahir = (iso: string) => {
      const d = new Date(iso);
      return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    };

    // Build table rows HTML for Table A (columns 1-9) — data LEFT-aligned, No. center
    let tableARows = '';
    for (let i = 0; i < 10; i++) {
      const m = rows[i];
      tableARows += `<tr>
        <td class="c">${i + 1}</td>
        <td class="l">${m ? m.namaLengkap : '-'}</td>
        <td class="l">${m ? m.nik : '-'}</td>
        <td class="l">${m ? m.jenisKelamin : '-'}</td>
        <td class="l">${m ? m.tempatLahir : '-'}</td>
        <td class="l">${m ? fmtTglLahir(m.tanggalLahir) : '-'}</td>
        <td class="l">${m ? fmtEnum(m.agama) : '-'}</td>
        <td class="l">${m ? m.pendidikan : '-'}</td>
        <td class="l">${m ? m.pekerjaan : '-'}</td>
        <td class="l">${m ? fmtGolDarah(m.golonganDarah) : '-'}</td>
      </tr>`;
    }

    // Build table rows HTML for Table B (columns 10-17) — data LEFT-aligned
    let tableBRows = '';
    for (let i = 0; i < 10; i++) {
      const m = rows[i];
      tableBRows += `<tr>
        <td class="c">${i + 1}</td>
        <td class="l">${m ? fmtEnum(m.statusPerkawinan) : '-'}</td>
        <td class="l">-</td>
        <td class="l">${m ? fmtEnum(m.statusKeluarga) : '-'}</td>
        <td class="l">${m ? m.kewarganegaraan : '-'}</td>
        <td class="l">-</td>
        <td class="l">-</td>
        <td class="l">${m ? m.namaAyah : '-'}</td>
        <td class="l">${m ? m.namaIbu : '-'}</td>
      </tr>`;
    }

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Kartu Keluarga - ${kk.noKk}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { font-family: 'Calibri', 'Arial', sans-serif; font-size: 8pt; color: #000; }
  .page { width: 100%; }
  /* Header: Garuda kiri, judul CENTER */
  .header { display: flex; align-items: flex-start; gap: 15px; margin-bottom: 5px; padding-bottom: 3px; border-bottom: 1.5px solid #000; }
  .garuda-block { display: flex; flex-direction: column; align-items: center; gap: 2px; flex-shrink: 0; }
  .garuda-logo { width: 70px; height: 77px; }
  .garuda-block .ri { font-size: 8pt; font-weight: bold; text-align: center; }
  .header-text { flex: 1; text-align: center; }
  .header-text .kk-title { font-size: 16pt; font-weight: bold; letter-spacing: 1px; }
  .header-text .no-kk { font-size: 12pt; font-family: 'Courier New', monospace; font-weight: bold; }
  /* Info block: LEFT-aligned, 2 kolom */
  .info-block { display: grid; grid-template-columns: 1fr 1fr; gap: 1px 30px; margin-bottom: 5px; font-size: 8pt; }
  .info-block .row { display: flex; }
  .info-block .label { font-weight: normal; min-width: 145px; }
  .info-block .val { font-weight: bold; }
  /* Tables: header CENTER, data LEFT */
  table { width: 100%; border-collapse: collapse; margin-bottom: 1px; }
  th, td { border: 0.5px solid #000; padding: 1px 2px; font-size: 7pt; }
  th { font-weight: normal; text-align: center; }
  td.c { text-align: center; }
  td.l { text-align: left; }
  th.num { font-size: 6pt; }
  /* Footer: 3 zona — kiri (tanggal), tengah (kepala KK), kanan (UPT + QR) */
  .footer { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5px; margin-top: 8px; font-size: 8pt; }
  .footer-left { text-align: left; }
  .footer-center { text-align: center; }
  .footer-right { text-align: center; }
  .footer-center .heading, .footer-right .heading { margin-bottom: 2px; }
  .footer-center .name { font-weight: bold; text-decoration: underline; margin-top: 45px; }
  .footer-right .qr { width: 80px; height: 80px; margin: 5px auto; display: block; }
  .footer-right .name { font-weight: bold; text-decoration: underline; margin-top: 3px; }
  .footer-right .nip { font-size: 7pt; margin-top: 1px; }
  .footer-center .caption { font-size: 6pt; margin-top: 2px; }
  /* Bottom strip: CENTER full width */
  .bottom-strip { margin-top: 5px; padding: 2px 4px; font-size: 6.5pt; text-align: center; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="garuda-block">
      <img src="${GARUDA_IMG}" class="garuda-logo" alt="Garuda Pancasila" />
      <div class="ri">REPUBLIK INDONESIA</div>
    </div>
    <div class="header-text">
      <div class="kk-title">KARTU KELUARGA</div>
      <div class="no-kk">No. ${kk.noKk}</div>
    </div>
  </div>

  <div class="info-block">
    <div class="row"><span class="label">Nama Kepala Keluarga</span><span>:&nbsp;</span><span class="val">${kk.namaKK}</span></div>
    <div class="row"><span class="label">Desa/Kelurahan</span><span>:&nbsp;</span><span class="val">${rtInfo?.kelurahan || 'SUKAMAJU'}</span></div>
    <div class="row"><span class="label">Alamat</span><span>:&nbsp;</span><span class="val">${kk.alamat}</span></div>
    <div class="row"><span class="label">Kecamatan</span><span>:&nbsp;</span><span class="val">${rtInfo?.kecamatan || 'CIBUNGBULANG'}</span></div>
    <div class="row"><span class="label">RT/RW</span><span>:&nbsp;</span><span class="val">${kk.noRt} / ${kk.noRw}</span></div>
    <div class="row"><span class="label">Kabupaten/Kota</span><span>:&nbsp;</span><span class="val">${rtInfo?.kabupaten || 'BOGOR'}</span></div>
    <div class="row"><span class="label">Kode Pos</span><span>:&nbsp;</span><span class="val">16630</span></div>
    <div class="row"><span class="label">Provinsi</span><span>:&nbsp;</span><span class="val">${rtInfo?.provinsi || 'JAWA BARAT'}</span></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:3%">No.</th>
        <th style="width:14%">Nama Lengkap</th>
        <th style="width:12%">NIK</th>
        <th style="width:8%">Jenis Kelamin</th>
        <th style="width:10%">Tempat Lahir</th>
        <th style="width:9%">Tanggal Lahir</th>
        <th style="width:7%">Agama</th>
        <th style="width:10%">Pendidikan</th>
        <th style="width:12%">Jenis Pekerjaan</th>
        <th style="width:7%">Gol. Darah</th>
      </tr>
      <tr>
        <th class="num">(1)</th>
        <th class="num" colspan="2">(2)</th>
        <th class="num">(3)</th>
        <th class="num">(4)</th>
        <th class="num">(5)</th>
        <th class="num">(6)</th>
        <th class="num">(7)</th>
        <th class="num">(8)</th>
        <th class="num">(9)</th>
      </tr>
    </thead>
    <tbody>${tableARows}</tbody>
  </table>

  <table>
    <thead>
      <tr>
        <th style="width:3%">No.</th>
        <th style="width:10%">Status Perkawinan</th>
        <th style="width:9%">Tanggal Perkawinan</th>
        <th style="width:12%">Status Hub. Dlm Keluarga</th>
        <th style="width:8%">Kewarganegaraan</th>
        <th style="width:10%">No. Paspor</th>
        <th style="width:10%">No. KITAP</th>
        <th style="width:19%">Nama Ayah</th>
        <th style="width:19%">Nama Ibu</th>
      </tr>
      <tr>
        <th></th>
        <th class="num">(10)</th>
        <th class="num">(11)</th>
        <th class="num">(12)</th>
        <th class="num">(13)</th>
        <th class="num">(14)</th>
        <th class="num">(15)</th>
        <th class="num">(16)</th>
        <th class="num">(17)</th>
      </tr>
    </thead>
    <tbody>${tableBRows}</tbody>
  </table>

  <div class="footer">
    <div class="footer-left">
      Dikeluarkan Tanggal:<br/>
      <strong>${tglCetak}</strong>
    </div>
    <div class="footer-center">
      <div class="heading">Kepala Keluarga</div>
      <div class="name">${kk.namaKK}</div>
      <div class="caption">Tanda Tangan/Cap Jempol</div>
    </div>
    <div class="footer-right">
      <div class="heading">KEPALA UPT KEPENDUDUKAN DAN<br>PENCATATAN SIPIL WILAYAH III KAB.BOGOR</div>
      <img src="${QR_IMG}" class="qr" alt="QR Code" />
      <div class="name">IR. TATENG SUHENDI, MM</div>
      <div class="nip">NIP. 196507082007011006</div>
    </div>
  </div>

  <div class="bottom-strip">
    Dokumen ini telah ditandatangani secara elektronik menggunakan sertifikat elektronik yang diterbitkan oleh Balai Sertifikasi Elektronik (BSrE), BSSN
  </div>
</div>
<script>window.onload = function() { window.print(); }</script>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=1200,height=800');
    if (!printWindow) {
      toast.error('Popup diblokir browser. Izinkan popup untuk mencetak.');
      return;
    }
    printWindow.document.write(html);
    printWindow.document.close();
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
              {renderKKTable(kkSelected)}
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

