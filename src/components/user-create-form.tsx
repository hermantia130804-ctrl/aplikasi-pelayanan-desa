"use client"

import { PATHS } from "@/constants/paths";
import { createUserAction } from "@/lib/server/actions/user";
import { cn } from "@/lib/utils";
import { createUserSchema, TCreateUserSchema } from "@/lib/validators/user";
import { zodResolver } from "@hookform/resolvers/zod";
import { Crown, UserCog2Icon, UserIcon, HomeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage
} from "./ui/form";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { JABATAN_PETUGAS } from "@/constants/jabatan";
import { Textarea } from "./ui/textarea";
import { GambarUploadField } from "@/components/gambar-upload-field";
import { PasswordInput } from "@/components/password-input";

export const UserCreateForm = ({
    className,
    ...props
}: React.ComponentProps<"div">) => {
    const router = useRouter();
    const form = useForm<TCreateUserSchema>({
        resolver: zodResolver(createUserSchema),
        defaultValues: {
            email: "",
            password: "",
            address: "",
            phone: "",
            name: "",
            nik: "",
            role: "USER",
            jabatan: "",
            noRt: "",
            noRw: "",
            namaDusun: "",
            foto: "",
        },
    });

    const onSubmit = form.handleSubmit(async (data) => {
        try {
            const response = await createUserAction(data);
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
                            {/* Foto profil (opsional) */}
                            <FormField
                                control={form.control}
                                name="foto"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Foto Profil (Opsional)</FormLabel>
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
                            <FormField
                                control={form.control}
                                name="password"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Password</FormLabel>
                                        <FormControl>
                                            <PasswordInput showRequirements={true} placeholder="Kata Sandi" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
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
                                    <FormField
                                        control={form.control}
                                        name="jabatan"
                                        render={({ field }) => (
                                            <FormItem className="lg:col-span-2">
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
                                )}
                                {(form.watch("role") === "RT" || form.watch("role") === "KETUA_RW" || form.watch("role") === "KEPALA_DUSUN") && (
                                    <>
                                        {form.watch("role") === "RT" && (
                                            <FormField
                                                control={form.control}
                                                name="noRt"
                                                render={({ field }) => (
                                                    <FormItem className="lg:col-span-2">
                                                        <FormLabel>Nomor RT</FormLabel>
                                                        <FormControl>
                                                            <Input placeholder="001" {...field} />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        )}
                                        {(form.watch("role") === "RT" || form.watch("role") === "KETUA_RW") && (
                                            <FormField
                                                control={form.control}
                                                name="noRw"
                                                render={({ field }) => (
                                                    <FormItem className="lg:col-span-2">
                                                        <FormLabel>Nomor RW</FormLabel>
                                                        <FormControl>
                                                            <Input placeholder="002" {...field} />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        )}
                                        <FormField
                                            control={form.control}
                                            name="namaDusun"
                                            render={({ field }) => (
                                                <FormItem className="lg:col-span-2">
                                                    <FormLabel>Nama Dusun</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="CIBODAS" {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </>
                                )}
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
                                Tambah
                            </Button>
                        </div>
                    </form>
                </Form>
            </div>
        </CardContent>
    </Card>
    )

}
