"use client";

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
