"use client";

import { PanelLeftIcon } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "./mode-toggle";

export function AppHeader() {
  const { toggleSidebar } = useSidebar();

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleSidebar}
          className="-ml-1 gap-1.5 px-2.5 font-semibold"
        >
          <PanelLeftIcon className="size-4" />
          Menu
          <span className="sr-only">Toggle Sidebar</span>
        </Button>
        <Separator
          orientation="vertical"
          className="mx-2 data-[orientation=vertical]:h-4"
        />
        <h1 className="text-base font-medium">Desa Sukamaju</h1>
        <div className="ml-auto flex items-center gap-2">
          <ModeToggle/>
        </div>
      </div>
    </header>
  );
}
