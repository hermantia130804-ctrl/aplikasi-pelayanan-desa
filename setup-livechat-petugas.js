#!/usr/bin/env node
/**
 * setup-livechat-petugas.js — fitur "Livechat -> Petugas" (human handoff in-app).
 * Approach A (pilihan user): warga chat langsung dengan petugas di livechat;
 * admin menentukan petugas yang aktif + kategori tugasnya.
 *
 * Yang dibuat:
 *  1. Prisma: 3 model (LivechatAgent, LivechatHandoffSession, LivechatHandoffMessage) — append ke schema.prisma.
 *  2. src/lib/server/actions/livechat-handoff.ts   (server actions: warga + petugas + admin)
 *  3. src/components/livechat-petugas-widget.tsx    (floating widget warga, bottom-left)
 *  4. src/app/(dashboard)/livechat-console/page.tsx (console petugas: antrian + chat)
 *  5. src/app/(dashboard)/livechat-agents/page.tsx  (admin: kelola petugas aktif + kategori)
 *  6. Best-effort patch public layout (render widget warga).
 *
 * Arsitektur real-time: POLLING (warga widget poll 2.5s, console 2-4s) — sederhana,
 * jalan di Vercel tanpa WebSocket/SSE tambahan.
 *
 * Idempoten. TIDAK auto-commit/push — jalankan dulu:
 *   npx prisma generate && npx prisma db push
 *   npm run build          <- pastikan kompil
 *   git add -A && git commit -m "feat: livechat -> petugas (human handoff in-app)" && git push
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const log = (m) => console.log(m);
const ok = (m) => console.log("  v " + m);
const skip = (m) => console.log("  [sudah] " + m);
const warn = (m) => console.log("  ! " + m);

function readRel(rel) {
  const full = path.join(ROOT, rel);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
}
function writeRel(rel, content) {
  const full = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}
function patchFile(rel, label, find, replace, alreadyMarker) {
  let raw = readRel(rel);
  if (!raw) { warn("file tidak ada: " + rel + " — skip " + label); return false; }
  const hadCRLF = raw.includes("\r\n");
  const content = hadCRLF ? raw.replace(/\r\n/g, "\n") : raw;
  if (alreadyMarker && content.includes(alreadyMarker)) { skip(label); return true; }
  if (!content.includes(find)) { warn("anchor tidak ketemu untuk: " + label + " — tambah manual (lihat instruksi akhir)"); return false; }
  let next = content.replace(find, replace);
  if (hadCRLF) next = next.replace(/\n/g, "\r\n");
  fs.writeFileSync(path.join(ROOT, rel), next);
  ok(label);
  return true;
}

// ================= 1. SKEMA PRISMA =================
const SCHEMA_REL = "prisma/schema.prisma";
const SCHEMA_APPEND = `
// ===== Livechat -> Petugas (human handoff) — ditambahkan oleh setup-livechat-petugas.js =====
model LivechatAgent {
  agentId         String   @id @default(cuid()) @map("agent_id")
  userId          String   @unique @map("user_id")
  enabled         Boolean  @default(true)
  category        String   @default("umum") @map("category")
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")
  handoffSessions LivechatHandoffSession[]

  @@map("livechat_agent")
}

model LivechatHandoffSession {
  sessionId       String   @id @default(cuid()) @map("session_id")
  guestToken      String   @unique @map("guest_token")
  wargaName       String?  @map("warga_name")
  wargaNik        String?  @map("warga_nik")
  category        String   @default("umum") @map("category")
  status          String   @default("WAITING") @map("status")
  assignedAgentId String?  @map("assigned_agent_id")
  assignedAgent   LivechatAgent? @relation(fields: [assignedAgentId], references: [agentId], onDelete: SetNull)
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")
  messages        LivechatHandoffMessage[]

  @@map("livechat_handoff_session")
}

model LivechatHandoffMessage {
  messageId  String   @id @default(cuid()) @map("message_id")
  sessionId  String   @map("session_id")
  session    LivechatHandoffSession @relation(fields: [sessionId], references: [sessionId], onDelete: Cascade)
  role       String   @map("role")
  content    String   @map("content")
  createdAt  DateTime @default(now()) @map("created_at")

  @@index([sessionId, createdAt])
  @@map("livechat_handoff_message")
}
`;

// ================= 2. SERVER ACTIONS =================
const ACTIONS_REL = "src/lib/server/actions/livechat-handoff.ts";
const ACTIONS_CONTENT = `"use server";

import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "../services/session";

// ============ Warga side (anonim, guestToken) ============

export async function startHandoffAction(input: {
  guestToken: string;
  name?: string;
  nik?: string;
  category?: string;
}) {
  const guestToken = (input.guestToken || "").trim();
  if (!guestToken) return { ok: false as const, error: "Sesi tidak valid." };
  let sess = await prisma.livechatHandoffSession.findFirst({
    where: { guestToken, status: { in: ["WAITING", "ACTIVE"] } },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!sess) {
    sess = await prisma.livechatHandoffSession.create({
      data: {
        guestToken,
        wargaName: (input.name || "").slice(0, 100) || null,
        wargaNik: input.nik && /^\\d{16}$/.test(input.nik) ? input.nik : null,
        category: input.category || "umum",
        status: "WAITING",
        messages: {
          create: { role: "system", content: "Permintaan diteruskan ke petugas. Mohon tunggu, petugas akan segera merespons." },
        },
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
  }
  return { ok: true as const, session: serializeSession(sess) };
}

export async function sendHandoffMessageAction(sessionId: string, content: string) {
  const text = (content || "").trim().slice(0, 2000);
  if (!text) return { ok: false as const, error: "Pesan kosong." };
  const sess = await prisma.livechatHandoffSession.findUnique({ where: { sessionId } });
  if (!sess || sess.status === "CLOSED") return { ok: false as const, error: "Sesi telah berakhir." };
  const msg = await prisma.livechatHandoffMessage.create({
    data: { sessionId, role: "user", content: text },
  });
  return { ok: true as const, message: serializeMsg(msg) };
}

export async function pollHandoffAction(sessionId: string, lastSeenId: string | null) {
  const sess = await prisma.livechatHandoffSession.findUnique({
    where: { sessionId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!sess) return { ok: false as const, error: "Sesi tidak ditemukan." };
  const idx = lastSeenId ? sess.messages.findIndex((m) => m.messageId === lastSeenId) : -1;
  const newMsgs = idx >= 0 ? sess.messages.slice(idx + 1) : sess.messages;
  const lastId = sess.messages.length ? sess.messages[sess.messages.length - 1].messageId : null;
  return { ok: true as const, status: sess.status, messages: newMsgs.map(serializeMsg), lastSeenId: lastId };
}

export async function closeHandoffByWargaAction(sessionId: string) {
  const sess = await prisma.livechatHandoffSession.findUnique({ where: { sessionId } });
  if (!sess) return { ok: false as const, error: "Sesi tidak ditemukan." };
  await prisma.livechatHandoffSession.update({
    where: { sessionId },
    data: { status: "CLOSED", messages: { create: { role: "system", content: "Warga menutup percakapan." } } },
  });
  return { ok: true as const };
}

// ============ Petugas side ============

async function requireStaff() {
  const session = await findCurrentSessionService();
  if (!session?.user) throw new Error("Anda belum login.");
  if (session.user.role !== "ADMIN" && session.user.role !== "PETUGAS") {
    throw new Error("Hanya petugas/admin.");
  }
  return session;
}

export async function agentListSessionsAction() {
  let session;
  try { session = await requireStaff(); } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  const me = session.user.role === "ADMIN"
    ? null
    : await prisma.livechatAgent.findUnique({ where: { userId: session.user.userId } });
  const where = session.user.role === "ADMIN"
    ? { status: { in: ["WAITING", "ACTIVE"] } }
    : { OR: [{ status: "WAITING" }, { status: "ACTIVE", assignedAgentId: me?.agentId ?? "__none__" }] };
  const rows = await prisma.livechatHandoffSession.findMany({
    where, orderBy: { updatedAt: "desc" }, take: 50,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  return {
    ok: true as const,
    sessions: rows.map((s) => ({
      sessionId: s.sessionId,
      wargaName: s.wargaName,
      wargaNik: s.wargaNik,
      category: s.category,
      status: s.status,
      updatedAt: s.updatedAt.toISOString(),
      lastMessage: s.messages[0]?.content?.slice(0, 80) || "",
    })),
  };
}

export async function agentClaimAction(sessionId: string) {
  let session;
  try { session = await requireStaff(); } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  const me = await prisma.livechatAgent.findUnique({ where: { userId: session.user.userId } });
  if (session.user.role !== "ADMIN" && (!me || !me.enabled)) {
    return { ok: false as const, error: "Anda tidak terdaftar sebagai petugas livechat aktif." };
  }
  const sess = await prisma.livechatHandoffSession.findUnique({ where: { sessionId } });
  if (!sess) return { ok: false as const, error: "Sesi tidak ditemukan." };
  if (sess.status === "CLOSED") return { ok: false as const, error: "Sesi sudah ditutup." };
  if (sess.status === "ACTIVE" && sess.assignedAgentId && sess.assignedAgentId !== (me?.agentId ?? "")) {
    return { ok: false as const, error: "Sesi sedang ditangani petugas lain." };
  }
  const updateData: { status: string; assignedAgentId: string | null; messages?: { create: { role: string; content: string } } } = {
    status: "ACTIVE",
    assignedAgentId: me?.agentId ?? null,
  };
  if (session.user.role !== "ADMIN") {
    updateData.messages = { create: { role: "system", content: (session.user.name || "Petugas") + " mengambil alih percakapan." } };
  }
  await prisma.livechatHandoffSession.update({ where: { sessionId }, data: updateData });
  return { ok: true as const };
}

export async function agentSendAction(sessionId: string, content: string) {
  let session;
  try { session = await requireStaff(); } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  const text = (content || "").trim().slice(0, 2000);
  if (!text) return { ok: false as const, error: "Pesan kosong." };
  const me = await prisma.livechatAgent.findUnique({ where: { userId: session.user.userId } });
  const sess = await prisma.livechatHandoffSession.findUnique({ where: { sessionId } });
  if (!sess || sess.status === "CLOSED") return { ok: false as const, error: "Sesi berakhir." };
  if (session.user.role !== "ADMIN") {
    if (!me || !me.enabled) return { ok: false as const, error: "Bukan petugas livechat aktif." };
    if (sess.assignedAgentId && sess.assignedAgentId !== me.agentId) return { ok: false as const, error: "Bukan penangan sesi ini." };
  }
  const msg = await prisma.livechatHandoffMessage.create({ data: { sessionId, role: "agent", content: text } });
  return { ok: true as const, message: serializeMsg(msg) };
}

export async function agentCloseAction(sessionId: string) {
  let session;
  try { session = await requireStaff(); } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  const sess = await prisma.livechatHandoffSession.findUnique({ where: { sessionId } });
  if (!sess) return { ok: false as const, error: "Sesi tidak ditemukan." };
  await prisma.livechatHandoffSession.update({
    where: { sessionId },
    data: { status: "CLOSED", messages: { create: { role: "system", content: "Percakapan ditutup oleh petugas." } } },
  });
  return { ok: true as const };
}

// ============ Admin side ============

export async function adminListAgentsAction() {
  let session;
  try {
    session = await requireStaff();
    if (session.user.role !== "ADMIN") return { ok: false as const, error: "Hanya admin." };
  } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  const agents = await prisma.livechatAgent.findMany({ orderBy: { createdAt: "desc" } });
  const petugasUsers = await prisma.user.findMany({
    where: { role: "PETUGAS" },
    select: { userId: true, name: true, email: true },
  });
  return { ok: true as const, agents, petugasUsers };
}

export async function adminToggleAgentAction(userId: string, enabled: boolean, category: string) {
  let session;
  try {
    session = await requireStaff();
    if (session.user.role !== "ADMIN") return { ok: false as const, error: "Hanya admin." };
  } catch (e) { return { ok: false as const, error: (e as Error).message }; }
  const cat = ["umum", "surat", "bansos", "desil"].includes(category) ? category : "umum";
  await prisma.livechatAgent.upsert({
    where: { userId },
    update: { enabled, category: cat },
    create: { userId, enabled, category: cat },
  });
  return { ok: true as const };
}

// ============ serializers ============

function serializeMsg(m: { messageId: string; role: string; content: string; createdAt: Date }) {
  return { messageId: m.messageId, role: m.role as "user" | "agent" | "system", content: m.content, createdAt: m.createdAt.toISOString() };
}
function serializeSession(s: { sessionId: string; status: string; category: string; messages: { messageId: string; role: string; content: string; createdAt: Date }[] }) {
  return {
    sessionId: s.sessionId,
    status: s.status,
    category: s.category,
    messages: (s.messages || []).map(serializeMsg),
  };
}
`;

// ================= 3. WARGA WIDGET =================
const WIDGET_REL = "src/components/livechat-petugas-widget.tsx";
const WIDGET_CONTENT = `"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Send, Headset } from "lucide-react";
import {
  startHandoffAction,
  sendHandoffMessageAction,
  pollHandoffAction,
  closeHandoffByWargaAction,
} from "@/lib/server/actions/livechat-handoff";

type Msg = { messageId: string; role: "user" | "agent" | "system"; content: string; createdAt: string };

function getGuestToken() {
  if (typeof window === "undefined") return "";
  let t = localStorage.getItem("lc_petugas_guest");
  if (!t) {
    t = "g_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("lc_petugas_guest", t);
  }
  return t;
}

export function LivechatPetugasWidget() {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("WAITING");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [name, setName] = useState("");
  const [nik, setNik] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const lastSeen = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function start() {
    setBusy(true); setErr(null);
    const res = await startHandoffAction({ guestToken: getGuestToken(), name, nik });
    setBusy(false);
    if (!res.ok) { setErr(res.error); return; }
    setSessionId(res.session.sessionId);
    setStatus(res.session.status);
    setMsgs(res.session.messages);
    lastSeen.current = res.session.messages.length ? res.session.messages[res.session.messages.length - 1].messageId : null;
  }

  useEffect(() => {
    if (!open || !sessionId) return;
    let active = true;
    const tick = async () => {
      if (!active) return;
      const res = await pollHandoffAction(sessionId, lastSeen.current);
      if (active && res.ok) {
        setStatus(res.status);
        if (res.messages.length) {
          setMsgs((prev) => [...prev, ...res.messages]);
          lastSeen.current = res.lastSeenId;
        }
      }
    };
    tick();
    const id = setInterval(tick, 2500);
    return () => { active = false; clearInterval(id); };
  }, [open, sessionId]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || !sessionId) return;
    setInput("");
    const res = await sendHandoffMessageAction(sessionId, text);
    if (!res.ok) { setErr(res.error); return; }
    setMsgs((prev) => [...prev, res.message]);
    lastSeen.current = res.message.messageId;
  }

  async function closeChat() {
    if (sessionId) await closeHandoffByWargaAction(sessionId).catch(() => {});
    setOpen(false);
    setSessionId(null); setMsgs([]); setStatus("WAITING"); lastSeen.current = null;
  }

  const statusLabel = status === "WAITING" ? "Menunggu petugas..." : status === "ACTIVE" ? "Petugas online" : "Percakapan berakhir";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Hubungi Petugas"
        className="fixed bottom-5 left-5 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-black/5 transition hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {open ? <X className="h-5 w-5" /> : <Headset className="h-6 w-6" />}
      </button>

      {open && (
        <div className="fixed bottom-20 left-5 z-50 flex h-[30rem] max-h-[70vh] w-[calc(100vw-2.5rem)] max-w-sm flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl">
          <div className="flex items-center gap-2 border-b bg-primary/5 p-3">
            <Headset className="h-5 w-5 text-primary" />
            <div className="flex-1">
              <p className="text-sm font-semibold leading-tight">Bicara dengan Petugas</p>
              <p className="text-xs text-muted-foreground leading-tight">{statusLabel}</p>
            </div>
            <button onClick={closeChat} aria-label="Tutup" className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>

          {!sessionId ? (
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <p className="text-sm text-muted-foreground">Hubungi petugas desa langsung. Isi data singkat lalu mulai chat.</p>
              <div>
                <label className="mb-1 block text-sm font-medium">Nama</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Anda" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">NIK (opsional)</label>
                <Input value={nik} inputMode="numeric" maxLength={16} onChange={(e) => setNik(e.target.value.replace(/\\D/g, ""))} placeholder="16 digit NIK" />
              </div>
              {err && <p className="text-sm text-destructive">{err}</p>}
              <Button onClick={start} disabled={busy || !name.trim()} className="w-full">
                {busy ? "Memulai..." : "Mulai Chat"}
              </Button>
            </div>
          ) : (
            <>
              <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto p-3">
                {msgs.map((m) => (
                  <div key={m.messageId} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                    <div className={m.role === "system" ? "w-full text-center text-xs text-muted-foreground" : "max-w-[80%] rounded-lg px-3 py-2 text-sm " + (m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                      {m.content}
                    </div>
                  </div>
                ))}
              </div>
              {status !== "CLOSED" ? (
                <form onSubmit={send} className="flex items-center gap-2 border-t p-2">
                  <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ketik pesan..." />
                  <Button type="submit" size="icon" disabled={!input.trim()}>
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              ) : (
                <p className="border-t p-3 text-center text-sm text-muted-foreground">Sesi berakhir. Tutup lalu buka lagi untuk chat baru.</p>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
`;

// ================= 4. PETUGAS CONSOLE =================
const CONSOLE_REL = "src/app/(dashboard)/livechat-console/page.tsx";
const CONSOLE_CONTENT = `"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Headset, RefreshCw } from "lucide-react";
import {
  agentListSessionsAction,
  agentClaimAction,
  agentSendAction,
  agentCloseAction,
  pollHandoffAction,
} from "@/lib/server/actions/livechat-handoff";

type Sess = { sessionId: string; wargaName: string | null; wargaNik: string | null; category: string; status: string; updatedAt: string; lastMessage: string };
type Msg = { messageId: string; role: "user" | "agent" | "system"; content: string; createdAt: string };

export default function LivechatConsolePage() {
  const [list, setList] = useState<Sess[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [status, setStatus] = useState("");
  const [input, setInput] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const lastSeen = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function refreshList() {
    const res = await agentListSessionsAction();
    if (res.ok) setList(res.sessions); else setErr(res.error);
  }

  useEffect(() => { refreshList(); const id = setInterval(refreshList, 4000); return () => clearInterval(id); }, []);

  async function openSession(id: string) {
    setSel(id); setMsgs([]); setStatus("WAITING"); lastSeen.current = null; setErr(null);
    const claim = await agentClaimAction(id);
    if (!claim.ok) setErr(claim.error);
  }

  useEffect(() => {
    if (!sel) return;
    let active = true;
    const tick = async () => {
      if (!active) return;
      const res = await pollHandoffAction(sel, lastSeen.current);
      if (active && res.ok) {
        setStatus(res.status);
        if (res.messages.length) {
          setMsgs((p) => [...p, ...res.messages]);
          lastSeen.current = res.lastSeenId;
        }
      }
    };
    tick();
    const id = setInterval(tick, 2000);
    return () => { active = false; clearInterval(id); };
  }, [sel]);

  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [msgs]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!sel || !input.trim()) return;
    const text = input.trim(); setInput("");
    const res = await agentSendAction(sel, text);
    if (!res.ok) { setErr(res.error); return; }
    setMsgs((p) => [...p, res.message]);
    lastSeen.current = res.message.messageId;
  }

  async function closeSel() {
    if (!sel) return;
    await agentCloseAction(sel);
    setSel(null); setMsgs([]);
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-6rem)] max-w-5xl gap-4 p-4">
      <div className="w-72 flex-shrink-0 overflow-y-auto rounded-lg border">
        <div className="flex items-center justify-between border-b p-3">
          <span className="text-sm font-semibold">Antrian Sesi</span>
          <button onClick={refreshList} className="text-muted-foreground hover:text-foreground"><RefreshCw className="h-4 w-4" /></button>
        </div>
        {list.length === 0 && <p className="p-3 text-sm text-muted-foreground">Belum ada sesi masuk.</p>}
        {list.map((s) => (
          <button key={s.sessionId} onClick={() => openSession(s.sessionId)} className={"block w-full border-b p-3 text-left hover:bg-muted/50 " + (sel === s.sessionId ? "bg-muted" : "")}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium truncate">{s.wargaName || "Warga"}</span>
              <span className={"text-xs " + (s.status === "WAITING" ? "text-amber-600" : s.status === "ACTIVE" ? "text-green-600" : "text-muted-foreground")}>{s.status}</span>
            </div>
            <p className="text-xs text-muted-foreground truncate">{s.lastMessage || s.category}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border">
        {!sel ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            <Headset className="mr-2 h-5 w-5" /> Pilih sesi di kiri untuk mulai menangani warga.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b p-3">
              <span className="text-sm font-semibold">Sesi: {list.find((s) => s.sessionId === sel)?.wargaName || "Warga"}</span>
              <Button variant="outline" size="sm" onClick={closeSel}>Tutup Sesi</Button>
            </div>
            <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto p-3">
              {msgs.map((m) => (
                <div key={m.messageId} className={m.role === "user" ? "flex justify-start" : m.role === "agent" ? "flex justify-end" : "flex justify-center"}>
                  <div className={m.role === "system" ? "text-xs text-muted-foreground" : "max-w-[80%] rounded-lg px-3 py-2 text-sm " + (m.role === "user" ? "bg-muted" : "bg-primary text-primary-foreground")}>{m.content}</div>
                </div>
              ))}
            </div>
            {status !== "CLOSED" ? (
              <form onSubmit={send} className="flex items-center gap-2 border-t p-2">
                <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Balas warga..." />
                <Button type="submit" size="icon" disabled={!input.trim()}><Send className="h-4 w-4" /></Button>
              </form>
            ) : <p className="border-t p-3 text-center text-sm text-muted-foreground">Sesi ini telah berakhir.</p>}
          </>
        )}
        {err && <p className="p-2 text-xs text-destructive">{err}</p>}
      </div>
    </div>
  );
}
`;

// ================= 5. ADMIN AGENTS PAGE =================
const AGENTS_REL = "src/app/(dashboard)/livechat-agents/page.tsx";
const AGENTS_CONTENT = `"use client";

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
`;

// ================= RUN =================
log("=== setup-livechat-petugas.js — Livechat -> Petugas (human handoff in-app) ===\n");

// 1. Skema
const schemaRaw = readRel(SCHEMA_REL);
if (!schemaRaw) {
  warn("prisma/schema.prisma tidak ketemu — letakkan installer di root project.");
  process.exit(1);
}
if (schemaRaw.includes("model LivechatAgent")) {
  skip("1. schema.prisma — model LivechatAgent sudah ada");
} else {
  let next = schemaRaw;
  if (!schemaRaw.endsWith("\n")) next += "\n";
  next += SCHEMA_APPEND;
  const hadCRLF = schemaRaw.includes("\r\n");
  if (hadCRLF) next = next.replace(/\r?\n/g, "\r\n");
  fs.writeFileSync(path.join(ROOT, SCHEMA_REL), next);
  ok("1. schema.prisma — append 3 model (LivechatAgent, LivechatHandoffSession, LivechatHandoffMessage)");
}

// 2-5. Tulis file baru (idempoten via marker)
function writeFile(rel, content, marker, label) {
  const existing = readRel(rel);
  if (existing && existing.includes(marker)) { skip(label + " — sudah ada"); return; }
  writeRel(rel, content);
  ok(label);
}
writeFile(ACTIONS_REL, ACTIONS_CONTENT, "startHandoffAction", "2. " + ACTIONS_REL);
writeFile(WIDGET_REL, WIDGET_CONTENT, "LivechatPetugasWidget", "3. " + WIDGET_REL);
writeFile(CONSOLE_REL, CONSOLE_CONTENT, "LivechatConsolePage", "4. " + CONSOLE_REL);
writeFile(AGENTS_REL, AGENTS_CONTENT, "LivechatAgentsPage", "5. " + AGENTS_REL);

// 6. Best-effort: render widget di public layout
const LAYOUT_REL = "src/app/(public)/layout.tsx";
const layoutRaw = readRel(LAYOUT_REL);
if (!layoutRaw) {
  warn("6. " + LAYOUT_REL + " tidak ketemu — render <LivechatPetugasWidget /> manual di layout publik Anda.");
} else if (layoutRaw.includes("<LivechatPetugasWidget")) {
  skip("6. layout publik — <LivechatPetugasWidget /> sudah dirender");
} else {
  // import
  let didImport = false;
  if (layoutRaw.includes('import { LivechatPetugasWidget }')) {
    skip("6a. import LivechatPetugasWidget sudah ada");
    didImport = true;
  } else {
    // sisipkan import setelah baris import pertama yang ada
    const hadCRLF = layoutRaw.includes("\r\n");
    let c = hadCRLF ? layoutRaw.replace(/\r\n/g, "\n") : layoutRaw;
    const importMatch = c.match(/^(import[^\n]*;\s*\n)/m);
    if (importMatch) {
      c = c.replace(importMatch[0], importMatch[0] + 'import { LivechatPetugasWidget } from "@/components/livechat-petugas-widget";\n');
      if (hadCRLF) c = c.replace(/\n/g, "\r\n");
      fs.writeFileSync(path.join(ROOT, LAYOUT_REL), c);
      ok("6a. layout publik — tambah import LivechatPetugasWidget");
      didImport = true;
    } else {
      warn("6a. tidak ketemu baris import di layout — tambah manual: import { LivechatPetugasWidget } from \"@/components/livechat-petugas-widget\";");
    }
  }
  // render sebelum </footer> (atau sebelum penutup div utama)
  if (didImport) {
    const fresh = readRel(LAYOUT_REL);
    if (fresh && !fresh.includes("<LivechatPetugasWidget")) {
      const hadCRLF = fresh.includes("\r\n");
      let c = hadCRLF ? fresh.replace(/\r\n/g, "\n") : fresh;
      if (c.includes("</footer>")) {
        c = c.replace("</footer>", "</footer>\n            {/* Widget Bicara dengan Petugas (livechat human handoff) */}\n            <LivechatPetugasWidget />");
        if (hadCRLF) c = c.replace(/\n/g, "\r\n");
        fs.writeFileSync(path.join(ROOT, LAYOUT_REL), c);
        ok("6b. layout publik — render <LivechatPetugasWidget /> sebelum </footer>");
      } else {
        warn("6b. tidak ketemu </footer> di layout — render manual: <LivechatPetugasWidget /> (komponen fixed, letak di mana saja jalan).");
      }
    }
  }
}

