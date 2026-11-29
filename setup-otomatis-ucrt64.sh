#!/usr/bin/env bash
# =============================================================================
#  SETUP OTOMATIS APLIKASI PELAYANAN DESA + HAPUS FITUR LIVECHAT AGEN
#  Untuk UCRT64 / Git Bash / MSYS2 di Windows
#
#  Cara pakai:
#    1) Buka software UCRT64 (atau Git Bash)
#    2) cd ke folder tempat file ini berada
#    3) jalankan:  bash setup-otomatis-ucrt64.sh
#
#  Apa yang dilakukan script (semua otomatis berurutan):
#    [1]  Cek tool: git, node, npm
#    [2]  Tanya DATABASE_URL Neon (input sekali di awal)
#    [3]  Clone repo (atau pull update kalau sudah ada)
#    [4]  Hapus 5 file livechat agen (widget, 2 page dashboard, server action, setup script)
#    [5]  Revert prisma/schema.prisma (hapus 3 model Livechat*)
#    [6]  Revert src/app/(public)/layout.tsx (hapus import & pemakaian widget)
#    [7]  Verifikasi semua perubahan berhasil
#    [8]  Tulis file .env
#    [9]  npm install
#    [10] npx prisma generate
#    [11] npx prisma db push (sinkron skema ke Neon)
#    [12] Drop 3 tabel livechat agen orphan di Neon (lewat psql atau cetak instruksi)
#    [13] Tanya: jalankan dev server sekarang? (y/n)
# =============================================================================

set -euo pipefail

# ---------- warna ----------
RED=$'\033[0;31m'
GREEN=$'\033[0;32m'
YELLOW=$'\033[1;33m'
BLUE=$'\033[0;34m'
CYAN=$'\033[0;36m'
BOLD=$'\033[1m'
NC=$'\033[0m'

# ---------- konfigurasi ----------
REPO_URL="https://github.com/hermantia130804-ctrl/aplikasi-pelayanan-desa.git"
DEST_DIR="$HOME/Desktop/aplikasi-pelayanan-desa"
NEON_CONSOLE_URL="https://console.neon.tech/app/projects/wild-rice-18988594"

# ============================================================================
# DATABASE_URL PRESET (sudah diisi langsung supaya tidak perlu paste manual).
# Kalau password di-reset di Neon, ganti nilai di bawah ini dengan string baru.
# Source: Neon console -> project wild-rice-18988594 -> Dashboard -> Connection string (Pooled).
# PERINGATAN: JANGAN share file ini ke orang lain / GitHub karena berisi password.
# ============================================================================
DATABASE_URL_PRESET="postgresql://neondb_owner:npg_gKkLP60EZtpi@ep-odd-grass-b3poheaq-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"

# ---------- helper ----------
banner() {
    echo ""
    echo "${CYAN}${BOLD}================================================================${NC}"
    echo "${CYAN}${BOLD}  SETUP APLIKASI PELAYANAN DESA + HAPUS LIVECHAT AGEN${NC}"
    echo "${CYAN}${BOLD}  Environment: UCRT64 / Git Bash / MSYS2${NC}"
    echo "${CYAN}${BOLD}================================================================${NC}"
    echo ""
}

step() {
    echo ""
    echo "${BLUE}${BOLD}[$1]${NC} ${2}"
}

ok()    { echo "  ${GREEN}[OK]${NC} $1"; }
warn()  { echo "  ${YELLOW}[!]${NC} $1"; }
err()   { echo "  ${RED}[X]${NC} $1"; }
info()  { echo "  ${CYAN}[i]${NC} $1"; }
die()   { err "$1"; echo ""; exit 1; }

prompt() {
    # $1 = pertanyaan, $2 = default (opsional)
    local question="$1"
    local default="${2:-}"
    local answer
    if [ -n "$default" ]; then
        printf "%s [%s]: " "$question" "$default"
    else
        printf "%s: " "$question"
    fi
    read -r answer
    if [ -z "$answer" ] && [ -n "$default" ]; then
        echo "$default"
    else
        echo "$answer"
    fi
}

prompt_yesno() {
    # $1 = pertanyaan, $2 = default (y/n)
    local question="$1"
    local default="${2:-y}"
    local answer
    while true; do
        printf "%s [%s/%s]: " "$question" "$( [ "$default" = "y" ] && echo "Y" || echo "y" )" "$( [ "$default" = "n" ] && echo "N" || echo "n" )"
        read -r answer
        answer="${answer:-$default}"
        case "$answer" in
            y|Y|ya|Ya|YA|yes|Yes|YES) return 0 ;;
            n|N|no|No|NO|tidak|Tidak) return 1 ;;
            *) echo "  ${YELLOW}Jawab y/n${NC}" ;;
        esac
    done
}

