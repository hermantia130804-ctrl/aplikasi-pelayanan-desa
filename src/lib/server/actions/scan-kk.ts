"use server";

import { findCurrentSessionService } from "../services/session";
import { createHash } from "node:crypto";

const SYSTEM_PROMPT = `Kamu adalah AI OCR spesialis untuk membaca Kartu Keluarga (KK) Indonesia.

Baca gambar KK Indonesia dan kembalikan data JSON EXACTLY sesuai schema berikut.

LAYOUT KK INDONESIA:
- BAGIAN HEADER: No. KK, Nama Kepala Keluarga, Alamat, RT/RW, Kel/Desa, Kecamatan, Kabupaten/Kota, Provinsi
- TABEL UTAMA (Table A - kolom 1-9): No, Nama Lengkap, NIK, Jenis Kelamin, Tempat Lahir, Tanggal Lahir (DD-MM-YYYY -> YYYY-MM-DD), Agama, Pendidikan, Jenis Pekerjaan, Golongan Darah
- TABEL LANJUTAN (Table B - kolom 10-17): No, Status Perkawinan, Tanggal Perkawinan, Status Hubungan Dalam Keluarga, Kewarganegaraan, No. Paspor, No. KITAP, Nama Ayah, Nama Ibu

PENTING - STATUS HUBUNGAN DALAM KELUARGA:
Kolom "Status Hubungan Dalam Keluarga" adalah kolom nomor (12) di Table B.
Nilai valid: KEPALA KELUARGA, ISTRI, SUAMI, ANAK, MERTUA, MENANTU, CUCU, ORANG TUA, LAINNYA
Pastikan setiap anggota keluarga memiliki nilai status_hubungan yang benar dari kolom ini.

NILAI VALID:
- Agama: ISLAM, KRISTEN, BUDHA, HINDU, LAINNYA
- Pendidikan: TIDAK/BELUM SEKOLAH, BELUM TAMAT SD/SEDERAJAT, TIDAK TAMAT SD/SEDERAJAT, SD/SEDERAJAT, SMP/SEDERAJAT, SMA/SEDERAJAT, PAKET A, PAKET B, PAKET C, SLB, D1, D2, D3, S1, S2, S3
- Pekerjaan: PELAJAR/MAHASISWA, PNS, SOPIR, USTADZ/MUBALIGH, PEDAGANG, BELUM/TIDAK BEKERJA, BURUH HARIAN LEPAS, MENGURUS RUMAH TANGGA, WIRASWASTA, PEGAWAI ASN, KARYAWAN SWASTA, TNI, POLRI
- Status Perkawinan: BELUM MENIKAH, KAWIN, CERAI HIDUP, CERAI MATI
- Status Hubungan: KEPALA KELUARGA, ISTRI, SUAMI, ANAK, MERTUA, MENANTU, CUCU, ORANG TUA, LAINNYA

JSON SCHEMA (gunakan field name EXACTLY seperti ini):
{
  "no_kk": "16 digit nomor KK",
  "nama_kepala_keluarga": "string",
  "alamat": "string",
  "rt": "string",
  "rw": "string",
  "kel_desa": "string",
  "kecamatan": "string",
  "kabupaten_kota": "string",
  "provinsi": "string",
  "nama_ayah": "string",
  "nama_ibu": "string",
  "anggota_keluarga": [
    {
      "nik": "16 digit",
      "nama_lengkap": "string",
      "jenis_kelamin": "LAKI-LAKI atau PEREMPUAN",
      "tempat_lahir": "string",
      "tanggal_lahir": "YYYY-MM-DD",
      "agama": "string",
      "pendidikan": "string",
      "pekerjaan": "string",
      "status_perkawinan": "string",
      "tanggal_perkawinan": "YYYY-MM-DD atau kosong jika belum menikah",
      "status_hubungan": "KEPALA KELUARGA / ISTRI / ANAK / dll - WAJIB diisi dari kolom Status Hubungan Dalam Keluarga di KK",
      "kewarganegaraan": "WNI atau WNA"
    }
  ]
}

KEMBALIKAN HANYA JSON, tanpa markdown, tanpa penjelasan.`;

// ============================================================
// OPSI E: Queue + Retry + Cache + Reduce Fallback
// ============================================================

