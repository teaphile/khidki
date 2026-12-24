import { cn } from "@/lib/utils";

interface LogoProps {
  compact?: boolean;
  className?: string;
}

export function KhidkiLogo({ compact = false, className }: LogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0d1018]">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="khidkiMark" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-secondary)" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="24" height="24" rx="5.5" stroke="url(#khidkiMark)" strokeWidth="2.2" />
          <line x1="16" y1="4" x2="16" y2="28" stroke="url(#khidkiMark)" strokeWidth="1.9" />
          <line x1="4" y1="17" x2="28" y2="17" stroke="url(#khidkiMark)" strokeWidth="1.9" />
          <circle cx="22" cy="10.5" r="1.8" fill="var(--accent)" />
        </svg>
      </span>
      {!compact && (
        <span className="text-sm font-semibold tracking-[0.12em] text-[var(--text-primary)]">
          KHIDKI
        </span>
      )}
    </div>
  );
}
