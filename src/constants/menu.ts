import { Role } from "@/generated/prisma";
import { IconChartBar, IconDashboard, IconListDetails, IconReport, IconSettings2, IconUsers } from "@tabler/icons-react";
import { IconNews } from "@tabler/icons-react";
import { PATHS } from "./paths";

const A = [Role.ADMIN];
const P = [Role.PETUGAS];
const U = [Role.USER];
const AP = [Role.ADMIN, Role.PETUGAS];
const AU = [Role.ADMIN, Role.USER];
const PU = [Role.PETUGAS, Role.USER];
const ALL = [Role.ADMIN, Role.PETUGAS, Role.USER, Role.RT, Role.KETUA_RW, Role.KEPALA_DUSUN];
const RU = [Role.RT, Role.USER];
const RD = [Role.RT, Role.KETUA_RW, Role.KEPALA_DUSUN]; // RT + Ketua RW + Kepala Dusun

export const MENU = {
    MAIN: [
        { name: "Beranda", url: "/dashboard", icon: IconDashboard, roles: ALL },
        { name: "Permohonan Saya", url: "/permohonan-saya", icon: IconListDetails, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN] },
        { name: "Kelola Data Warga", url: "/data-warga", icon: IconUsers, roles: [Role.ADMIN, Role.PETUGAS, Role.RT, Role.KETUA_RW, Role.KEPALA_DUSUN] },
        { name: "Progres Pengajuan", url: "/progres-pengajuan", icon: IconChartBar, roles: [Role.ADMIN, Role.PETUGAS] },
        { name: "Kelola Lampid Bulanan", url: PATHS.LAMPID_BULANAN, icon: IconReport, roles: AP },
        { name: "Laporan Berdasarkan Usia", url: PATHS.LAMPID_USIA, icon: IconReport, roles: AP },
    ],
    ADMIN: [
        { name: "Kelola Pengguna", url: PATHS.USER, icon: IconUsers, roles: A },
        { name: "Kelola Permohonan KTP", url: PATHS.KTP_REQUEST, icon: IconListDetails, roles: AP, desc: "Kartu Tanda Penduduk" },
        { name: "Kelola Permohonan KK", url: "/permohonan-kk", icon: IconChartBar, roles: AP, desc: "Kartu Keluarga" },
        { name: "Kelola Permohonan SKL", url: PATHS.SKL_REQUEST, icon: IconChartBar, roles: AP, desc: "Surat Keterangan Lahir" },
        { name: "Kelola Permohonan SKTM", url: PATHS.SKTM_REQUEST, icon: IconChartBar, roles: AP, desc: "Surat Keterangan Miskin" },
        { name: "Kelola Permohonan SKK", url: PATHS.SKK_REQUEST, icon: IconChartBar, roles: AP, desc: "Surat Keterangan Kematian" },
        { name: "Kelola Permohonan SKU", url: PATHS.SKU_REQUEST, icon: IconChartBar, roles: AP, desc: "Surat Keterangan Usaha" },
        { name: "Kelola Permohonan SKD", url: PATHS.SKD_REQUEST, icon: IconChartBar, roles: AP, desc: "Surat Keterangan Domisili" },
        { name: "Struktur Organisasi", url: "/struktur-organisasi", icon: IconUsers, roles: A },
        { name: "Kelola Desa", url: "/kelola-desa", icon: IconSettings2, roles: AP, desc: "Alamat, jam layanan, telp/WA, email & pendaftaran akun" },
        { name: "Kelola Berita Desa", url: "/berita-kegiatan", icon: IconNews, roles: AP, desc: "Tambah / hapus berita desa (gambar, YouTube, TikTok, Instagram)" },
        { name: "Kelola Perbaikan Desil", url: "/kelola-perbaikan-desil", icon: IconChartBar, roles: AP },
        { name: "Kelola Cek Status Bansos", url: PATHS.KELOLA_CEK_BANSOS, icon: IconChartBar, roles: AP },
    ],
    USER: [
        { name: "Ajukan KTP", url: "/permohonan-ktp-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Kartu Tanda Penduduk" },
        { name: "Ajukan KK", url: "/permohonan-kk-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Kartu Keluarga" },
        { name: "Ajukan SKL", url: "/permohonan-skl-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Surat Keterangan Lahir" },
        { name: "Ajukan SKTM", url: "/permohonan-sktm-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Surat Keterangan Miskin" },
        { name: "Ajukan SKK", url: "/permohonan-skk-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Surat Keterangan Kematian" },
        { name: "Ajukan SKU", url: "/permohonan-sku-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Surat Keterangan Usaha" },
        { name: "Ajukan SKD", url: "/permohonan-skd-mandiri/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN], desc: "Surat Keterangan Domisili" },
        { name: "Ajukan Perbaikan Desil", url: "/perbaikan-desil/tambah", icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN] },
        { name: "Ajukan Cek Status Bansos", url: PATHS.CEK_BANSOS_CREATE, icon: IconChartBar, roles: [Role.RT, Role.USER, Role.KETUA_RW, Role.KEPALA_DUSUN] },
    ],
    FOOTER: [
        { name: "Pengaturan", url: PATHS.SETTING, icon: IconSettings2, roles: ALL },
    ]
}



