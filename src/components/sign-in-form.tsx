"use client"

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PATHS } from "@/constants/paths";
import { signInAction } from "@/lib/server/actions/auth";
import { cn } from "@/lib/utils";
import { signInSchema, TSignInSchema } from "@/lib/validators/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { PasswordInput } from "@/components/password-input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";

export const SignInForm = ({
  className,
  ...props
}: React.ComponentProps<"form">) => {

  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<TSignInSchema>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    setIsLoading(true);
    try {
      const response = await signInAction(data);
      if (response.status === 200) {
        form.reset();
        toast.success(response.message);
        window.location.href = "/dashboard";
      }
      else toast.error(response.message);
    } catch (error) {
      if (error instanceof Error) {
        return toast.error("Terjadi kesalahan pada server.");
      }
    } finally {
      setIsLoading(false);
    }
  });

  return (
    <Form {...form}>
      <form
        onSubmit={onSubmit}
        className={cn("flex flex-col gap-6", className)}
        {...props}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-2xl font-bold">Masuk</h1>
          <p className="text-muted-foreground text-sm text-balance">
            Silahkan login untuk masuk ke dalam sistem
          </p>
        </div>
        <div className="grid gap-6">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email atau NIK</FormLabel>
                <FormControl>
                  <Input placeholder="email atau NIK (16 digit)" {...field} disabled={isLoading} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center">
                  <FormLabel>Password</FormLabel>
                  <Link
                    href={PATHS.FORGOT_PASSWORD}
                    className="ml-auto text-sm underline-offset-2 hover:underline"
                  >
                    Lupa Password?
                  </Link>
                </div>
                <FormControl>
                  <PasswordInput placeholder="kata sandi" {...field} disabled={isLoading} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Memproses...
              </>
            ) : (
              "Masuk"
            )}
          </Button>
        </div>
        <div className="text-center text-sm">
          Belum Punya Akun?{" "}
          <Link href="/masuk?tab=daftar" className="underline underline-offset-4">
            Daftar
          </Link>
        </div>
        <div className="text-center text-sm">
          Belum Verifikasi Email?{" "}
          <Link href={PATHS.EMAIL_VERIFICATION} className="underline underline-offset-4">
            Verifikasi
          </Link>
        </div>
        <p className="mt-1 animate-pulse text-center text-sm font-bold text-red-600">
         Periksa Balasan Email di Inbox/Spam
        </p>
      </form>
    </Form>
  );
};