// (1) Fallback dikurangi dari 6 model -> 2 model supaya hemat quota Gemini.
//     gemini-flash-lite-latest = model tercepat & termurah (free tier friendly).
//     gemini-2.5-flash = backup kalau model pertama gagal/sibuk.
const MODELS_FALLBACK = ["gemini-flash-lite-latest", "gemini-2.5-flash"];

// (2) Batas ukuran gambar: 20 MB (Gemini API inline data limit).
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_BASE64_LEN = Math.ceil(MAX_IMAGE_BYTES * 4 / 3);

// (3) LIMIT GLOBAL: 1300 scan KK per hari (gabung semua RT/user).
//     Gemini free tier RPD = 1500 — kita ambil 1300 sebagai buffer aman
//     untuk retry dan cache miss. Reset tiap hari (key: tanggal lokal).
const DAILY_LIMIT_GLOBAL = 1300;
const dailyCounter = new Map<string, number>(); // key: "YYYY-MM-DD" -> jumlah scan hari itu

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function getDailyCount(): number {
  return dailyCounter.get(todayKey()) ?? 0;
}
function incrementDailyCount(): number {
  const key = todayKey();
  const next = (dailyCounter.get(key) ?? 0) + 1;
  dailyCounter.set(key, next);
  // Bersihkan entry tanggal lama (jaga memory leak).
  if (dailyCounter.size > 5) {
    for (const k of dailyCounter.keys()) {
      if (k !== key) dailyCounter.delete(k);
    }
  }
  return next;
}

// (4) CACHE hasil scan per hash gambar — kalau KK sama di-scan ulang,
//     langsung return cache tanpa panggil Gemini. TTL 24 jam.
const scanCache = new Map<string, { data: Record<string, unknown>; ts: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

function hashImage(base64: string): string {
  // Hash base64 gambar — pakai SHA-256, ambil 16 hex pertama supaya ringan.
  return createHash("sha256").update(base64).digest("hex").substring(0, 16);
}

function getCache(hash: string): Record<string, unknown> | null {
  const entry = scanCache.get(hash);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    scanCache.delete(hash);
    return null;
  }
  return entry.data;
}
function setCache(hash: string, data: Record<string, unknown>): void {
  scanCache.set(hash, { data, ts: Date.now() });
  // Bersihkan entry expired kalau cache sudah besar (> 500 entry).
  if (scanCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of scanCache) {
      if (now - v.ts > CACHE_TTL_MS) scanCache.delete(k);
    }
  }
}

// (5) QUEUE: serialize request ke Gemini supaya max 14 per menit (RPM=15 ada buffer).
//     Pakai promise chain pattern — request masuk antrian, diproses berurutan
//     dengan jeda minimal 4,3 detik antar call (60s / 14 ≈ 4,3s).
const MIN_INTERVAL_MS = 4300; // 14 RPM
let lastGeminiCallTs = 0;
let queueChain: Promise<unknown> = Promise.resolve();

async function withQueue<T>(fn: () => Promise<T>): Promise<T> {
  const prev = queueChain;
  let resolveFn!: (v: T) => void;
  let rejectFn!: (e: unknown) => void;
  const myPromise = new Promise<T>((res, rej) => {
    resolveFn = res;
    rejectFn = rej;
  });
  queueChain = prev.then(async () => {
    // Hitung jeda sejak call terakhir
    const now = Date.now();
    const wait = Math.max(0, lastGeminiCallTs + MIN_INTERVAL_MS - now);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastGeminiCallTs = Date.now();
    try {
      const result = await fn();
      resolveFn(result);
    } catch (e) {
      rejectFn(e);
    }
  });
  return myPromise;
}

