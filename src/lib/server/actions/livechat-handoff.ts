"use server";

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
        wargaNik: input.nik && /^\d{16}$/.test(input.nik) ? input.nik : null,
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
