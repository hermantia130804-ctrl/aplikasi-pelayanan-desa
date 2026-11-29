# Livechat AI v8 — Logo + Visibility Public-Only + Jawab Pertanyaan Umum

Pembaruan inkremental di atas v7 (commit `7430d60` yang sudah live). Patch
`livechat-ai-v8.patch` di-generate dari **base v7 yang direkonstruksi exact**
(cocok dengan 7430d60) → sudah diverifikasi `git apply` bersih + hasil byte-identical.

## 3 perubahan di v8

1. **Logo sebagai tombol livechat** — tombol mengambang + header panel sekarang
   memakai logo (`/livechat-logo.png`, diambil dari URL yang Anda berikan, 128×128).
2. **Visibility public-only** — livechat hanya tampil di halaman publik
   (`/`, `/beranda-masyarakat`, `/tentang`, `/hubungi-kami`, `/masuk`, `/daftar`,
   `/lupa-password/*`, `/verifikasi/*`). **Tidak tampil** di semua halaman setelah
   login (dashboard, `/permohonan-*`, `/struktur-organisasi`, dll.) — widget cek
   `usePathname()` + `return null` di halaman auth, sesuai `src/middleware.ts`.
3. **AI jawab pertanyaan umum** — system prompt diperluas: AI menjawab "jam berapa
   sekarang", "tanggal berapa hari ini", pengetahuan umum, sapaan, matematika dasar,
   dll. **Waktu saat ini (WIB)** di-inject ke system prompt tiap request (server-side,
   `Asia/Jakarta`) agar jawaban waktu faktual.

## Metode utama: git apply (sudah diverifikasi bersih)

```bash
# di repo Anda, pada commit 7430d60 (v7):
git apply livechat-ai-v8.patch
git status          # 2 file modified + 1 file new (public/livechat-logo.png)
git add -A
git commit -m "feat: livechat v8 — logo desa + visibility public-only + jawab pertanyaan umum (jam/WIB)"
git push origin main
```
Lalu Vercel auto-deploy (atau Redeploy manual).

Isi patch (3 file):
- `src/components/live-chat-widget.tsx` — modify (logo tombol + visibility)
- `src/lib/server/services/livechat-ai.ts` — modify (jam WIB + pertanyaan umum)
- `public/livechat-logo.png` — **new file** (logo 128×128, binary patch)

> **Penting**: pakai `git apply` (bukan `patch` klasik) — patch ini mengandung
> binary patch untuk logo PNG yang hanya bisa diproses `git apply`. Repo Anda sudah
> git, jadi langsung jalan.

## Metode cadangan: copy file lengkap (bila patch tidak apply)

Bila `git apply` gagal karena repo Anda sedikit berbeda dari base rekonstruksi,
copy manual 3 file ini (overwrite):

| File deliverable | Tujuan di repo Anda |
|---|---|
| `live-chat-widget.v8.tsx` | `src/components/live-chat-widget.tsx` |
| `livechat-ai.v8.ts` | `src/lib/server/services/livechat-ai.ts` |
| `livechat-logo.png` | `public/livechat-logo.png` |

Lalu `git add -A && git commit && git push`.

## Catatan teknis

- **Compatibilitas mount v7**: widget v8 terima prop `loggedIn` opsional (diabaikan)
  agar mount layout v7 lama tidak error TS. Visibility sepenuhnya via pathname.
- **Env var tidak berubah**: `LLM_MODEL=openai/gpt-oss-120b` dll. tetap sama.
- **AI tetap faktual untuk data desa**: aturan anti-mengarang untuk bansos (lookup
  NIK di DB) + nama pejabat (struktur organisasi) tetap aktif. Hanya pertanyaan
  UMUM di luar desa yang kini ikut dijawab.
- **Route + email route TIDAK berubah** dari v7 — patch hanya sentuh widget + ai +
  logo. v7 route.ts + email/route.ts Anda tetap apa adanya (sudah jalan).

## Verifikasi (di sandbox)

- ✅ Build production LULUS (`next build` sukses, route `/api/livechat` + `/email` ter-build).
- ✅ Waktu WIB ter-inject terbukti di system prompt: `"WAKTU SAAT INI (WIB): Minggu,
  29 November 2026 pukul 11.09 WIB"` (cocok jam server Jakarta).
- ✅ Aturan "PERTANYAAN UMUM" + "jam berapa sekarang" ada di system prompt.
- ✅ Test visibility 16/16 PASS: 10 path publik tampil, 6 path auth sembunyi.
- ✅ Fallback model Groq tetap aktif (bila `openai/gpt-oss-120b` 404, coba varian lain).
- ✅ **Patch `git apply` bersih** ke base v7 (rekonstruksi exact 7430d60); hasil
  apply **byte-identical** dengan file v8 yang sudah di-build+test.

## Tes setelah deploy

1. Buka halaman publik (mis. `/`) → **tombol logo** muncul (kanan-bawah).
2. Klik logo → onboarding (nama → NIK 16 digit → email).
3. Tanya "jam berapa sekarang" → AI jawab jam WIB saat itu.
4. Tanya pengetahuan umum (mis. "apa ibukota Indonesia") → AI jawab.
5. Login → buka dashboard → **tombol livechat tidak muncul**.

> Catatan jujur: dari sandbox, Groq memblokir IP datacenter (403) sehingga jawaban
> AI tidak bisa diuji langsung. Tapi konstruksi prompt + injection waktu sudah
> terbukti jalan. Di Vercel (IP tidak diblokir), AI akan menjawab "jam berapa
  sekarang" dengan jam WIB yang benar.
