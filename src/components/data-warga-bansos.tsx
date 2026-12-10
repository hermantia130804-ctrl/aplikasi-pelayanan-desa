'use client';

import { pendudukRTAction } from "@/lib/server/actions/penduduk-rt";
import { sementaraRTAction } from "@/lib/server/actions/penduduk-sementara-rt";
import { pecahFilterWilayah } from '@/components/filter-wilayah';
import { sembakoRTAction } from "@/lib/server/actions/sembako-rt";
import { parseMinsosBansosAction } from "@/lib/server/actions/parse-minsos-bansos";

// Shim: apiFetch diadaptasi ke Server Action (penduduk + sementara + sembako)
async function apiFetch(path: string, init?: { method?: string; body?: any; headers?: Record<string, string> }) {
  const method = (init?.method ?? "GET").toUpperCase();
  const mk = (status: number, payload: any) => ({ ok: status < 400, status, json: async () => payload, blob: async () => new Blob([JSON.stringify(payload)], { type: "application/json" }) });

  if (path.startsWith("/api/penduduk-sementara")) {
    const u = new URL(path, "http://x");
    if (method === "GET") {
      const fwSem = pecahFilterWilayah(u.searchParams.get("wil") ?? "");
      const r = await sementaraRTAction("list", { search: u.searchParams.get("search") ?? "", statusKet: u.searchParams.get("status") ?? "", filterRt: fwSem.filterRt, filterRw: fwSem.filterRw });
      return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
    }
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (method === "POST") { const r = await sementaraRTAction("create", body); return mk(r.status ?? 500, r); }
    if (method === "PUT") { const r = await sementaraRTAction("update", body); return mk(r.status ?? 500, r); }
    if (method === "DELETE") {
      const id = u.searchParams.get("id") ?? "";
      const r = await sementaraRTAction("delete", { id });
      return mk(r.status ?? 500, { message: r.message, error: r.error });
    }
  }

  if (path.startsWith("/api/penduduk")) {
    const u = new URL(path, "http://x");
    if (method === "GET") {
      if (u.searchParams.get("noKK")) {
  const rA = await pendudukRTAction("listAnggota", { noKK: u.searchParams.get("noKK") });
  return mk(rA.status ?? 500, "data" in rA ? rA.data : { error: rA.error });
}
const fwPen = pecahFilterWilayah(u.searchParams.get("wil") ?? "");
const r = await pendudukRTAction("list", { search: u.searchParams.get("search") ?? "", filterRt: fwPen.filterRt, filterRw: fwPen.filterRw });
      return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
    }
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (method === "POST") { const r = await pendudukRTAction("create", body); return mk(r.status ?? 500, r); }
    if (method === "PUT") { const r = await pendudukRTAction("update", body); return mk(r.status ?? 500, r); }
    if (method === "DELETE") {
      if (u.searchParams.get("all") === "true") {
        const fwDel = pecahFilterWilayah(u.searchParams.get("wil") ?? "");
        const r = await pendudukRTAction("deleteAll", { konfirmasi: "HAPUS", filterRt: fwDel.filterRt, filterRw: fwDel.filterRw });
        return mk(r.status ?? 500, { message: r.message, error: r.error });
      }
      const id = u.searchParams.get("id") ?? "";
      const r = await pendudukRTAction("delete", { id });
      return mk(r.status ?? 500, { message: r.message, error: r.error });
    }
  }

  if (path.startsWith("/api/sembako/save")) {
    const u = new URL(path, "http://x");
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (method === "GET") {
      if (u.searchParams.get("detail") === "true") {
        const r = await sembakoRTAction("snapshotLoad", { id: u.searchParams.get("id") });
        return mk(r.status ?? 500, r);
      }
      const r = await sembakoRTAction("snapshotList", {});
      return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
    }
    if (method === "POST") {
      const r = await sembakoRTAction("snapshotSave", body);
      return mk(r.status ?? 500, { message: r.message, jumlahPenerima: (r.data as unknown as { jumlahPenerima?: number } | undefined)?.jumlahPenerima });
    }
    if (method === "DELETE") {
      const r = await sembakoRTAction("snapshotDelete", { id: u.searchParams.get("id") });
      return mk(r.status ?? 500, { message: r.message });
    }
  }

  if (path.startsWith("/api/sembako")) {
    const u = new URL(path, "http://x");
    if (method === "GET") {
      const fwSmb = pecahFilterWilayah(u.searchParams.get("wil") ?? "");
      const r = await sembakoRTAction("list", { filterRt: fwSmb.filterRt, filterRw: fwSmb.filterRw });
      return mk(r.status ?? 500, "data" in r ? r.data : { error: r.error });
    }
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (method === "POST") { const r = await sembakoRTAction("add", body); return mk(r.status ?? 500, { message: r.message, id: (r.data as unknown as { penerimaSembakoId?: string } | undefined)?.penerimaSembakoId }); }
    if (method === "DELETE") {
      if (u.searchParams.get("all") === "true") {
        const fwSmb = pecahFilterWilayah(u.searchParams.get("wil") ?? "");
        const r = await sembakoRTAction("deleteAll", { konfirmasi: "HAPUS", filterRt: fwSmb.filterRt, filterRw: fwSmb.filterRw });
        return mk(r.status ?? 500, { message: r.message });
      }
      const id = u.searchParams.get("id") ?? "";
      const r = await sembakoRTAction("delete", { id });
      return mk(r.status ?? 500, { message: r.message });
    }
  }

  return mk(400, { error: "Path tidak dikenal" });
}

import React, { useEffect, useState, useCallback } from 'react';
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Search,
  Shield,
  Pencil,
  Download,
  ChevronDown,
  RefreshCw,
  ChevronRight,
  CheckCheck,
  Package,
  Plus,
  Trash2,
  UserPlus,
  X,
  Save,
  Eye,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { BANTUAN_OPTIONS, BPJS_OPTIONS, DESIL_OPTIONS } from '@/constants/data-warga';
import { hitungUmur } from '@/lib/server/utils/kependudukan';
import * as XLSX from 'xlsx';

interface Penduduk {
  id: string;
  noKK: string;
  nik: string;
  namaLengkap: string;
  jenisKelamin: string;
  statusKeluarga: string;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  pendidikan: string;
  pekerjaan: string;
  statusPerkawinan: string;
  kewarganegaraan: string;
  namaAyah: string;
  namaIbu: string;
  namaPanggilan: string | null;
  noHP: string | null;
  punyaKTP: string;
  bantuan: string;
  bpjs: string | null;
  desil: string | null;
  keterangan: string | null;
  alamat?: string;
  rt?: string;
  rw?: string;
  // Internal marker
  _isSementara?: boolean;
}

interface KKGroup {
  noKK: string;
  kepala: Penduduk | null;
  anggota: Penduduk[];
}

interface PenerimaSembako {
  id: string;
  noKK: string;
  nik: string;
  namaLengkap: string;
  jenisKelamin: string;
  statusKeluarga: string;
  tanggalLahir: string;
  alamat: string;
  rt: string;
  rw: string;
  keterangan: string | null;
}

interface SavedSembako {
  id: string;
  nama: string;
  jumlahPenerima: number;
  createdAt: string;
  updatedAt: string;
}

interface PendudukBansosRTProps {
  isAdmin?: boolean;
  isActive?: boolean;
  wilayah?: string;
  onDataChanged?: () => void;
}

