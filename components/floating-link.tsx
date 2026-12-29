import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Holds the main actions of a screen, always in the same place and inside the column on wide screens. */
export function FloatingLinks({ children }: { children: ReactNode }) {
  return (
    <div className="fixed right-[max(1.25rem,calc(50vw-19.75rem))] bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 flex gap-2">
      {children}
    </div>
  );
}

type Props = { href: string; label: string; icon: LucideIcon; variant?: "default" | "secondary" };

export function FloatingLink({ href, label, icon: Icon, variant }: Props) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant }), "h-14 gap-2 rounded-full px-6 text-base shadow-lg")}>
      <Icon aria-hidden className="size-5" />
      {label}
    </Link>
  );
}
