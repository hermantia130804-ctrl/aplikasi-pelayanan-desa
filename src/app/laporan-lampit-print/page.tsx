import { prisma } from "@/lib/prisma";
import { findCurrentSessionService } from "@/lib/server/services/session";
import { PrintOnLoad } from "@/components/print-on-load";
import { hitungUmur, isWajibKTP } from "@/lib/server/utils/kependudukan";

export const dynamic = "force-dynamic";

export default async function LaporanLampitPrintPage({
  searchParams,
}: {
  searchParams: { bulan?: string; tahun?: string };
}) {
  const session = await findCurrentSessionService();
  if (!session?.user?.userId)
    return <div style={{ padding: 24, fontFamily: "sans-serif" }}>Akses ditolak. Silakan login sebagai RT.</div>;
  const me: any = await prisma.user.findUnique({ where: { userId: session.user.userId } });
  if (!me) return <div style={{ padding: 24 }}>User tidak ditemukan.</div>;
  const noRt = String(me.noRt ?? "");
  const noRw = String(me.noRw ?? "");

  const now = new Date();
  const bulan = searchParams?.bulan ? parseInt(searchParams.bulan) : now.getMonth() + 1;
  const tahun = searchParams?.tahun ? parseInt(searchParams.tahun) : now.getFullYear();

  const refDate = new Date(tahun, bulan - 1, 15);
  const startDate = new Date(tahun, bulan - 1, 1);
  const endDate = new Date(tahun, bulan, 0, 23, 59, 59);

  const whereUser: any = { noRt, noRw };
  const allPenduduk: any[] = await prisma.dataWarga.findMany({ where: whereUser });
  const allSementara: any[] = await prisma.pendudukSementara.findMany({ where: whereUser });

  // Kejadian: lookup via noKk milik RT
  const cond: any = {};
  if (noRt) cond.noRt = noRt;
  if (noRw) cond.noRw = noRw;
  const [kkTetap, kkSem] = await Promise.all([
    prisma.dataWarga.findMany({ where: cond, select: { noKk: true }, distinct: ["noKk"] }),
    prisma.pendudukSementara.findMany({ where: cond, select: { noKk: true }, distinct: ["noKk"] }),
  ]);
  const kkSet = new Set<string>();
  for (const k of [...kkTetap, ...kkSem]) if (k.noKk) kkSet.add(k.noKk);
  let kejadianWhere: any = {};
  if (kkSet.size > 0) kejadianWhere = { noKk: { in: Array.from(kkSet) } };
  kejadianWhere.tanggal = { gte: startDate, lte: endDate };
  const kejadian: any[] = await prisma.kejadian.findMany({ where: kejadianWhere });

  // Hitung age buckets (SAMA PERSIS dengan generateReportData)
  let bayiL = 0, bayiP = 0;
  const leftAgeMap: Record<number, { l: number; p: number }> = {};
  for (let i = 1; i <= 38; i++) leftAgeMap[i] = { l: 0, p: 0 };
  const rightAgeMap: Record<string, { l: number; p: number }> = {};
  for (let i = 39; i <= 74; i++) rightAgeMap[String(i)] = { l: 0, p: 0 };
  rightAgeMap["75+"] = { l: 0, p: 0 };

  for (const p of allPenduduk) {
    const { umurTahun, isBayi } = hitungUmur(p.tanggalLahir, refDate);
    const isL = p.jenisKelamin === "LAKI-LAKI";
    if (isBayi) {
      if (isL) bayiL++; else bayiP++;
    } else if (umurTahun >= 1 && umurTahun <= 38) {
      if (isL) leftAgeMap[umurTahun].l++; else leftAgeMap[umurTahun].p++;
    } else if (umurTahun >= 39 && umurTahun <= 74) {
      if (isL) rightAgeMap[String(umurTahun)].l++; else rightAgeMap[String(umurTahun)].p++;
    } else if (umurTahun >= 75) {
      if (isL) rightAgeMap["75+"].l++; else rightAgeMap["75+"].p++;
    }
  }

  const leftAges = [
    { label: "0-11 BLN", l: bayiL, p: bayiP },
    ...Array.from({ length: 38 }, (_, i) => ({ label: String(i + 1), l: leftAgeMap[i + 1].l, p: leftAgeMap[i + 1].p })),
  ];
  const rightAges = [
    ...Array.from({ length: 36 }, (_, i) => ({ label: String(i + 39), l: rightAgeMap[String(i + 39)].l, p: rightAgeMap[String(i + 39)].p })),
    { label: "75+", l: rightAgeMap["75+"].l, p: rightAgeMap["75+"].p },
  ];
  const totalLeftL = leftAges.reduce((s, a) => s + a.l, 0);
  const totalLeftP = leftAges.reduce((s, a) => s + a.p, 0);
  const totalRightL = rightAges.reduce((s, a) => s + a.l, 0);
  const totalRightP = rightAges.reduce((s, a) => s + a.p, 0);

  // Summary (8 section, label PERSIS sama dengan Excel export)
  const pendudukL = allPenduduk.filter((p) => p.jenisKelamin === "LAKI-LAKI").length;
  const pendudukP = allPenduduk.filter((p) => p.jenisKelamin === "PEREMPUAN").length;
  const wajibAll = allPenduduk.filter((p) => isWajibKTP(p.tanggalLahir, refDate, p.punyaKtp));
  const wajibL = wajibAll.filter((p) => p.jenisKelamin === "LAKI-LAKI").length;
  const wajibP = wajibAll.filter((p) => p.jenisKelamin === "PEREMPUAN").length;
  const kkL = allPenduduk.filter((p) => p.statusKeluarga === "KEPALA KELUARGA" && p.jenisKelamin === "LAKI-LAKI").length;
  const kkP = allPenduduk.filter((p) => p.statusKeluarga === "KEPALA KELUARGA" && p.jenisKelamin === "PEREMPUAN").length;
  const activeSem = allSementara.filter((p) => {
    if (!p.tanggalKeluar) return p.tanggalMasuk <= endDate;
    return p.tanggalMasuk <= endDate && p.tanggalKeluar >= startDate;
  });
  const semL = activeSem.filter((p) => p.jenisKelamin === "LAKI-LAKI").length;
  const semP = activeSem.filter((p) => p.jenisKelamin === "PEREMPUAN").length;
  const kj = (type: string) => {
    const f = kejadian.filter((k) => k.jenisKejadian === type);
    return { l: f.filter((k) => k.jenisKelamin === "LAKI-LAKI").length, p: f.filter((k) => k.jenisKelamin === "PEREMPUAN").length };
  };
  const lahir = kj("LAHIR"), mati = kj("MATI"), pindah = kj("PINDAH"), datang = kj("DATANG");

  const sections = [
    { label: "PENDUDUK", l: pendudukL, p: pendudukP },
    { label: "WAJIB KTP 17+", l: wajibL, p: wajibP },
    { label: "KARTU KELUARGA", l: kkL, p: kkP },
    { label: "PENDUDUK SEMENTARA", l: semL, p: semP },
    { label: "LAHIR", l: lahir.l, p: lahir.p },
    { label: "MATI", l: mati.l, p: mati.p },
    { label: "PINDAH", l: pindah.l, p: pindah.p },
    { label: "DATANG", l: datang.l, p: datang.p },
  ];

  const show = (n: number) => (n === 0 ? "" : String(n));
  const BULAN_NAMES = ["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"];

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
      <p className="sub">RT. {noRt || "…."} , RW. {noRw || "…."} TAHUN {tahun}</p>

      <div className="row3">
        {/* KOLOM KIRI: tabel usia 0-11 BLN + 1-38 + KETERANGAN di bawah */}
        <div className="col-left">
          <table>
            <thead><tr><th className="age">USIA</th><th className="cnt">L</th><th className="cnt">P</th></tr></thead>
            <tbody>
              {leftAges.map((a, i) => (
                <tr key={i}><td>{a.label}</td><td>{show(a.l)}</td><td>{show(a.p)}</td></tr>
              ))}
              <tr><td className="cat">JUMLAH</td><td>{show(totalLeftL)}</td><td>{show(totalLeftP)}</td></tr>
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
              {rightAges.map((a, i) => (
                <tr key={i}><td>{a.label}</td><td>{show(a.l)}</td><td>{show(a.p)}</td></tr>
              ))}
              <tr><td className="cat">JUMLAH</td><td>{show(totalRightL)}</td><td>{show(totalRightP)}</td></tr>
            </tbody>
          </table>
        </div>

        {/* KOLOM KANAN: 8 kotak ringkasan + footer */}
        <div className="col-right">
          {sections.map((s, i) => (
            <div key={i} className="sum-box">
              <table>
                <tbody>
                  <tr><td className="sb-label" colSpan={2}>{s.label}</td><td className="sum">JUMLAH</td></tr>
                  <tr><td className="cnt">L</td><td className="cnt">P</td><td className="sum">{show(s.l + s.p)}</td></tr>
                  <tr><td className="cnt">{show(s.l)}</td><td className="cnt">{show(s.p)}</td><td className="sum"></td></tr>
                </tbody>
              </table>
            </div>
          ))}
          <div className="foot sig">
            <p>LAPORAN PADA TANGGAL, &nbsp;&nbsp; - &nbsp;&nbsp; - {tahun}</p>
            <p>KETUA RT. {noRt || "…."} , RW. {noRw || "…."}</p>
            <p style={{ marginTop: 14 }}>( …………………………… )</p>
          </div>
        </div>
      </div>
    </div>
  );
}
