#!/usr/bin/env node
/**
 * fix-permohonan-bulk.js — Perbaikan menyeluruh untuk 8 issue:
 *
 * 1. Sembunyikan/hapus menu "Ajukan Cek Status Bansos" dari akun masyarakat+RT (sidebar).
 * 2. Hapus menu "Perbaikan Desil Saya" dari sidebar masyarakat+RT.
 * 3. Setelah ajukan cek-bansos, redirect ke /permohonan-saya (bukan /cek-bansos Sociomile).
 * 4. cekBansos masuk ke permohonan-saya (query + render + menu ajukan + badge SELESAI).
 * 5. Gambar dokumen tampil di 9 menu kelola permohonan (ZoomableImage: tampil+klik besar+download)
 *    + perbaiki route /api/berkas + /api/berkas-kk (inline disposition + token optional + ?download=1).
 * 6,7. Error "Cannot read properties of undefined (reading 'preprocessor')" — date-fns locale
 *    rusak di server bundle. Fix root: serverExternalPackages:["date-fns"] di next.config
 *    + guard idLocale di 2 halaman yg crash.
 *
 * Idempoten. Jalankan di root repo. Tidak auto-push.
 */
const fs = require("fs");
const path = require("path");
const ROOT = process.cwd();
let ok = 0, skip = 0, fail = 0;

function edit(file, oldStr, newStr, label) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) { console.log("x MISSING " + file + " — " + label); fail++; return; }
  let c = fs.readFileSync(p, "utf8");
  const isDelete = (newStr === "");
  // Idempotency: penambahan/penggantian -> kalau newStr sudah ada, skip.
  if (!isDelete && newStr !== oldStr && c.includes(newStr)) { console.log("- " + file + ": sudah diterapkan — " + label); skip++; return; }
  // Idempotency: penghapusan -> kalau oldStr sudah tidak ada, skip.
  if (isDelete && !c.includes(oldStr)) { console.log("- " + file + ": sudah terhapus — " + label); skip++; return; }
  if (!c.includes(oldStr)) { console.log("x NOT FOUND in " + file + " — " + label); fail++; return; }
  c = c.replace(oldStr, newStr);
  fs.writeFileSync(p, c, "utf8");
  console.log("v " + file + " — " + label); ok++;
}
function rm(file) {
  const p = path.join(ROOT, file);
  if (fs.existsSync(p)) { fs.unlinkSync(p); console.log("v deleted " + file); ok++; }
  else { console.log("- " + file + " sudah tidak ada"); skip++; }
}
const L = (a) => a.join("\n");

console.log("=== fix-permohonan-bulk.js ===\n");

// ── 6,7 (ROOT CAUSE preprocessor): next.config.ts ──
edit("next.config.ts",
  L([
    "  experimental: {",
    "    serverActions: {",
    "      bodySizeLimit: \"10mb\",",
    "    },",
    "  },",
  ]),
  L([
    "  experimental: {",
    "    serverActions: {",
    "      bodySizeLimit: \"10mb\",",
    "    },",
    "    serverExternalPackages: [\"date-fns\"],",
    "  },",
  ]),
  "tambah serverExternalPackages date-fns (fix preprocessor crash)");

// ── 1,2: menu.ts — hapus 2 item ──
edit("src/constants/menu.ts",
  '        { name: "Perbaikan Desil Saya", url: "/perbaikan-desil", icon: IconListDetails, roles: RU },\n',
  "",
  "hapus menu Perbaikan Desil Saya (issue 2)");
edit("src/constants/menu.ts",
  '        { name: "Ajukan Cek Status Bansos", url: PATHS.CEK_BANSOS_CREATE, icon: IconChartBar, roles: RU },\n',
  "",
  "hapus menu Ajukan Cek Status Bansos dari sidebar (issue 1)");
rm("src/menu.ts"); // stale duplicate, tidak diimport siapa pun

// ── 3: cek-bansos-form.tsx — redirect ──
edit("src/components/cek-bansos-form.tsx",
  '        router.push("/cek-bansos");',
  '        router.push("/permohonan-saya");',
  "redirect setelah ajukan -> /permohonan-saya (issue 3)");

