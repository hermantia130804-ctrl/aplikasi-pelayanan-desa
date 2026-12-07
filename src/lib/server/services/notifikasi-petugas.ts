import { prisma } from "@/lib/prisma";
import { sendEmail } from "../utils/email";
import { kirimWa } from "./whatsapp";
import { TUGAS_JABATAN, JABATAN_TANPA_NOTIF } from "@/constants/jabatan";
import { escapeHtml } from "../utils/sanitize";

const STATUS_LABEL: Record<string, string> = {
  DIAJUKAN: "Menunggu Proses",
  DISETUJUI: "✅ DISETUJUI",
  DITOLAK: "❌ DITOLAK",
};

const pesanWa = (jenis: string, d: { nomor?: string; nama?: string; alasan?: string; pengaju?: string }) =>
  `📢 *PERMOHONAN ${jenis} BARU*\n\n` +
  (d.nomor ? `🧾 No: ${d.nomor}\n` : "") +
  `👤 Nama: ${d.nama ?? "-"}\n` +
  (d.alasan ? `📌 Perihal: ${d.alasan}\n` : "") +
  (d.pengaju ? `🌐 Pengaju: ${d.pengaju}\n` : "") +
  `\nSilakan proses melalui menu Kelola ${jenis} di aplikasi.\n` +
  `_Aplikasi Pelayanan Desa Sukamaju_`;

