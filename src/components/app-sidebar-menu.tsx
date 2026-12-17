"use client";

import { type Icon } from "@tabler/icons-react";

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Role, User } from "@/generated/prisma";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/ui/sidebar";

type TitleOrFn = string | ((role: Role) => string);

type AppSidebarMenuProps = {
  user: Omit<User, "password">;
  title: TitleOrFn;
  items: {
    name: string;
    desc?: string;
    url: string;
    icon: Icon;
    roles: Role[];
  }[];
};

export const AppSidebarMenu = ({ title, items, user }: AppSidebarMenuProps) => {
  const pathname = usePathname().split("/")[1];
  const { isMobile, setOpenMobile } = useSidebar();

  const checkActiveMenu = (url: string) => {
    return pathname === url.split("/")[1];
  };

  const filterItems = () => {
    let filtered = items.filter((item) => item.roles.includes(user.role));
    // Kepala Desa & Sekretaris Desa (PETUGAS dengan jabatan tersebut): hanya 4 menu
    // TIDAK berlaku untuk KETUA_RW dan KEPALA_DUSUN (mereka punya role sendiri, bukan jabatan)
    if (user.role === "PETUGAS" && (user.jabatan === "Kepala Desa" || user.jabatan === "Sekretaris Desa")) {
      const allowedUrls = ["/dashboard", "/data-warga", "/progres-pengajuan", "/pengaturan"];
      filtered = filtered.filter((item) => allowedUrls.includes(item.url));
    }
    return filtered;
  };

  // Judul bisa berupa string statis atau fungsi role
  const groupTitle = typeof title === "function" ? title(user.role) : title;

  return (
    <SidebarGroup className={cn("group-data-[collapsible=icon]:hidden", { "hidden": filterItems().length === 0 })}>
      <SidebarGroupLabel>{groupTitle}</SidebarGroupLabel>
      <SidebarMenu>
        {filterItems().map((item) => (
          <SidebarMenuItem key={item.name}>
            <SidebarMenuButton asChild isActive={checkActiveMenu(item.url)}>
              <Link
                href={item.url}
                onClick={() => { if (isMobile) setOpenMobile(false); }}
              >
                <item.icon />
                <span className="flex flex-col">
                  <span>{item.name}</span>
                  {item.desc && (
                    <span className="text-[10px] text-gray-400 leading-tight">{item.desc}</span>
                  )}
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
};



