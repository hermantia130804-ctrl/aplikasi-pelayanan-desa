"use client";

import { useCallback, useEffect, useState } from "react";
import { pendudukRTAction } from "@/lib/server/actions/penduduk-rt";
import { MapPin } from "lucide-react";

export interface OpsiWilayah {
  noRt: string;
  noRw: string;
}

/**
 * Muat daftar opsi wilayah (RT/RW) untuk dropdown filter.
 * Hanya untuk ADMIN/PETUGAS (server menolak role lain).
 */
export function useOpsiWilayah(isStaff: boolean) {
  const [opsi, setOpsi] = useState<OpsiWilayah[]>([]);
  const muat = useCallback(async () => {
    if (!isStaff) return;
    try {
      const r = await pendudukRTAction("listRT", {});
      if (r.status === 200 && Array.isArray(r.data)) {
        setOpsi(r.data as OpsiWilayah[]);
      }
    } catch {
      // diamkan: dropdown tetap menampilkan "Semua RT/RW"
    }
  }, [isStaff]);
  useEffect(() => {
    muat();
  }, [muat]);
  return { opsi };
}

interface FilterWilayahProps {
  opsi: OpsiWilayah[];
  value: string; // "SEMUA" atau "noRt|noRw"
  onChange: (v: string) => void;
}

/**
 * Dropdown filter RT/RW (dirender untuk ADMIN/PETUGAS, KETUA_RW, KEPALA_DUSUN).
 * Nilai disimpan sebagai "noRt|noRw" agar pasangan RT-RW unik.
 * Untuk KEPALA_DUSUN, opsi hanya berisi RW (noRt dikosongkan) sehingga label
 * yang ditampilkan hanya "RW.X".
 */
export function FilterWilayah({ opsi, value, onChange }: FilterWilayahProps) {
  // Label dinamis berdasarkan peran: KETUA_RW -> "RT di RW Anda",
  // KEPALA_DUSUN -> "RW di Dusun Anda", lainnya -> "RT/RW".
  const opsiHanyaRW = opsi.length > 0 && opsi.every(o => !o.noRt);
  const labelSemua = opsiHanyaRW ? "Semua RW" : "Semua RT/RW";
  return (
    <div className="relative min-w-[150px] max-w-[200px]">
      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label="Filter RT/RW"
        className="h-9 w-full rounded-md border border-input bg-transparent pl-9 pr-3 py-1 text-sm shadow-sm outline-none focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600 appearance-none cursor-pointer"
        style={{ backgroundImage: "none" }}
      >
        <option value="SEMUA">{labelSemua}</option>
        {opsi.map(o => {
          const val = `${o.noRt ?? ""}|${o.noRw}`;
          // Jika noRt kosong (RW-only, kasus KEPALA_DUSUN), label hanya "RW.X".
          const label = o.noRt ? `RT.${o.noRt} · RW.${o.noRw}` : `RW.${o.noRw}`;
          return (
            <option key={`${o.noRt ?? ""}-${o.noRw}`} value={val}>
              {label}
            </option>
          );
        })}
      </select>
    </div>
  );
}

/** Pecah nilai filter menjadi parameter server (undefined jika SEMUA atau segmen kosong). */
export function pecahFilterWilayah(value: string): { filterRt?: string; filterRw?: string } {
  if (!value || value === "SEMUA") return {};
  const [rt, rw] = value.split("|");
  return { filterRt: rt || undefined, filterRw: rw || undefined };
}