# ---------- mulai ----------
banner

# =============================================================================
# [1] CEK TOOL
# =============================================================================
step "1/13" "Cek tool yang dibutuhkan (git, node, npm)..."

command -v git  >/dev/null 2>&1 || die "git belum terinstall. Install via: winget install --id Git.Git -e   (atau https://git-scm.com/download/win)"
command -v node >/dev/null 2>&1 || die "node belum terinstall. Install via: winget install --id OpenJS.NodeJS.LTS -e   (atau https://nodejs.org/)"
command -v npm  >/dev/null 2>&1 || die "npm belum terinstall (seharusnya ikut Node.js)."

GIT_VER=$(git --version)
NODE_VER=$(node --version)
NPM_VER=$(npm --version)
ok "git   : $GIT_VER"
ok "node  : $NODE_VER"
ok "npm  : $NPM_VER"

# =============================================================================
# [2] GUNAKAN DATABASE_URL PRESET
# =============================================================================
step "2/13" "Gunakan DATABASE_URL preset..."

# Pakai preset yang sudah di-hardcode di atas.
# Bisa di-override lewat env var DATABASE_URL kalau mau ganti tanpa edit script.
DATABASE_URL="${DATABASE_URL:-$DATABASE_URL_PRESET}"

if [ -z "$DATABASE_URL" ]; then
    die "DATABASE_URL kosong. Edit script ini di baris DATABASE_URL_PRESET=... atau set env var DATABASE_URL."
fi

# Bersihkan dari karakter sampah (jaga-jaga kalau ada yang edit manual)
DATABASE_URL=$(printf '%s' "$DATABASE_URL" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/^"//; s/"$//; s/^'\''//; s/'\''$//')

# Auto-fix prefix kalau hilang
case "$DATABASE_URL" in
    postgresql://*|postgres://*)
        : ;;
    neondb_owner:*|neondb_*:*|postgres_*:*)
        warn "Preset tidak diawali 'postgresql://'. Auto-tambahkan prefix."
        DATABASE_URL="postgresql://$DATABASE_URL"
        ;;
    *)
        die "Preset DATABASE_URL format tidak dikenali. Edit baris DATABASE_URL_PRESET di script."
        ;;
esac

# Validasi struktur
if ! printf '%s' "$DATABASE_URL" | grep -q '@'; then
    die "DATABASE_URL tidak valid: tidak ada '@' (pemisah user:password ke host)."
fi
if ! printf '%s' "$DATABASE_URL" | grep -q '/neondb'; then
    die "DATABASE_URL tidak valid: tidak ada '/neondb' (nama database)."
fi

HOST_PART=$(printf '%s' "$DATABASE_URL" | sed -E 's#.*@([^:/?]+).*#\1#')
if ! printf '%s' "$HOST_PART" | grep -qE '\.neon\.tech$'; then
    warn "Host preset tidak berakhiran '.neon.tech': $HOST_PART"
    warn "Pastikan nilai DATABASE_URL_PRESET di script benar."
fi

# Preview dengan password disensor
PREVIEW=$(printf '%s' "$DATABASE_URL" | sed -E 's#(postgresql?://[^:]+:)[^@]+@#\1***@#')
ok "DATABASE_URL preset siap dipakai (password disensor):"
echo "      $PREVIEW"
echo ""
info "Kalau ingin ganti DATABASE_URL, edit baris DATABASE_URL_PRESET di awal script ini,"
info "atau jalankan: DATABASE_URL='string_baru' bash setup-otomatis-ucrt64.sh"

# Tanya apakah langsung jalankan dev server setelah setup
echo ""
RUN_DEV=$(prompt_yesno "Jalankan 'npm run dev' otomatis di akhir setup?" "y" && echo y || echo n)

# =============================================================================
# [3] CLONE / UPDATE REPO
# =============================================================================
step "3/13" "Clone atau update repository..."

if [ -d "$DEST_DIR/.git" ]; then
    warn "Folder sudah ada: $DEST_DIR"
    if prompt_yesno "Update (git pull) saja dari repo GitHub?" "y"; then
        cd "$DEST_DIR"
        info "git pull origin main..."
        git pull origin main || die "git pull gagal."
        ok "Update selesai."
    else
        warn "Skip clone. Pakai folder yang ada."
        cd "$DEST_DIR"
    fi
