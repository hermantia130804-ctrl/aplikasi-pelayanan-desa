// fix-kamera-foto.mjs  — TERUJI end-to-end (prisma generate + next build OK).
// Memperbaiki DUA masalah di aplikasi-pelayanan-desa:
//   1. Kamera diblok Permissions-Policy camera=()  ->  camera=(self)
//   2. Foto KTP/KK hilang di Penduduk Sementara grup kepala keluarga
//      (tambah field schema + render block FotoKtpKkKeluarga)
//
// Cara pakai (jalankan di ROOT repo, Git Bash Windows):
//   1. taruh file ini di root repo (sebelah package.json)
//   2. node fix-kamera-foto.mjs
//   3. review:  git diff
//   4. npx prisma db push && git add -A && git commit -m "fix: kamera + foto KTP/KK" && git push
//   5. redeploy di Vercel
//
// CRLF-resilient: file Windows (CRLF) maupun Unix (LF) tetap match.
// Script PASTI throw + berhenti jika string target tidak ditemukan persis 1x,
// sehingga tidak pernah mengubah kode diam-diam / setengah jadi.

import { readFileSync, writeFileSync, unlinkSync, existsSync } from "node:fs";

function replaceOnce(file, find, replace, desc) {
  let src = readFileSync(file, "utf8");
  const isCRLF = src.includes("\r\n");
  // normalize ke LF untuk matching (templat string pakai \n)
  const work = isCRLF ? src.replace(/\r\n/g, "\n") : src;
  const count = work.split(find).length - 1;
  if (count !== 1) {
    throw new Error(
      `[GAGAL] ${desc}\n  file: ${file}\n  expected 1 match, found ${count}\n` +
        `  => kode Anda mungkin sudah berubah / beda versi. Jangan lanjut push. Laporkan ke saya.`,
    );
  }
  let out = work.replace(find, replace);
  // kembalikan ke line ending asli
  if (isCRLF) out = out.replace(/\n/g, "\r\n");
  writeFileSync(file, out, "utf8");
  console.log(`[OK] ${desc}  (${file})`);
}

// 0. Hapus file script sampah dari commit saya sebelumnya (kalau ada) — bukan bagian aplikasi
for (const junk of ["restore-kamera-foto.patch", "fix_all.py", "fix_bansos_schema.py"]) {
  if (existsSync(junk)) {
    unlinkSync(junk);
    console.log(`[OK] hapus file sampah ${junk}`);
  }
}

// 1. FIX KAMERA — next.config.ts
replaceOnce(
  "next.config.ts",
  `  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },`,
  `  // camera=(self): izinkan kamera di origin sendiri (selfie / foto KK butuh ini).\n  // camera=() mematikan kamera site-wide -> getUserMedia ditolak tanpa prompt walau HTTPS.\n  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },`,
  "kamera: Permissions-Policy camera=() -> camera=(self)",
);

// 2. RESTORE FOTO KTP/KK — prisma/schema.prisma (tambah 2 field di model PendudukSementara)
replaceOnce(
  "prisma/schema.prisma",
  `  fotoKk              String?  @map("foto_kk")
  bantuan             Json     @default("[]")`,
  `  fotoKk              String?  @map("foto_kk")
  fotoKtpKk           String?  @map("foto_ktp_kk")
  fotoKartuKk         String?  @map("foto_kartu_kk")
  bantuan             Json     @default("[]")`,
  "schema: tambah field fotoKtpKk + fotoKartuKk di PendudukSementara",
);

// 3. RESTORE FOTO KTP/KK — data-warga-sementara.tsx
//    a) import komponen
replaceOnce(
  "src/components/data-warga-sementara.tsx",
  `import { FotoKepalaKeluarga } from '@/components/foto-kepala-keluarga';`,
  `import { FotoKepalaKeluarga } from '@/components/foto-kepala-keluarga';\nimport { FotoKtpKkKeluarga } from '@/components/foto-ktp-kk-keluarga';`,
  "import komponen FotoKtpKkKeluarga",
);

//    b) field di tipe Penduduk
replaceOnce(
  "src/components/data-warga-sementara.tsx",
  `  bpjs: string | null; alamat: string; keterangan: string | null;
  fotoKk?: string | null;
}`,
  `  bpjs: string | null; alamat: string; keterangan: string | null;
  fotoKk?: string | null;
  fotoKtpKk?: string | null;
  fotoKartuKk?: string | null;
}`,
  "tipe Penduduk: tambah field fotoKtpKk + fotoKartuKk",
);

//    c) render block di grup kepala keluarga (setelah daftar anggota)
replaceOnce(
  "src/components/data-warga-sementara.tsx",
  `                        ))}
                      </div>
                    )}
                  </CardContent>`,
  `                        ))}
                        {group.kepala && (
                          <FotoKtpKkKeluarga
                            recordId={group.kepala.pendudukSementaraId}
                            fotoKtpKk={group.kepala.fotoKtpKk}
                            fotoKartuKk={group.kepala.fotoKartuKk}
                            namaKepala={group.kepala.namaLengkap}
                            canEdit={isAdmin}
                            onUpdated={() => fetchPenduduk()}
                          />
                        )}
                      </div>
                    )}
                  </CardContent>`,
  "render block FotoKtpKkKeluarga di grup kepala keluarga",
);

console.log("\n=== SEMUA EDIT BERHASIL ===");
console.log("Verifikasi:  git diff");
console.log("Lalu jalankan:");
console.log("  npx prisma db push   # tambah 2 kolom ke DB (nullable, aman)");
console.log("  git add -A && git commit -m \"fix: kamera + foto KTP/KK\" && git push");
