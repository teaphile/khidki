"use client";

import { cn, getDeterministicGradient, getInitials } from "@/lib/utils";

interface AvatarProps {
  name: string;
  seed?: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  online?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-20 w-20 text-xl",
};

export function Avatar({ name, seed, src, size = "md", online, className }: AvatarProps) {
  return (
    <div className={cn("relative shrink-0", className)}>
      {src ? (
        <img
          src={src}
          alt={name}
          className={cn("rounded-full object-cover ring-1 ring-white/10", SIZE_MAP[size])}
        />
      ) : (
        <div
          style={{ background: getDeterministicGradient(seed || name) }}
          className={cn(
            "flex items-center justify-center rounded-full font-semibold text-white ring-1 ring-white/15 select-none",
            SIZE_MAP[size]
          )}
        >
          {getInitials(name)}
        </div>
      )}
      {online !== undefined && (
        <span
          className={cn(
            "absolute bottom-0 right-0 rounded-full ring-2 ring-[var(--bg-surface)]",
            size === "xs" || size === "sm" ? "h-2 w-2" : "h-2.5 w-2.5",
            online ? "bg-[var(--success)]" : "bg-[var(--text-muted)]"
          )}
        />
      )}
    </div>
  );
}
