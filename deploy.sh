#!/bin/bash
# ============================================================
# DEPLOY KK WARGA FIX  —  jalankan dari DALAM folder repo Anda
# ------------------------------------------------------------
# Cara pakai (3 pilihan, semuanya tanpa ngetik path manual):
#
#   A. Zip belum di-extract, ada di Desktop/Downloads:
#        cd ~/Desktop/aplikasi-pelayanan-desa   # repo Anda
#        bash deploy.sh                          # auto-cari zip
#
#   B. Sudah extract ke folder, kasih path foldernya:
#        cd ~/Desktop/aplikasi-pelayanan-desa
#        bash deploy.sh ~/Desktop/kk-warga-fix
#
#   C. Kasih path zip langsung:
#        cd ~/Desktop/aplikasi-pelayanan-desa
#        bash deploy.sh ~/Downloads/kk-warga-fix.zip
#
# Apa yang dilakukan script:
#   1. Cek apakah 2 file patch SUDAH ada di repo (ocr/legal terdeteksi)
#      -> kalau sudah, skip copy, langsung kasih git command.
#   2. Kalau belum: cari zip/folder paket (auto atau dari arg)
#      -> extract (kalau zip) -> copy 2 file ke repo.
#   3. Verifikasi patch masuk (grep "OCR A Extended" + "legal landscape").
#   4. Cetak perintah git add + commit + push siap pakai.
#
# File yang di-deploy: HANYA 2 (file lain di paket = test, tidak di-copy):
#   src/components/data-warga-dokumen.tsx
#   src/lib/server/actions/kk-warga-rt.ts
# ============================================================
set -e

HERE="$(pwd)"
ARG="${1:-}"
FILES=(src/components/data-warga-dokumen.tsx src/lib/server/actions/kk-warga-rt.ts)

echo "Repo saat ini : $HERE"
echo ""

# --- 0. Validasi: folder saat ini harus repo Next.js ---
if [ ! -d "$HERE/src" ]; then
  echo "ERROR: folder saat ini BUKAN repo Next.js (tidak ada folder src/)."
  echo "Jalankan: cd /path/ke/repo/anda   lalu: bash deploy.sh"
  exit 1
fi

# --- 1. Cek apakah patch SUDAH ada di repo ---
already=1
for f in "${FILES[@]}"; do
  [ -s "$HERE/$f" ] || already=0
done
if [ "$already" = "1" ] && grep -q "OCR A Extended" "$HERE/${FILES[0]}" 2>/dev/null \
                          && grep -q "legal landscape" "$HERE/${FILES[0]}" 2>/dev/null; then
  echo "CEK: 2 file patch SUDAH ada di repo (OCR A Extended + legal landscape terdeteksi)."
  echo "      Skip copy. Langsung commit (lihat bawah)."
  echo ""
  echo "Jalankan:"
  echo "  git add ${FILES[0]} ${FILES[1]}"
  echo "  git commit -m \"fix: KK Warga Legal landscape + OCR A Extended + nama sejajar\""
  echo "  git push"
  exit 0
fi

# --- 2. Cari sumber paket (zip / folder) ---
SRC=""
TMPEXTRACT=""
if [ -n "$ARG" ]; then
  if [ -f "$ARG" ]; then
    # zip file
    TMPEXTRACT="$(mktemp -d)"
    unzip -q "$ARG" -d "$TMPEXTRACT"
    # kalau di dalam zip ada folder kk-warga-fix/, masuk ke situ
    if [ -d "$TMPEXTRACT/kk-warga-fix" ]; then SRC="$TMPEXTRACT/kk-warga-fix"; else SRC="$TMPEXTRACT"; fi
    echo "Sumber        : zip $ARG (di-extract ke temp)"
  elif [ -d "$ARG" ]; then
    SRC="$ARG"
    echo "Sumber        : folder $ARG"
  else
    echo "ERROR: argumen bukan zip/folder yang valid: $ARG"
    exit 1
  fi
