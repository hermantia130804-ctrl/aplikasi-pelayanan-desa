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

  // 8 section ringkasan — masing-masing kotak terpisah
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

  const css = `
    @page { size: legal portrait; margin: 0.8cm; }
    * { box-sizing: border-box; }
    body { font-family: "Times New Roman", serif; font-size: 8px; color: #000; margin: 0; }
    .wrap { width: 100%; }
    h1 { font-size: 11px; font-weight: bold; text-align: center; margin: 0; line-height: 1.3; }
    .sub { text-align: center; font-size: 9px; margin: 0; line-height: 1.3; }
    .row3 { display: flex; gap: 3px; margin-top: 3px; align-items: flex-start; }
    .col-left { display: flex; flex-direction: column; gap: 3px; flex: 0 0 auto; }
    .col-mid { display: flex; flex-direction: column; gap: 3px; flex: 0 0 auto; }
    .col-right { display: flex; flex-direction: column; gap: 3px; flex: 0 0 auto; }
    table { border-collapse: collapse; }
    td, th { border: 1px solid #000; padding: 1px 2px; text-align: center; vertical-align: middle; height: 11px; }
    .age { width: 68px; } .cnt { width: 24px; } .sum { width: 45px; }
    .cat { font-weight: bold; }
    .ket-box { border: 1px solid #000; min-height: 40px; width: 230px; }
    .ket-head { text-align: center; font-weight: bold; border-bottom: 1px solid #000; padding: 2px; }
    .ket-body { padding: 2px 4px; min-height: 30px; }
    .sum-box { border: 1px solid #000; }
    .sum-box table { border: none; }
    .sum-box td, .sum-box th { border: none; border-bottom: 1px solid #000; }
    .sum-box .sb-label { font-weight: bold; text-align: left; padding: 1px 3px; border-bottom: 1px solid #000; }
    .foot { margin-top: 4px; text-align: center; width: 200px; }
    .foot p { margin: 1px 0; line-height: 1.5; }
    .sig { margin-top: 12px; }
    @media print { .noprint { display: none; } }
  `;

  return (
    <div className="wrap">
      <PrintOnLoad />
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <h1>LAPORAN DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK</h1>
      <p className="sub">DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR</p>
      <p className="sub">RT. {noRt || "…."} , RW. {noRw || "…."} TAHUN {year}</p>

      <div className="row3">
        {/* KOLOM KIRI: tabel usia 0-11 BLN + 1-38, lalu KETERANGAN di bawahnya */}
        <div className="col-left">
          <table>
            <thead><tr><th className="age">USIA</th><th className="cnt">L</th><th className="cnt">P</th></tr></thead>
            <tbody>
              {leftRows.map((r, i) => (
                <tr key={i}><td>{r}</td><td>{show(b(r).L)}</td><td>{show(b(r).P)}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="ket-box">
            <div className="ket-head">KETERANGAN PERUBAHAN PENDUDUK</div>
            <div className="ket-body">&nbsp;</div>
          </div>
        </div>

        {/* KOLOM TENGAH: tabel usia 39-74 + 75+ + JUMLAH */}
        <div className="col-mid">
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

        {/* KOLOM KANAN: 8 kotak ringkasan + footer di bawah */}
        <div className="col-right">
          {sections.map((s, i) => (
            <div key={i} className="sum-box">
              <table>
                <tbody>
                  <tr><td className="sb-label" colSpan={2}>{s.label}</td><td className="sum">JUMLAH</td></tr>
                  <tr><td className="cnt">L</td><td className="cnt">P</td><td className="sum">{s.J}</td></tr>
                  <tr><td className="cnt">{s.L}</td><td className="cnt">{s.P}</td><td className="sum"></td></tr>
                </tbody>
              </table>
            </div>
          ))}
          <div className="foot sig">
            <p>LAPORAN PADA TANGGAL, &nbsp;&nbsp; - &nbsp;&nbsp; - {year}</p>
            <p>KETUA RT. {noRt || "…."} , RW. {noRw || "…."}</p>
            <p style={{ marginTop: 14 }}>( …………………………… )</p>
          </div>
        </div>
      </div>
    </div>
  );
}