// ── 4a: permohonan-saya.ts service — tambah cekBansos ──
edit("src/lib/server/services/permohonan-saya.ts",
  L([
    "  const [ktp, skl, sktm, skk, sku, skd, pindah, kk, perbaikanDesil] = await Promise.all([",
    "    prisma.permohonanKTP.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKL.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKTM.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKK.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKU.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKD.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanPindah.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanKK.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.perbaikanDesil.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "  ]);",
    "  return { ktp, skl, sktm, skk, sku, skd, pindah, kk, perbaikanDesil };",
  ]),
  L([
    "  const [ktp, skl, sktm, skk, sku, skd, pindah, kk, perbaikanDesil, cekBansos] = await Promise.all([",
    "    prisma.permohonanKTP.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKL.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKTM.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKK.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKU.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanSKD.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanPindah.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.permohonanKK.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.perbaikanDesil.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "    prisma.cekBansos.findMany({ where: { userId }, orderBy: { createdAt: \"desc\" } }),",
    "  ]);",
    "  return { ktp, skl, sktm, skk, sku, skd, pindah, kk, perbaikanDesil, cekBansos };",
  ]),
  "tambah cekBansos ke query permohonan-saya (issue 4)");

// ── 4b: permohonan-saya/page.tsx — badge SELESAI + ajukanMenu + destructure + items ──
edit("src/app/(modules)/permohonan-saya/page.tsx",
  L([
    "const statusConfig: Record<string, { label: string; className: string }> = {",
    "    DIAJUKAN: { label: \"Menunggu Proses\", className: \"bg-yellow-100 text-yellow-800 hover:bg-yellow-100\" },",
    "    DISETUJUI: { label: \"Disetujui\", className: \"bg-green-100 text-green-800 hover:bg-green-100\" },",
    "    DITOLAK: { label: \"Ditolak\", className: \"bg-red-100 text-red-800 hover:bg-red-100\" },",
    "};",
  ]),
  L([
    "const statusConfig: Record<string, { label: string; className: string }> = {",
    "    DIAJUKAN: { label: \"Menunggu Proses\", className: \"bg-yellow-100 text-yellow-800 hover:bg-yellow-100\" },",
    "    DISETUJUI: { label: \"Disetujui\", className: \"bg-green-100 text-green-800 hover:bg-green-100\" },",
    "    SELESAI: { label: \"Selesai\", className: \"bg-green-100 text-green-800 hover:bg-green-100\" },",
    "    DITOLAK: { label: \"Ditolak\", className: \"bg-red-100 text-red-800 hover:bg-red-100\" },",
    "};",
  ]),
  "tambah badge SELESAI (issue 4)");
edit("src/app/(modules)/permohonan-saya/page.tsx",
  L([
    "    { label: \"Ajukan Perbaikan Desil\", url: \"/perbaikan-desil/tambah\" },",
    "];",
  ]),
  L([
    "    { label: \"Ajukan Perbaikan Desil\", url: \"/perbaikan-desil/tambah\" },",
    "    { label: \"Ajukan Cek Status Bansos\", url: \"/cek-bansos/tambah\" },",
    "];",
  ]),
  "tambah menu Ajukan Cek Status Bansos di permohonan-saya (issue 4)");
edit("src/app/(modules)/permohonan-saya/page.tsx",
  "    const { ktp, skl, sktm, skk, sku, skd, pindah, kk, perbaikanDesil } = await findPermohonanSaya(session.user.userId);",
  "    const { ktp, skl, sktm, skk, sku, skd, pindah, kk, perbaikanDesil, cekBansos } = await findPermohonanSaya(session.user.userId);",
  "destructure cekBansos (issue 4)");
edit("src/app/(modules)/permohonan-saya/page.tsx",
  "        ...perbaikanDesil.map((k) => ({ jenis: \"Perbaikan Desil\", status: k.statusPermohonan, nomor: k.nomorPermohonan, nama: k.namaKk, createdAt: k.createdAt, catatan: k.catatan, detailUrl: `/perbaikan-desil` })),",
  L([
    "        ...perbaikanDesil.map((k) => ({ jenis: \"Perbaikan Desil\", status: k.statusPermohonan, nomor: k.nomorPermohonan, nama: k.namaKk, createdAt: k.createdAt, catatan: k.catatan, detailUrl: `/perbaikan-desil` })),",
    "        ...cekBansos.map((k) => ({ jenis: \"Cek Status Bansos\", status: k.statusPermohonan, nomor: k.nomorPermohonan, nama: k.namaKepalaKeluarga, createdAt: k.createdAt, catatan: k.catatan, detailUrl: `/cek-bansos/${k.cekBansosId}` })),",
  ]),
  "tambah mapping cekBansos ke items (issue 4)");

// ── 6,7 (GUARD): kelola-perbaikan-desil/[id] ──
edit("src/app/(modules)/kelola-perbaikan-desil/[id]/page.tsx",
  L([
    "import { format } from \"date-fns\";",
    "import { id } from \"date-fns/locale\";",
    "",
    "export const dynamic = \"force-dynamic\";",
  ]),
  L([
    "import { format } from \"date-fns\";",
    "import { id } from \"date-fns/locale\";",
    "import { ZoomableImage } from \"@/components/zoomable-image\";",
    "",
    "// Guard: di server bundle Next, named export `id` dari date-fns/locale bisa rusak",
    "// (tidak punya .localize) -> format() crash 'preprocessor'. Fix utama ada di next.config",
    "// (serverExternalPackages date-fns); guard ini sabuk-pengaman.",
    "const idLocale = id && typeof id === \"object\" && \"localize\" in id ? id : undefined;",
    "",
    "export const dynamic = \"force-dynamic\";",
  ]),
  "import ZoomableImage + guard idLocale (issue 5,6,7)");
edit("src/app/(modules)/kelola-perbaikan-desil/[id]/page.tsx",
  "format(d.createdAt, \"dd MMMM yyyy HH:mm\", { locale: id })",
  "format(d.createdAt, \"dd MMMM yyyy HH:mm\", { locale: idLocale })",
  "pakai idLocale (issue 6,7)");
edit("src/app/(modules)/kelola-perbaikan-desil/[id]/page.tsx",
  L([
    "                                <div className=\"grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5\">",
    "                                    {urls.map((_, i) => (",
    "                                        <a key={i} href={`/api/berkas-desil?id=${d.perbaikanDesilId}&i=${i}`} target=\"_blank\" rel=\"noopener noreferrer\">",
    "                                            {/* eslint-disable-next-line @next/next/no-img-element */}",
    "                                            <img",
    "                                                src={`/api/berkas-desil?id=${d.perbaikanDesilId}&i=${i}`}",
    "                                                alt={`Foto rumah ${i + 1}`}",
    "                                                className=\"h-28 w-full rounded-lg border object-cover\"",
    "                                            />",
    "                                        </a>",
    "                                    ))}",
    "                                </div>",
    "                                <div className=\"mt-4 flex flex-wrap gap-2\">",
    "                                    {urls.map((_, i) => (",
    "                                        <a",
    "                                            key={i}",
    "                                            href={`/api/berkas-desil?id=${d.perbaikanDesilId}&i=${i}&download=1`}",
    "                                            download",
    "                                            className=\"rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted\"",
    "                                        >",
    "                                            ⬇ Unduh Foto {i + 1}",
    "                                        </a>",
    "                                    ))}",
    "                                </div>",
  ]),
  L([
    "                                <div className=\"grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5\">",
    "                                    {urls.map((_, i) => (",
    "                                        <ZoomableImage key={i} src={`/api/berkas-desil?id=${d.perbaikanDesilId}&i=${i}`} alt={`Foto rumah ${i + 1}`} className=\"h-28 w-full rounded-lg border object-cover\" downloadable downloadName={`foto-rumah-${i + 1}.jpg`} />",
    "                                    ))}",
    "                                </div>",
  ]),
  "foto rumah -> ZoomableImage (klik besar + download) (issue 5)");

// ── 6,7 (GUARD): kelola-cek-bansos/[id] ──
edit("src/app/(modules)/kelola-cek-bansos/[id]/page.tsx",
  L([
    "import { id } from \"date-fns/locale\";",
    "import { ZoomableImage } from \"@/components/zoomable-image\";",
    "",
    "export const dynamic = \"force-dynamic\";",
  ]),
  L([
    "import { id } from \"date-fns/locale\";",
    "import { ZoomableImage } from \"@/components/zoomable-image\";",
    "",
    "const idLocale = id && typeof id === \"object\" && \"localize\" in id ? id : undefined;",
    "",
    "export const dynamic = \"force-dynamic\";",
  ]),
  "guard idLocale (issue 6,7)");
edit("src/app/(modules)/kelola-cek-bansos/[id]/page.tsx",
  "format(d.createdAt, \"dd MMMM yyyy HH:mm\", { locale: id })",
  "format(d.createdAt, \"dd MMMM yyyy HH:mm\", { locale: idLocale })",
  "pakai idLocale (issue 6,7)");

// ── 5: /api/berkas — token optional + inline disposition + ?download=1 ──
edit("src/app/api/berkas/route.ts",
  L([
    "    const token = process.env.BLOB_READ_WRITE_TOKEN ?? \"\";",
    "    if (!token) return NextResponse.json({ error: \"Konfigurasi storage belum ada\" }, { status: 500 });",
    "",
    "    const upstream = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });",
  ]),
  L([
    "    // Dokumen disimpan di Vercel Blob public (BLOB_PUBLIC_BLOB_READ_WRITE_TOKEN).",
    "    // Token BLOB_READ_WRITE_TOKEN mungkin tidak ada -> jangan 500; fetch tetap jalan",
    "    // untuk blob public (Authorization optional).",
    "    const token = process.env.BLOB_READ_WRITE_TOKEN;",
    "    const upHeaders: Record<string, string> = {};",
    "    if (token) upHeaders.Authorization = `Bearer ${token}`;",
    "    const upstream = await fetch(url, { headers: upHeaders });",
  ]),
  "token optional (fix 500) (issue 5)");
edit("src/app/api/berkas/route.ts",
  L([
    "    return new NextResponse(upstream.body, {",
    "      headers: {",
    "        \"Content-Type\": safeMime,",
    "        \"Content-Disposition\": `attachment; filename=\"${filename}\"`,",
    "        \"Cache-Control\": \"private, max-age=300\",",
    "      },",
    "    });",
  ]),
  L([
    "    // Default inline (biar <img>/ZoomableImage tampil). ?download=1 -> attachment.",
    "    const wantDownload = req.nextUrl.searchParams.get(\"download\") === \"1\";",
    "    const disposition = wantDownload",
    "      ? `attachment; filename=\"${filename}\"`",
    "      : `inline; filename=\"${filename}\"`;",
    "    return new NextResponse(upstream.body, {",
    "      headers: {",
    "        \"Content-Type\": safeMime,",
    "        \"Content-Disposition\": disposition,",
    "        \"Cache-Control\": \"private, max-age=300\",",
    "      },",
    "    });",
  ]),
  "inline disposition + ?download=1 (issue 5)");

// ── 5: /api/berkas-kk — sama ──
edit("src/app/api/berkas-kk/route.ts",
  L([
    "    const token = process.env.BLOB_READ_WRITE_TOKEN ?? \"\";",
    "    if (!token) return NextResponse.json({ error: \"Konfigurasi storage belum ada\" }, { status: 500 });",
    "",
    "    const upstream = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });",
  ]),
  L([
    "    const token = process.env.BLOB_READ_WRITE_TOKEN;",
    "    const upHeaders: Record<string, string> = {};",
    "    if (token) upHeaders.Authorization = `Bearer ${token}`;",
    "    const upstream = await fetch(url, { headers: upHeaders });",
  ]),
  "token optional (fix 500) (issue 5)");
edit("src/app/api/berkas-kk/route.ts",
  L([
    "    return new NextResponse(upstream.body, {",
    "      headers: {",
    "        \"Content-Type\": safeMime,",
    "        \"Content-Disposition\": `attachment; filename=\"${filename}\"`,",
    "        \"Cache-Control\": \"private, max-age=300\",",
    "      },",
    "    });",
  ]),
  L([
    "    const wantDownload = req.nextUrl.searchParams.get(\"download\") === \"1\";",
    "    const disposition = wantDownload",
    "      ? `attachment; filename=\"${filename}\"`",
    "      : `inline; filename=\"${filename}\"`;",
    "    return new NextResponse(upstream.body, {",
    "      headers: {",
    "        \"Content-Type\": safeMime,",
    "        \"Content-Disposition\": disposition,",
    "        \"Cache-Control\": \"private, max-age=300\",",
    "      },",
    "    });",
  ]),
  "inline disposition + ?download=1 (issue 5)");

// ── 5: permohonan-ktp-detail.tsx — ZoomableImage di DetailFile ──
edit("src/components/permohonan-ktp-detail.tsx",
  'import { PermohonanKTPFollowUpModal } from "./permohonan-ktp-follow-up-modal";',
  L([
    'import { PermohonanKTPFollowUpModal } from "./permohonan-ktp-follow-up-modal";',
    'import { ZoomableImage } from "@/components/zoomable-image";',
  ]),
  "import ZoomableImage (issue 5)");
edit("src/components/permohonan-ktp-detail.tsx",
  L([
    "function DetailFile({ label, url }: { label: string; url?: string }) {",
    "  return (",
    "    <div className=\"flex flex-col gap-0.5\">",
    "      <span className=\"text-xs text-gray-500\">{label}</span>",
    "      {url ? (",
    "        <a",
    "          href={url}",
    "          target=\"_blank\"",
    "          rel=\"noopener noreferrer\"",
    "          className=\"flex items-center gap-1 text-blue-600 hover:underline text-sm font-medium\"",
    "        >",
    "          <FileCheck2 className=\"w-4 h-4\" />",
    "          Lihat Dokumen",
    "        </a>",
    "      ) : (",
    "        <span className=\"text-gray-400 text-sm\">-</span>",
    "      )}",
    "    </div>",
    "  );",
    "}",
  ]),
  L([
    "function DetailFile({ label, url }: { label: string; url?: string }) {",
    "  return (",
    "    <div className=\"flex flex-col gap-1\">",
    "      <span className=\"text-xs text-gray-500\">{label}</span>",
    "      {url ? (",
    "        <ZoomableImage src={url} alt={label} className=\"h-40 w-full rounded-lg border object-cover\" downloadable downloadName={`${label}.jpg`} />",
    "      ) : (",
    "        <span className=\"text-gray-400 text-sm\">-</span>",
    "      )}",
    "    </div>",
    "  );",
    "}",
  ]),
  "DetailFile -> ZoomableImage (issue 5)");

// ── 5: permohonan-skl-detail.tsx ──
edit("src/components/permohonan-skl-detail.tsx",
  'import { PermohonanSKLUpdateStatusModal } from "./permohonan-skl-update-status-modal";',
  L([
    'import { PermohonanSKLUpdateStatusModal } from "./permohonan-skl-update-status-modal";',
    'import { ZoomableImage } from "@/components/zoomable-image";',
  ]),
  "import ZoomableImage (issue 5)");
edit("src/components/permohonan-skl-detail.tsx",
  L([
    "function DetailFile({ label, url }: { label: string; url?: string }) {",
    "  return (",
    "    <div className=\"flex flex-col space-y-2\">",
    "      <dt className=\"text-sm font-medium text-muted-foreground\">{label}</dt>",
    "      <dd className=\"text-sm\">",
    "        {url ? (",
    "          <a",
    "            href={url}",
    "            target=\"_blank\"",
    "            rel=\"noopener noreferrer\"",
    "            className=\"inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 hover:underline\"",
    "          >",
    "            <FileCheck2 className=\"h-4 w-4\" />",
    "            Lihat Dokumen",
    "          </a>",
    "        ) : (",
    "          <span className=\"text-muted-foreground\">Tidak ada dokumen</span>",
    "        )}",
    "      </dd>",
    "    </div>",
    "  );",
    "}",
  ]),
  L([
    "function DetailFile({ label, url }: { label: string; url?: string }) {",
    "  return (",
    "    <div className=\"flex flex-col space-y-2\">",
    "      <dt className=\"text-sm font-medium text-muted-foreground\">{label}</dt>",
    "      <dd>",
    "        {url ? (",
    "          <ZoomableImage src={url} alt={label} className=\"h-40 w-full rounded-lg border object-cover\" downloadable downloadName={`${label}.jpg`} />",
    "        ) : (",
    "          <span className=\"text-muted-foreground text-sm\">Tidak ada dokumen</span>",
    "        )}",
    "      </dd>",
    "    </div>",
    "  );",
    "}",
  ]),
  "DetailFile -> ZoomableImage (issue 5)");

// ── 5: permohonan-skd-detail.tsx ──
edit("src/components/permohonan-skd-detail.tsx",
  'import { PermohonanSKDFollowUpModal } from "./permohonan-skd-follow-up-modal";',
  L([
    'import { PermohonanSKDFollowUpModal } from "./permohonan-skd-follow-up-modal";',
    'import { ZoomableImage } from "@/components/zoomable-image";',
  ]),
  "import ZoomableImage (issue 5)");
edit("src/components/permohonan-skd-detail.tsx",
  L([
    "        {/* Dokumen */}",
    "        <Card>",
    "          <CardHeader>",
    "            <CardTitle>Dokumen Pendukung</CardTitle>",
    "          </CardHeader>",
    "          <CardContent className=\"space-y-4\">",
    "            {permohonan.dokumenKK && (",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KK</label>",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKK`} target=\"_blank\" rel=\"noopener noreferrer\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Dokumen KK",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              </div>",
    "            )}",
    "",
    "            {permohonan.dokumenKTP && (",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KTP</label>",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKTP`} target=\"_blank\" rel=\"noopener noreferrer\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Dokumen KTP",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              </div>",
    "            )}",
    "",
    "            {permohonan.dokumenSP && (",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Surat Pengantar</label>",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenSP`} target=\"_blank\" rel=\"noopener noreferrer\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Surat Pengantar",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              </div>",
    "            )}",
    "",
    "            {!permohonan.dokumenKK && !permohonan.dokumenKTP && !permohonan.dokumenSP && (",
    "              <p className=\"text-sm text-muted-foreground\">Tidak ada dokumen yang diunggah.</p>",
    "            )}",
    "          </CardContent>",
    "        </Card>",
  ]),
  L([
    "        {/* Dokumen */}",
    "        <Card>",
    "          <CardHeader>",
    "            <CardTitle>Dokumen Pendukung</CardTitle>",
    "          </CardHeader>",
    "          <CardContent className=\"space-y-4\">",
    "            <div className=\"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4\">",
    "              {permohonan.dokumenKK && (",
    "                <div>",
    "                  <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KK</label>",
    "                  <ZoomableImage src={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKK`} alt=\"Dokumen KK\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-KK.jpg\" />",
    "                </div>",
    "              )}",
    "              {permohonan.dokumenKTP && (",
    "                <div>",
    "                  <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KTP</label>",
    "                  <ZoomableImage src={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenKTP`} alt=\"Dokumen KTP\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-KTP.jpg\" />",
    "                </div>",
    "              )}",
    "              {permohonan.dokumenSP && (",
    "                <div>",
    "                  <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Surat Pengantar</label>",
    "                  <ZoomableImage src={`/api/berkas?jenis=skd&id=${permohonan.permohonanSKDId}&field=dokumenSP`} alt=\"Dokumen Surat Pengantar\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-Surat-Pengantar.jpg\" />",
    "                </div>",
    "              )}",
    "            </div>",
    "            {!permohonan.dokumenKK && !permohonan.dokumenKTP && !permohonan.dokumenSP && (",
    "              <p className=\"text-sm text-muted-foreground\">Tidak ada dokumen yang diunggah.</p>",
    "            )}",
    "          </CardContent>",
    "        </Card>",
  ]),
  "Dokumen -> grid ZoomableImage (issue 5)");

// ── 5: permohonan-sktm-detail.tsx ──
edit("src/components/permohonan-sktm-detail.tsx",
  'import { PermohonanSKTMUpdateStatusModal } from "./permohonan-sktm-update-status-modal";',
  L([
    'import { PermohonanSKTMUpdateStatusModal } from "./permohonan-sktm-update-status-modal";',
    'import { ZoomableImage } from "@/components/zoomable-image";',
  ]),
  "import ZoomableImage (issue 5)");
edit("src/components/permohonan-sktm-detail.tsx",
  L([
    "          <div className=\"grid grid-cols-1 md:grid-cols-3 gap-4\">",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KK</label>",
    "              {dokumenKK ? (",
    "                <div className=\"mt-2\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKK`} target=\"_blank\">",
    "                      <ExternalLinkIcon className=\"h-4 w-4 mr-2\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-sm text-muted-foreground mt-2\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KTP</label>",
    "              {dokumenKTP ? (",
    "                <div className=\"mt-2\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKTP`} target=\"_blank\">",
    "                      <ExternalLinkIcon className=\"h-4 w-4 mr-2\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-sm text-muted-foreground mt-2\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Pengantar</label>",
    "              {dokumenPengantar ? (",
    "                <div className=\"mt-2\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenPengantar`} target=\"_blank\">",
    "                      <ExternalLinkIcon className=\"h-4 w-4 mr-2\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-sm text-muted-foreground mt-2\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "          </div>",
  ]),
  L([
    "          <div className=\"grid grid-cols-1 md:grid-cols-3 gap-4\">",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KK</label>",
    "              {dokumenKK ? (",
    "                <ZoomableImage src={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKK`} alt=\"Dokumen KK\" className=\"mt-2 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-KK.jpg\" />",
    "              ) : (",
    "                <p className=\"text-sm text-muted-foreground mt-2\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KTP</label>",
    "              {dokumenKTP ? (",
    "                <ZoomableImage src={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenKTP`} alt=\"Dokumen KTP\" className=\"mt-2 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-KTP.jpg\" />",
    "              ) : (",
    "                <p className=\"text-sm text-muted-foreground mt-2\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Pengantar</label>",
    "              {dokumenPengantar ? (",
    "                <ZoomableImage src={`/api/berkas?jenis=sktm&id=${permohonanSKTM.permohonanSKTMId}&field=dokumenPengantar`} alt=\"Dokumen Pengantar\" className=\"mt-2 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-Pengantar.jpg\" />",
    "              ) : (",
    "                <p className=\"text-sm text-muted-foreground mt-2\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "          </div>",
  ]),
  "Dokumen -> grid ZoomableImage (issue 5)");

// ── 5: permohonan-sku-detail.tsx ──
edit("src/components/permohonan-sku-detail.tsx",
  'import { PermohonanSKUFollowUpModal } from "./permohonan-sku-follow-up-modal";',
  L([
    'import { PermohonanSKUFollowUpModal } from "./permohonan-sku-follow-up-modal";',
    'import { ZoomableImage } from "@/components/zoomable-image";',
  ]),
  "import ZoomableImage (issue 5)");
edit("src/components/permohonan-sku-detail.tsx",
  L([
    "          <CardContent className=\"space-y-4\">",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">",
    "                Dokumen Kartu Keluarga",
    "              </label>",
    "              {permohonan.dokumenKK ? (",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKK`} target=\"_blank\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-muted-foreground\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">",
    "                Dokumen KTP",
    "              </label>",
    "              {permohonan.dokumenKTP ? (",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKTP`} target=\"_blank\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-muted-foreground\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">",
    "                Dokumen Surat Pengantar",
    "              </label>",
    "              {permohonan.dokumenSP ? (",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenSP`} target=\"_blank\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-muted-foreground\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "            <div>",
    "              <label className=\"text-sm font-medium text-muted-foreground\">",
    "                Dokumen Usaha",
    "              </label>",
    "              {permohonan.dokumenUsaha ? (",
    "                <div className=\"mt-1\">",
    "                  <Button variant=\"outline\" size=\"sm\" asChild>",
    "                    <Link href={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenUsaha`} target=\"_blank\">",
    "                      <ExternalLink className=\"mr-2 h-4 w-4\" />",
    "                      Lihat Dokumen",
    "                    </Link>",
    "                  </Button>",
    "                </div>",
    "              ) : (",
    "                <p className=\"text-muted-foreground\">Tidak ada dokumen</p>",
    "              )}",
    "            </div>",
    "          </CardContent>",
  ]),
  L([
    "          <CardContent className=\"space-y-4\">",
    "            <div className=\"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4\">",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Kartu Keluarga</label>",
    "                {permohonan.dokumenKK ? (",
    "                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKK`} alt=\"Dokumen KK\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-KK.jpg\" />",
    "                ) : (",
    "                  <p className=\"text-muted-foreground mt-1\">Tidak ada dokumen</p>",
    "                )}",
    "              </div>",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen KTP</label>",
    "                {permohonan.dokumenKTP ? (",
    "                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenKTP`} alt=\"Dokumen KTP\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-KTP.jpg\" />",
    "                ) : (",
    "                  <p className=\"text-muted-foreground mt-1\">Tidak ada dokumen</p>",
    "                )}",
    "              </div>",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Surat Pengantar</label>",
    "                {permohonan.dokumenSP ? (",
    "                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenSP`} alt=\"Dokumen Surat Pengantar\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-Surat-Pengantar.jpg\" />",
    "                ) : (",
    "                  <p className=\"text-muted-foreground mt-1\">Tidak ada dokumen</p>",
    "                )}",
    "              </div>",
    "              <div>",
    "                <label className=\"text-sm font-medium text-muted-foreground\">Dokumen Usaha</label>",
    "                {permohonan.dokumenUsaha ? (",
    "                  <ZoomableImage src={`/api/berkas?jenis=sku&id=${permohonan.permohonanSKUId}&field=dokumenUsaha`} alt=\"Dokumen Usaha\" className=\"mt-1 h-40 w-full rounded-lg border object-cover\" downloadable downloadName=\"Dokumen-Usaha.jpg\" />",
    "                ) : (",
    "                  <p className=\"text-muted-foreground mt-1\">Tidak ada dokumen</p>",
    "                )}",
    "              </div>",
    "            </div>",
    "          </CardContent>",
  ]),
  "Dokumen -> grid ZoomableImage (issue 5)");

