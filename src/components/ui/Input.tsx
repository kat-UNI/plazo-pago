import { cn } from "@/lib/cn";

type Props = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
};

export function Input({ label, error, className, ...rest }: Props) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      <input
        className={cn(
          "w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted/60 focus:border-accent focus:ring-4 focus:ring-[var(--accent-soft)]",
          error && "border-[var(--danger)]/60 focus:border-[var(--danger)] focus:ring-[var(--danger-soft)]",
          className
        )}
        {...rest}
      />
      {error && <span className="mt-1.5 block text-xs text-[var(--danger)]">{error}</span>}
    </label>
  );
}
