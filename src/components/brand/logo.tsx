import { cn } from "@/lib/utils";

interface LogoProps {
  compact?: boolean;
  className?: string;
}

export function MeloSaathLogo({ compact = false, className }: LogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0d1018] shadow-sm">
        <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="msLogoGrad" x1="4" y1="6" x2="32" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--accent)" />
              <stop offset="100%" stopColor="var(--accent-secondary)" />
            </linearGradient>
          </defs>
          <rect x="4" y="14" width="3.8" height="8" rx="1.9" fill="url(#msLogoGrad)" />
          <rect x="10.2" y="9" width="3.8" height="18" rx="1.9" fill="url(#msLogoGrad)" />
          <rect x="16.4" y="5" width="3.8" height="26" rx="1.9" fill="url(#msLogoGrad)" />
          <rect x="22.6" y="11" width="3.8" height="14" rx="1.9" fill="url(#msLogoGrad)" />
          <rect x="28.8" y="15" width="3.2" height="6" rx="1.6" fill="url(#msLogoGrad)" opacity="0.75" />
        </svg>
      </span>
      {!compact && (
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Melo<span className="accent-gradient-text">Saath</span>
          </div>
          <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            SaathWave
          </div>
        </div>
      )}
    </div>
  );
}
