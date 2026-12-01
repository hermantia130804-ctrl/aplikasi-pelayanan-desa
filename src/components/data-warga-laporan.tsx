'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FileSpreadsheet, Download, Loader2, Save, Trash2, Eye, CheckCircle2, Archive, Printer } from 'lucide-react';
import { BULAN } from '@/constants/laporan';
import { laporanRTAction } from '@/lib/server/actions/laporan-rt';

// Adapter: endpoint asli (/api/laporan*) -> server action (pola modul lain)
const apiFetch = async (path: string, init?: RequestInit): Promise<Response> => {
  const method = (init?.method ?? "GET").toUpperCase();
  const u = new URL(path, "http://x");
  const mk = (status: number, payload: unknown): Response =>
    new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  // Filter wilayah global: parse "wil" dari URL, pecah jadi filterRt/filterRw
  const wilRaw = u.searchParams.get("wil") ?? "";
  const [fRt, fRw] = wilRaw && wilRaw !== "SEMUA" ? wilRaw.split("|") : [undefined, undefined];
  const filterRt = fRt || undefined;
  const filterRw = fRw || undefined;

  if (path.startsWith("/api/laporan/save")) {
    if (method === "GET") { const r = await laporanRTAction("listSaved", {}); return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error }); }
    if (method === "POST") { const r = await laporanRTAction("save", { ...(body ?? {}), filterRt, filterRw }); return mk(r.status ?? 500, r); }
    if (method === "PATCH") { const r = await laporanRTAction("saveKeterangan", { ...(body ?? {}), filterRt, filterRw }); return mk(r.status ?? 500, r); }
    if (method === "DELETE") { const r = await laporanRTAction("deleteSaved", { id: parseInt(u.searchParams.get("id") || "0") }); return mk(r.status ?? 500, r); }
  }

  if (path.startsWith("/api/laporan/export")) {
    const r = await laporanRTAction("export", { bulan: parseInt(u.searchParams.get("bulan") || "0") || undefined, tahun: parseInt(u.searchParams.get("tahun") || "0") || undefined, filterRt, filterRw });
    if ("data" in r && typeof r.data === "string") {
      const bin = atob(r.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Response(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), { status: 200 });
    }
    return mk(r.status ?? 500, { error: r.error });
  }

  if (path.startsWith("/api/laporan")) {
    const r = await laporanRTAction("generate", { bulan: parseInt(u.searchParams.get("bulan") || "0") || undefined, tahun: parseInt(u.searchParams.get("tahun") || "0") || undefined, filterRt, filterRw });
    return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
  }

  return mk(404, { error: "Endpoint tidak dikenal" });
};

interface AgeRow {
  label: string;
  l: number;
  p: number;
}

interface LaporanData {
  rtLabel?: string;
  bulan: number;
  tahun: number;
  leftAges: AgeRow[];
  rightAges: AgeRow[];
  totalLeftL: number;
  totalLeftP: number;
  summary: {
    penduduk: { l: number; p: number };
    wajibKTP: { l: number; p: number };
    kartuKeluarga: { l: number; p: number };
    pendudukSementara: { l: number; p: number };
    lahir: { l: number; p: number };
    mati: { l: number; p: number };
    pindah: { l: number; p: number };
    datang: { l: number; p: number };
  };
}

interface SavedLaporan {
  id: number;
  bulan: number;
  tahun: number;
  keterangan?: string;
  createdAt: string;
  updatedAt: string;
}

const summarySections = [
  { key: 'penduduk' as const, label: 'PENDUDUK' },
  { key: 'wajibKTP' as const, label: 'WAJIB KTP 17+' },
  { key: 'kartuKeluarga' as const, label: 'KARTU KELUARGA' },
  { key: 'pendudukSementara' as const, label: 'PENDUDUK SEMENTARA' },
  { key: 'lahir' as const, label: 'LAHIR' },
  { key: 'mati' as const, label: 'MATI' },
  { key: 'pindah' as const, label: 'PINDAH' },
  { key: 'datang' as const, label: 'DATANG' },
];

