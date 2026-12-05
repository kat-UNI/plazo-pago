import { cn } from "@/lib/cn";

type Props = { children: React.ReactNode; color?: "indigo" | "green" | "red" | "amber" | "slate"; className?: string };

export function Badge({ children, color = "slate", className }: Props) {
  const colors: Record<string, string> = {
    indigo: "bg-accent-soft text-accent",
    green: "bg-[var(--success-soft)] text-[var(--success)]",
    red: "bg-[var(--danger-soft)] text-[var(--danger)]",
    amber: "bg-[var(--warning-soft)] text-[var(--warning)]",
    slate: "bg-surface text-muted",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        colors[color],
        className
      )}
    >
      {children}
    </span>
  );
}
