import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The main action of a screen, always in the same place and inside the column on wide screens. */
export function FloatingLink({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  return (
    <Link
      href={href}
      className={cn(
        buttonVariants(),
        "fixed right-[max(1.25rem,calc(50vw-19.75rem))] bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 h-14 gap-2 rounded-full px-6 text-base shadow-lg",
      )}
    >
      <Icon aria-hidden className="size-5" />
      {label}
    </Link>
  );
}
