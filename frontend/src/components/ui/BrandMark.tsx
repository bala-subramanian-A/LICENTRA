import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({
  href = "/",
  compact = false,
  dark = false,
  className,
}: {
  href?: string;
  compact?: boolean;
  dark?: boolean;
  className?: string;
}) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5 select-none group", className)}>
      <span
        className={cn(
          "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-all duration-200",
          dark
            ? "border-teal-400/30 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 text-white shadow-[0_0_20px_rgba(45,212,191,0.16),inset_0_1px_0_rgba(255,255,255,0.1)] group-hover:border-teal-400/50"
            : "border-slate-800/90 bg-gradient-to-br from-[#0B1222] to-[#162238] text-white shadow-[0_2px_8px_rgba(11,18,34,0.22),inset_0_1px_0_rgba(255,255,255,0.12)]"
        )}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.5L19.5 6.2V12.4C19.5 17.1 16.3 20.8 12 22C7.7 20.8 4.5 17.1 4.5 12.4V6.2L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 12.2L11.1 14.5L15.6 9.6"
            stroke="#2DD4BF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display text-[15px] font-bold tracking-[-0.02em]",
              dark ? "text-white" : "text-foreground"
            )}
          >
            LICENTRA
          </span>
          <span
            className={cn(
              "mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.18em]",
              dark ? "text-teal-300/80" : "text-accent"
            )}
          >
            Compliance OS
          </span>
        </span>
      )}
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
