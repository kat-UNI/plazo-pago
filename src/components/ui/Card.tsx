import { cn } from "@/lib/cn";

type Props = React.HTMLAttributes<HTMLDivElement> & {
  hover?: boolean;
};

export function Card({ className, hover = false, children, ...rest }: Props) {
  return (
    <div className={cn("card p-5 sm:p-6", hover && "card-hover", className)} {...rest}>
      {children}
    </div>
  );
}
