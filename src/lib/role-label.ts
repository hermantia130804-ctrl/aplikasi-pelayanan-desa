export const ROLE_LABEL: Record<string, string> = {
    ADMIN: "Admin Full Control",
    PETUGAS: "Petugas",
    RT: "Ketua RT",
    KETUA_RW: "Ketua RW",
    KEPALA_DUSUN: "Kepala Dusun",
    USER: "Masyarakat",
};

export const getRoleLabel = (role: string): string => {
    return ROLE_LABEL[role] ?? role;
};

