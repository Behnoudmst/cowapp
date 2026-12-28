"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

function format(date: string, full?: boolean) {
  const value = new Date(date);
  if (full) return value.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return value.toDateString() === new Date().toDateString()
    ? value.toLocaleTimeString(undefined, { timeStyle: "short" })
    : value.toLocaleDateString(undefined, { dateStyle: "medium" });
}

/** Formats in the phone's time zone, which the server does not know. */
export function LocalTime({ date, full, className }: { date: string; full?: boolean; className?: string }) {
  const label = useSyncExternalStore(subscribe, () => format(date, full), () => "");
  return (
    <time dateTime={date} className={className}>
      {label}
    </time>
  );
}
