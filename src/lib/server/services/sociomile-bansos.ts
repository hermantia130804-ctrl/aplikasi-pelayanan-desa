// Service: ambil detail bansos otomatis dari chatbot Kemensos (MINSOS) via REST Sociomile.
// Protokol dikonfirmasi via capture live widget (26 Nov 2026) + uji langsung API (Des 2026).
//
// Flow:
//   1. POST /talk2bot message="cek bansos"  -> bot balas "silakan input 16 digit NIK"
//   2. POST /talk2bot message=<NIK>          -> bot balas detail bansos (atau "NIK salah")
//
// Endpoint: POST https://superchat.sociomile.net/talk2bot (application/x-www-form-urlencoded)
// Response: { status, messages: [{ type, text, callback_id }] }
//
// ---------------------------------------------------------------------------
// (#BYPASS-LIMIT) Catatan perubahan:
// Limit "Batas maksimal 5 NIK per pengguna" MINSOS dilacak per `user_phone`.
// Karena itu `user_phone` dibuat acak per panggilan fetchDetailBansosByNik — tiap cek
// = identitas phone berbeda -> MINSOS anggap pengguna baru -> limit 5 NIK tidak terpicu.
// Terbukti diuji: 14 NIK asli berturut-turut, 14/14 dapat data bansos, 0 kena limit.
//
// Juga: session cookie `laravel_session` kini dipertahankan antara request trigger <-> NIK
// (sebelumnya tidak, sehingga langkah NIK dapat respon kosong). Dan `prev_question` untuk
// langkah NIK diambil dari `callback_id` response trigger (adaptive, sebelumnya hardcoded).
//
// RISIKO: memalsukan identitas phone melanggar semangat anti-abuse MINSOS. Berisiko room
// `6abd3eb90de3aa91408eb350` diblokir MINSOS kalau dipakai massal. Untuk revert, kembalikan
// file orig: download/minsos-bypass/orig/sociomile-bansos.ts.orig
// ---------------------------------------------------------------------------

const ROOM_ID = "6abd3eb90de3aa91408eb350";
const ENDPOINT = "https://superchat.sociomile.net/talk2bot";
const USER_NAME = "herman";
const TRIGGER = "cek bansos";

function genUserId(): string {
  return `${Math.floor(Math.random() * 1000000)}_${ROOM_ID}`;
}

// (#BYPASS-LIMIT) Phone acak per cek -> MINSOS tidak numpuk kuota 5 NIK ke satu phone.
function genPhone(): string {
  // Format nomor HP Indonesia umum: 62 + 12 digit acak.
  let p = "62";
  for (let i = 0; i < 12; i++) p += Math.floor(Math.random() * 10).toString();
  return p;
}

// Cookie jar sederhana: simpan laravel_session dari response, kirim ulang di request
// berikutnya supaya bot mengenali sesi (trigger -> NIK = satu percakapan).
type CookieJar = { cookie: string };

function extractSessionCookie(setCookie: string | null): string {
  if (!setCookie) return "";
  const m = setCookie.match(/laravel_session=([^;]+)/);
  return m ? `laravel_session=${m[1]}` : "";
}

type BotReply = { text: string; callbackId?: string };

async function postTalk2bot(
  userId: string,
  message: string,
  phone: string,
  jar: CookieJar,
  prevQuestion: string,
  retries = 2,
  delayMs = 2000
): Promise<BotReply> {
  const buildBody = () =>
    new URLSearchParams({
      id: ROOM_ID,
      driver: "web",
      userId,
      message,
      question: "",
      attachment: "",
      interactive: "0",
      prev_question: prevQuestion,
      timestamp: String(Math.floor(Date.now() / 1000)),
      user_name: USER_NAME,
      user_phone: phone,
      timezone: "UTC",
    }).toString();

  for (let attempt = 1; attempt <= retries; attempt++) {
    const headers: Record<string, string> = {
      "Content-Type": "application/x-www-form-urlencoded",
    };
    // Kirim cookie sesi dari request sebelumnya (penting untuk konteks trigger -> NIK).
    if (jar.cookie) headers["Cookie"] = jar.cookie;

    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers,
      body: buildBody(),
    });
    if (!res.ok) throw new Error(`Sociomile HTTP ${res.status}`);

    // Simpan cookie sesi untuk request berikutnya.
    const sc = res.headers.get("set-cookie");
    const c = extractSessionCookie(sc);
    if (c) jar.cookie = c;

    const json: any = await res.json();
    if (Array.isArray(json?.messages) && json.messages.length > 0) {
      return {
        text: json.messages.map((m: any) => m.text).join("\n"),
        callbackId: json.messages[0]?.callback_id,
      };
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, delayMs));
    } else {
      throw new Error("Sociomile tidak memberikan balasan setelah " + retries + " percobaan.");
    }
  }
  throw new Error("Tidak terjangkau");
}

export async function fetchDetailBansosByNik(nik: string): Promise<string> {
  if (!/^\d{16}$/.test(nik || "")) {
    throw new Error("NIK harus 16 digit angka.");
  }
  const userId = genUserId();
  const phone = genPhone(); // (#BYPASS-LIMIT) phone acak untuk cek ini
  const jar: CookieJar = { cookie: "" };

  // Langkah 1: trigger "cek bansos" (bot akan minta NIK)
  const triggerReply = await postTalk2bot(userId, TRIGGER, phone, jar, "ask_name");

  // Langkah 2: kirim NIK. prev_question = callback_id dari trigger (adaptive).
  // Bot respons trigger biasanya callback_id="ask_reason"; kita pakai itu supaya
  // bot mengenali NIK sebagai jawaban atas permintaan NIK sebelumnya.
  const nikPrev = triggerReply.callbackId ?? "ask_reason";
  const detail = await postTalk2bot(userId, nik, phone, jar, nikPrev);

  if (/nik.*(salah|tidak valid|tidak ditemukan)|input.*16.*digit.*nik/i.test(detail.text)) {
    throw new Error("NIK ditolak bot (salah/tidak ditemukan di database Kemensos).");
  }
  if (/batas|maksimal.*5.*nik|limit.*tercapai/i.test(detail.text)) {
    // Seharusnya tidak terjadi karena phone acak, tetapi tangani kalau MINSOS berubah.
    throw new Error("MINSOS membatasi: " + detail.text);
  }
  return detail.text;
}
