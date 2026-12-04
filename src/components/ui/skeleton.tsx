import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("sup-esqueleto rounded-md", className)} {...props} />;
}

export { Skeleton };