export default function PendudukBansosRT({ isAdmin = true, isActive = false, wilayah: filterWilayah = 'SEMUA', onDataChanged }: PendudukBansosRTProps) {
  // ==================== VIEW TOGGLE ====================
  const [activeView, setActiveView] = useState<'bansos' | 'sembako'>('bansos');

  // ==================== BANSOS STATE ====================
  const [penduduk, setPenduduk] = useState<Penduduk[]>([]);
  const [kkGroups, setKKGroups] = useState<KKGroup[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedKK, setExpandedKK] = useState<Set<string>>(new Set());

  // Update Dialog
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const [updateTarget, setUpdateTarget] = useState<Penduduk | null>(null);
  const [updateBantuan, setUpdateBantuan] = useState<string[]>([]);
  const [updateBPJS, setUpdateBPJS] = useState('');
  const [updateDesil, setUpdateDesil] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [minsosProcessing, setMinsosProcessing] = useState<string | null>(null); // NIK yang sedang diproses MINSOS

  const [dbReady, setDbReady] = useState(false);

  // ==================== SEMBAKO STATE ====================
  const [sembakoData, setSembakoData] = useState<PenerimaSembako[]>([]);
  const [sembakoLoading, setSembakoLoading] = useState(false);
  const [sembakoSearch, setSembakoSearch] = useState('');
  const [sembakoSearchResults, setSembakoSearchResults] = useState<Penduduk[]>([]);
  const [sembakoSearching, setSembakoSearching] = useState(false);
  const [sembakoAdding, setSembakoAdding] = useState<string | null>(null); // NIK being added
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [kkList, setKKList] = useState<Penduduk[]>([]); // KK heads for dropdown
  const [selectedNoKK, setSelectedNoKK] = useState(''); // selected KK in dropdown
  const [anggotaList, setAnggotaList] = useState<Penduduk[]>([]); // anggota KK selected

  // Sembako Save/Riwayat State
  const [savedSembako, setSavedSembako] = useState<SavedSembako[]>([]);
  const [sembakoSaving, setSembakoSaving] = useState(false);
  const [sembakoSaveMsg, setSembakoSaveMsg] = useState('');
  const [sembakoSaveName, setSembakoSaveName] = useState('');
  // Sembako Sub-tabs
  const [sembakoTab, setSembakoTab] = useState<'data' | 'simpan' | 'hapus'>('data');
  // Save tanggal penerimaan
  const [saveTanggal, setSaveTanggal] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });

  // ==================== BANSOS FUNCTIONS ====================
  // Normalisasi: server memakai field noKk, komponen ini memakai noKK
// bantuan dinormalisasi ke string JSON (komponen ini membacanya dgn JSON.parse)
const toBantuanStr = (v: unknown): string => {
  if (Array.isArray(v)) return JSON.stringify(v.map(String));
  try { const r = JSON.parse(String(v ?? "[]")); return JSON.stringify(Array.isArray(r) ? r.map(String) : []); } catch { return "[]"; }
};
const normKK = (arr: unknown): Penduduk[] =>
  (Array.isArray(arr) ? arr : []).map((x) => {
    const o = x as Record<string, unknown>;
    return { ...o, noKK: String(o.noKk ?? o.noKK ?? ""), id: String(o.id ?? o.dataWargaId ?? o.pendudukSementaraId ?? ""), bantuan: toBantuanStr(o.bantuan) };
  }) as unknown as Penduduk[];

