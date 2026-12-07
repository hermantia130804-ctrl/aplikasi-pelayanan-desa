import { findCurrentSessionService } from "@/lib/server/services/session";
import { redirect } from "next/navigation";
export default async function DataWargaLayout({ children }: { children: React.ReactNode }) {
  const session = await findCurrentSessionService();
  if (!session?.user) redirect("/masuk");
  if (session.user.role !== "ADMIN" && session.user.role !== "PETUGAS" && session.user.role !== "RT" && session.user.role !== "KETUA_RW" && session.user.role !== "KEPALA_DUSUN") {
    redirect("/dashboard");
  }
  return <>{children}</>;
}