else
    info "Clone dari $REPO_URL"
    info "Ke folder: $DEST_DIR"
    mkdir -p "$(dirname "$DEST_DIR")"
    git clone "$REPO_URL" "$DEST_DIR" || die "git clone gagal. Cek koneksi internet."
    cd "$DEST_DIR"
    ok "Clone selesai."
fi

COMMIT=$(git rev-parse --short HEAD)
info "Commit saat ini: $COMMIT ($(git log -1 --pretty=%s))"

# =============================================================================
# [4] HAPUS 5 FILE LIVECHAT AGEN
# =============================================================================
step "4/13" "Hapus 5 file livechat agen..."

deleted=0
for f in \
    "setup-livechat-petugas.js" \
    "src/components/livechat-petugas-widget.tsx" \
    "src/lib/server/actions/livechat-handoff.ts" \
    "src/app/(dashboard)/livechat-agents/page.tsx" \
    "src/app/(dashboard)/livechat-console/page.tsx"
do
    if [ -f "$f" ]; then
        rm -f "$f"
        ok "dihapus: $f"
        deleted=$((deleted + 1))
    else
        warn "tidak ada (mungkin sudah dihapus): $f"
    fi
done

# Hapus folder kosong
for d in "src/app/(dashboard)/livechat-agents" "src/app/(dashboard)/livechat-console"; do
    if [ -d "$d" ]; then
        rmdir "$d" 2>/dev/null && ok "folder dihapus: $d" || warn "folder tidak kosong, biarkan: $d"
    fi
done

info "Total file dihapus: $deleted"

# =============================================================================
# [5] REVERT prisma/schema.prisma
# =============================================================================
step "5/13" "Revert prisma/schema.prisma (hapus 3 model Livechat*)..."

SCHEMA="prisma/schema.prisma"
if [ ! -f "$SCHEMA" ]; then
    die "File tidak ada: $SCHEMA"
fi

# Backup dulu
cp "$SCHEMA" "$SCHEMA.bak"
info "Backup: $SCHEMA.bak"

# Hapus dari baris "// ===== Livechat -> Petugas" sampai akhir file
if grep -q "^// ===== Livechat -> Petugas" "$SCHEMA"; then
    # Pakai awk: cetak sampai ketemu marker, lalu stop
    awk '/^\/\/ ===== Livechat -> Petugas/{stop=1} !stop' "$SCHEMA.bak" > "$SCHEMA"
    # Hapus baris kosong berlebih di akhir
    sed -i -e :a -e '/^\n*$/{$d;N;ba}' "$SCHEMA"
    ok "3 model LivechatAgent/LivechatHandoffSession/LivechatHandoffMessage dihapus."
else
    warn "Marker '// ===== Livechat -> Petugas' tidak ditemukan. Mungkin sudah dihapus."
    # Cek dengan cara lain
    if grep -q "^model LivechatAgent " "$SCHEMA"; then
        err "Tabel LivechatAgent masih ada di schema tapi marker tidak ditemukan. Hapus manual."
        die "Periksa $SCHEMA"
    fi
fi

# Verifikasi
if grep -q "^model LivechatAgent \|model LivechatHandoffSession \|model LivechatHandoffMessage " "$SCHEMA"; then
    die "Verifikasi gagal: model Livechat masih ada di $SCHEMA"
else
    ok "Verifikasi: tidak ada model Livechat* di schema."
fi

LINES=$(wc -l < "$SCHEMA")
info "Skema sekarang $LINES baris (harusnya ~686)."

# =============================================================================
# [6] REVERT src/app/(public)/layout.tsx
# =============================================================================
step "6/13" "Revert src/app/(public)/layout.tsx..."

LAYOUT="src/app/(public)/layout.tsx"
if [ ! -f "$LAYOUT" ]; then
    die "File tidak ada: $LAYOUT"
fi

cp "$LAYOUT" "$LAYOUT.bak"
info "Backup: $LAYOUT.bak"

# Hapus baris import
sed -i '/^import { LivechatPetugasWidget } from "@\/components\/livechat-petugas-widget";$/d' "$LAYOUT"
ok "Import LivechatPetugasWidget dihapus."

# Hapus baris komentar widget + baris component <LivechatPetugasWidget />
sed -i '/{\/\* Widget Bicara dengan Petugas (livechat human handoff) \*\/}/d' "$LAYOUT"
sed -i '/<LivechatPetugasWidget \/>/d' "$LAYOUT"
ok "Pemakaian <LivechatPetugasWidget /> dihapus."

