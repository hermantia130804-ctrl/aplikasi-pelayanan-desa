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

    // Build table rows HTML for Table A (columns 1-9)
    let tableARows = '';
    for (let i = 0; i < 10; i++) {
      const m = rows[i];
      tableARows += `<tr>
        <td class="center">${i + 1}</td>
        <td>${m ? m.namaLengkap : '-'}</td>
        <td>${m ? m.nik : '-'}</td>
        <td>${m ? m.jenisKelamin : '-'}</td>
        <td>${m ? m.tempatLahir : '-'}</td>
        <td>${m ? fmtTglLahir(m.tanggalLahir) : '-'}</td>
        <td>${m ? fmtEnum(m.agama) : '-'}</td>
        <td>${m ? m.pendidikan : '-'}</td>
        <td>${m ? m.pekerjaan : '-'}</td>
        <td>${m ? fmtGolDarah(m.golonganDarah) : '-'}</td>
      </tr>`;
    }

    // Build table rows HTML for Table B (columns 10-17)
    let tableBRows = '';
    for (let i = 0; i < 10; i++) {
      const m = rows[i];
      tableBRows += `<tr>
        <td class="center">${i + 1}</td>
        <td>${m ? fmtEnum(m.statusPerkawinan) : '-'}</td>
        <td>-</td>
        <td>${m ? fmtEnum(m.statusKeluarga) : '-'}</td>
        <td>${m ? m.kewarganegaraan : '-'}</td>
        <td>-</td>
        <td>-</td>
        <td>${m ? m.namaAyah : '-'}</td>
        <td>${m ? m.namaIbu : '-'}</td>
      </tr>`;
    }

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Kartu Keluarga - ${kk.noKk}</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { font-family: 'Calibri', 'Arial', sans-serif; font-size: 8pt; color: #000; }
  .page { width: 100%; }
  .header { display: flex; align-items: center; gap: 12px; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid #000; }
  .garuda { width: 50px; height: 55px; border: 1px solid #999; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 6pt; color: #666; flex-shrink: 0; }
  .header-text .ri { font-size: 11pt; font-weight: bold; }
  .header-text .kk-title { font-size: 14pt; font-weight: bold; letter-spacing: 1px; }
  .header-text .no-kk { font-size: 10pt; font-family: 'Courier New', monospace; }
  .info-block { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; margin-bottom: 6px; font-size: 8pt; }
  .info-block .label { font-weight: bold; display: inline-block; min-width: 130px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 3px; }
  th, td { border: 1px solid #000; padding: 1px 2px; font-size: 7.5pt; }
  th { background-color: #f0f0f0; font-weight: bold; text-align: center; }
  td.center { text-align: center; }
  th.num { font-size: 6pt; font-weight: normal; }
  .footer { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-top: 8px; font-size: 8pt; }
  .footer-center { text-align: center; }
  .footer-center .name { font-weight: bold; text-decoration: underline; margin-top: 30px; }
  .footer-right { text-align: center; }
  .footer-right .name { font-weight: bold; text-decoration: underline; margin-top: 30px; }
  .bottom-strip { margin-top: 6px; padding: 2px 4px; font-size: 6.5pt; text-align: center; border: 1px solid #000; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="garuda">GARUDA<br>PANCASILA</div>
    <div class="header-text">
      <div class="ri">REPUBLIK INDONESIA</div>
      <div class="kk-title">KARTU KELUARGA</div>
      <div class="no-kk">No. ${kk.noKk}</div>
    </div>
  </div>

  <div class="info-block">
    <div><span class="label">Nama Kepala Keluarga</span>: ${kk.namaKK}</div>
    <div><span class="label">Desa/Kelurahan</span>: ${rtInfo?.kelurahan || 'SUKAMAJU'}</div>
    <div><span class="label">Alamat</span>: ${kk.alamat}</div>
    <div><span class="label">Kecamatan</span>: ${rtInfo?.kecamatan || 'CIBUNGBULANG'}</div>
    <div><span class="label">RT/RW</span>: ${kk.noRt} / ${kk.noRw}</div>
    <div><span class="label">Kabupaten/Kota</span>: ${rtInfo?.kabupaten || 'BOGOR'}</div>
    <div><span class="label">Kode Pos</span>: 16630</div>
    <div><span class="label">Provinsi</span>: ${rtInfo?.provinsi || 'JAWA BARAT'}</div>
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
        <th style="width:10%">Tanggal Perkawinan</th>
        <th style="width:12%">Status Hub. Dlm Keluarga</th>
        <th style="width:8%">Kewarganegaraan</th>
        <th style="width:10%">No. Paspor</th>
        <th style="width:10%">No. KITAP</th>
        <th style="width:18%">Nama Ayah</th>
        <th style="width:18%">Nama Ibu</th>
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
    <div>
      Dikeluarkan Tanggal: <strong>${tglCetak}</strong>
    </div>
    <div class="footer-center">
      <div>Kepala Keluarga</div>
      <div class="name">${kk.namaKK}</div>
      <div style="font-size:6pt;margin-top:2px">Tanda Tangan/Cap Jempol</div>
    </div>
    <div class="footer-right">
      <div>KEPALA UPT KEPENDUDUKAN DAN<br>PENCATATAN SIPIL WILAYAH III KAB.BOGOR</div>
      <div class="name">${rtInfo?.ketuaRT || '.............................'}</div>
    </div>
  </div>

  <div class="bottom-strip">
    Dokumen ini dicetak dari aplikasi pelayanan desa Sukamaju pada ${tglCetak}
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