// 7. Menu (manual — struktur menu.ts bervariasi)
log("\n=== 7. Tambah menu (manual, di src/components/menu.ts) ===");
log("  Tambahkan 2 item ini ke array menu (gunakan icon + roles yang sudah ada di file Anda):");
log('    { name: "Console Livechat", url: "/livechat-console", icon: IconChartBar, roles: AP },');
log('    { name: "Petugas Livechat", url: "/livechat-agents", icon: IconListDetails, roles: AP },');
log("  (AP = petugas+admin. Halaman /livechat-agents hanya admin bisa ubah — di-gate di server action.)");
log("  Kalau tidak ditambah menu, petugas/admin tetap bisa akses langsung via URL /livechat-console dan /livechat-agents.");

log("\n=== SELESAI — file ditulis. LANGKAH BERIKUTNYA (wajib, jangan skip): ===");
log("  1. npx prisma generate          (regenerate prisma client dgn model baru)");
log("  2. npx prisma db push           (buat tabel livechat_agent, livechat_handoff_session, livechat_handoff_message di DB)");
log("  3. npm run build                (PASTIKAN kompil sukses sebelum push!)");
log("  4. git add -A");
log('  5. git commit -m "feat: livechat -> petugas (human handoff in-app)"');
log("  6. git push origin main        (Vercel auto-redeploy)");
log("\nSetelah deploy:");
log("  - ADMIN: buka /livechat-agents -> aktifkan petugas + set kategori.");
log("  - PETUGAS (yang diaktifkan admin): buka /livechat-console -> tunggu sesi masuk -> ambil + balas.");
log("  - WARGA: di beranda publik, klik tombol headset (kiri bawah) -> isi nama + NIK -> chat dgn petugas.");
log("\nCatatan: real-time via polling (2-2.5s) — cukup responsif, tanpa WebSocket/SSE, jalan stabil di Vercel.");
