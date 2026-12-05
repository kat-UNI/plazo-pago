import { cn } from "@/lib/cn";

type Props = {
  className?: string;
  alt?: string;
};

export function Logo({ className, alt = "PlazoPago" }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.svg"
      alt={alt}
      width={40}
      height={40}
      className={cn("h-9 w-9 shrink-0", className)}
    />
  );
}
