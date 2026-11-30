import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "@/lib/server/services/session";
import { PrintOnLoad } from "@/components/print-on-load";

export const dynamic = "force-dynamic";

function ageOf(r: any): number | null {
  const t = r?.tanggalLahir;
  if (!t) return null;
  const d = new Date(t);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a < 0 ? 0 : a;
}

export default async function LaporanLampitPrintPage() {
  const session = await findCurrentSessionService();
  if (!session?.user?.userId) return <div style={{ padding: 24, fontFamily: "sans-serif" }}>Akses ditolak. Silakan login sebagai RT.</div>;
  const me: any = await prisma.user.findUnique({ where: { userId: session.user.userId } });
  if (!me) return <div style={{ padding: 24 }}>User tidak ditemukan.</div>;
  const noRt = String(me.noRt ?? "");
  const noRw = String(me.noRw ?? "");
  const year = new Date().getFullYear();

  let records: any[] = [];
  try { records = await prisma.pendudukSementara.findMany({ where: { noRt, noRw } }); } catch { records = []; }

  const buckets: Record<string, { L: number; P: number }> = {};
  const k = (s: string) => (buckets[s] = buckets[s] || { L: 0, P: 0 });
  k("0-11 BLN"); for (let i = 1; i <= 74; i++) k(String(i)); k("75 +");
  let totalL = 0, totalP = 0, wajib17L = 0, wajib17P = 0;
  for (const r of records) {
    const jk = r?.jenisKelamin;
    const isL = jk === "LAKI-LAKI" || jk === "L";
    const isP = jk === "PEREMPUAN" || jk === "P";
    if (!isL && !isP) continue;
    if (isL) totalL++; else totalP++;
    const a = ageOf(r);
    if (a !== null && a >= 17) { if (isL) wajib17L++; else wajib17P++; }
    let key: string | null = null;
    if (a === null) key = null;
    else if (a < 1) key = "0-11 BLN";
    else if (a <= 74) key = String(a);
    else key = "75 +";
    if (key) { if (isL) buckets[key].L++; else buckets[key].P++; }
  }
  const kkCount = new Set(records.map((r: any) => r?.noKk).filter(Boolean)).size;
  const grandL = totalL, grandP = totalP, grandT = totalL + totalP;
  const wajibT = wajib17L + wajib17P;

  const leftRows = ["0-11 BLN", ...Array.from({ length: 38 }, (_, i) => String(i + 1))];
  const rightRows = [...Array.from({ length: 36 }, (_, i) => String(i + 39)), "75 +"];

  const b = (s: string) => (buckets[s] ? buckets[s] : { L: 0, P: 0 });
  const show = (n: number) => (n === 0 ? "" : String(n));

  // 8 section sesuai Excel template. Setiap section punya label + L + P + JUMLAH.
  const sections = [
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "WAJIB KTP 17 +", L: show(wajib17L), P: show(wajib17P), J: show(wajibT) },
    { label: "KARTU KELUARGA", L: "", P: "", J: show(kkCount) },
    { label: "PENDUDUK SEMENTARA", L: show(totalL), P: show(totalP), J: show(grandT) },
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "PENDUDUK", L: "", P: "", J: "" },
  ];

  // Bangun summary rows dengan padding blank — match tinggi tabel usia (~40 rows).
  // Setiap section: 1 header + 1 blank + 1 data(L/P/J) + 3 blank = 6 rows.
  // 8 section x ~5 rows = ~40 rows (align dengan age tables 38-39 rows + header).
  type Row = { kind: "header" | "data" | "blank"; label?: string; L?: string; P?: string; J?: string };
  const summaryRows: Row[] = [];
  sections.forEach((s, idx) => {
    summaryRows.push({ kind: "header", label: s.label, J: s.J });
    summaryRows.push({ kind: "blank" });
    summaryRows.push({ kind: "data", L: s.L, P: s.P });
    if (idx < 7) {
      summaryRows.push({ kind: "blank" });
      summaryRows.push({ kind: "blank" });
    }
  });

  const css = `
    @page { size: legal portrait; margin: 1cm; }
    * { box-sizing: border-box; }
    body { font-family: "Times New Roman", serif; font-size: 9px; color: #000; margin: 0; }
    .wrap { width: 100%; }
    h1 { font-size: 12px; font-weight: bold; text-align: center; margin: 0; line-height: 1.3; }
    .sub { text-align: center; font-size: 10px; margin: 0; line-height: 1.3; }
    .row3 { display: flex; gap: 4px; margin-top: 4px; align-items: flex-start; }
    .col { flex: 0 0 auto; }
    table { border-collapse: collapse; }
    td, th { border: 1px solid #000; padding: 1px 2px; text-align: center; vertical-align: middle; height: 13px; }
    .age { width: 78px; } .cnt { width: 28px; } .sum { width: 55px; }
    .cat { font-weight: bold; }
    .ket-box { margin-top: 4px; border: 1px solid #000; min-height: 45px; }
    .ket-head { text-align: center; font-weight: bold; border-bottom: 1px solid #000; padding: 2px; }
    .ket-body { padding: 2px 4px; min-height: 35px; }
    .foot { margin-top: 6px; text-align: center; }
    .foot p { margin: 1px 0; line-height: 1.4; }
    .sig { margin-top: 16px; }
    @media print { .noprint { display: none; } }
    @page { margin: 1cm; }
  `;

  return (
    <div className="wrap">
      <PrintOnLoad />
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <h1>LAPORAN DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK</h1>
      <p className="sub">DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR</p>
      <p className="sub">RT. {noRt || "…."} , RW. {noRw || "…."} TAHUN {year}</p>

      <div className="row3">
        {/* LEFT AGE TABLE: 0-11 BLN + usia 1-38 */}
        <div className="col">
          <table>
            <thead><tr><th className="age">USIA</th><th className="cnt">L</th><th className="cnt">P</th></tr></thead>
            <tbody>
              {leftRows.map((r, i) => (
                <tr key={i}><td>{r}</td><td>{show(b(r).L)}</td><td>{show(b(r).P)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* MIDDLE AGE TABLE: usia 39-74 + 75+ + JUMLAH */}
        <div className="col">
          <table>
            <thead><tr><th className="age">USIA</th><th className="cnt">L</th><th className="cnt">P</th></tr></thead>
            <tbody>
              {rightRows.map((r, i) => (
                <tr key={i}><td>{r}</td><td>{show(b(r).L)}</td><td>{show(b(r).P)}</td></tr>
              ))}
              <tr><td className="cat">JUMLAH</td><td>{show(grandL)}</td><td>{show(grandP)}</td></tr>
            </tbody>
          </table>
        </div>

        {/* SUMMARY TABLE: 8 section dengan padding, sejajar tabel usia */}
        <div className="col">
          <table>
            <thead><tr><th className="age">PENDUDUK</th><th className="cnt">L</th><th className="cnt">P</th><th className="sum">JUMLAH</th></tr></thead>
            <tbody>
              {summaryRows.map((row, i) => {
                if (row.kind === "header") {
                  return <tr key={i}><td className="cat" colSpan={3}>{row.label}</td><td>{row.J}</td></tr>;
                } else if (row.kind === "data") {
                  return <tr key={i}><td></td><td>{row.L}</td><td>{row.P}</td><td></td></tr>;
                } else {
                  return <tr key={i}><td>&nbsp;</td><td></td><td></td><td></td></tr>;
                }
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* KETERANGAN box */}
      <div className="ket-box">
        <div className="ket-head">KETERANGAN PERUBAHAN PENDUDUK</div>
        <div className="ket-body">&nbsp;</div>
      </div>

      {/* FOOTER */}
      <div className="foot sig">
        <p>LAPORAN PADA TANGGAL, &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - {year}</p>
        <p>KETUA RT. {noRt || "…."} , RW. {noRw || "…."}</p>
        <p style={{ marginTop: 20 }}>( ………………………………………………… )</p>
      </div>
    </div>
  );
}
