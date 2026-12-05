import { cn } from "@/lib/cn";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger" | "outline" | "success";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
};

export function Button({ className, variant = "primary", size = "md", loading, children, ...rest }: Props) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] disabled:pointer-events-none disabled:opacity-50";
  const variants: Record<string, string> = {
    primary: "bg-accent text-white shadow-sm hover:bg-accent-hover",
    success: "bg-[var(--success)] text-white shadow-sm hover:brightness-95",
    ghost: "text-muted hover:bg-surface hover:text-foreground",
    danger: "bg-[var(--danger)] text-white shadow-sm hover:brightness-95",
    outline: "border border-card-border bg-card text-foreground hover:bg-surface",
  };
  const sizes: Record<string, string> = {
    sm: "h-9 px-3.5 text-xs",
    md: "h-10 px-4 text-sm",
    lg: "h-11 px-5 text-sm",
  };
  return (
    <button className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />}
      {children}
    </button>
  );
}
