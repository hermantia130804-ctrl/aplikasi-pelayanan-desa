"use client"

import { PATHS } from "@/constants/paths";
import { User } from "@/generated/prisma";
import { updateUserAction } from "@/lib/server/actions/user";
import { cn } from "@/lib/utils";
import { TUpdateUserSchema, updateUserSchema } from "@/lib/validators/user";
import { zodResolver } from "@hookform/resolvers/zod";
import { Crown, UserCog2Icon, UserIcon, HomeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Card, CardContent } from "./ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "./ui/form";
import { Input } from "./ui/input";
import { PasswordInput } from "@/components/password-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { JABATAN_PETUGAS } from "@/constants/jabatan";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { useState } from "react";
import { GambarUploadField } from "@/components/gambar-upload-field";

const TUGAS_PETUGAS_OPTIONS = [
  "Kelola Lampid Bulanan",
  "Laporan Berdasarkan Usia",
  "Kelola Permohonan KTP",
  "Kelola Permohonan KK",
  "Kelola Permohonan SKL",
  "Kelola Permohonan SKTM",
  "Kelola Permohonan SKK",
  "Kelola Permohonan SKU",
  "Kelola Permohonan SKD",
  "Kelola Perbaikan Desil",
  "Cek Status Bansos",
];

type UserUpdateFormProps = {
    data: Omit<User, "password" | "createdAt" | "updatedAt">;
} & React.HTMLAttributes<HTMLDivElement>;

