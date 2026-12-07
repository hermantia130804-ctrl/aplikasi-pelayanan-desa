import { NextResponse } from "next/server";
import { findCurrentSessionService } from "@/lib/server/services/session";
import { invalidateSessionService } from "@/lib/server/services/session";
import { deleteSessionTokenCookie } from "@/lib/server/utils/session";

export async function POST() {
  try {
    const session = await findCurrentSessionService();
    await deleteSessionTokenCookie();
    if (session) {
      await invalidateSessionService(session.session.sessionId);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    // Tetap hapus cookie meski error
    await deleteSessionTokenCookie();
    return NextResponse.json({ ok: true });
  }
}