const fetchPenduduk = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (filterWilayah !== 'SEMUA') qs.set('wil', filterWilayah);
      const params = qs.toString() ? `?${qs.toString()}` : '';

      // Fetch penduduk tetap
      const resTetap = await apiFetch(`/api/penduduk${params}`);
      const dataTetap: Penduduk[] = resTetap.ok ? normKK(await resTetap.json()) : [];

      // Fetch penduduk sementara
      const resSem = await apiFetch(`/api/penduduk-sementara${params}`);
      const dataSem: Penduduk[] = resSem.ok ? normKK(await resSem.json()) : [];

      // Tandai penduduk sementara
      dataSem.forEach(p => { p._isSementara = true; });

      // Gabungkan
      const allData = [...dataTetap, ...dataSem];
      setPenduduk(allData);
      groupByKK(allData);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [search, filterWilayah]);

  const groupByKK = (data: Penduduk[]) => {
    const map = new Map<string, KKGroup>();
    for (const p of data) {
      let group = map.get(p.noKK);
      if (!group) {
        group = { noKK: p.noKK, kepala: null, anggota: [] };
        map.set(p.noKK, group);
      }
      if (p.statusKeluarga === 'KEPALA KELUARGA') {
        group.kepala = p;
      } else {
        group.anggota.push(p);
      }
    }
    const groups = Array.from(map.values());
    // Urutkan KK berdasarkan nama kepala keluarga A-Z
    groups.sort((a, b) => {
      const nameA = a.kepala?.namaLengkap || '';
      const nameB = b.kepala?.namaLengkap || '';
      return nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
    });
    // Urutkan anggota dalam setiap KK A-Z
    for (const group of groups) {
      group.anggota.sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap, 'id', { sensitivity: 'base' }));
    }
    setKKGroups(groups);
  };

  // Setup database dulu, baru fetch penduduk
  useEffect(() => {
    const init = async () => {
      try {
        await apiFetch('/api/setup-db');
      } catch { /* ignore */ }
      setDbReady(true);
    };
    init();
  }, []);

  useEffect(() => {
    if (dbReady) fetchPenduduk();
  }, [dbReady, fetchPenduduk]);

  // Listen for data changes from other tabs
  useEffect(() => {
    const handler = () => fetchPenduduk();
    window.addEventListener('sikependudukan-data-changed', handler);
    return () => window.removeEventListener('sikependudukan-data-changed', handler);
  }, [fetchPenduduk]);

  useEffect(() => {
    if (isActive) fetchPenduduk();
  }, [isActive, fetchPenduduk]);

  const toggleExpand = (noKK: string) => {
    const next = new Set(expandedKK);
    if (next.has(noKK)) next.delete(noKK);
    else next.add(noKK);
    setExpandedKK(next);
  };

  // Cek Bansos Otomatis via MINSOS — panggil chatbot Kemensos pakai NIK kepala keluarga,
  // lalu auto-fill kolom desil/bantuan/bpjs untuk kepala + semua anggota KK.
  // Menggantikan aksi lama yang mengalihkan user ke https://cekbansos.kemensos.go.id.
  const handleCekBansos = async (p: Penduduk) => {
    // 1. Tentukan NIK kepala keluarga dari KK yang sama.
    //    Kalau p adalah kepala → pakai p.nik.
    //    Kalau p adalah anggota → cari kepala di kkGroups untuk KK yang sama.
    let kepala: Penduduk | undefined;
    if (p.statusKeluarga === 'KEPALA KELUARGA') {
      kepala = p;
    } else {
      const group = kkGroups.find(g => g.noKK === p.noKK);
      kepala = group?.kepala ?? undefined;
    }
    if (!kepala?.nik) {
      toast.error('NIK kepala keluarga tidak ditemukan untuk KK ini.');
      return;
    }
    if (!/^\d{16}$/.test(kepala.nik)) {
      toast.error(`NIK kepala keluarga tidak valid (harus 16 digit): ${kepala.nik}`);
      return;
    }

    setMinsosProcessing(kepala.nik);
    const toastId = 'minsos-' + kepala.nik;
    toast.loading('Memanggil MINSOS (chatbot Kemensos)...', { id: toastId, duration: 60000 });

    try {
      // 2. Panggil server action → fetch MINSOS + parse response.
      const result = await parseMinsosBansosAction(kepala.nik);
      if (!result.ok || !result.desil && (!result.bantuan || result.bantuan.length === 0)) {
        toast.dismiss(toastId);
        toast.error(result.error || 'Gagal memproses MINSOS.', { duration: 8000 });
        return;
      }

      const desilValue = result.desil || '';
      const bantuanValue = result.bantuan || ['TIDAK'];
      const bpjsValue = result.bpjs || 'TIDAK';

      toast.loading('Mengupdate data bansos ke semua anggota KK...', { id: toastId, duration: 60000 });

      // 3. Update seluruh anggota KK (kepala + anggota) dengan data hasil MINSOS.
      //    Pola sama dengan handleUpdate: PUT ke /api/penduduk atau /api/penduduk-sementara.
      const group = kkGroups.find(g => g.noKK === p.noKK);
      const allMembers: Penduduk[] = [];
      if (group?.kepala) allMembers.push(group.kepala);
      if (group?.anggota) allMembers.push(...group.anggota);

      let updatedCount = 0;
      for (const member of allMembers) {
        const isSementara = member._isSementara || false;
        const apiUrl = isSementara ? '/api/penduduk-sementara' : '/api/penduduk';

        // Hitung keterangan (sisipkan desil ke keterangan lama)
        let keteranganValue = member.keterangan || '';
        keteranganValue = keteranganValue.replace(/,?\s*DESIL\s*\d+(-\d+)?/gi, '').replace(/^,|,$/g, '').trim();
        if (desilValue && !isSementara) {
          keteranganValue = keteranganValue ? `${keteranganValue}, ${desilValue}` : desilValue;
        }

        const bodyPayload: any = {
          id: member.id,
          bantuan: bantuanValue,
          bpjs: bpjsValue,
        };
        if (!isSementara) {
          bodyPayload.desil = desilValue;
          bodyPayload.keterangan = keteranganValue || null;
        }

        try {
          const res = await apiFetch(apiUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyPayload),
          });
          if (res.ok) updatedCount++;
        } catch (e) {
          console.error('Update member gagal:', member.nik, e);
        }
      }

      toast.dismiss(toastId);
      const desilStr = desilValue || '(tidak ada)';
      const bantuanStr = bantuanValue.join(', ');
      toast.success(
        `MINSOS selesai — Desil: ${desilStr}, Bantuan: ${bantuanStr}, BPJS: ${bpjsValue}`,
        { description: `${updatedCount} anggota KK diperbarui.`, duration: 8000 }
      );

      // 4. Refresh data tabel.
      fetchPenduduk();
      window.dispatchEvent(new CustomEvent('sikependudukan-data-changed'));
    } catch (e) {
      toast.dismiss(toastId);
      const msg = e instanceof Error ? e.message : String(e);
      toast.error('Gagal memproses MINSOS: ' + msg, { duration: 8000 });
    } finally {
      setMinsosProcessing(null);
    }
  };

  // Update Dialog handlers
  const openUpdateDialog = (p: Penduduk) => {
    setUpdateTarget(p);
    try {
      setUpdateBantuan(JSON.parse(p.bantuan || '[]'));
    } catch {
      setUpdateBantuan([]);
    }
    setUpdateBPJS(p.bpjs || 'TIDAK');
    setUpdateDesil(p.desil || 'TIDAK_ADA');
    setShowUpdateDialog(true);
  };

  const toggleBantuanItem = (item: string) => {
    setUpdateBantuan(prev =>
      prev.includes(item) ? prev.filter(b => b !== item) : [...prev, item],
    );
  };

  const handleUpdate = async () => {
    if (!updateTarget) return;
    setSubmitting(true);

    try {
      const desilValue = updateDesil === 'TIDAK_ADA' ? '' : updateDesil;

      // Desil otomatis disimpan di keterangan
      // Jika ada keterangan lama, gabungkan (pisah dengan koma)
      let keteranganValue = updateTarget.keterangan || '';
      // Hapus desil lama dari keterangan (format: "DESIL X")
      keteranganValue = keteranganValue.replace(/,?\s*DESIL\s*\d+(-\d+)?/gi, '').replace(/^,|,$/g, '').trim();
      // Tambahkan desil baru ke keterangan
      if (desilValue) {
        keteranganValue = keteranganValue ? `${keteranganValue}, ${desilValue}` : desilValue;
      }

      const isSementara = updateTarget._isSementara || false;
      const apiUrl = isSementara ? '/api/penduduk-sementara' : '/api/penduduk';

      // 1. Update penduduk yang dipilih
      const bodyPayload: any = {
        id: updateTarget.id,
        bantuan: updateBantuan,
        bpjs: updateBPJS,
      };
      // Desil hanya untuk penduduk tetap
      if (!isSementara) {
        bodyPayload.desil = desilValue;
        bodyPayload.keterangan = keteranganValue || null;
      }

      const res = await apiFetch(apiUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      if (res.ok) {
        // 2. Otomatis update semua anggota KK dengan data yang sama
        const allPenduduk = await apiFetch(apiUrl).then(r => r.json());
        const anggota = allPenduduk.filter(
          (p: Penduduk) =>
            p.noKK === updateTarget.noKK &&
            p.id !== updateTarget.id,
        );

        let updatedCount = 0;
        for (const a of anggota) {
          const aBody: any = {
            id: a.id,
            bantuan: updateBantuan,
            bpjs: updateBPJS,
          };
          if (!isSementara) {
            let ketAnggota = a.keterangan || '';
            ketAnggota = ketAnggota.replace(/,?\s*DESIL\s*\d+(-\d+)?/gi, '').replace(/^,|,$/g, '').trim();
            if (desilValue) {
              ketAnggota = ketAnggota ? `${ketAnggota}, ${desilValue}` : desilValue;
            }
            aBody.desil = desilValue;
            aBody.keterangan = ketAnggota || null;
          }

          const aRes = await apiFetch(apiUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(aBody),
          });
          if (aRes.ok) updatedCount++;
        }

        const info = updatedCount > 0 ? ` + ${updatedCount} anggota KK` : '';
        toast.success(`Data bantuan berhasil diupdate${info}`);
        setShowUpdateDialog(false);
        fetchPenduduk();
        window.dispatchEvent(new CustomEvent('sikependudukan-data-changed'));
      } else {
        const err = await res.json();
        toast.error(err.error || 'Gagal mengupdate');
      }
    } catch {
      toast.error('Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  };

  // Export Excel
  const handleExportExcel = () => {
    const headers = ['No', 'No KK', 'NIK', 'Nama Lengkap', 'Jenis Kelamin', 'Status Keluarga', 'Umur', 'Status Penduduk', 'Desil', 'Bantuan', 'BPJS', 'Keterangan'];
    const rows = penduduk.map((p, i) => {
      let umur = { label: '-' };
      try { umur = hitungUmur(p.tanggalLahir); } catch { /* skip */ }
      let bantuanArr: string[] = [];
      try { bantuanArr = JSON.parse(p.bantuan || '[]').filter((b: string) => b !== 'TIDAK' && b !== ''); } catch { /* skip */ }
      const bantuanStr = bantuanArr.join('; ') || '-';
      const bpjsStr = (p.bpjs && p.bpjs !== 'TIDAK') ? p.bpjs : '-';
      const desilStr = (p.desil && p.desil !== 'TIDAK_ADA') ? p.desil : '-';
      const statusStr = p._isSementara ? 'Sementara' : 'Tetap';
      return [i + 1, p.noKK, p.nik, p.namaLengkap, p.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P', p.statusKeluarga, umur.label, statusStr, desilStr, bantuanStr, bpjsStr, p.keterangan || '-'];
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!cols'] = [
      { wch: 5 }, { wch: 20 }, { wch: 20 }, { wch: 25 }, { wch: 12 }, { wch: 20 },
      { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 20 }, { wch: 15 }, { wch: 25 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Bansos');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data_bansos_${new Date().toISOString().slice(0, 10)}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('File Excel berhasil didownload');
  };

  // Helper: render bantuan badges
  const renderBantuanBadges = (bantuanStr: string) => {
    let arr: string[] = [];
    try {
      arr = JSON.parse(bantuanStr || '[]').filter((b: string) => b !== 'TIDAK' && b !== '');
    } catch { arr = []; }
    if (arr.length === 0) return <span className="text-gray-400 text-[11px]">-</span>;
    return (
      <div className="flex flex-wrap gap-0.5">
        {arr.map((b: string) => (
          <Badge key={b} className="text-[9px] px-1.5 py-0 bg-orange-100 text-orange-700 hover:bg-orange-100">{b}</Badge>
        ))}
      </div>
    );
  };

  // Helper: render BPJS badge
  const renderBPJSBadge = (bpjs: string | null) => {
    if (!bpjs || bpjs === 'TIDAK') return <span className="text-gray-400 text-[11px]">-</span>;
    return <Badge className="text-[9px] px-1.5 py-0 bg-blue-100 text-blue-700 hover:bg-blue-100">{bpjs}</Badge>;
  };

  // Helper: render desil badge
  const renderDesilBadge = (desil: string | null) => {
    if (!desil || desil === 'TIDAK_ADA') return <span className="text-gray-400 text-[11px]">-</span>;
    return <Badge className="text-[9px] px-1.5 py-0 bg-purple-100 text-purple-700 hover:bg-purple-100">{desil}</Badge>;
  };

  // ==================== SEMBAKO FUNCTIONS ====================
  const fetchSembako = useCallback(async () => {
    setSembakoLoading(true);
    try {
      const qsSem = new URLSearchParams();
      if (filterWilayah !== 'SEMUA') qsSem.set('wil', filterWilayah);
      const qpSem = qsSem.toString() ? `?${qsSem.toString()}` : '';
      const res = await apiFetch(`/api/sembako${qpSem}`);
      if (res.ok) {
        const rawSem: unknown[] = await res.json();
const data: PenerimaSembako[] = rawSem.map((x) => { const o = x as Record<string, unknown>; return { ...o, id: String(o.id ?? o.penerimaSembakoId ?? ""), noKK: String(o.noKk ?? o.noKK ?? "") } as unknown as PenerimaSembako; });
        setSembakoData(data);
      }
    } catch (error) {
      console.error('[Sembako] Fetch error:', error);
    } finally {
      setSembakoLoading(false);
    }
  }, [filterWilayah]);

  // Fetch sembako when switching to sembako view
  useEffect(() => {
    if (activeView === 'sembako') {
      fetchSembako();
      fetchKKList();
    }
  }, [activeView, fetchSembako]);

  // Fetch KK heads for dropdown (exclude KK yang sudah ada di daftar penerima sembako)
  const fetchKKList = useCallback(async () => {
    try {
      const resPenduduk = await apiFetch('/api/penduduk');
      const resSembako = await apiFetch('/api/sembako');
      if (resPenduduk.ok && resSembako.ok) {
        const pendudukData: Penduduk[] = normKK(await resPenduduk.json());
        const sembakoRaw: unknown[] = await resSembako.json(); const sembakoData: PenerimaSembako[] = sembakoRaw.map((x) => { const o = x as Record<string, unknown>; return { ...o, id: String(o.id ?? o.penerimaSembakoId ?? ""), noKK: String(o.noKk ?? o.noKK ?? "") } as unknown as PenerimaSembako; });
        // Ambil No KK yang sudah terdaftar sebagai penerima
        const existingNoKK = new Set(sembakoData.map(s => s.noKK));
        // Ambil KK heads yang belum terdaftar, urutkan by nama
        const heads = pendudukData
          .filter(p => p.statusKeluarga === 'KEPALA KELUARGA' && p.noKK && !existingNoKK.has(p.noKK))
          .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap, 'id', { sensitivity: 'base' }));
        setKKList(heads);
      }
    } catch { /* ignore */ }
  }, []);

  // Generate key to force Select re-render when kkList changes
  const kkDropdownKey = kkList.map(k => k.noKK).sort().join('|');

  // Handle select No KK from dropdown → show anggota
  const handleSelectKK = useCallback(async (noKK: string) => {
    setSelectedNoKK(noKK);
    if (!noKK) {
      setAnggotaList([]);
      return;
    }
    try {
      const res = await apiFetch(`/api/penduduk?noKK=${encodeURIComponent(noKK)}`);
      if (res.ok) {
        const data: Penduduk[] = normKK(await res.json());
        setAnggotaList(data);
        setShowSearchDropdown(true);
      }
    } catch {
      setAnggotaList([]);
    }
  }, []);

  // Search penduduk for sembako addition (tetap + sementara)
  const handleSembakoSearch = useCallback(async (value: string) => {
    setSembakoSearch(value);
    if (value.length < 2) {
      setSembakoSearchResults([]);
      setShowSearchDropdown(false);
      return;
    }
    setSembakoSearching(true);
    try {
      // Ambil NIK yang sudah ada di daftar penerima sembako
      const existingNik = new Set(sembakoData.map(s => s.nik));

      // Cari di penduduk tetap
      const resTetap = await apiFetch(`/api/penduduk?search=${encodeURIComponent(value)}`);
      // Cari di penduduk sementara
      const resSem = await apiFetch(`/api/penduduk-sementara?search=${encodeURIComponent(value)}`);

      let data: Penduduk[] = [];
      if (resTetap.ok) {
        const tetap: Penduduk[] = normKK(await resTetap.json());
        data.push(...tetap);
      }
      if (resSem.ok) {
        const sem: Penduduk[] = normKK(await resSem.json());
        sem.forEach(p => { p._isSementara = true; });
        data.push(...sem);
      }

      // Urutkan: yang belum jadi penerima di atas, lalu alfabet
      data.sort((a, b) => {
        const aExist = existingNik.has(a.nik) ? 1 : 0;
        const bExist = existingNik.has(b.nik) ? 1 : 0;
        if (aExist !== bExist) return aExist - bExist;
        return a.namaLengkap.localeCompare(b.namaLengkap, 'id', { sensitivity: 'base' });
      });

      setSembakoSearchResults(data.slice(0, 30));
      setShowSearchDropdown(data.length > 0);
    } catch {
      setSembakoSearchResults([]);
    } finally {
      setSembakoSearching(false);
    }
  }, [sembakoData]);

  // Add penduduk as penerima sembako
  const handleAddSembako = async (p: Penduduk) => {
    setSembakoAdding(p.nik);
    try {
      const tglLahir = p.tanggalLahir
        ? new Date(p.tanggalLahir).toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : '';

      const res = await apiFetch('/api/sembako', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noKK: p.noKK,
          nik: p.nik,
          namaLengkap: p.namaLengkap,
          jenisKelamin: p.jenisKelamin,
          statusKeluarga: p.statusKeluarga,
          tanggalLahir: tglLahir,
          alamat: p.alamat || 'KP. CEMPLANG',
          rt: p.rt || '001',
          rw: p.rw || '002',
        }),
      });

      if (res.ok) {
        toast.success(`${p.namaLengkap} berhasil ditambahkan sebagai penerima sembako`);
        setSembakoSearch('');
        setSembakoSearchResults([]);
        setShowSearchDropdown(false);
        // Hapus KK dari dropdown & reset pilihan
        setKKList(prev => prev.filter(kk => kk.noKK !== p.noKK));
        setSelectedNoKK('');
        setAnggotaList([]);
        fetchSembako();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Gagal menambahkan penerima');
      }
    } catch {
      toast.error('Terjadi kesalahan');
    } finally {
      setSembakoAdding(null);
    }
  };

  // Delete single sembako recipient
  const handleDeleteSembako = async (id: string, nama: string, noKK?: string) => {
    try {
      const res = await apiFetch(`/api/sembako?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        toast.success(`${nama} dihapus dari daftar penerima`);
        // Jika noKK diberikan, cek apakah KK ini masih ada di daftar penerima
        // Jika sudah tidak ada, kembalikan KK ke dropdown
        if (noKK) {
          fetchSembako().then(() => {
            // setSembakoData sudah diperbarui oleh fetchSembako
          });
        } else {
          fetchSembako();
        }
        // Re-fetch KK list agar dropdown sinkron dengan data penerima
        fetchKKList();
      } else {
        toast.error('Gagal menghapus');
      }
    } catch {
      toast.error('Terjadi kesalahan');
    }
  };

  // Delete all sembako recipients
  const handleDeleteAllSembako = async () => {
    try {
      const qsAll = filterWilayah !== 'SEMUA' ? `&wil=${encodeURIComponent(filterWilayah)}` : '';
      const res = await apiFetch(`/api/sembako?all=true${qsAll}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        toast.success(data.message || 'Semua data berhasil dihapus');
        fetchSembako();
        // Kembalikan semua KK ke dropdown
        fetchKKList();
        onDataChanged?.();
      } else {
        toast.error('Gagal menghapus semua data');
      }
    } catch {
      toast.error('Terjadi kesalahan');
    }
  };

  // Export sembako Excel - bangun XLSX asli di client (pola sama dgn export Data Bansos)
  const handleExportSembako = async () => {
    try {
      const res = await apiFetch('/api/sembako');
      if (!res.ok) { toast.error('Gagal mengambil data penerima'); return; }
      const raw: unknown[] = await res.json();
      const list = raw.map((x) => { const o = x as Record<string, unknown>; return {
        noKK: String(o.noKk ?? o.noKK ?? ""), nik: String(o.nik ?? ""),
        namaLengkap: String(o.namaLengkap ?? ""), jenisKelamin: String(o.jenisKelamin ?? ""),
        statusKeluarga: String(o.statusKeluarga ?? ""), tanggalLahir: String(o.tanggalLahir ?? ""),
        alamat: String(o.alamat ?? ""), keterangan: String(o.keterangan ?? "")
      }; });
      if (list.length === 0) { toast.error('Tidak ada data penerima untuk diekspor'); return; }
      const headers = ['No', 'No. KK', 'NIK', 'Nama Lengkap', 'L/P', 'Status Keluarga', 'Tanggal Lahir', 'Alamat', 'Keterangan'];
      const rows = list.map((p, i) => [i + 1, p.noKK, p.nik, p.namaLengkap, p.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P', p.statusKeluarga, p.tanggalLahir, p.alamat, p.keterangan]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Penerima Sembako');
      const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const today = new Date().toISOString().split('T')[0];
      link.download = `penerima_sembako_desa_${today}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('File Excel berhasil didownload');
    } catch {
      toast.error('Terjadi kesalahan');
    }
  };

  // ==================== SEMBAKO SAVE/RIWAYAT FUNCTIONS ====================
  const loadSavedSembako = useCallback(async () => {
    try {
      const res = await apiFetch('/api/sembako/save');
      if (res.ok) setSavedSembako(await res.json());
    } catch (error) {
      console.error('[Sembako Riwayat] Load error:', error);
    }
  }, []);

  // Load saved list when switching to sembako view
  useEffect(() => {
    if (activeView === 'sembako') loadSavedSembako();
  }, [activeView, loadSavedSembako]);

  const handleSimpanSembako = async () => {
    if (sembakoData.length === 0) {
      toast.error('Tidak ada data penerima untuk disimpan');
      return;
    }
    const [year, month, day] = saveTanggal.split('-');
    const monthNames = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const tanggalStr = `${parseInt(day)} ${monthNames[parseInt(month)]} ${year}`;
    const nama = sembakoSaveName.trim() || `Penerima Sembako ${tanggalStr}`;
    setSembakoSaving(true);
    setSembakoSaveMsg('');
    try {
      const res = await apiFetch('/api/sembako/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nama, data: sembakoData }),
      });
      if (res.ok) {
        const result = await res.json();
        setSembakoSaveMsg(`Data berhasil disimpan: ${tanggalStr} (${result.jumlahPenerima} penerima)`);
        setSembakoSaveName('');
        loadSavedSembako();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Gagal menyimpan');
      }
    } catch {
      toast.error('Terjadi kesalahan');
    } finally {
      setSembakoSaving(false);
    }
  };

  const handleHapusSnapshot = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm('Hapus data tersimpan ini?')) return;
    try {
      const res = await apiFetch(`/api/sembako/save?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        const result = await res.json();
        toast.success(result.message);
        loadSavedSembako();
        setSembakoSaveMsg(result.message);
      } else {
        toast.error('Gagal menghapus data tersimpan');
      }
    } catch {
      toast.error('Terjadi kesalahan');
    }
  };

  const handleLihatSnapshot = async (snapshot: SavedSembako) => {
    try {
      const res = await apiFetch(`/api/sembako/save?id=${snapshot.id}&detail=true`);
      if (!res.ok) {
        toast.error('Gagal memuat data tersimpan');
        return;
      }
      const result = await res.json();
      if (result.data && Array.isArray(result.data)) {
        setSembakoData(result.data);
        toast.success(`Data "${snapshot.nama}" berhasil dimuat (${result.jumlahPenerima} penerima)`);
      } else {
        toast.error('Format data tidak valid');
      }
      setSembakoTab('data');
      setSembakoSaveMsg(`Data dari: ${snapshot.nama}`);
      fetchKKList();
    } catch {
      toast.error('Gagal memuat data tersimpan');
    }
  };

  // Close search dropdown when clicking outside
  useEffect(() => {
    if (!showSearchDropdown) return;
    const handleClick = () => setShowSearchDropdown(false);
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [showSearchDropdown]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* ==================== VIEW TOGGLE ==================== */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveView('bansos')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            activeView === 'bansos'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          Data Bansos
        </button>
        <button
          onClick={() => setActiveView('sembako')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            activeView === 'sembako'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          Penerima Sembako Desa
        </button>
      </div>

      {/* ==================== BANSOS VIEW ==================== */}
      {activeView === 'bansos' && (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-emerald-800">Bantuan Sosial & BPJS</h2>
              <Badge variant="secondary" className="text-xs">{penduduk.length} penduduk</Badge>
              <Badge className="text-[9px] px-1.5 py-0 bg-amber-100 text-amber-700 hover:bg-amber-100">Tetap + Sementara</Badge>
            </div>
            <div className="flex gap-2 items-center">
              <span className="inline-flex items-center gap-1.5 text-xs text-blue-600">
                <RefreshCw className="h-3.5 w-3.5" />
                Cek MINSOS Otomatis (tombol di tiap KK)
              </span>
              <Button variant="outline" size="sm" className="text-xs h-7" onClick={handleExportExcel}>
                <Download className="h-3 w-3 mr-1" /> Export Excel
              </Button>
            </div>
          </div>

          {/* Search */}
          <div className="flex gap-2 items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari nama, NIK, No. KK..."
                value={search}
                onChange={e => setSearch(e.target.value.toUpperCase())}
                className="pl-9"
              />
            </div>
          </div>

          {/* KK List */}
          <div className="max-h-[calc(100vh-320px)] overflow-y-auto">
            <div className="space-y-2">
              {kkGroups.map(group => {
                const isExpanded = expandedKK.has(group.noKK);
                const totalL = (group.kepala?.jenisKelamin === 'LAKI-LAKI' ? 1 : 0) + group.anggota.filter(a => a.jenisKelamin === 'LAKI-LAKI').length;
                const totalP = (group.kepala?.jenisKelamin === 'PEREMPUAN' ? 1 : 0) + group.anggota.filter(a => a.jenisKelamin === 'PEREMPUAN').length;
                const allBantuan = new Set<string>();
                const allMembers = [group.kepala, ...group.anggota].filter(Boolean) as Penduduk[];
                const hasSementara = allMembers.some(p => p._isSementara);
                allMembers.forEach(p => {
                  try {
                    JSON.parse(p.bantuan || '[]').forEach((b: string) => {
                      if (b !== 'TIDAK' && b !== '') allBantuan.add(b);
                    });
                  } catch { /* skip invalid JSON */ }
                });

                return (
                  <Card key={group.noKK} className="overflow-hidden">
                    <CardContent className="p-0">
                      {/* KK Header */}
                      <button
                        onClick={() => toggleExpand(group.noKK)}
                        className="w-full flex items-center gap-2 p-3 hover:bg-emerald-50 transition-colors text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-sm truncate">{group.kepala?.namaLengkap || '-'}</p>
                            <Badge className="text-[9px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">KK</Badge>
                            {hasSementara && (
                              <Badge className="text-[9px] px-1.5 py-0 bg-amber-500 text-white hover:bg-amber-500">SEMENTARA</Badge>
                            )}
                            {allBantuan.size > 0 && (
                              <div className="flex flex-wrap gap-0.5">
                                {Array.from(allBantuan).map(b => (
                                  <Badge key={b} className="text-[8px] px-1 py-0 bg-orange-100 text-orange-700 hover:bg-orange-100">{b}</Badge>
                                ))}
                              </div>
                            )}
                            {group.kepala?.desil && (
                              <Badge className="text-[8px] px-1 py-0 bg-purple-100 text-purple-700 hover:bg-purple-100">{group.kepala.desil}</Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            KK: {group.noKK} · NIK: {group.kepala?.nik || '-'}
                          </p>
                        </div>
                        <div className="flex gap-1 items-center shrink-0">
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">L:{totalL}</Badge>
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">P:{totalP}</Badge>
                        </div>
                      </button>

                      {/* Expanded Members */}
                      {isExpanded && (
                        <div className="border-t border-gray-100 bg-gray-50/50">
                          {/* Table Header */}
                          <div className="hidden sm:grid grid-cols-[24px_1fr_60px_36px_52px_1fr_80px_52px] gap-2 px-3 py-1.5 bg-emerald-50 border-b border-emerald-100 text-[10px] font-semibold text-emerald-800">
                            <span>No</span>
                            <span>Nama / NIK</span>
                            <span className="text-center">Status</span>
                            <span className="text-center">JK</span>
                            <span className="text-center">Desil</span>
                            <span className="text-center">Bantuan</span>
                            <span className="text-center">BPJS</span>
                            <span></span>
                          </div>

                          {/* KK Head Row */}
                          {group.kepala && (
                            <PendudukRow
                              penduduk={group.kepala}
                              index={1}
                              isKK
                              isAdmin={isAdmin}
                              onUpdate={openUpdateDialog}
                              onCekBansos={handleCekBansos}
                              renderBantuanBadges={renderBantuanBadges}
                              renderBPJSBadge={renderBPJSBadge}
                              renderDesilBadge={renderDesilBadge}
                              processingNik={minsosProcessing}
                            />
                          )}
                          {/* Anggota Rows */}
                          {group.anggota.map((a, idx) => (
                            <PendudukRow
                              key={a.id}
                              penduduk={a}
                              index={idx + 2}
                              isKK={false}
                              isAdmin={isAdmin}
                              onUpdate={openUpdateDialog}
                              onCekBansos={handleCekBansos}
                              renderBantuanBadges={renderBantuanBadges}
                              renderBPJSBadge={renderBPJSBadge}
                              renderDesilBadge={renderDesilBadge}
                              processingNik={minsosProcessing}
                            />
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
              {kkGroups.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <p>Tidak ada data penduduk</p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ==================== SEMBAKO VIEW ==================== */}
      {activeView === 'sembako' && (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-2 flex-wrap">
              <Package className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-emerald-800">Penerima Sembako Desa</h2>
              <Badge variant="secondary" className="text-xs">{sembakoData.length} penerima</Badge>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              {sembakoTab === 'data' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-7"
                  onClick={handleExportSembako}
                  disabled={sembakoData.length === 0}
                >
                  <Download className="h-3 w-3 mr-1" /> Export Excel
                </Button>
              )}
            </div>
          </div>

          {/* Sub-tabs: Data Penerima | Simpan | Hapus Semua Data */}
          {isAdmin && (
            <div className="flex gap-2">
              <button
                onClick={() => setSembakoTab('data')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  sembakoTab === 'data'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Package className="h-3.5 w-3.5" />
                Data Penerima
              </button>
              <button
                onClick={() => setSembakoTab('simpan')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  sembakoTab === 'simpan'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Save className="h-3.5 w-3.5" />
                Simpan
              </button>
              <button
                onClick={() => setSembakoTab('hapus')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  sembakoTab === 'hapus'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Semua Data
              </button>
            </div>
          )}

          {/* ==================== TAB: DATA PENERIMA ==================== */}
          {sembakoTab === 'data' && (
            <>
              {/* Search Penduduk for Adding */}
              {isAdmin && (
                <div className="space-y-2">
                  {/* Pilih No KK dari dropdown */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                      <label className="text-[11px] font-medium text-muted-foreground mb-1 block">Pilih No. KK</label>
                      <Select key={kkDropdownKey} value={selectedNoKK} onValueChange={handleSelectKK}>
                        <SelectTrigger className="text-xs">
                          <SelectValue placeholder="-- Pilih No. KK --" />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {kkList.map(kk => (
                            <SelectItem key={kk.noKK} value={kk.noKK} className="text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{kk.namaLengkap}</span>
                                <span className="text-muted-foreground">- {kk.noKK}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex-1">
                      <label className="text-[11px] font-medium text-muted-foreground mb-1 block">Atau cari penduduk (nama/NIK/KK)</label>
                      <div className="relative">
                        <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Ketik nama penduduk..."
                          value={sembakoSearch}
                          onChange={e => handleSembakoSearch(e.target.value.toUpperCase())}
                          onFocus={e => { e.target.select(); if (sembakoSearchResults.length > 0) setShowSearchDropdown(true); }}
                          className="pl-9 pr-8 text-xs"
                        />
                        {sembakoSearching && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-emerald-600" />
                          </div>
                        )}
                        {sembakoSearch && !sembakoSearching && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setSembakoSearch(''); setSembakoSearchResults([]); setShowSearchDropdown(false); }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-gray-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}

                        {/* Search Dropdown - inside relative wrapper */}
                        {showSearchDropdown && sembakoSearchResults.length > 0 && (
                          <div className="absolute z-50 mt-1 left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg max-h-72 overflow-y-auto" onClick={e => e.stopPropagation()}>
                            <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-100 text-[10px] text-muted-foreground font-medium">
                              Ditemukan {sembakoSearchResults.length} penduduk (Tetap + Sementara)
                            </div>
                            {sembakoSearchResults.map(p => {
                              const alreadyAdded = sembakoData.some(s => s.nik === p.nik);
                              return (
                                <div
                                  key={p.nik}
                                  className={`flex items-center gap-2 px-3 py-2 border-b border-gray-50 last:border-b-0 transition-colors ${
                                    alreadyAdded ? 'bg-gray-50 opacity-60' : 'hover:bg-emerald-50 cursor-pointer'
                                  }`}
                                >
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-medium truncate">{p.namaLengkap}</span>
                                      <Badge className="text-[8px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                        {p.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P'}
                                      </Badge>
                                      <Badge className="text-[8px] px-1 py-0 bg-gray-100 text-gray-600 hover:bg-gray-100">
                                        {p.statusKeluarga}
                                      </Badge>
                                      {p._isSementara && (
                                        <Badge className="text-[8px] px-1 py-0 bg-amber-500 text-white hover:bg-amber-500">SEM</Badge>
                                      )}
                                    </div>
                                    <p className="text-[10px] text-muted-foreground">
                                      NIK: {p.nik} · KK: {p.noKK}
                                    </p>
                                  </div>
                                  {alreadyAdded ? (
                                    <Badge className="text-[9px] px-1.5 py-0 bg-gray-200 text-gray-500 shrink-0">Sudah Ada</Badge>
                                  ) : (
                                    <Button
                                      size="sm"
                                      className="h-6 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-700 shrink-0"
                                      onClick={(e) => { e.stopPropagation(); handleAddSembako(p); }}
                                      disabled={sembakoAdding === p.nik}
                                    >
                                      {sembakoAdding === p.nik ? (
                                        <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white" />
                                      ) : (
                                        <>
                                          <Plus className="h-3 w-3 mr-0.5" />
                                          Tambah
                                        </>
                                      )}
                                    </Button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Info KK terpilih */}
                  {selectedNoKK && anggotaList.length > 0 && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
                      <p className="text-[11px] font-semibold text-emerald-800 mb-1.5">
                        Anggota KK: {anggotaList.find(a => a.statusKeluarga === 'KEPALA KELUARGA')?.namaLengkap} ({selectedNoKK})
                      </p>
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {anggotaList.map(p => {
                          const alreadyAdded = sembakoData.some(s => s.nik === p.nik);
                          return (
                            <div
                              key={p.nik}
                              className="flex items-center gap-2 px-2 py-1.5 bg-white rounded-md border border-emerald-100"
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-medium truncate">{p.namaLengkap}</span>
                                  <Badge className="text-[8px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                    {p.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P'}
                                  </Badge>
                                  <Badge className="text-[8px] px-1 py-0 bg-gray-100 text-gray-600 hover:bg-gray-100">
                                    {p.statusKeluarga}
                                  </Badge>
                                </div>
                                <p className="text-[10px] text-muted-foreground">NIK: {p.nik}</p>
                              </div>
                              {alreadyAdded ? (
                                <Badge className="text-[9px] px-1.5 py-0 bg-gray-100 text-gray-400 shrink-0">Sudah Ada</Badge>
                              ) : (
                                <Button
                                  size="sm"
                                  className="h-6 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-700 shrink-0"
                                  onClick={() => handleAddSembako(p)}
                                  disabled={sembakoAdding === p.nik}
                                >
                                  {sembakoAdding === p.nik ? (
                                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white" />
                                  ) : (
                                    <>
                                      <Plus className="h-3 w-3 mr-0.5" />
                                      Tambah
                                    </>
                                  )}
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Search info when no results */}
                  {showSearchDropdown && sembakoSearchResults.length === 0 && sembakoSearch.length >= 2 && !sembakoSearching && (
                    <div className="text-[11px] text-muted-foreground px-1">
                      Tidak ditemukan penduduk dengan nama/NIK/KK &quot;{sembakoSearch}&quot;
                    </div>
                  )}
                </div>
              )}

              {/* Sembako Recipient List */}
              <div className="max-h-[calc(100vh-320px)] overflow-y-auto">
                {sembakoLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-600" />
                  </div>
                ) : sembakoData.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground space-y-2">
                    <Package className="h-10 w-10 mx-auto text-gray-300" />
                    <p className="text-sm">Belum ada data penerima sembako desa</p>
                    {isAdmin && (
                      <p className="text-[11px]">Gunakan pencarian di atas untuk menambah penduduk</p>
                    )}
                  </div>
                ) : (
                  <Card>
                    <CardContent className="p-0">
                      {/* Desktop Table */}
                      <div className="hidden sm:block">
                        {/* Table Header */}
                        <div className="grid grid-cols-[32px_1fr_1fr_52px_72px_1fr_40px] gap-2 px-3 py-2 bg-emerald-50 border-b border-emerald-100 text-[10px] font-semibold text-emerald-800">
                          <span>No</span>
                          <span>No KK</span>
                          <span>Nama Lengkap</span>
                          <span className="text-center">JK</span>
                          <span>Status KK</span>
                          <span>Alamat</span>
                          <span></span>
                        </div>
                        {sembakoData.map((s, i) => (
                          <div
                            key={s.id}
                            className="grid grid-cols-[32px_1fr_1fr_52px_72px_1fr_40px] gap-2 items-center px-3 py-2 border-b border-gray-50 last:border-b-0 hover:bg-gray-50 transition-colors"
                          >
                            <span className="text-[11px] text-muted-foreground">{i + 1}</span>
                            <div>
                              <span className="text-[10px] text-muted-foreground font-mono">{s.noKK}</span>
                              <p className="text-[10px] text-muted-foreground font-mono">{s.nik}</p>
                            </div>
                            <span className="text-xs font-medium truncate">{s.namaLengkap}</span>
                            <span className="text-[10px] text-center">
                              <Badge className="text-[9px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                {s.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P'}
                              </Badge>
                            </span>
                            <span className="text-[10px] text-muted-foreground truncate">{s.statusKeluarga}</span>
                            <span className="text-[10px] text-muted-foreground truncate">{s.alamat}</span>
                            {isAdmin && (
                              <div className="shrink-0">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                                  onClick={() => handleDeleteSembako(s.id, s.namaLengkap, s.noKK)}
                                  title="Hapus"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Mobile Cards */}
                      <div className="sm:hidden divide-y divide-gray-50">
                        {sembakoData.map((s, i) => (
                          <div key={s.id} className="px-3 py-2.5 hover:bg-gray-50 transition-colors">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-muted-foreground">{i + 1}.</span>
                                  <span className="text-xs font-medium truncate">{s.namaLengkap}</span>
                                  <Badge className="text-[8px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                                    {s.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P'}
                                  </Badge>
                                </div>
                                <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{s.nik}</p>
                                <p className="text-[10px] text-muted-foreground">{s.statusKeluarga}</p>
                              </div>
                              {isAdmin && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 w-6 p-0 text-red-500 shrink-0"
                                  onClick={() => handleDeleteSembako(s.id, s.namaLengkap, s.noKK)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                            <div className="mt-1 pl-4">
                              <p className="text-[10px] text-muted-foreground">KK: {s.noKK}</p>
                              <p className="text-[10px] text-muted-foreground">{s.alamat} - RT {s.rt}/RW {s.rw}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </>
          )}

          {/* ==================== TAB: SIMPAN ==================== */}
          {sembakoTab === 'simpan' && (
            <>
              {/* Simpan Data Sembako */}
              <Card className="border-emerald-200">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-3">
                    <Save className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-sm font-semibold text-emerald-800">Simpan Data Penerima Sembako</h3>
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex-1">
                        <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Tanggal Penerimaan</Label>
                        <Input
                          type="date"
                          value={saveTanggal}
                          onChange={e => setSaveTanggal(e.target.value)}
                          className="text-xs"
                        />
                      </div>
                      <div className="flex-1">
                        <Label className="text-[11px] font-medium text-muted-foreground mb-1 block">Keterangan (opsional)</Label>
                        <Input
                          placeholder="Contoh: Sembako Ramadhan 2026"
                          value={sembakoSaveName}
                          onChange={e => setSembakoSaveName(e.target.value.toUpperCase())}
                          className="text-xs"
                        />
                      </div>
                    </div>
                    <Button
                      onClick={handleSimpanSembako}
                      disabled={sembakoSaving || sembakoData.length === 0}
                      className="bg-emerald-600 hover:bg-emerald-700 text-xs w-full sm:w-auto"
                    >
                      {sembakoSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-1" />
                      ) : (
                        <Save className="h-4 w-4 mr-1" />
                      )}
                      {sembakoSaving ? 'Menyimpan...' : `Simpan ${sembakoData.length} Data Penerima`}
                    </Button>
                  </div>
                  {sembakoSaveMsg && (
                    <div className={`mt-2 text-xs flex items-center gap-1 ${sembakoSaveMsg.includes('berhasil') || sembakoSaveMsg.includes('Data dari') ? 'text-emerald-600' : 'text-red-500'}`}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {sembakoSaveMsg}
                    </div>
                  )}
                  <p className="text-[10px] text-muted-foreground mt-2">
                    Simpan data penerima saat ini berdasarkan tanggal penerimaan. Daftar penerima akan berubah setiap periode, sehingga data perlu disimpan untuk setiap periode penerimaan.
                  </p>
                </CardContent>
              </Card>

              {/* Riwayat Data Tersimpan */}
              <Card className="border-emerald-200">
                <CardContent className="p-3">
                  <h3 className="text-sm font-semibold text-emerald-800 mb-2">Riwayat Data Tersimpan</h3>
                  {savedSembako.length === 0 ? (
                    <p className="text-xs text-gray-500">Belum ada data sembako yang tersimpan.</p>
                  ) : (
                    <div className="space-y-1">
                      {savedSembako.map(s => (
                        <div key={s.id} className="flex items-center justify-between bg-gray-50 rounded px-2 py-1.5 text-xs">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            <span className="font-medium">{s.nama}</span>
                            <Badge className="text-[9px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">{s.jumlahPenerima} penerima</Badge>
                            <span className="text-gray-400">
                              (disimpan: {new Date(s.updatedAt).toLocaleDateString('id-ID')})
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px]" onClick={() => handleLihatSnapshot(s)}>
                              <Eye className="h-3 w-3 mr-0.5" /> Muat
                            </Button>
                            <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px] text-red-500 hover:text-red-700" onClick={(e) => handleHapusSnapshot(s.id, e)}>
                              <Trash2 className="h-3 w-3 mr-0.5" /> Hapus
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {/* ==================== TAB: HAPUS SEMUA DATA ==================== */}
          {sembakoTab === 'hapus' && (
            <Card className="border-red-200">
              <CardContent className="p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Trash2 className="h-5 w-5 text-red-500" />
                  <h3 className="text-sm font-semibold text-red-700">Hapus Semua Data Penerima Sembako</h3>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-xs bg-red-100 text-red-700">{sembakoData.length}</Badge>
                    <p className="text-xs text-red-700 font-medium">data penerima saat ini</p>
                  </div>
                  <p className="text-[11px] text-red-600">
                    Tindakan ini akan menghapus semua data penerima sembako desa yang saat ini aktif.
                    Data yang sudah disimpan di riwayat tidak akan terhapus.
                  </p>
                  <p className="text-[11px] text-red-600 font-medium">
                    Data yang dihapus tidak dapat dikembalikan. Pastikan data sudah disimpan terlebih dahulu.
                  </p>
                </div>
                {sembakoData.length > 0 ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button className="bg-red-600 hover:bg-red-700 text-xs w-full sm:w-auto">
                        <Trash2 className="h-4 w-4 mr-1" />
                        Hapus Semua {sembakoData.length} Data Penerima
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Konfirmasi Hapus Semua Data</AlertDialogTitle>
                        <AlertDialogDescription>
                          Anda yakin ingin menghapus semua {sembakoData.length} data penerima sembako desa? Data yang dihapus tidak dapat dikembalikan. Pastikan Anda sudah menyimpan data yang diperlukan.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => { handleDeleteAllSembako(); }}
                          className="bg-red-600 hover:bg-red-700"
                        >
                          Ya, Hapus Semua
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <div className="text-center py-4 text-muted-foreground">
                    <p className="text-xs">Tidak ada data penerima untuk dihapus.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* ==================== UPDATE DIALOG ==================== */}
      <Dialog open={showUpdateDialog} onOpenChange={setShowUpdateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-emerald-600" />
              Update Bantuan & BPJS
            </DialogTitle>
          </DialogHeader>

          {updateTarget && (
            <div className="space-y-4">
              {/* Info penduduk */}
              <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                <p className="text-sm font-semibold">{updateTarget.namaLengkap}</p>
                <p className="text-[11px] text-muted-foreground">
                  NIK: {updateTarget.nik} · KK: {updateTarget.noKK}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {updateTarget.statusKeluarga} · {hitungUmur(updateTarget.tanggalLahir).label}
                </p>
              </div>

              {/* Desil */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">Desil</Label>
                <Select value={updateDesil || 'TIDAK_ADA'} onValueChange={setUpdateDesil}>
                  <SelectTrigger className="text-sm">
                    <SelectValue placeholder="Pilih Desil..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TIDAK_ADA">-- Tidak Ada --</SelectItem>
                    {DESIL_OPTIONS.map(d => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  Desil 1-5: keluarga paling tidak mampu. Desil 6-10: mampu.
                </p>
              </div>

              {/* Bantuan */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">Jenis Bantuan</Label>
                <div className="flex flex-wrap gap-2">
                  {BANTUAN_OPTIONS.map(b => (
                    <label key={b} className="flex items-center gap-1.5 cursor-pointer bg-gray-50 hover:bg-emerald-50 rounded-lg px-3 py-2 transition-colors border">
                      <Checkbox
                        checked={updateBantuan.includes(b)}
                        onCheckedChange={() => toggleBantuanItem(b)}
                      />
                      <span className="text-xs">{b}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* BPJS */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">BPJS</Label>
                <Select value={updateBPJS} onValueChange={setUpdateBPJS}>
                  <SelectTrigger className="text-sm">
                    <SelectValue placeholder="Pilih BPJS..." />
                  </SelectTrigger>
                  <SelectContent>
                    {BPJS_OPTIONS.map(b => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Info auto-propagate */}
              <div className="flex items-center gap-2 bg-emerald-50 rounded-lg p-3 border border-emerald-200">
                <CheckCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <p className="text-[11px] text-emerald-800">
                  Desil akan otomatis disimpan di <strong>keterangan</strong> dan diterapkan ke <strong>semua anggota KK</strong> ({kkGroups.find(g => g.noKK === updateTarget.noKK)?.anggota.length || 0} anggota)
                </p>
              </div>

              {/* Action buttons */}
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  className="flex-1 text-xs"
                  onClick={() => setShowUpdateDialog(false)}
                >
                  Batal
                </Button>
                <Button
                  className="flex-1 text-xs bg-emerald-600 hover:bg-emerald-700"
                  onClick={handleUpdate}
                  disabled={submitting}
                >
                  {submitting ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                  ) : (
                    <>
                      <CheckCheck className="h-3.5 w-3.5 mr-1" />
                      Simpan
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ==================== PENDUDUK ROW COMPONENT ====================
interface PendudukRowProps {
  penduduk: Penduduk;
  index: number;
  isKK: boolean;
  isAdmin: boolean;
  onUpdate: (p: Penduduk) => void;
  onCekBansos: (p: Penduduk) => void;
  renderBantuanBadges: (bantuanStr: string) => React.ReactNode;
  renderBPJSBadge: (bpjs: string | null) => React.ReactNode;
  renderDesilBadge: (desil: string | null) => React.ReactNode;
  processingNik?: string | null;
}

function PendudukRow({
  penduduk: p,
  index,
  isKK,
  isAdmin,
  onUpdate,
  onCekBansos,
  renderBantuanBadges,
  renderBPJSBadge,
  renderDesilBadge,
  processingNik,
}: PendudukRowProps) {
  let umur = { label: '-' };
  try { umur = hitungUmur(p.tanggalLahir); } catch { /* skip */ }

  return (
    <div className={`border-b border-gray-100 last:border-b-0 hover:bg-white transition-colors${p._isSementara ? ' bg-amber-50/40' : ''}`}>
      {/* Desktop: Grid Row */}
      <div className="hidden sm:grid grid-cols-[24px_1fr_60px_36px_52px_1fr_80px_52px] gap-2 items-center px-3 py-2">
        <span className="text-[11px] text-muted-foreground">{index}</span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium truncate">{p.namaLengkap}</span>
            {isKK && (
              <Badge className="text-[8px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">KK</Badge>
            )}
            {p._isSementara && (
              <Badge className="text-[8px] px-1.5 py-0 bg-amber-500 text-white hover:bg-amber-500">SEM</Badge>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground font-mono">{p.nik}</p>
        </div>
        <span className="text-[10px] text-muted-foreground text-center">{p.statusKeluarga}</span>
        <span className="text-[10px] text-center">{p.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P'}</span>
        <div className="text-center">{renderDesilBadge(p.desil)}</div>
        <div>{renderBantuanBadges(p.bantuan)}</div>
        <div className="text-center">{renderBPJSBadge(p.bpjs)}</div>
        {isAdmin && (
          <div className="flex gap-1 shrink-0">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-50 disabled:opacity-50"
              onClick={() => onCekBansos(p)}
              disabled={!!processingNik}
              title={processingNik ? 'Sedang memproses MINSOS...' : 'Cek Bansos Otomatis via MINSOS'}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${processingNik ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50"
              onClick={() => onUpdate(p)}
              title="Update Bantuan"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Mobile: Card Row */}
      <div className="sm:hidden px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs text-muted-foreground">{index}.</span>
            <span className="text-xs font-medium truncate">{p.namaLengkap}</span>
            {isKK && (
              <Badge className="text-[8px] px-1 py-0 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">KK</Badge>
            )}
            {p._isSementara && (
              <Badge className="text-[8px] px-1.5 py-0 bg-amber-500 text-white hover:bg-amber-500">SEM</Badge>
            )}
          </div>
          {isAdmin && (
            <div className="flex gap-1 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0 text-blue-600 disabled:opacity-50"
                onClick={() => onCekBansos(p)}
                disabled={!!processingNik}
                title={processingNik ? 'Sedang memproses MINSOS...' : 'Cek Bansos Otomatis via MINSOS'}
              >
                <RefreshCw className={`h-3 w-3 ${processingNik ? 'animate-spin' : ''}`} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0 text-emerald-600"
                onClick={() => onUpdate(p)}
              >
                <Pencil className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground font-mono pl-4">{p.nik}</p>
        <div className="flex items-center gap-2 pl-4 flex-wrap">
          <span className="text-[10px] text-muted-foreground">{p.statusKeluarga}</span>
          <span className="text-gray-300">|</span>
          <span className="text-[10px]">{p.jenisKelamin === 'LAKI-LAKI' ? 'L' : 'P'}</span>
          <span className="text-gray-300">|</span>
          <span className="text-[10px]">{umur.label}</span>
        </div>
        <div className="flex items-center gap-1.5 pl-4 flex-wrap">
          {renderDesilBadge(p.desil)}
          {renderBantuanBadges(p.bantuan)}
          {renderBPJSBadge(p.bpjs)}
        </div>
      </div>
    </div>
  );
}