// (6) RETRY dengan backoff: kalau dapat HTTP 429 (quota) atau 503 (overload),
//     tunggu 2 detik lalu retry, maks 2 retry. Return null kalau semua gagal.
async function callGeminiWithRetry(
  apiKey: string,
  model: string,
  systemPrompt: string,
  base64: string,
  mimeType: string,
): Promise<{ candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null> {
  const MAX_RETRIES = 2;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [
              { text: "Baca Kartu Keluarga ini dengan teliti. Kembalikan JSON saja." },
              { inlineData: { mimeType, data: base64 } },
            ]}],
            generationConfig: { temperature: 0.05, thinkingConfig: { thinkingBudget: 1024 } },
          }),
          signal: AbortSignal.timeout(50000),
        }
      );
      if (res.ok) {
        return await res.json();
      }
      // 429 = quota exceeded, 503 = service unavailable — bisa retry
      const errText = `${res.status}: ${(await res.text()).substring(0, 100)}`;
      console.error(`GEMINI [${model}] attempt ${attempt + 1} gagal: ${errText}`);
      if ((res.status === 429 || res.status === 503) && attempt < MAX_RETRIES) {
        const backoffMs = 2000 * (attempt + 1); // 2s, 4s
        await new Promise(r => setTimeout(r, backoffMs));
        continue;
      }
      // Status lain (400, 404, dll) -> coba model berikutnya, tidak retry
      return null;
    } catch (e) {
      const errText = e instanceof Error ? e.message : String(e);
      console.error(`GEMINI [${model}] attempt ${attempt + 1} error: ${errText}`);
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, 2000));
        continue;
      }
      return null;
    }
  }
  return null;
}

// ============================================================
// MAIN ACTION
// ============================================================

