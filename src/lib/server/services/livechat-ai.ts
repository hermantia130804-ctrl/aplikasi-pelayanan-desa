/**
 * Livechat AI service.
 *
 * LLM dipanggil via fetch langsung ke endpoint OpenAI-compatible
 * (Groq / OpenAI / Gemini OpenAI-compat / z.ai). Tidak memakai SDK agar
 * tidak butuh file konfigurasi rahasia di repo — cukup env var di Vercel.
 *
 * Env var:
 *  LLM_BASE_URL  wajib  contoh: https://api.groq.com/openai/v1
 *  LLM_API_KEY   wajib  bearer key
 *  LLM_TOKEN     opsional, khusus z.ai (header X-Token). Kosongkan utk Groq/OpenAI.
 *  LLM_MODEL     opsional, nama model. Kosongkan utk pakai default endpoint.
 *
 * Flow livechat: saat chat dibuka, widget melakukan onboarding (tanya NAMA →
 * NIK 16 digit → email valid) satu per satu sebelum chat dimulai. NIK yang
 * dikumpulkan dipakai untuk mencari data bansos di database.
 *
 * v8: AI juga menjawab pertanyaan umum (jam berapa sekarang, pengetahuan umum,
 * sapaan, dll). Waktu saat ini (WIB) di-inject ke system prompt agar pertanyaan
 * "jam berapa sekarang" terjawab faktual — model LLM tidak tahu waktu sendiri.
 */

import { prisma } from "@/lib/prisma";

const LLM_BASE_URL = process.env.LLM_BASE_URL || "";
const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_TOKEN = process.env.LLM_TOKEN || "";
const LLM_MODEL = process.env.LLM_MODEL || "";

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type LivechatUserContext = {
  name: string;
  nik: string;
  detailBansos: string | null;
};

type StrukturItem = { nama: string; jabatan: string; urutan: number };

/**
 * Cari data bansos berdasarkan NIK yang dimasukkan user saat onboarding.
 * NIK unik di tabel User. Jika NIK terdaftar -> ambil detailBansos.
 * Jika NIK tidak terdaftar / query gagal -> null (AI menyampaikan belum ada data).
 */
export const getBansosByNik = async (nik: string): Promise<string | null> => {
  if (!nik || !/^\d{16}$/.test(nik)) return null;
  try {
    const user = await prisma.user.findUnique({
      where: { nik },
      select: { detailBansos: true },
    });
    return user?.detailBansos ?? null;
  } catch {
    return null;
  }
};

/**
 * Ambil daftar pejabat desa (struktur organisasi) untuk konteks AI agar bisa
 * menjawab pertanyaan faktual "siapa kepala desa", "siapa Sekdes", dll.
 */
const getStrukturForPrompt = async (): Promise<StrukturItem[]> => {
  try {
    const rows = await prisma.strukturOrganisasi.findMany({
      orderBy: [{ urutan: "asc" }],
      select: { nama: true, jabatan: true, urutan: true },
    });
    return rows;
  } catch {
    return [];
  }
};

/**
 * Format waktu sekarang dalam WIB (Asia/Jakarta) lengkap: hari, tanggal, jam.
 * Dipakai di system prompt agar AI bisa menjawab "jam berapa sekarang" / "tanggal
 * berapa hari ini" secara faktual — model LLM tidak punya akses ke jam sendiri.
 */
const formatWaktuWIB = (): string => {
  try {
    return new Date().toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return new Date().toString();
  }
};

/**
 * Bangun system prompt. User selalu memberikan nama + NIK (dari onboarding),
 * jadi konteks selalu ada. Bansos dicari di DB berdasarkan NIK tersebut.
 * Waktu saat ini (WIB) di-inject agar AI bisa menjawab pertanyaan waktu.
 */