const htmlEmail = (jenis: string, d: { nomor?: string; nama?: string; alasan?: string; pengaju?: string }) => {
  // (#8) Escape SEMUA field user-controlled sebelum disisipkan ke HTML.
  // Tanpa ini, attacker yang set nama/alasan berisi tag <script>/<img> bisa
  // inject tracking pixel atau phishing link ke email petugas.
  const j = escapeHtml(jenis);
  const nomor = escapeHtml(d.nomor);
  const nama = escapeHtml(d.nama);
  const alasan = escapeHtml(d.alasan);
  const pengaju = escapeHtml(d.pengaju);
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:20px;border:1px solid #eee;border-radius:8px;">
     <h2>📬 Permohonan ${j} Baru</h2>
     <ul>
       ${nomor ? `<li><b>No. Permohonan:</b> ${nomor}</li>` : ""}
       <li><b>Nama:</b> ${nama || "-"}</li>
       ${alasan ? `<li><b>Perihal:</b> ${alasan}</li>` : ""}
       ${pengaju ? `<li><b>Pengaju:</b> ${pengaju}</li>` : ""}
     </ul>
     <p>Silakan proses melalui menu <b>Kelola ${j}</b> di aplikasi.</p>
   </div>`;
};

/**
 * Notifikasi lengkap ke semua PETUGAS yang bertugas untuk jenis ini
 * DAN ke semua ADMIN (dari database): EMAIL + WHATSAPP untuk tiap penerima.
 */
export const notifikasiPetugasBaru = async (jenis: string, detail: { nomor?: string; nama?: string; alasan?: string; pengaju?: string }) => {
  try {
    // (#BUG-3) TUGAS_JABATAN dipetakan dari jabatan -> [jenis yang ditangani].
    // Sebelumnya kode salah mengakses `TUGAS_JABATAN[jenis]` (mencari jenis
    // sebagai KEY) sehingga selalu `undefined` untuk semua jenis, termasuk
    // "Cek Status Bansos" → tidak ada notifikasi terkirim. Sekarang kita
    // membalik pemetaan: cari semua jabatan yang daftar jenisnya memuat
    // `jenis` ini.
    const jabatanBertugas: string[] = Object.entries(TUGAS_JABATAN)
      .filter(([, jenisArr]) => Array.isArray(jenisArr) && jenisArr.includes(jenis))
      .map(([jabatan]) => jabatan);

    if (!jabatanBertugas.length) {
      console.log(`[NOTIF] Jenis "${jenis}" tidak memiliki petugas penanggung jawab - hanya admin yang akan dinotifikasi.`);
    }

    const subject = `📢 Permohonan ${jenis} Baru Masuk`;
    const waMessage = pesanWa(jenis, detail);
    const emailHtml = htmlEmail(jenis, detail);

    // Petugas yang bertugas untuk jenis ini (boleh kosong bila belum ada
    // jabatan yang cocok — admin tetap dinotifikasi di bawah).
    const petugasByJabatan = jabatanBertugas.length
      ? await prisma.user.findMany({
          where: { role: "PETUGAS", jabatan: { in: jabatanBertugas } },
        })
      : [];

    // (#FIX) JUGA cari petugas berdasarkan tugasPetugas (checkbox list di form ubah pengguna).
    // Mapping jenis permohonan → label tugas di TUGAS_PETUGAS_OPTIONS.
    const JENIS_KE_TUGAS: Record<string, string> = {
      "KTP": "Kelola Permohonan KTP",
      "KK": "Kelola Permohonan KK",
      "SKL": "Kelola Permohonan SKL",
      "SKTM": "Kelola Permohonan SKTM",
      "SKK": "Kelola Permohonan SKK",
      "SKU": "Kelola Permohonan SKU",
      "SKD": "Kelola Permohonan SKD",
      "Perbaikan Desil": "Kelola Perbaikan Desil",
      "Cek Status Bansos": "Cek Status Bansos",
    };
    const tugasLabel = JENIS_KE_TUGAS[jenis];
    const semuaPetugas = await prisma.user.findMany({ where: { role: "PETUGAS" } });
    // Filter: skip Kepala Desa & Sekretaris Desa (tidak terima notif email/WA)
    const petugasEligible = semuaPetugas.filter((p) => !JABATAN_TANPA_NOTIF.includes(p.jabatan ?? ""));
    const petugasByTugas = tugasLabel
      ? petugasEligible.filter((p) => {
          try {
            const tugas: string[] = JSON.parse(p.tugasPetugas ?? "[]");
            return Array.isArray(tugas) && tugas.includes(tugasLabel);
          } catch { return false; }
        })
      : [];

    // Gabung & dedup petugas (by userId)
    const seen = new Set<string>();
    const petugas = [...petugasByJabatan, ...petugasByTugas].filter((p) => {
      if (seen.has(p.userId)) return false;
      seen.add(p.userId);
      return true;
    });

    if (!petugas.length) {
      console.error(`[NOTIF] Tidak ada petugas untuk jenis: ${jenis}`);
    }

    for (const p of petugas) {
      if (p.email) {
        try {
          await sendEmail(p.email, subject, emailHtml);
          console.log(`[NOTIF] Email ${jenis} → ${p.email} ✅`);
        } catch (e) {
          console.error(`[NOTIF] Gagal email ke ${p.email}:`, e);
        }
      }
      if (p.phone) {
        try {
          await kirimWa(p.phone, waMessage);
          console.log(`[NOTIF] WA ${jenis} → ${p.phone} ✅`);
        } catch (e) {
          console.error(`[NOTIF] Gagal WA ke ${p.phone}:`, e);
        }
      }
    }

    // (#BUG-3) Selain petugas bertugas, ADMIN juga wajib menerima notifikasi
    // permohonan baru (sebelumnya komentar eksplisit melarang). Ambil semua
    // user dengan role ADMIN dan kirim email (dan WA bila ada nomor).
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" } });
    for (const a of admins) {
      if (a.email) {
        try {
          await sendEmail(a.email, subject, emailHtml);
          console.log(`[NOTIF] Email ${jenis} → admin ${a.email} ✅`);
        } catch (e) {
          console.error(`[NOTIF] Gagal email ke admin ${a.email}:`, e);
        }
      }
      if (a.phone) {
        try {
          await kirimWa(a.phone, waMessage);
          console.log(`[NOTIF] WA ${jenis} → admin ${a.phone} ✅`);
        } catch (e) {
          console.error(`[NOTIF] Gagal WA ke admin ${a.phone}:`, e);
        }
      }
    }

    console.log(
      `[NOTIF] Notifikasi ${jenis} diproses ke ${petugas.length} petugas (jabatan: ${jabatanBertugas.join(", ") || "-"}) + ${admins.length} admin`
    );
  } catch (e) {
    console.error("[NOTIF] Error notifikasi petugas:", e);
  }
};

