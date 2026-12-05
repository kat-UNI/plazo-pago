"use client";

import { useTheme } from "@/components/ThemeProvider";
import { MoonIcon, SunIcon } from "@/components/ui/Icons";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, mounted, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      className={
        className ||
        "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-card-border bg-card text-muted transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      }
      aria-label="Cambiar tema"
      type="button"
    >
      {!mounted ? (
        <span className="h-[17px] w-[17px]" />
      ) : theme === "dark" ? (
        <SunIcon width={17} height={17} />
      ) : (
        <MoonIcon width={17} height={17} />
      )}
    </button>
  );
}
