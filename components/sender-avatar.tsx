import { cn } from "@/lib/utils";

export function SenderAvatar({ name, highlight }: { name: string; highlight?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full font-medium",
        highlight ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
      )}
    >
      {name.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? "?"}
    </span>
  );
}