else
  echo "Mencari paket otomatis..."
  # cari zip di folder umum
  for cand in "$HERE/kk-warga-fix.zip" "$HOME/Downloads/kk-warga-fix.zip" "$HOME/Desktop/kk-warga-fix.zip"; do
    if [ -f "$cand" ]; then
      TMPEXTRACT="$(mktemp -d)"
      unzip -q "$cand" -d "$TMPEXTRACT"
      if [ -d "$TMPEXTRACT/kk-warga-fix" ]; then SRC="$TMPEXTRACT/kk-warga-fix"; else SRC="$TMPEXTRACT"; fi
      echo "Sumber        : zip $cand (di-extract)"
      break
    fi
  done
  # kalau belum ketemu, cari folder
  if [ -z "$SRC" ]; then
    for cand in "$HERE/kk-warga-fix" "$HOME/Downloads/kk-warga-fix" "$HOME/Desktop/kk-warga-fix"; do
      if [ -d "$cand" ]; then SRC="$cand"; echo "Sumber        : folder $cand"; break; fi
    done
  fi
fi

if [ -z "$SRC" ]; then
  echo ""
  echo "ERROR: paket kk-warga-fix tidak ketemu."
  echo "Letakkan kk-warga-fix.zip di Desktop/Downloads, atau kasih path:"
  echo "  bash deploy.sh ~/Desktop/kk-warga-fix.zip"
  echo "atau kalau sudah di-extract:"
  echo "  bash deploy.sh ~/Desktop/kk-warga-fix"
  exit 1
fi

# --- 3. Validasi sumber punya 2 file ---
for f in "${FILES[@]}"; do
  if [ ! -f "$SRC/$f" ]; then
    echo "ERROR: file sumber tidak ada: $SRC/$f"
    exit 1
  fi
done

# --- 4. Copy 2 file ke repo ---
mkdir -p "$HERE/src/components" "$HERE/src/lib/server/actions"
cp "$SRC/${FILES[0]}" "$HERE/${FILES[0]}"
cp "$SRC/${FILES[1]}" "$HERE/${FILES[1]}"
echo "Copy          : 2 file -> repo"
echo ""

# --- 5. Verifikasi patch masuk ---
ok=1
grep -q "OCR A Extended" "$HERE/${FILES[0]}" && echo "  OK  OCR A Extended terdeteksi di ${FILES[0]}" || { echo "  FAIL  OCR A Extended tidak ada"; ok=0; }
grep -q "legal landscape" "$HERE/${FILES[0]}" && echo "  OK  Legal landscape terdeteksi" || { echo "  FAIL  legal landscape tidak ada"; ok=0; }
grep -q "sig-space" "$HERE/${FILES[0]}" && echo "  OK  footer nama-sejajar (sig-space) terdeteksi" || { echo "  FAIL  sig-space tidak ada"; ok=0; }
grep -q "noKk.length < 6" "$HERE/${FILES[1]}" && echo "  OK  validasi noKk terdeteksi di ${FILES[1]}" || { echo "  WARN  validasi noKk tidak terdeteksi (mungkin versi lama)"; }

# --- 6. Bersih temp extract ---
if [ -n "$TMPEXTRACT" ] && [ -d "$TMPEXTRACT" ]; then rm -rf "$TMPEXTRACT"; fi

echo ""
echo "============================================================"
if [ "$ok" = "1" ]; then
  echo "DEPLOY BERHASIL. 2 file sudah di-copy + patch terverifikasi."
else
  echo "DEPLOY copy OK tapi ada warning di atas - cek dulu sebelum commit."
fi
echo ""
echo "Sekarang jalankan (di repo Anda):"
echo "  git add ${FILES[0]} ${FILES[1]}"
echo "  git commit -m \"fix: KK Warga Legal landscape + OCR A Extended + nama sejajar\""
echo "  git push"
echo ""
echo "Setelah push: Vercel/Netlify auto-build. Cek: login RT -> Dokumen -> KK Warga."
echo "============================================================"
