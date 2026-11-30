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

  const summary = [
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "WAJIB KTP 17 +", L: show(wajib17L), P: show(wajib17P), J: show(wajibT) },
    { label: "KARTU KELUARGA", L: "", P: "", J: show(kkCount) },
    { label: "PENDUDUK SEMENTARA", L: show(totalL), P: show(totalP), J: show(grandT) },
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "PENDUDUK", L: "", P: "", J: "" },
    { label: "PENDUDUK", L: "", P: "", J: "" },
  ];

  const css = `
    @page { size: legal portrait; margin: 1.2cm; }
    * { box-sizing: border-box; }
    body { font-family: "Times New Roman", serif; font-size: 10px; color: #000; margin: 0; }
    .wrap { width: 100%; }
    h1 { font-size: 13px; font-weight: bold; text-align: center; margin: 0; line-height: 1.4; }
    .sub { text-align: center; font-size: 11px; margin: 0; line-height: 1.4; }
    .row3 { display: flex; gap: 6px; margin-top: 6px; align-items: flex-start; }
    .col { flex: 0 0 auto; }
    table { border-collapse: collapse; }
    td, th { border: 1px solid #000; padding: 2px 3px; text-align: center; vertical-align: middle; }
    .age { width: 96px; } .cnt { width: 38px; } .sum { width: 70px; }
    .sumTbl td, .sumTbl th { height: 22px; }
    .cat { font-weight: bold; }
    .lh { background:#fff; }
    .ket-box { margin-top: 8px; border: 1px solid #000; min-height: 70px; }
    .ket-head { text-align: center; font-weight: bold; border-bottom: 1px solid #000; padding: 3px; }
    .ket-body { padding: 4px 6px; min-height: 56px; }
    .foot { margin-top: 14px; text-align: center; }
    .foot p { margin: 2px 0; line-height: 1.6; }
    .sig { margin-top: 26px; }
    @media print { .noprint { display: none; } }
  `;

  return (
    <div className="wrap" style={{ maxWidth: "21cm", margin: "0 auto" }}>
      <PrintOnLoad />
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <h1>LAPORAN&nbsp;&nbsp;DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK</h1>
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

        {/* RIGHT AGE TABLE: usia 39-74 + 75+ + JUMLAH */}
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

        {/* SUMMARY TABLE: 8 section */}
        <div className="col">
          <table className="sumTbl">
            <thead><tr><th className="age">PENDUDUK</th><th className="cnt">L</th><th className="cnt">P</th><th className="sum">JUMLAH</th></tr></thead>
            <tbody>
              {summary.map((s, i) => (
                <tr key={i}>
                  <td className="cat">{s.label}</td>
                  <td>{s.L}</td><td>{s.P}</td><td>{s.J}</td>
                </tr>
              ))}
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
        <p style={{ marginTop: 34 }}>( ………………………………………………… )</p>
      </div>
    </div>
  );
}
