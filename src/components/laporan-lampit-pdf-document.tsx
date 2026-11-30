import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";

const s = StyleSheet.create({
  page: { paddingTop: 18, paddingHorizontal: 20, paddingBottom: 18, fontFamily: "Times-Roman", fontSize: 8 },
  title: { fontSize: 11, textAlign: "center", fontWeight: "bold" },
  sub: { fontSize: 9, textAlign: "center" },
  row3: { flexDirection: "row", marginTop: 4 },
  col: { flexDirection: "column" },
  th: { borderWidth: 1, borderColor: "#000", padding: 1, textAlign: "center", fontSize: 8, height: 14 },
  td: { borderWidth: 1, borderColor: "#000", padding: 1, textAlign: "center", fontSize: 8, height: 14 },
  ageW: { width: 60 }, cntW: { width: 22 }, sumW: { width: 40 }, lblW: { width: 62 },
  cat: { fontWeight: "bold" },
  ketBox: { borderWidth: 1, borderColor: "#000", marginTop: 3, minHeight: 50, width: 180 },
  ketHead: { textAlign: "center", fontWeight: "bold", borderBottomWidth: 1, borderBottomColor: "#000", padding: 2 },
  sumBox: { borderWidth: 1, borderColor: "#000", marginBottom: 2 },
  foot: { marginTop: 6, textAlign: "center" },
  gap: { width: 4 },
});

type AgeRow = { label: string; l: number; p: number };
type Section = { label: string; l: number; p: number };

export default function LaporanLampitPDF({
  noRt, noRw, tahun, leftAges, rightAges, totalLeftL, totalLeftP, totalRightL, totalRightP, sections,
}: {
  noRt: string; noRw: string; tahun: number;
  leftAges: AgeRow[]; rightAges: AgeRow[];
  totalLeftL: number; totalLeftP: number; totalRightL: number; totalRightP: number;
  sections: Section[];
}) {
  const show = (n: number) => (n === 0 ? "" : String(n));
  return (
    <Document>
      <Page size="LEGAL" style={s.page}>
        <Text style={s.title}>LAPORAN DATA (LAHIR, MATI, PINDAH DAN DATANG) PENDUDUK</Text>
        <Text style={s.sub}>DESA SUKAMAJU KECAMATAN CIBUNGBULANG KABUPATEN BOGOR</Text>
        <Text style={s.sub}>RT. {noRt || "."} , RW. {noRw || "."} TAHUN {tahun}</Text>
        <View style={s.row3}>
          <View style={s.col}>
            <View style={{ flexDirection: "row" }}><Text style={[s.th, s.ageW]}>USIA</Text><Text style={[s.th, s.cntW]}>L</Text><Text style={[s.th, s.cntW]}>P</Text></View>
            {leftAges.map((a, i) => (<View key={i} style={{ flexDirection: "row" }}><Text style={[s.td, s.ageW]}>{a.label}</Text><Text style={[s.td, s.cntW]}>{show(a.l)}</Text><Text style={[s.td, s.cntW]}>{show(a.p)}</Text></View>))}
            <View style={{ flexDirection: "row" }}><Text style={[s.td, s.ageW, s.cat]}>JUMLAH</Text><Text style={[s.td, s.cntW]}>{show(totalLeftL)}</Text><Text style={[s.td, s.cntW]}>{show(totalLeftP)}</Text></View>
            <View style={s.ketBox}><Text style={s.ketHead}>KETERANGAN PERUBAHAN PENDUDUK</Text><Text style={{ padding: 4 }}> </Text></View>
          </View>
          <View style={s.gap} />
          <View style={s.col}>
            <View style={{ flexDirection: "row" }}><Text style={[s.th, s.ageW]}>USIA</Text><Text style={[s.th, s.cntW]}>L</Text><Text style={[s.th, s.cntW]}>P</Text></View>
            {rightAges.map((a, i) => (<View key={i} style={{ flexDirection: "row" }}><Text style={[s.td, s.ageW]}>{a.label}</Text><Text style={[s.td, s.cntW]}>{show(a.l)}</Text><Text style={[s.td, s.cntW]}>{show(a.p)}</Text></View>))}
            <View style={{ flexDirection: "row" }}><Text style={[s.td, s.ageW, s.cat]}>JUMLAH</Text><Text style={[s.td, s.cntW]}>{show(totalRightL)}</Text><Text style={[s.td, s.cntW]}>{show(totalRightP)}</Text></View>
          </View>
          <View style={s.gap} />
          <View style={s.col}>
            {sections.map((sec, i) => (
              <View key={i} style={s.sumBox}>
                <View style={{ flexDirection: "row" }}><Text style={[s.th, s.lblW, { textAlign: "left" }]}>{sec.label}</Text><Text style={[s.th, s.sumW]}>JUMLAH</Text></View>
                <View style={{ flexDirection: "row" }}><Text style={[s.td, s.cntW]}>L</Text><Text style={[s.td, s.cntW]}>P</Text><Text style={[s.td, s.sumW]}>{show(sec.l + sec.p)}</Text></View>
                <View style={{ flexDirection: "row" }}><Text style={[s.td, s.cntW]}>{show(sec.l)}</Text><Text style={[s.td, s.cntW]}>{show(sec.p)}</Text><Text style={[s.td, s.sumW]}></Text></View>
              </View>
            ))}
            <View style={s.foot}><Text>LAPORAN PADA TANGGAL, - - {tahun}</Text><Text>KETUA RT. {noRt || "."} , RW. {noRw || "."}</Text><Text style={{ marginTop: 14 }}>( ................ )</Text></View>
          </View>
        </View>
      </Page>
    </Document>
  );
}