export async function scanKKAction(imageDataUrl: string) {
  try {
    // Auth: wajib login.
    const session = await findCurrentSessionService();
    if (!session?.user) {
      return { ok: false, error: "Anda harus login untuk menggunakan fitur scan KK." };
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return { ok: false, error: "GEMINI_API_KEY belum diset di server." };
    if (!imageDataUrl?.startsWith("data:image/")) {
      return { ok: false, error: "Gambar tidak valid." };
    }

    // Size limit: tolak gambar melebihi MAX_IMAGE_BYTES.
    const commaIdx = imageDataUrl.indexOf(",");
    const base64 = commaIdx >= 0 ? imageDataUrl.slice(commaIdx + 1) : "";
    if (base64.length > MAX_BASE64_LEN) {
      return { ok: false, error: `Ukuran gambar melebihi ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB. Kompres dulu lalu coba lagi.` };
    }

    // (CACHE) Cek cache dulu — kalau KK sama pernah di-scan, return hasil tanpa panggil Gemini.
    const imgHash = hashImage(base64);
    const cached = getCache(imgHash);
    if (cached) {
      console.log(`SCAN KK cache hit (hash=${imgHash}) — skip Gemini call`);
      return { ok: true, data: cached, cached: true };
    }

    // (DAILY LIMIT GLOBAL) Cek quota harian (gabung semua user).
    const todayCount = getDailyCount();
    if (todayCount >= DAILY_LIMIT_GLOBAL) {
      const resetHour = "14:00 WIB"; // +/- midnight Pacific
      return {
        ok: false,
        error: `Batas scan KK harian tercapai (${DAILY_LIMIT_GLOBAL} KK/hari untuk seluruh desa). Quota Gemini akan reset sekitar ${resetHour}. Coba lagi besok.`,
      };
    }

    // Increment counter SEBELUM call Gemini — supaya kalau banyak user request
    // bersamaan, hanya DAILY_LIMIT_GLOBAL pertama yang diproses, sisanya ditolak.
    const mySlot = incrementDailyCount();
    if (mySlot > DAILY_LIMIT_GLOBAL) {
      // Race condition: ada user lain yang dapat slot terakhir lebih dulu.
      return {
        ok: false,
        error: `Batas scan KK harian tercapai (${DAILY_LIMIT_GLOBAL} KK/hari untuk seluruh desa). Coba lagi besok.`,
      };
    }

    const meta = imageDataUrl.slice(0, commaIdx);
    const mimeType = meta.match(/data:(image\/[\w.]+);/)?.[1] ?? "image/jpeg";

    // (QUEUE + RETRY + FALLBACK) Panggil Gemini lewat queue + retry.
    let result: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null = null;
    let modelTerpakai = "";
    let lastErrText = "";

    for (const model of MODELS_FALLBACK) {
      const r = await withQueue(() => callGeminiWithRetry(apiKey, model, SYSTEM_PROMPT, base64, mimeType));
      if (r) {
        result = r;
        modelTerpakai = model;
        break;
      }
      lastErrText = `model ${model} gagal setelah retry`;
    }

    if (!result) {
      console.error("GEMINI ERROR (semua model + retry):", lastErrText);
      return {
        ok: false,
        error: "AI sedang sibuk atau quota harian Gemini habis. Coba lagi beberapa saat.",
      };
    }
    console.log("GEMINI model terpakai:", modelTerpakai);

    const text = result?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    console.log("GEMINI raw (400 char):", text.substring(0, 400));
    if (!text) return { ok: false, error: "AI tidak mengembalikan respons." };

    let cleaned = text.trim();
    if (cleaned.startsWith("```")) cleaned = cleaned.replace(/^```\w*\s*\n?/, "").replace(/\n?\s*```\s*$/, "");
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) cleaned = jsonMatch[0];

    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(cleaned); }
    catch (e) { return { ok: false, error: "AI response tidak valid: " + (e instanceof Error ? e.message : "parse error") }; }

    // ===== Normalisasi field: terima snake_case / camelCase dari AI =====
    const anggotaRaw = parsed.anggota_keluarga ?? parsed.anggota ?? parsed.anggotaKeluarga ?? [];
    const mapAnggota = (a: Record<string, unknown>) => ({
        nik: String(a.nik ?? ""),
        namaLengkap: String(a.nama_lengkap ?? a.namaLengkap ?? a.nama ?? ""),
        jenisKelamin: String(a.jenis_kelamin ?? a.jenisKelamin ?? a.jk ?? ""),
        tempatLahir: String(a.tempat_lahir ?? a.tempatLahir ?? ""),
        tanggalLahir: String(a.tanggal_lahir ?? a.tanggalLahir ?? ""),
        agama: String(a.agama ?? ""),
        pendidikan: String(a.pendidikan ?? ""),
        pekerjaan: String(a.pekerjaan ?? a.jenis_pekerjaan ?? a.nama_pekerjaan ?? ""),
        statusPerkawinan: String(a.status_perkawinan ?? a.statusPerkawinan ?? ""),
        tanggalPerkawinan: String(a.tanggal_perkawinan ?? a.tanggalPerkawinan ?? ""),
        statusKeluarga: String(a.status_hubungan_dalam_keluarga ?? a.status_hubungan ?? a.status_keluarga ?? a.status_hubungan_keluarga ?? a.statusKeluarga ?? a.hubungan ?? a.hubungan_keluarga ?? ""),
        kewarganegaraan: String(a.kewarganegaraan ?? "WNI"),
    });
    const anggotaNorm = (Array.isArray(anggotaRaw) ? anggotaRaw : []).map(mapAnggota);
    parsed.noKK = String(parsed.no_kk ?? parsed.noKK ?? parsed.noKk ?? "");
    parsed.namaKepala = String(parsed.nama_kepala_keluarga ?? parsed.namaKepala ?? "");
    parsed.alamat = String(parsed.alamat ?? parsed.alamat ?? "");
    parsed.rt = String(parsed.rt ?? "");
    parsed.rw = String(parsed.rw ?? "");
    parsed.desa = String(parsed.kel_desa ?? parsed.desa ?? parsed.kelurahan ?? "");
    parsed.kecamatan = String(parsed.kecamatan ?? "");
    parsed.kabupaten = String(parsed.kabupaten_kota ?? parsed.kabupaten ?? "");
    parsed.provinsi = String(parsed.provinsi ?? "");
    parsed.namaAyah = String(parsed.nama_ayah ?? parsed.namaAyah ?? "");
    parsed.namaIbu = String(parsed.nama_ibu ?? parsed.namaIbu ?? "");
    parsed.anggota = anggotaNorm;
    // ===== End normalisasi =====

    if (!parsed.noKK && (!parsed.anggota || (parsed.anggota as unknown[]).length === 0)) {
      console.error("GEMINI data kosong. Raw:", text.substring(0, 500));
      return { ok: false, error: "AI membaca tetapi data kosong. Coba foto lebih jelas/tegak lurus." };
    }

    // (CACHE) Simpan hasil sukses ke cache — kalau KK sama di-scan ulang, return cache.
    setCache(imgHash, parsed);

    return { ok: true, data: parsed };
  } catch (error) {
    console.error("ERROR ASLI (scanKK):", error);
    return { ok: false, error: "Terjadi kesalahan pada server." };
  }
}

// ============================================================
// Helper untuk monitoring (opsional, untuk admin lihat status quota)
// ============================================================
export async function getScanQuotaInfo() {
  return {
    dailyCount: getDailyCount(),
    dailyLimit: DAILY_LIMIT_GLOBAL,
    cacheSize: scanCache.size,
    remaining: Math.max(0, DAILY_LIMIT_GLOBAL - getDailyCount()),
    date: todayKey(),
  };
}
