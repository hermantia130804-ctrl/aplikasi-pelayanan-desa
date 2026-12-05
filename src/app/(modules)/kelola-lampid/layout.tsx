import { requireTugasPage } from "@/lib/server/guards";

export default async function KelolaLampidLayout({ children }: { children: React.ReactNode }) {
  const { authorized } = await requireTugasPage(["Kelola Lampid Bulanan", "Laporan Berdasarkan Usia"]);
  if (!authorized) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-8">
        <div className="text-center space-y-3">
          <div className="text-4xl">🔒</div>
          <p className="text-lg font-semibold text-red-600">Anda tidak memiliki hak akses di tugas ini.</p>
          <p className="text-sm text-muted-foreground">Hubungi admin untuk ditugaskan modul ini.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