# Verifikasi
if grep -q "LivechatPetugasWidget" "$LAYOUT"; then
    die "Verifikasi gagal: masih ada referensi LivechatPetugasWidget di $LAYOUT"
else
    ok "Verifikasi: tidak ada referensi LivechatPetugasWidget di layout."
fi

# =============================================================================
# [7] VERIFIKASI TOTAL
# =============================================================================
step "7/13" "Verifikasi semua perubahan..."

# Cek di seluruh src/ tidak ada referensi agen
REMAIN=$(grep -rl "LivechatPetugasWidget\|livechat-handoff\|livechat-petugas\|LivechatAgent\|LivechatHandoff\|livechat_agent\|livechat_handoff\|livechat-agents\|livechat-console\|setup-livechat-petugas" src/ 2>/dev/null || true)
if [ -n "$REMAIN" ]; then
    warn "Masih ada referensi di file berikut:"
    echo "$REMAIN"
    warn "Periksa manual. Tapi lanjut setup dulu."
else
    ok "Tidak ada referensi agen tersisa di src/."
fi

# Cek file livechat AI publik TETAP ada
for keepfile in \
    "src/components/live-chat-widget.tsx" \
    "src/lib/server/services/livechat-ai.ts" \
    "src/app/api/livechat/route.ts" \
    "src/app/api/livechat/email/route.ts" \
    "public/livechat-logo.png"
do
    if [ -f "$keepfile" ]; then
        ok "tetap ada: $keepfile"
    else
        warn "tidak ada (seharusnya ada): $keepfile"
    fi
done

# =============================================================================
# [8] TULIS FILE .env
# =============================================================================
step "8/13" "Tulis file .env..."

ENV_FILE=".env"
if [ -f "$ENV_FILE" ]; then
    warn ".env sudah ada."
    if prompt_yesno "Overwrite dengan DATABASE_URL baru?" "n"; then
        cp "$ENV_FILE" "$ENV_FILE.bak.$(date +%s)"
        info "Backup: $ENV_FILE.bak.*"
        cat > "$ENV_FILE" <<EOF
DATABASE_URL="$DATABASE_URL"
RESEND_API_KEY=""
SOCIOMILE_USER=""
SOCIOMILE_PASS=""
BLOB_READ_WRITE_TOKEN=""
GEMINI_API_KEY=""
EOF
        ok ".env ditulis ulang."
    else
        # Cukup update DATABASE_URL saja
        if grep -q "^DATABASE_URL=" "$ENV_FILE"; then
            sed -i "s|^DATABASE_URL=.*|DATABASE_URL=\"$DATABASE_URL\"|" "$ENV_FILE"
            ok "DATABASE_URL di-update di .env yang ada."
        else
            echo "DATABASE_URL=\"$DATABASE_URL\"" >> "$ENV_FILE"
            ok "DATABASE_URL ditambahkan ke .env."
        fi
    fi
else
    cat > "$ENV_FILE" <<EOF
DATABASE_URL="$DATABASE_URL"
RESEND_API_KEY=""
SOCIOMILE_USER=""
SOCIOMILE_PASS=""
BLOB_READ_WRITE_TOKEN=""
GEMINI_API_KEY=""
EOF
    ok ".env dibuat."
fi

# =============================================================================
# [9] npm install
# =============================================================================
step "9/13" "Install dependencies (npm install)..."

info "Ini bisa 2-5 menit tergantung koneksi internet..."
npm install --no-audit --no-fund || die "npm install gagal."
ok "Dependencies terinstall."

# =============================================================================
# [10] prisma generate
# =============================================================================
step "10/13" "Generate Prisma Client..."

npx prisma generate || die "prisma generate gagal."
ok "Prisma Client di-generate."

# =============================================================================
# [11] prisma db push
# =============================================================================
step "11/13" "Push skema ke Neon (npx prisma db push)..."

info "Membuat/mengupdate tabel sesuai schema.prisma baru..."
if npx prisma db push --accept-data-loss 2>&1; then
    ok "Skema sinkron dengan Neon."
else
    err "prisma db push gagal. Cek format DATABASE_URL di .env"
    err "Isi .env saat ini:"
    cat .env | sed 's/PASSWORD=.*/PASSWORD=***/' | head -3
    die "Perbaiki lalu jalankan ulang script ini."
fi

