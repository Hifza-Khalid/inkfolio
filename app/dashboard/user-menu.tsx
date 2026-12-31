"use client";

import { useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Settings,
  CreditCard,
  Sparkles,
  LogOut,
  ChevronDown,
} from "lucide-react";

interface UserMenuProps {
  name: string | null | undefined;
  email: string;
}

function initials(name: string | null | undefined, email: string): string {
  if (name && name.trim().length > 0) {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return email[0].toUpperCase();
}

export function UserMenu({ name, email }: UserMenuProps) {
  const router = useRouter();

  async function handleSignOut() {
    await fetch("/api/auth/sign-out", { method: "POST" });
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 outline-none
                   hover:bg-white/5 transition-colors cursor-pointer"
      >
        <Avatar className="size-8 ring-2 ring-zinc-700">
          <AvatarFallback className="bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-xs font-semibold">
            {initials(name, email)}
          </AvatarFallback>
        </Avatar>
        <span className="hidden sm:block text-sm font-medium text-zinc-200 max-w-[120px] truncate">
          {name ?? email}
        </span>
        <ChevronDown className="hidden sm:block size-3.5 text-zinc-500 shrink-0" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-56 bg-zinc-900 border-zinc-800 text-zinc-200"
      >
        {/* Account label */}
        <DropdownMenuLabel className="px-2.5 py-2">
          <p className="text-xs font-semibold text-zinc-100 truncate">
            {name ?? "Account"}
          </p>
          <p className="text-xs text-zinc-500 truncate">{email}</p>
        </DropdownMenuLabel>

        <DropdownMenuSeparator className="bg-zinc-800" />

        <DropdownMenuItem
          className="gap-2.5 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer"
          onClick={() => router.push("/settings")}
        >
          <Settings className="size-4 text-zinc-500" />
          Settings
        </DropdownMenuItem>

        <DropdownMenuItem
          className="gap-2.5 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer"
          onClick={() => router.push("/billing")}
        >
          <CreditCard className="size-4 text-zinc-500" />
          Pricing &amp; Billing
        </DropdownMenuItem>

        <DropdownMenuItem
          className="gap-2.5 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer"
          onClick={() => router.push("/whats-new")}
        >
          <Sparkles className="size-4 text-zinc-500" />
          What&apos;s New
        </DropdownMenuItem>

        <DropdownMenuSeparator className="bg-zinc-800" />

        <DropdownMenuItem
          className="gap-2.5 text-red-400 focus:bg-red-950/60 focus:text-red-300 cursor-pointer"
          onClick={handleSignOut}
        >
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