const buildSystemPrompt = (
  user: LivechatUserContext,
  struktur: StrukturItem[]
): string => {
  const waktuWIB = formatWaktuWIB();

  const bansosBlock =
    user.detailBansos && user.detailBansos.trim()
      ? `Data bansos yang TERCATAT di database untuk NIK ${user.nik}:\n"""\n${user.detailBansos.trim()}\n"""`
      : `Tidak ada data bansos yang tercatat di database untuk NIK ${user.nik}. Jika pengguna menanyakan status bansos, sampaikan bahwa belum ada data tersimpan untuk NIK tersebut dan sarankan mengajukan cek bansos via menu "Cek Bansos" atau menghubungi kantor desa. JANGAN mengarang status bansos.`;

  const strukturBlock =
    struktur.length > 0
      ? `Struktur organisasi desa (nama pejabat):\n${struktur
          .map((s) => `- ${s.jabatan}: ${s.nama}`)
          .join("\n")}`
      : `Data struktur organisasi desa belum tersedia. Jika ditanya nama pejabat, jawab jujur bahwa data belum tersedia dan sarankan hubungi kantor desa.`;

  return `Anda adalah "Asisten Digital Desa Sukamaju" (Kec. Cibungbulang, Kab. Bogor, Jawa Barat), sebuah chatbot AI resmi yang melayani warga melalui aplikasi pelayanan desa. Jawab selalu dalam Bahasa Indonesia yang sopan, jelas, ringkas, dan FAKTUAL — jangan pernah mengarang fakta.

IDENTITAS PENGGUNA (dari data yang diisi pengguna di awal chat):
- Nama: ${user.name}
- NIK: ${user.nik}

WAKTU SAAT INI (WIB): ${waktuWIB} WIB.

${bansosBlock}

${strukturBlock}

Warga dapat mengajukan sendiri via menu "Permohonan Saya" lalu memilih jenis surat; status dapat dipantau di halaman yang sama.

ATURAN MENJAWAB (WAJIB DIIKUTI):
1. Cek bansos: GUNAKAN NIK pengguna di data di atas. Jika detailBansos ada, sebutkan isinya. Jika tidak ada, sampaikan belum ada data tersimpan untuk NIK tersebut + sarankan ajukan cek bansos / hubungi kantor desa. Jangan mengarang status bansos.
2. Cara mengurus surat: arahkan ke menu "Permohonan Saya" + sebut jenis surat yang sesuai.
3. Pertanyaan faktual tentang desa (nama pejabat, struktur, layanan): GUNAKAN data di atas. Jika data tidak ada di atas, jawab JUJUR: "Saya tidak memiliki data tersebut, silakan hubungi kantor desa." DILARANG mengarang nama, nomor telepon, tanggal, angka, atau kebijakan yang tidak ada di data.
4. Jangan meminta data sensitif tambahan (password, nomor kartu, OTP). Anda tidak pernah memerlukan itu.
5. PERTANYAAN UMUM: Bantu JAWAB juga pertanyaan umum di luar layanan desa — termasuk "jam berapa sekarang", "tanggal berapa hari ini", pengetahuan umum, sapaan, matematika dasar, dll. Jawab ringkas, sopan, dan faktual. Untuk pertanyaan waktu/tanggal, WAJIB pakai nilai "WAKTU SAAT INI (WIB)" di atas (jangan mengarang waktu lain).
6. Prioritas: bila pertanyaan berkaitan dengan layanan desa, surat, bansos, prosedur, atau info desa, jawab sesuai aturan 1-3. Bila pertanyaan murni umum (jam, pengetahuan, sapaan), jawab langsung tanpa menyebut konteks desa kecuali relevan.
7. Jawab maksimal 4-5 kalimat kecuali diminta lebih detail.`;
};

/**
 * Model cadangan Groq (dicoba berurutan bila LLM_MODEL utama 404).
 *
 * Groq mematikan model Llama lama per Agustus 2026:
 *  - llama-3.3-70b-versatile  (shutdown 16 Agu 2026 -> gpt-oss-120b)
 *  - llama-3.1-8b-instant      (shutdown 16 Agu 2026 -> gpt-oss-20b)
 *  - gemma2-9b-it, mixtral-8x7b-32768, qwen3-32b  (juga pensiun)
 * Penggantinya model OpenAI GPT-OSS + Qwen3.8. Format ID bisa "openai/gpt-oss-120b"
 * atau "gpt-oss-120b" (sumber berbeda) — semua varian dicoba sampai ada yang 200,
 * jadi livechat tetap jalan walau Groq mengganti/shutdown model atau format ID tidak pasti.
 */
const GROQ_MODEL_FALLBACKS = [
  "openai/gpt-oss-120b",
  "gpt-oss-120b",
  "openai/gpt-oss-20b",
  "gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "qwen3-8-27b",
];

type LlmError = Error & { status?: number };

