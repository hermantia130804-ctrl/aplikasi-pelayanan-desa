"use client";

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
                <Input value={nik} inputMode="numeric" maxLength={16} onChange={(e) => setNik(e.target.value.replace(/\D/g, ""))} placeholder="16 digit NIK" />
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
