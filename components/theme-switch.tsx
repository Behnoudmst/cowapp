"use client";

import { MoonIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function useDarkTheme() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === "dark", () => false);
}

function setDarkTheme(dark: boolean) {
  // Choosing what the device already uses removes the saved choice, so the app follows the device again.
  if (dark === window.matchMedia("(prefers-color-scheme: dark)").matches) localStorage.removeItem("theme");
  else localStorage.setItem("theme", dark ? "dark" : "light");
  // Browsers only tell other tabs, so this tab's theme script is told here.
  window.dispatchEvent(new Event("storage"));
}

export function ThemeSwitch() {
  const dark = useDarkTheme();
  return (
    <Label className="h-12 cursor-pointer gap-3 rounded-lg px-3 text-base hover:bg-muted">
      <MoonIcon aria-hidden className="size-5" />
      <span className="flex-1">Dark mode</span>
      <Switch checked={dark} onCheckedChange={setDarkTheme} />
    </Label>
  );
}
