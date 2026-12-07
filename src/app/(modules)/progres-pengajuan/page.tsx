import { progresPengajuanAction } from "@/lib/server/actions/progres-pengajuan";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ProgresPengajuanPage() {
  const result = await progresPengajuanAction("list");
  const data = (result.status === 200 && result.data) ? result.data : [];

  const formatTanggal = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  };

  const JENIS_LABEL: Record<string, string> = {
    KTP: "Kartu Tanda Penduduk",
    KK: "Kartu Keluarga",
    SKL: "Surat Keterangan Lahir",
    SKTM: "Surat Keterangan Miskin",
    SKK: "Surat Keterangan Kematian",
    SKU: "Surat Keterangan Usaha",
    SKD: "Surat Keterangan Domisili",
    PINDAH: "Surat Keterangan Pindah",
    Desil: "Perbaikan Desil",
    Bansos: "Cek Status Bansos",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-bold text-emerald-800">Progres Pengajuan</h2>
        <Badge variant="secondary" className="text-xs">{data.length} menunggu</Badge>
      </div>
      <p className="text-sm text-muted-foreground">Daftar semua pengajuan yang belum ditindak lanjuti oleh petugas.</p>

      {data.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground text-sm">
          Tidak ada pengajuan yang menunggu. Semua sudah ditindak lanjuti.
        </CardContent></Card>
      ) : (
        <div className="space-y-2">
          {data.map((item, i) => (
            <Card key={i}>
              <CardContent className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="outline" className="text-[10px] px-2 py-0">{item.jenis}</Badge>
                      <Badge variant="secondary" className="text-[10px] px-2 py-0 bg-amber-50 text-amber-700 border-amber-200">Menunggu</Badge>
                    </div>
                    <p className="text-sm font-medium truncate">{item.nama}</p>
                    <p className="text-[10px] text-muted-foreground">NIK: {item.nik}</p>
                    <p className="text-[10px] text-muted-foreground">{JENIS_LABEL[item.jenis] || item.jenis}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] text-muted-foreground">{formatTanggal(item.tanggal)}</p>
                    <p className="text-[10px] text-muted-foreground">No: {item.nomor}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