# =============================================================================
# [12] DROP 3 TABEL LIVECHAT AGEN ORPHAN
# =============================================================================
step "12/13" "Bersihkan 3 tabel livechat agen orphan di Neon..."

# Buat file SQL untuk referensi user
cat > "drop_livechat_agen_tables.sql" <<'SQEOF'
-- Hapus tabel livechat agen orphan (dibuat oleh commit 2f6137c yang sudah direvert)
DROP TABLE IF EXISTS "livechat_handoff_message" CASCADE;
DROP TABLE IF EXISTS "livechat_handoff_session" CASCADE;
DROP TABLE IF EXISTS "livechat_agent" CASCADE;
SQEOF

# Coba jalankan via psql jika ada
if command -v psql >/dev/null 2>&1; then
    ok "psql tersedia."
    info "Menjalankan DROP TABLE via psql..."
    # Parse connection string ke format psql
    # Format: postgresql://USER:PASSWORD@HOST:PORT/DBNAME?params
    # psql butuh: -h HOST -U USER -d DBNAME (PASSWORD via PGPASSWORD env)
    PGPASSWORD=$(echo "$DATABASE_URL" | sed -E 's#postgresql?://[^:]+:([^@]+)@.*#\1#')
    PGHOST=$(echo "$DATABASE_URL" | sed -E 's#.*@([^:/]+).*#\1#')
    PGDB=$(echo "$DATABASE_URL" | sed -E 's#.*/([^?]+).*#\1#')
    PGUSER=$(echo "$DATABASE_URL" | sed -E 's#postgresql?://([^:]+):.*#\1#')

    export PGPASSWORD
    if psql -h "$PGHOST" -U "$PGUSER" -d "$PGDB" -c 'DROP TABLE IF EXISTS "livechat_handoff_message" CASCADE; DROP TABLE IF EXISTS "livechat_handoff_session" CASCADE; DROP TABLE IF EXISTS "livechat_agent" CASCADE;' 2>&1; then
        ok "3 tabel agen berhasil di-drop via psql."
    else
        warn "psql gagal. Anda bisa drop manual lewat Neon SQL Editor."
        info "SQL tersimpan di: drop_livechat_agen_tables.sql"
        info "Buka: $NEON_CONSOLE_URL/branches/br-noisy-glade-b3d1g0ls/sql-editor"
    fi
else
    warn "psql tidak terinstall."
    info "Drop tabel manual lewat Neon SQL Editor:"
    echo ""
    echo "  ${CYAN}1. Buka:${NC} $NEON_CONSOLE_URL/branches/br-noisy-glade-b3d1g0ls/sql-editor"
    echo "  ${CYAN}2. Copy isi file:${NC} drop_livechat_agen_tables.sql"
    echo "  ${CYAN}3. Paste di SQL Editor, klik Run.${NC}"
    echo ""
    if prompt_yesno "Sudah selesai drop tabel manual?" "y"; then
        ok "Lanjut."
    else
        warn "Anda bisa drop nanti. Tabel orphan tidak mengganggu aplikasi."
    fi
fi

# =============================================================================
# [13] JALANKAN DEV SERVER?
# =============================================================================
step "13/13" "Selesai. Jalankan dev server?"

echo ""
echo "${GREEN}${BOLD}================================================================${NC}"
echo "${GREEN}${BOLD}  SETUP SELESAI!${NC}"
echo "${GREEN}${BOLD}================================================================${NC}"
echo ""
echo "  Lokasi aplikasi : $DEST_DIR"
echo "  Commit dasar    : $COMMIT ($(git log -1 --pretty=%s))"
echo "  File .env       : $DEST_DIR/.env"
echo "  Backup file     : *.bak (schema.prisma.bak, layout.tsx.bak)"
echo "  SQL drop tabel  : $DEST_DIR/drop_livechat_agen_tables.sql"
echo ""

if [ "$RUN_DEV" = "y" ]; then
    echo "${CYAN}Menjalankan: npm run dev${NC}"
    echo "${CYAN}Aplikasi akan tersedia di: http://localhost:3000${NC}"
    echo "${CYAN}Tekan Ctrl+C untuk berhenti.${NC}"
    echo ""
    npm run dev
else
    echo "${YELLOW}Untuk menjalankan aplikasi nanti:${NC}"
    echo "  cd \"$DEST_DIR\""
    echo "  npm run dev"
    echo ""
    echo "${YELLOW}Atau build untuk production:${NC}"
    echo "  cd \"$DEST_DIR\""
    echo "  npm run build"
    echo "  npm run start"
    echo ""
fi
