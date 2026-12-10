#!/usr/bin/env bash
#
# apply-minsos-bypass.sh
# ---------------------------------------------------------------------------
# Terapkan HANYA bypass limit 5 NIK MINSOS (2 file) di atas deploy 6a8049a.
#
# Cara kerja: ambil 2 file ini dari commit 0778134 (masih ada di history repo):
#   - src/lib/server/services/sociomile-bansos.ts
#   - src/lib/server/actions/cek-bansos-publik.ts
# Pakai 'git checkout 0778134 --' (bukan patch file) -> KEBAL masalah CRLF
# yg dulu bikin 'git apply' gagal di Windows Git Bash.
#
# Sudah diuji build: next build EXIT 0, hanya 2 file berubah, TIDAK sentuh
# schema.prisma -> tidak perlu 'npx prisma db push'.
#
# CARA PAKAI:
#   1. Simpan file ini di ROOT folder repo (sebelah package.json):
#        ~/Desktop/aplikasi-pelayanan-desa/apply-minsos-bypass.sh
#   2. Buka Git Bash, masuk folder repo:
#        cd ~/Desktop/aplikasi-pelayanan-desa
#   3. Jalankan:
#        bash apply-minsos-bypass.sh
#   4. Saat prompt "Push ke GitHub? [y/N]" -> tekan y utk push (Vercel auto-redeploy),
#      atau N utk review dulu lalu push manual: git push origin main
#
# KEMBALIKAN (REVERT) kalau tidak sesuai:
#        bash apply-minsos-bypass.sh revert
# ---------------------------------------------------------------------------

set -euo pipefail

REPO_FILES=(
  "src/lib/server/services/sociomile-bansos.ts"
  "src/lib/server/actions/cek-bansos-publik.ts"
)
SRC_COMMIT="0778134"
COMMIT_MSG="feat: bypass limit 5 NIK MINSOS (phone acak + hapus rate-limit aplikasi)"

# Pindah ke folder tempat script ini berada (root repo kalau disimpan benar).
cd "$(dirname "$0")"

# --- cek ini root repo (harus ada package.json & .git) ---
if [ ! -f package.json ] || [ ! -d .git ]; then
  echo "ERROR: jalankan dari ROOT folder repo (harus ada package.json & .git)."
  echo "       Simpan file ini di ~/Desktop/aplikasi-pelayanan-desa/ lalu:"
  echo "       cd ~/Desktop/aplikasi-pelayanan-desa && bash apply-minsos-bypass.sh"
  exit 1
fi

# ====================== MODE REVERT ======================
if [ "${1:-}" = "revert" ]; then
  echo "=== Mode REVERT: batalkan bypass MINSOS ==="
  git fetch origin
  git pull --ff-only origin main 2>/dev/null || true

  HASH=$(git log --oneline -30 | grep -iE "bypass limit 5 NIK MINSOS" | head -1 | awk '{print $1}')
  if [ -z "$HASH" ]; then
    echo "Tidak ketemu commit 'bypass limit 5 NIK MINSOS' (mungkin sudah di-revert)."
    echo "Commit terakhir:"
    git log --oneline -3
    exit 0
  fi

  echo "Commit bypass ditemukan: $HASH"
  echo "-> git revert $HASH --no-edit"
  git revert "$HASH" --no-edit
  echo "-> git push origin main"
  git push origin main
  echo ""
  echo "=== REVERT selesai & terpush. MINSOS bypass sudah dicabut. ==="
  exit 0
fi

# ====================== MODE APPLY (default) ======================
echo "=== Apply MINSOS bypass (2 file dari commit $SRC_COMMIT) ==="
echo ""

git fetch origin
BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [ "$BRANCH" != "main" ]; then
  echo "ERROR: harus di branch 'main' (sekarang: $BRANCH). Jalankan: git checkout main"
  exit 1
fi

# cek working tree bersih (abaikan file untracked seperti script ini sendiri)
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "ERROR: working tree kotor. Commit/stash perubahan lain dulu:"
  git status --short
  exit 1
fi

# fast-forward ke remote terbaru
git pull --ff-only origin main
echo "Base: $(git rev-parse --short HEAD) = $(git log --oneline -1)"
echo ""

# cek commit sumber ada di history
if ! git cat-file -e "${SRC_COMMIT}^{commit}" 2>/dev/null; then
  echo "ERROR: commit $SRC_COMMIT tidak ada di history lokal."
  echo "       Jalankan: git fetch origin --unshallow   (atau)   git pull origin main"
  exit 1
fi

# terapkan 2 file dari 0778134 (langsung staged, kebal CRLF)
git checkout "$SRC_COMMIT" -- "${REPO_FILES[@]}"

echo "=== 2 file diterapkan (staged). Review: ==="
git diff --cached --stat
echo ""
echo "Verifikasi bypass aktif:"
echo "  genPhone      : $(grep -c genPhone 'src/lib/server/services/sociomile-bansos.ts') (harus >=1)"
echo "  USER_PHONE tetap: $(grep -c 'USER_PHONE =' 'src/lib/server/services/sociomile-bansos.ts') (harus 0 = diganti phone acak)"
echo "  LIMIT = 5     : $(grep -c 'LIMIT = 5' 'src/lib/server/actions/cek-bansos-publik.ts') (harus 0 = rate-limit dihapus)"
echo ""

# commit
git commit -m "$COMMIT_MSG" --quiet
NEW_HASH=$(git rev-parse --short HEAD)
echo "Commit dibuat: $NEW_HASH"
git log --oneline -1
echo ""

# konfirmasi push
read -r -p "Push ke GitHub sekarang? (Vercel auto-redeploy ~2 menit) [y/N] " ans || ans=""
if [[ "$ans" =~ ^[Yy]$ ]]; then
  git push origin main
  echo ""
  echo "=== TERPUSH ke main. Tunggu Vercel ~2 menit, lalu test cek-bansos. ==="
else
  echo ""
  echo "Belum di-push. Push manual kapan saja:"
  echo "    git push origin main"
  echo "Atau batalkan commit ini (sebelum push):"
  echo "    git reset --hard origin/main"
fi

echo ""
echo "=== Cara REVERT kalau tidak sesuai ==="
echo "    bash apply-minsos-bypass.sh revert"
echo "    (manual: git revert $NEW_HASH --no-edit && git push origin main)"
