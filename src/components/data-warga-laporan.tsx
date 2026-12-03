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

  // ===== CETAK / PRINT — HTML print yang EXACT match dengan template PDF/Excel =====
  // Grid: 57 baris × 11 kolom, mirror template TEMPLET LAMPIT RT.xlsx persis.
  // Col A=USIA kiri, B=L kiri, C=P kiri, D=spacer, E=USIA kanan, F=L kanan, G=P kanan,
  // H=spacer, I=summary label, J=summary P, K=JUMLAH
  const cetakLaporan = () => {
    if (!laporanData) return;
    const data = laporanData;
    const b = BULAN[data.bulan - 1];
    const rtLabel = data.rtLabel || 'RT 001 RW 002';

    // ===== Build cell map: "row,col" -> cell spec =====
    type Cell = {
      content?: string;
      rowspan?: number;
      colspan?: number;
      bold?: boolean;
      border?: boolean; // default true
      align?: 'center' | 'left';
    };
    const cells = new Map<string, Cell>();
    const setCell = (row: number, col: number, spec: Cell) => cells.set(`${row},${col}`, spec);

    // Row 1-3: Title (merged A:K)
    setCell(1, 1, { content: 'LAPORAN  DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK', colspan: 11, bold: true, border: false, align: 'center' });
    setCell(2, 1, { content: 'DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR', colspan: 11, border: false, align: 'center' });
    setCell(3, 1, { content: `${rtLabel} TAHUN ${data.tahun}`, colspan: 11, border: false, align: 'center' });

    // Row 5-6: Headers (rowspan=2 untuk USIA/L/P kiri & kanan, PENDUDUK header colspan=2 rowspan=2)
    setCell(5, 1, { content: 'USIA', rowspan: 2, bold: true });
    setCell(5, 2, { content: 'L', rowspan: 2, bold: true });
    setCell(5, 3, { content: 'P', rowspan: 2, bold: true });
    setCell(5, 4, { content: '', rowspan: 2, border: false }); // spacer D
    setCell(5, 5, { content: 'USIA', rowspan: 2, bold: true });
    setCell(5, 6, { content: 'L', rowspan: 2, bold: true });
    setCell(5, 7, { content: 'P', rowspan: 2, bold: true });
    setCell(5, 8, { content: '', rowspan: 2, border: false }); // spacer H
    setCell(5, 9, { content: 'PENDUDUK', colspan: 2, rowspan: 2, bold: true });
    setCell(5, 11, { content: 'JUMLAH', rowspan: 3, bold: true }); // K5:K7

    // Row 7: L/P sub-header for PENDUDUK
    setCell(7, 9, { content: 'L', bold: true });
    setCell(7, 10, { content: 'P', bold: true });

    // Left age table (rows 7-45): 0-11 BLN + ages 1-38 = 39 rows
    for (let i = 0; i < data.leftAges.length; i++) {
      const row = 7 + i;
      const a = data.leftAges[i];
      setCell(row, 1, { content: String(a.label) });
      setCell(row, 2, { content: String(a.l ?? 0) });
      setCell(row, 3, { content: String(a.p ?? 0) });
    }

    // Right age table (rows 7-43): ages 39-75+ = 37 rows
    const rightData = data.rightAges.filter(r => r.label !== 'JUMLAH');
    for (let i = 0; i < rightData.length; i++) {
      const row = 7 + i;
      const a = rightData[i];
      setCell(row, 5, { content: String(a.label) });
      setCell(row, 6, { content: String(a.l ?? 0) });
      setCell(row, 7, { content: String(a.p ?? 0) });
    }
    // Right JUMLAH (row 44-45 merged)
    // Rumus Excel: F44=SUM(B7:B45,F7:F43), G44=SUM(C7:C45,G7:G43)
    // Total = tabel kiri (usia 0-38) + tabel kanan (usia 39-75+)
    const rightJumlah = data.rightAges.find(r => r.label === 'JUMLAH');
    const totalUsiaL = data.totalLeftL + (rightJumlah?.l ?? 0);
    const totalUsiaP = data.totalLeftP + (rightJumlah?.p ?? 0);
    setCell(44, 5, { content: 'JUMLAH', rowspan: 2, bold: true });
    setCell(44, 6, { content: String(totalUsiaL), rowspan: 2, bold: true });
    setCell(44, 7, { content: String(totalUsiaP), rowspan: 2, bold: true });

    // ===== 8 Summary sections — start rows: 5, 11, 17, 23, 29, 35, 41, 47 =====
    // Pattern per section (start row r):
    //   I{r}:J{r+1} = section name (colspan=2, rowspan=2)
    //   K{r}:K{r+2} = JUMLAH header (rowspan=3)
    //   I{r+2}=L, J{r+2}=P
    //   I{r+3}:I{r+4} = data L (rowspan=2)
    //   J{r+3}:J{r+4} = data P (rowspan=2)
    //   K{r+3}:K{r+4} = SUM result (rowspan=2)
    const summaries = [
      { name: 'PENDUDUK', key: 'penduduk' as const, startRow: 5 },
      { name: 'WAJIB KTP 17+', key: 'wajibKTP' as const, startRow: 11 },
      { name: 'KARTU KELUARGA', key: 'kartuKeluarga' as const, startRow: 17 },
      { name: 'PENDUDUK SEMENTARA', key: 'pendudukSementara' as const, startRow: 23 },
      { name: 'LAHIR', key: 'lahir' as const, startRow: 29 },
      { name: 'MATI', key: 'mati' as const, startRow: 35 },
      { name: 'PINDAH', key: 'pindah' as const, startRow: 41 },
      { name: 'DATANG', key: 'datang' as const, startRow: 47 },
    ];
    for (const sec of summaries) {
      const r = sec.startRow;
      const d = data.summary[sec.key];
      setCell(r, 9, { content: sec.name, colspan: 2, rowspan: 2, bold: true });
      // K JUMLAH header (rowspan=3) — skip if already set by previous section overlap
      if (!cells.has(`${r},11`)) {
        setCell(r, 11, { content: 'JUMLAH', rowspan: 3, bold: true });
      }
      setCell(r + 2, 9, { content: 'L', bold: true });
      setCell(r + 2, 10, { content: 'P', bold: true });
      setCell(r + 3, 9, { content: String(d.l), rowspan: 2, bold: true });
      setCell(r + 3, 10, { content: String(d.p), rowspan: 2, bold: true });
      setCell(r + 3, 11, { content: String(d.l + d.p), rowspan: 2, bold: true });
    }

    // ===== KETERANGAN PERUBAHAN PENDUDUK =====
    // A47:G48 = header (colspan=7, rowspan=2)
    // A49:G51 = body (colspan=7, rowspan=3)
    setCell(47, 1, { content: 'KETERANGAN PERUBAHAN PENDUDUK', colspan: 7, rowspan: 2, bold: true });
    setCell(49, 1, { content: keterangan || '', colspan: 7, rowspan: 3, align: 'left' });

    // ===== Signature (right side, rows 53-57) =====
    const today = new Date();
    const tglCetak = `${today.getDate()} ${b} ${data.tahun}`;
    setCell(53, 7, { content: `CIBUNGBULANG, ${tglCetak}`, colspan: 5, border: false, align: 'center' });
    setCell(54, 7, { content: `KETUA ${rtLabel}`, colspan: 5, border: false, align: 'center' });
    setCell(57, 7, { content: '( ................................................ )', colspan: 5, border: false, align: 'center' });

    // ===== Generate HTML table =====
    // Track cells covered by rowspan from above
    const covered = new Set<string>();
    const spacerCols = new Set([4, 8]); // D, H — no border ever
    const fullyEmptyRows = new Set([4, 46, 52]); // no border anywhere
    const gapRows = new Set([10, 16, 22, 28, 34, 40]); // gap between summary sections — I/K no border
    const sigRows = new Set([53, 54, 55, 56, 57]); // signature area — no border

    let tableHtml = '';
    for (let row = 1; row <= 57; row++) {
      tableHtml += '<tr>';
      for (let col = 1; col <= 11; col++) {
        const key = `${row},${col}`;
        if (covered.has(key)) continue; // covered by rowspan — skip

        const spec = cells.get(key);
        // Determine border
        let hasBorder = true;
        if (spacerCols.has(col)) hasBorder = false;
        if (fullyEmptyRows.has(row)) hasBorder = false;
        if (sigRows.has(row)) hasBorder = false;
        if (gapRows.has(row) && col >= 9) hasBorder = false; // I, J, K gap
        if (spec?.border === false) hasBorder = false;

        const rs = spec?.rowspan || 1;
        const cs = spec?.colspan || 1;
        // Mark covered cells
        for (let r2 = row; r2 < row + rs; r2++) {
          for (let c2 = col; c2 < col + cs; c2++) {
            if (r2 > row || c2 > col) covered.add(`${r2},${c2}`);
          }
        }

        const attrs: string[] = [];
        if (rs > 1) attrs.push(`rowspan="${rs}"`);
        if (cs > 1) attrs.push(`colspan="${cs}"`);
        const cls: string[] = [];
        if (spec?.bold) cls.push('b');
        if (!hasBorder) cls.push('nb');
        if (spec?.align === 'left') cls.push('l');
        const clsStr = cls.length ? ` class="${cls.join(' ')}"` : '';
        const attrStr = attrs.length ? ' ' + attrs.join(' ') : '';
        const content = spec?.content ?? '';
        tableHtml += `<td${attrStr}${clsStr}>${content}</td>`;
      }
      tableHtml += '</tr>\n';
    }

    const printWindow = window.open('', '_blank', 'width=1000,height=800');
    if (!printWindow) {
      setSaveMsg('Popup diblokir browser. Izinkan popup untuk mencetak.');
      return;
    }
    printWindow.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Laporan Bulanan ${b} ${data.tahun}</title>
<style>
  @page { size: legal; margin: 10mm 8mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    font-family: 'Calibri', 'Arial', 'Helvetica', sans-serif;
    font-size: 8pt;
    color: #000;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  colgroup col:nth-child(1)  { width: 12.6%; }
  colgroup col:nth-child(2)  { width: 6.9%; }
  colgroup col:nth-child(3)  { width: 6.9%; }
  colgroup col:nth-child(4)  { width: 2.6%; }
  colgroup col:nth-child(5)  { width: 12.6%; }
  colgroup col:nth-child(6)  { width: 6.9%; }
  colgroup col:nth-child(7)  { width: 6.9%; }
  colgroup col:nth-child(8)  { width: 3.0%; }
  colgroup col:nth-child(9)  { width: 14.8%; }
  colgroup col:nth-child(10) { width: 15.0%; }
  colgroup col:nth-child(11) { width: 11.8%; }
  td {
    border: 1px solid #000;
    padding: 1px 2px;
    text-align: center;
    vertical-align: middle;
    height: 17px;
    line-height: 15px;
    overflow: hidden;
  }
  td.nb { border: none; }
  td.b  { font-weight: bold; }
  td.l  { text-align: left; vertical-align: top; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
<table>
<colgroup>
<col /><col /><col /><col /><col /><col /><col /><col /><col /><col /><col />
</colgroup>
<tbody>
${tableHtml}
</tbody>
</table>
<script>
  window.onload = function() { window.print(); }
</script>
</body>
</html>`);
    printWindow.document.close();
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
                <Button variant="outline" onClick={cetakLaporan} className="border-emerald-400 text-emerald-700 hover:bg-emerald-50">
                  <Printer className="h-4 w-4 mr-1" />
                  Cetak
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