// ── 5: permohonan-kk/[id]/page.tsx (server component) ──
edit("src/app/(modules)/permohonan-kk/[id]/page.tsx",
  'import { id } from "date-fns/locale";',
  L([
    'import { id } from "date-fns/locale";',
    'import { ZoomableImage } from "@/components/zoomable-image";',
  ]),
  "import ZoomableImage (issue 5)");
edit("src/app/(modules)/permohonan-kk/[id]/page.tsx",
  L([
    "                        <div className=\"mt-2 flex gap-4 text-sm\">",
    "                            {data.dokumenKTP && <a href={`/api/berkas-kk?id=${data.permohonanKKId}&jenis=dokumenKTP`} target=\"_blank\" rel=\"noopener noreferrer\" className=\"text-primary underline\">Lihat KTP</a>}",
    "                            {data.dokumenAkta && <a href={`/api/berkas-kk?id=${data.permohonanKKId}&jenis=dokumenAkta`} target=\"_blank\" rel=\"noopener noreferrer\" className=\"text-primary underline\">Lihat Akta</a>}",
    "                            {data.dokumenPengantar && <a href={`/api/berkas-kk?id=${data.permohonanKKId}&jenis=dokumenPengantar`} target=\"_blank\" rel=\"noopener noreferrer\" className=\"text-primary underline\">Lihat Pengantar</a>}",
    "                        </div>",
  ]),
  L([
    "                        <div className=\"mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3\">",
    "                            {data.dokumenKTP && <div><span className=\"text-xs text-muted-foreground\">KTP</span><ZoomableImage src={`/api/berkas-kk?id=${data.permohonanKKId}&jenis=dokumenKTP`} alt=\"KTP\" className=\"mt-1 h-36 w-full rounded-lg border object-cover\" downloadable downloadName=\"KTP.jpg\" /></div>}",
    "                            {data.dokumenAkta && <div><span className=\"text-xs text-muted-foreground\">Akta</span><ZoomableImage src={`/api/berkas-kk?id=${data.permohonanKKId}&jenis=dokumenAkta`} alt=\"Akta\" className=\"mt-1 h-36 w-full rounded-lg border object-cover\" downloadable downloadName=\"Akta.jpg\" /></div>}",
    "                            {data.dokumenPengantar && <div><span className=\"text-xs text-muted-foreground\">Pengantar</span><ZoomableImage src={`/api/berkas-kk?id=${data.permohonanKKId}&jenis=dokumenPengantar`} alt=\"Pengantar\" className=\"mt-1 h-36 w-full rounded-lg border object-cover\" downloadable downloadName=\"Pengantar.jpg\" /></div>}",
    "                        </div>",
  ]),
  "Dokumen -> grid ZoomableImage (issue 5)");

// ── Summary ──
console.log("\n" + "=".repeat(70));
console.log("SELESAI. OK=" + ok + " SKIP=" + skip + " FAIL=" + fail);
if (fail > 0) {
  console.log("\nAda FAIL — baca detail di atas (file berubah / string tidak ketemu).");
  console.log("Kemungkinan: repo Anda sudah punya sebagian perubahan, atau versi file beda.");
} else {
  console.log("\nLANGKAH BERIKUTNYA:");
  console.log("  npm install            # kalau belum");
  console.log("  npm run build          # KONFIRMASI sukses (gerbang utama)");
  console.log("  git add -A");
  console.log("  git commit -m \"fix: menu, permohonan-saya, gambar dokumen, preprocessor crash\"");
  console.log("  git pull --rebase origin main && git push origin main");
}