export const UserUpdateForm = ({ data: initialData, className, ...props }: UserUpdateFormProps) => {
    const router = useRouter();
    // State untuk tugas petugas (checkbox list)
    const [tugasList, setTugasList] = useState<string[]>(() => {
        try { return JSON.parse(initialData.tugasPetugas ?? "[]"); } catch { return []; }
    });
    const form = useForm<TUpdateUserSchema>({
        resolver: zodResolver(updateUserSchema),
        defaultValues: {
            email: initialData.email,
            address: initialData.address ?? "",
            phone: initialData.phone ?? "",
            name: initialData.name,
            nik: initialData.nik,
            password: "",
            role: initialData.role,
            jabatan: initialData.jabatan ?? "",
            noRt: initialData.noRt ?? "",
            noRw: initialData.noRw ?? "",
            namaKetua: initialData.namaKetua ?? "",
            alamatRt: initialData.alamatRt ?? "",
            namaDusun: (initialData as any).namaDusun ?? "",
            foto: initialData.foto ?? "",
            tugasPetugas: initialData.tugasPetugas ?? "[]",
        },
    });

    const toggleTugas = (tugas: string) => {
        setTugasList(prev => {
            const next = prev.includes(tugas)
                ? prev.filter(t => t !== tugas)
                : [...prev, tugas];
            form.setValue("tugasPetugas", JSON.stringify(next));
            return next;
        });
    };

    const onSubmit = form.handleSubmit(async (data) => {
        try {
            // Pastikan tugasPetugas ter-serialize dari state terbaru
            data.tugasPetugas = JSON.stringify(tugasList);
            const response = await updateUserAction(initialData.userId, data);
            if (response.status === 200) {
                form.reset();
                toast.success(response.message);
                router.push(PATHS.USER);
            }
            else toast.error(response.message);
        } catch (error) {
            if (error instanceof Error) {
                return toast.error("Terjadi kesalahan pada server.");
            }
        }
    });

    return (
        <Card>
            <CardContent>
                <div className={cn("flex flex-col gap-6", className)} {...props}>
                    <Form {...form}>
                        <form onSubmit={onSubmit}>
                            <div className="flex flex-col gap-6">
                                {/* Foto profil: tampilkan + bisa ganti (hasil selfie petugas/RT) */}
                                <FormField
                                    control={form.control}
                                    name="foto"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Foto Profil</FormLabel>
                                            <FormControl>
                                                <GambarUploadField
                                                    value={field.value ?? ""}
                                                    onChange={field.onChange}
                                                    variant="avatar"
                                                    altText="Foto profil"
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nama</FormLabel>
                                            <FormControl>
                                                <Input  placeholder="Nama Lengkap" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <FormField
                                        control={form.control}
                                        name="nik"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>NIK</FormLabel>
                                                <FormControl>
                                                    <Input  placeholder="3207040101010001" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="email"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Email</FormLabel>
                                                <FormControl>
                                                    <Input  placeholder="contoh@email.com" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <FormField
                                        control={form.control}
                                        name="role"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Peran</FormLabel>
                                                <Select  onValueChange={field.onChange} defaultValue={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger className="w-full">
                                                            <SelectValue placeholder="Pilih Peran" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="ADMIN"><Crown className="mr-2" /> Admin Full Control</SelectItem>
                                                        <SelectItem value="PETUGAS"><UserCog2Icon className="mr-2" /> Petugas</SelectItem>
                                                        <SelectItem value="RT"><HomeIcon className="mr-2" /> Ketua RT</SelectItem>
                                                        <SelectItem value="KETUA_RW"><HomeIcon className="mr-2" /> Ketua RW</SelectItem>
                                                        <SelectItem value="KEPALA_DUSUN"><HomeIcon className="mr-2" /> Kepala Dusun</SelectItem>
                                                        <SelectItem value="USER"><UserIcon className="mr-2" /> Masyarakat</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                {form.watch("role") === "PETUGAS" && (
                                    <>
                                    <FormField
                                        control={form.control}
                                        name="jabatan"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Jabatan Petugas</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value ?? undefined}>
                                                    <FormControl>
                                                        <SelectTrigger className="w-full">
                                                            <SelectValue placeholder="Pilih Jabatan" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        {JABATAN_PETUGAS.map((j) => (
                                                            <SelectItem key={j} value={j}>{j}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <div className="space-y-2 col-span-2">
                                        <FormLabel>Tugas Petugas</FormLabel>
                                        <p className="text-xs text-muted-foreground">
                                            Centang modul yang ditugaskan ke petugas ini. Email notifikasi akan dikirim saat disimpan.
                                        </p>
                                        <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                                            {TUGAS_PETUGAS_OPTIONS.map((tugas) => (
                                                <label key={tugas} className="flex items-center gap-2 text-sm cursor-pointer">
                                                    <Checkbox
                                                        checked={tugasList.includes(tugas)}
                                                        onCheckedChange={() => toggleTugas(tugas)}
                                                    />
                                                    {tugas}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    </>
                                )}

                                {(form.watch("role") === "RT" || form.watch("role") === "KETUA_RW" || form.watch("role") === "KEPALA_DUSUN") && (
                                    <>
                                    {/* Nama Dusun: tampil untuk RT, KETUA_RW, KEPALA_DUSUN */}
                                    <FormField control={form.control} name="namaDusun" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nomor Dusun</FormLabel>
                                            <FormControl><Input type="number" placeholder="Contoh: 1, 2, 3" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    {form.watch("role") !== "KEPALA_DUSUN" && (
                                    <FormField control={form.control} name="noRt" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nomor RT {form.watch("role") === "KETUA_RW" ? "(RT sendiri)" : "(wajib)"}</FormLabel>
                                            <FormControl><Input placeholder="Contoh: 001" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    )}
                                    {form.watch("role") !== "KEPALA_DUSUN" && (
                                    <FormField control={form.control} name="noRw" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nomor RW (wajib)</FormLabel>
                                            <FormControl><Input placeholder="Contoh: 02" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    )}
                                    <FormField control={form.control} name="namaKetua" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Nama {form.watch("role") === "KETUA_RW" ? "Ketua RW" : form.watch("role") === "KEPALA_DUSUN" ? "Kepala Dusun" : "Ketua RT"}</FormLabel>
                                            <FormControl><Input placeholder="Nama lengkap" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    <FormField control={form.control} name="alamatRt" render={({ field }) => (
                                        <FormItem className="lg:col-span-2">
                                            <FormLabel>Alamat Kantor</FormLabel>
                                            <FormControl><Input placeholder="Alamat kantor" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />
                                    </>
                                )}

                                                                    <FormField
                                        control={form.control}
                                        name="password"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Password Baru (Opsional)</FormLabel>
                                                <FormControl>
                                                    <PasswordInput
                                                        placeholder="Kosongkan jika tidak ingin mengubah"
                                                        {...field}
                                                    />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="phone"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Nomor Telepon</FormLabel>
                                                <FormControl>
                                                    <Input  placeholder="08XX-XXXX-XXXX" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <FormField
                                    control={form.control}
                                    name="address"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Alamat</FormLabel>
                                            <FormControl>
                                                <Textarea  placeholder="Nomor Rumah, RT/RW" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <Button type="submit" className="w-full">
                                    Ubah
                                </Button>
                            </div>
                        </form>
                    </Form>
                </div>
            </CardContent>
        </Card>
    )

}



