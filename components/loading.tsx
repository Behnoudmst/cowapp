import { Skeleton } from "@/components/ui/skeleton";

export function LoadingList() {
  return (
    <div role="status" className="space-y-6 p-4">
      <span className="sr-only">Loading mail…</span>
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-11 rounded-full" />
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadingPage({ label }: { label: string }) {
  return (
    <div role="status" className="space-y-4 p-4 pt-16">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-7 w-3/4" />
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-48" />
    </div>
  );
}