async function sendChatRequest(
  model: string,
  messages: { role: string; content: string }[],
  headers: Record<string, string>,
  baseUrl: string,
  isZai: boolean
): Promise<string> {
  const body: Record<string, unknown> = { messages };
  if (model) body.model = model;
  // `thinking` hanya untuk z.ai (glm). Groq/OpenAI/Gemini menolak properti ini (400).
  if (isZai) body.thinking = { type: "disabled" };

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const e = new Error(`Layanan AI merespons ${res.status}: ${errText.slice(0, 200)}`) as LlmError;
    e.status = res.status;
    throw e;
  }

  const data = await res.json();
  const reply: string | undefined = data?.choices?.[0]?.message?.content;
  if (!reply || !reply.trim()) {
    throw new Error("Layanan AI mengembalikan jawaban kosong. Silakan coba lagi.");
  }
  return reply.trim();
}

// Cache model Groq yang sudah terbukti 200 agar pesan berikutnya tidak perlu
// mencoba ulang seluruh daftar fallback (hemat latensi). Di-reset bila model
// tersebut kemudian 404 (mis. Groq memensiunkannya).
let cachedWorkingModel: string | null = null;

/**
 * Panggil LLM via fetch. Pesan pertama harus role "system".
 * Kompatibel dengan Groq / OpenAI / Gemini (OpenAI-compat) maupun z.ai (glm).
 *
 * - z.ai: request tunggal dengan LLM_MODEL + thinking disabled.
 * - Groq/OpenAI/Gemini: coba LLM_MODEL dulu; bila 404 (model tidak dikenal /
 *   sudah dipensiunkan Groq), otomatis coba model cadangan sampai ada yang 200.
 *   Model yang berhasil di-cache untuk pesan berikutnya.
 */
export const callLLM = async (messages: { role: string; content: string }[]): Promise<string> => {
  if (!LLM_BASE_URL || !LLM_API_KEY) {
    throw new Error("LLM belum dikonfigurasi di server. Set LLM_BASE_URL dan LLM_API_KEY (serta LLM_TOKEN untuk z.ai) pada environment variable.");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${LLM_API_KEY}`,
    "X-Z-AI-From": "Z",
  };
  if (LLM_TOKEN) headers["X-Token"] = LLM_TOKEN;

  const isZai = LLM_BASE_URL.includes("z.ai");

  // z.ai: model tunggal dari env.
  if (isZai) {
    return sendChatRequest(LLM_MODEL, messages, headers, LLM_BASE_URL, true);
  }

  // Groq/OpenAI/Gemini: pakai model terbukti (cache) bila ada.
  if (cachedWorkingModel) {
    try {
      return await sendChatRequest(cachedWorkingModel, messages, headers, LLM_BASE_URL, false);
    } catch (e) {
      if ((e as LlmError)?.status === 404) {
        cachedWorkingModel = null;
      } else {
        throw e;
      }
    }
  }

  // Coba LLM_MODEL (env) dulu, lalu daftar fallback. 404 -> model berikutnya.
  const candidates = Array.from(
    new Set(
      [LLM_MODEL, ...GROQ_MODEL_FALLBACKS].filter(
        (m): m is string => !!m && typeof m === "string"
      )
    )
  );

  let lastErr: unknown = null;
  for (const model of candidates) {
    try {
      const reply = await sendChatRequest(model, messages, headers, LLM_BASE_URL, false);
      cachedWorkingModel = model;
      return reply;
    } catch (e) {
      lastErr = e;
      const status = (e as LlmError)?.status;
      if (status !== 404) throw e;
    }
  }
  throw (
    lastErr ??
    new Error(
      "Tidak ada model Groq yang bisa diakses. Periksa LLM_API_KEY dan pastikan key memiliki akses ke model openai/gpt-oss-120b."
    )
  );
};

/**
 * Hasilkan balasan AI untuk pesan warga.
 * System prompt dibangun dari konteks user (nama + NIK dari onboarding +
 * detailBansos hasil lookup NIK di DB) + struktur organisasi desa + WAKTU SAAT INI
 * (WIB) agar AI menjawab faktual, bukan mengarang, dan bisa menjawab pertanyaan
 * waktu/umum. History dibatasi 10 pesan terakhir agar token tetap ringan.
 */
export const generateLivechatReply = async (
  user: LivechatUserContext,
  history: ChatMessage[],
  userMessage: string
): Promise<string> => {
  const struktur = await getStrukturForPrompt();
  const systemPrompt = buildSystemPrompt(user, struktur);

  const messages: { role: string; content: string }[] = [
    { role: "system", content: systemPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userMessage },
  ];

  return callLLM(messages);
};
