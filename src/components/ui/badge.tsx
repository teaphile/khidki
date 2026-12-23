import { cn } from "@/lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "accent" | "success" | "warning" | "danger";
  className?: string;
}

export function Badge({ children, variant = "default", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        variant === "default" && "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]",
        variant === "accent" && "bg-[var(--accent-soft)] text-[var(--accent)] border border-[color-mix(in_srgb,var(--accent)_30%,transparent)]",
        variant === "success" && "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25",
        variant === "warning" && "bg-amber-500/15 text-amber-400 border border-amber-500/25",
        variant === "danger" && "bg-red-500/15 text-red-400 border border-red-500/25",
        className
      )}
    >
      {children}
    </span>
  );
}