// ===== Build print HTML dari laporanData (client-side, no server call) =====
// Layout mengikuti template LAMPIT RT: judul + 3 tabel (umur kiri/kanan + ringkasan 8 section)
// + kotak KETERANGAN PERUBAHAN PENDUDUK + tanda tangan. Print via window.print() di tab baru.
// Tidak butuh LibreOffice / konversi server → jalan di Vercel + semua browser.
function buildPrintHtml(data: LaporanData, keterangan: string): string {
  const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const bulanName = BULAN[data.bulan - 1] ?? '';
  const rtLabel = data.rtLabel ?? 'RT 001 RW 002';
  const today = new Date().getDate();

  // Left table: header + age rows (0-11 BLN + 1-38) + JUMLAH total
  const leftRows = data.leftAges.map(item => {
    const cls = item.label === 'JUMLAH' ? ' class="bold bg"' : '';
    return `<tr><td${cls}>${esc(item.label)}</td><td${cls}>${item.l ?? ''}</td><td${cls}>${item.p ?? ''}</td></tr>`;
  }).join('');
  const leftTable = `<table><tr><th class="bg">USIA</th><th class="bg">L</th><th class="bg">P</th></tr>${leftRows}<tr><td class="bold bg">JUMLAH</td><td class="bold bg">${data.totalLeftL}</td><td class="bold bg">${data.totalLeftP}</td></tr></table>`;

  // Right table: header + age rows (39-74 + 75+) + JUMLAH
  const rightData = data.rightAges.filter(r => r.label !== 'JUMLAH');
  const rightJumlah = data.rightAges.find(r => r.label === 'JUMLAH');
  const rightRows = rightData.map(item =>
    `<tr><td>${esc(item.label)}</td><td>${item.l ?? ''}</td><td>${item.p ?? ''}</td></tr>`
  ).join('');
  const rightTable = `<table><tr><th class="bg">USIA</th><th class="bg">L</th><th class="bg">P</th></tr>${rightRows}<tr><td class="bold bg">JUMLAH</td><td class="bold bg">${rightJumlah?.l || 0}</td><td class="bold bg">${rightJumlah?.p || 0}</td></tr></table>`;

  // Summary: 8 sections stacked vertikal (label | L | P | JUMLAH)
  const sumSections = summarySections.map(s => {
    const item = data.summary[s.key];
    return `<table class="sum-sec"><tr><td colspan="3" class="bg bold">${s.label}</td></tr><tr><td class="bg">L</td><td class="bg">P</td><td class="bg">JUMLAH</td></tr><tr><td>${item.l}</td><td>${item.p}</td><td class="bold">${item.l + item.p}</td></tr></table>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Laporan_Bulanan_${bulanName}_${data.tahun}</title>
<style>
  @page { size: legal portrait; margin: 1.2cm; }
  * { box-sizing: border-box; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 8pt; color: #000; margin: 0; padding: 8px; }
  .title { text-align: center; margin-bottom: 6px; }
  .title h1 { font-size: 10pt; font-weight: bold; margin: 0; letter-spacing: 0.3px; }
  .title .sub { font-size: 9pt; margin: 1px 0; }
  .tables { display: flex; gap: 8px; align-items: flex-start; justify-content: center; }
  table { border-collapse: collapse; }
  table td, table th { border: 0.5pt solid #000; padding: 1px 4px; text-align: center; font-size: 8pt; line-height: 1.15; font-weight: normal; }
  th { font-weight: bold; }
  .bold { font-weight: bold; }
  .bg { background: #e5e5e5; }
  .sum-sec { margin-bottom: 4px; }
  .summary-wrap { display: flex; flex-direction: column; }
  .ket { margin-top: 10px; border: 0.5pt solid #000; }
  .ket-hdr { background: #e5e5e5; text-align: center; font-weight: bold; padding: 2px; border-bottom: 0.5pt solid #000; font-size: 8pt; }
  .ket-body { padding: 4px; min-height: 48px; font-size: 8pt; white-space: pre-wrap; text-align: left; }
  .sig { margin-top: 14px; text-align: right; font-size: 8pt; }
  .sig-space { height: 34px; }
  .hint { position: fixed; top: 4px; right: 8px; font: 10px sans-serif; color: #333; background: #fff; padding: 3px 8px; border: 1px solid #ccc; border-radius: 3px; z-index: 10; }
  @media print { .hint { display: none; } body { padding: 0; } }
</style>
</head>
<body>
<div class="hint">Tekan Ctrl+P untuk cetak &middot; tutup tab ini setelah selesai</div>
<div class="title">
  <h1>LAPORAN DATA (LAHIR, MENINGGAL, PINDAH DAN DATANG) PENDUDUK</h1>
  <div class="sub">DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR</div>
  <div class="sub">${esc(rtLabel)} BULAN ${bulanName} TAHUN ${data.tahun}</div>
</div>
<div class="tables">
  ${leftTable}
  ${rightTable}
  <div class="summary-wrap">${sumSections}</div>
</div>
<div class="ket">
  <div class="ket-hdr">KETERANGAN PERUBAHAN PENDUDUK</div>
  <div class="ket-body">${esc(keterangan || '')}</div>
</div>
<div class="sig">
  <div>CIBUNGBULANG, ${today} ${bulanName} ${data.tahun}</div>
  <div>KETUA ${esc(rtLabel)}</div>
  <div class="sig-space"></div>
  <div>( ................................................ )</div>
</div>
<script>
  (function(){ var d=function(){try{window.focus();window.print();}catch(e){}}; if(document.readyState==='complete'){setTimeout(d,300);}else{window.onload=function(){setTimeout(d,300);};} })();
</script>
</body>
</html>`;
}

interface TabLaporanProps {
  isAdmin?: boolean;
  isActive?: boolean;
  wilayah?: string;
}

export default function TabLaporan({ isAdmin = true, isActive = false, wilayah = 'SEMUA' }: TabLaporanProps) {
  const now = new Date();
  const wilQ = wilayah && wilayah !== 'SEMUA' ? `&wil=${encodeURIComponent(wilayah)}` : '';
  const [bulan, setBulan] = useState(String(now.getMonth() + 1));
  const [tahun, setTahun] = useState(String(now.getFullYear()));
  const [laporanData, setLaporanData] = useState<LaporanData | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedLaporan, setSavedLaporan] = useState<SavedLaporan[]>([]);
  const [showRiwayat, setShowRiwayat] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [savingKeterangan, setSavingKeterangan] = useState(false);
  const [cetakLoading, setCetakLoading] = useState(false);

  // Load saved list on mount
  const loadSavedLaporan = async () => {
    try {
      const res = await apiFetch('/api/laporan/save');
      if (res.ok) setSavedLaporan(await res.json());
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    loadSavedLaporan();
  }, []);

  useEffect(() => {
    if (isActive) loadSavedLaporan();
  }, [isActive]);

  // Load keterangan for current bulan/tahun
  const loadKeterangan = (b: string, t: string) => {
    const found = savedLaporan.find(
      s => s.bulan === parseInt(b) && s.tahun === parseInt(t)
    );
    setKeterangan(found?.keterangan ?? '');
  };

  const generateLaporan = async () => {
    setLoading(true);
    setSaveMsg('');
    try {
      const res = await apiFetch(`/api/laporan?bulan=${bulan}&tahun=${tahun}${wilQ}`);
      if (res.ok) {
        setLaporanData(await res.json());
        loadKeterangan(bulan, tahun);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      const res = await apiFetch(`/api/laporan/export?bulan=${bulan}&tahun=${tahun}${wilQ}`);
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Laporan_Bulanan_${BULAN[parseInt(bulan) - 1]}_${tahun}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setExporting(false);
    }
  };

  const simpanLaporan = async () => {
    setSaving(true);
    setSaveMsg('');
    try {
      const res = await apiFetch('/api/laporan/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bulan: parseInt(bulan), tahun: parseInt(tahun), keterangan }),
      });
      if (res.ok) {
        const result = await res.json();
        setSaveMsg(result.message);
        loadSavedLaporan();
      }
    } catch (error) {
      console.error(error);
      setSaveMsg('Gagal menyimpan laporan');
    } finally {
      setSaving(false);
    }
  };

  const simpanKeterangan = async () => {
    setSavingKeterangan(true);
    try {
      const res = await apiFetch('/api/laporan/save', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bulan: parseInt(bulan), tahun: parseInt(tahun), keterangan }),
      });
      if (res.ok) {
        loadSavedLaporan();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setSavingKeterangan(false);
    }
  };

  const hapusLaporan = async (id: number) => {
    if (!confirm('Hapus laporan tersimpan ini?')) return;
    try {
      const res = await apiFetch(`/api/laporan/save?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        loadSavedLaporan();
        setSaveMsg('Laporan berhasil dihapus');
      }
    } catch (error) {
      console.error(error);
    }
  };

  const lihatLaporan = async (savedBulan: number, savedTahun: number) => {
    setBulan(String(savedBulan));
    setTahun(String(savedTahun));
    setLoading(true);
    try {
      const res = await apiFetch(`/api/laporan?bulan=${savedBulan}&tahun=${savedTahun}${wilQ}`);
      if (res.ok) {
        const data = await res.json();
        setLaporanData(data);
        setShowRiwayat(false);
        loadKeterangan(String(savedBulan), String(savedTahun));
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  // Check if current bulan/tahun is saved
  const isSaved = savedLaporan.some(
    s => s.bulan === parseInt(bulan) && s.tahun === parseInt(tahun)
  );

  // CETAK / PRINT — pakai HTML print (window.print) dengan layout LAMPIT.
  // Data sudah ada di client state (laporanData) → bangun HTML print langsung,
  // buka tab baru, auto-print. Tidak butuh server call / LibreOffice → jalan di Vercel.
  const cetakLaporan = async () => {
    if (!laporanData) return;
    setCetakLoading(true);
    try {
      const html = buildPrintHtml(laporanData, keterangan);
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        // Popup diblokir — kasih pesan, user enable popup lalu klik Cetak lagi.
        setSaveMsg('Popup diblokir browser. Izinkan popup untuk situs ini lalu klik Cetak lagi.');
        return;
      }
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      setSaveMsg('');
    } catch (error) {
      console.error('Cetak error:', error);
      setSaveMsg('Terjadi kesalahan saat mencetak. Coba lagi.');
    } finally {
      setCetakLoading(false);
    }
  };


  const cellClass = 'border border-gray-400 px-1 py-[1px] text-center text-[11px]';
  const headerCellClass = 'border border-gray-400 px-1 py-[1px] text-center text-[11px] font-semibold bg-gray-100';
  const boldCellClass = 'border border-gray-400 px-1 py-[1px] text-center text-[11px] font-bold bg-gray-50';
  const summaryHeaderClass = 'border border-gray-400 px-1 py-[1px] text-center text-[11px] font-semibold bg-gray-100';

  const renderLeftTable = (data: LaporanData) => {
    const rows: React.ReactNode[] = [];
    rows.push(
      <tr key="lh" className="bg-gray-100">
        <td className={headerCellClass}>USIA</td>
        <td className={headerCellClass}>L</td>
        <td className={headerCellClass}>P</td>
      </tr>
    );
    for (let i = 0; i < data.leftAges.length; i++) {
      const item = data.leftAges[i];
      const isBold = item.label === 'JUMLAH';
      rows.push(
        <tr key={`ld-${i}`}>
          <td className={isBold ? boldCellClass : cellClass}>{item.label}</td>
          <td className={isBold ? boldCellClass : cellClass}>{item.l ?? ''}</td>
          <td className={isBold ? boldCellClass : cellClass}>{item.p ?? ''}</td>
        </tr>
      );
    }
    rows.push(
      <tr key="lt" className="bg-gray-50 font-bold">
        <td className={boldCellClass}>JUMLAH</td>
        <td className={boldCellClass}>{data.totalLeftL}</td>
        <td className={boldCellClass}>{data.totalLeftP}</td>
      </tr>
    );
    return (
      <table className="border-collapse flex-shrink-0">
        <colgroup><col style={{ width: '30px' }} /><col style={{ width: '30px' }} /><col style={{ width: '30px' }} /></colgroup>
        <tbody>{rows}</tbody>
      </table>
    );
  };

  const renderRightTable = (data: LaporanData) => {
    const rows: React.ReactNode[] = [];
    const rightDataOnly = data.rightAges.filter(r => r.label !== 'JUMLAH');
    const jumlah = data.rightAges.find(r => r.label === 'JUMLAH');
    rows.push(
      <tr key="rh" className="bg-gray-100">
        <td className={headerCellClass}>USIA</td>
        <td className={headerCellClass}>L</td>
        <td className={headerCellClass}>P</td>
      </tr>
    );
    for (let i = 0; i < rightDataOnly.length; i++) {
      const item = rightDataOnly[i];
      rows.push(
        <tr key={`rd-${i}`}>
          <td className={cellClass}>{item.label}</td>
          <td className={cellClass}>{item.l ?? ''}</td>
          <td className={cellClass}>{item.p ?? ''}</td>
        </tr>
      );
    }
    rows.push(
      <tr key="rt" className="bg-gray-50 font-bold">
        <td className={boldCellClass}>JUMLAH</td>
        <td className={boldCellClass}>{jumlah?.l || 0}</td>
        <td className={boldCellClass}>{jumlah?.p || 0}</td>
      </tr>
    );
    return (
      <table className="border-collapse flex-shrink-0">
        <colgroup><col style={{ width: '30px' }} /><col style={{ width: '30px' }} /><col style={{ width: '30px' }} /></colgroup>
        <tbody>{rows}</tbody>
      </table>
    );
  };

  const renderSummaryTable = (data: LaporanData) => {
    const rows: React.ReactNode[] = [];
    for (let s = 0; s < summarySections.length; s++) {
      const section = summarySections[s];
      const item = data.summary[section.key];
      rows.push(
        <tr key={`sh-${s}`}>
          <td colSpan={2} className={summaryHeaderClass}>{section.label}</td>
          <td rowSpan={2} className={`${summaryHeaderClass} align-middle`}>JUMLAH</td>
        </tr>
      );
      rows.push(
        <tr key={`slp-${s}`}>
          <td className={summaryHeaderClass}>L</td>
          <td className={summaryHeaderClass}>P</td>
        </tr>
      );
      rows.push(
        <tr key={`sd1-${s}`}>
          <td rowSpan={2} className={`${cellClass} align-middle`}>{item.l}</td>
          <td rowSpan={2} className={`${cellClass} align-middle`}>{item.p}</td>
          <td rowSpan={2} className={`${boldCellClass} align-middle`}>{item.l + item.p}</td>
        </tr>
      );
      rows.push(
        <tr key={`sd2-${s}`}>
          {/* cells covered by rowspan from row 3 */}
        </tr>
      );
      if (s < summarySections.length - 1) {
        rows.push(
          <tr key={`sg-${s}`} className="h-3">
            <td colSpan={3} className="border-0"></td>
          </tr>
        );
      }
    }
    return (
      <table className="border-collapse flex-shrink-0">
        <tbody>{rows}</tbody>
      </table>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-emerald-800">Laporan Bulanan</h2>
        </div>
        {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowRiwayat(!showRiwayat)}
            className="text-xs gap-1"
          >
            <Archive className="h-3.5 w-3.5" />
            Riwayat Tersimpan ({savedLaporan.length})
          </Button>
        )}
      </div>

      {/* Riwayat Laporan Tersimpan */}
      {showRiwayat && (
        <Card className="border-emerald-200">
          <CardContent className="p-3">
            <h3 className="text-sm font-semibold text-emerald-800 mb-2">Riwayat Laporan Tersimpan</h3>
            {savedLaporan.length === 0 ? (
              <p className="text-xs text-gray-500">Belum ada laporan tersimpan.</p>
            ) : (
              <div className="space-y-1">
                {savedLaporan.map(s => (
                  <div key={s.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-gray-50 rounded px-2 py-1.5 text-xs gap-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span className="font-medium">{BULAN[s.bulan - 1]} {s.tahun}</span>
                      <span className="text-gray-400">
                        (disimpan: {new Date(s.updatedAt).toLocaleDateString('id-ID')})
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px]" onClick={() => lihatLaporan(s.bulan, s.tahun)}>
                        <Eye className="h-3 w-3 mr-0.5" /> Lihat
                      </Button>
                      <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px] text-red-500 hover:text-red-700" onClick={() => hapusLaporan(s.id)}>
                        <Trash2 className="h-3 w-3 mr-0.5" /> Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Controls */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-wrap gap-2 items-end">
            <div className="space-y-1">
              <label className="text-xs font-medium">Bulan</label>
              <Select value={bulan} onValueChange={setBulan}>
                <SelectTrigger className="w-32 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BULAN.map((b, i) => (
                    <SelectItem key={b} value={String(i + 1)}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Tahun</label>
              <Select value={tahun} onValueChange={setTahun}>
                <SelectTrigger className="w-24 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[2024, 2025, 2026].map(y => (
                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={generateLaporan} disabled={loading} className="bg-emerald-600 hover:bg-emerald-700">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Buat Laporan'}
            </Button>
            {laporanData && (
              <>
                {isAdmin && (
                  <Button
                    variant="outline"
                    onClick={simpanLaporan}
                    disabled={saving}
                    className={isSaved ? 'border-emerald-400 text-emerald-700 bg-emerald-50' : ''}
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
                    {isSaved ? 'Perbarui' : 'Simpan'}
                  </Button>
                )}
                {isAdmin && (
                  <Button variant="outline" onClick={exportExcel} disabled={exporting}>
                    {exporting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Download className="h-4 w-4 mr-1" />}
                    Unduh Excel
                  </Button>
                )}
                <Button variant="outline" onClick={cetakLaporan} disabled={cetakLoading} className="border-emerald-400 text-emerald-700 hover:bg-emerald-50">
                  {cetakLoading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Printer className="h-4 w-4 mr-1" />}
                  {cetakLoading ? 'Menyiapkan...' : 'Cetak'}
                </Button>
              </>
            )}
          </div>
          {saveMsg && (
            <div className={`mt-2 text-xs flex items-center gap-1 ${saveMsg.includes('berhasil') ? 'text-emerald-600' : 'text-red-500'}`}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              {saveMsg}
            </div>
          )}
          {isSaved && laporanData && (
            <div className="mt-1 text-[11px] text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Laporan bulan ini sudah tersimpan (otomatis diperbarui tiap awal bulan)
            </div>
          )}
        </CardContent>
      </Card>

      {/* Report Preview */}
      {laporanData && (
        <Card>
          <CardContent className="px-2 py-3">
            <div className="max-h-[calc(100vh-260px)] overflow-y-auto">
              <div className="flex justify-center">
              <div className="inline-block min-w-max">
                {/* Title */}
                <div className="text-center mb-1">
                  <div className="text-xs font-bold tracking-wide">
                    LAPORAN DATA (LAHIR, MENINGGAL, PINDAH DAN DATANG) PENDUDUK
                  </div>
                  <div className="text-[11px]">
                    DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR
                  </div>
                  <div className="text-[11px]">
                    {laporanData.rtLabel ?? "RT 001 RW 002"} BULAN {BULAN[laporanData.bulan - 1]} TAHUN {laporanData.tahun}
                  </div>
                </div>

                {/* Three tables side by side - stacked on mobile */}
                <div className="flex flex-col sm:flex-row gap-4 overflow-x-auto">
                  {renderLeftTable(laporanData)}
                  {renderRightTable(laporanData)}
                  {renderSummaryTable(laporanData)}
                </div>

                {/* KETERANGAN PERUBAHAN PENDUDUK */}
                <div className="mt-3">
                  <div className="border border-gray-400">
                    <div className="bg-gray-100 text-center text-[11px] font-semibold px-1 py-[2px] border-b border-gray-400">
                      KETERANGAN PERUBAHAN PENDUDUK
                    </div>
                    <div className="p-1">
                      <textarea
                        className="w-full h-32 text-[11px] border-0 outline-none resize-none bg-transparent p-0"
                        placeholder="Tuliskan keterangan perubahan penduduk di sini..."
                        value={keterangan}
                        onChange={(e) => setKeterangan(e.target.value.toUpperCase())}
                        onBlur={() => simpanKeterangan()}
                      />
                    </div>
                  </div>
                </div>

                {/* Signature */}
                <div className="flex justify-end mt-4 text-[11px] text-right">
                  <div className="space-y-0.5">
                    <div>CIBUNGBULANG, .....................</div>
                    <div className="mt-6">KETUA {laporanData.rtLabel ?? "RT 001 RW 002"}</div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {!laporanData && !loading && (
        <div className="text-center py-12 text-muted-foreground">
          <FileSpreadsheet className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p>Pilih bulan dan tahun, lalu klik &quot;Buat Laporan&quot;</p>
        </div>
      )}
    </div>
  );
}
