"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { adminListAgentsAction, adminToggleAgentAction } from "@/lib/server/actions/livechat-handoff";

type Petugas = { userId: string; name: string | null; email: string };
type Agent = { agentId: string; userId: string; enabled: boolean; category: string };

const CATS = ["umum", "surat", "bansos", "desil"];

export default function LivechatAgentsPage() {
  const [petugas, setPetugas] = useState<Petugas[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const res = await adminListAgentsAction();
    if (res.ok) { setPetugas(res.petugasUsers); setAgents(res.agents); }
    else setErr(res.error);
  }
  useEffect(() => { load(); }, []);

  function agentOf(userId: string) { return agents.find((a) => a.userId === userId); }

  async function toggle(userId: string, enabled: boolean, category: string) {
    setBusy(userId);
    const res = await adminToggleAgentAction(userId, enabled, category);
    setBusy(null);
    if (!res.ok) setErr(res.error); else load();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-semibold">Petugas Livechat</h1>
        <p className="text-sm text-muted-foreground">Aktifkan petugas yang boleh menangani livechat warga + tentukan kategori tugasnya.</p>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="divide-y rounded-lg border">
        {petugas.length === 0 && <p className="p-4 text-sm text-muted-foreground">Belum ada akun petugas di sistem.</p>}
        {petugas.map((p) => {
          const ag = agentOf(p.userId);
          const enabled = ag?.enabled ?? false;
          const category = ag?.category ?? "umum";
          return (
            <div key={p.userId} className="flex flex-wrap items-center gap-3 p-3">
              <div className="flex-1 min-w-[10rem]">
                <p className="text-sm font-medium">{p.name || p.email}</p>
                <p className="text-xs text-muted-foreground">{p.email}</p>
              </div>
              <select value={category} onChange={(e) => toggle(p.userId, enabled, e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm">
                {CATS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <Button size="sm" variant={enabled ? "default" : "outline"} disabled={busy === p.userId} onClick={() => toggle(p.userId, !enabled, category)}>
                {enabled ? "Aktif" : "Nonaktif"}
              </Button>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Petugas yang <b>Aktif</b> dapat membuka menu <b>Console Livechat</b> untuk menangani sesi warga. Alur: warga klik widget "Bicara dengan Petugas" di beranda, sesi masuk antrian, lalu petugas ambil + balas real-time (polling).</p>
    </div>
  );
}
