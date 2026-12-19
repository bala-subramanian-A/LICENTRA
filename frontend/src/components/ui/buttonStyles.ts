import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "accent"
  | "secondary"
  | "outline"
  | "outlineDark"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground shadow-[0_2px_6px_rgba(11,18,34,0.18),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#1a2742] hover:shadow-[0_10px_22px_-6px_rgba(11,18,34,0.42),inset_0_1px_0_rgba(255,255,255,0.14)] focus-visible:ring-teal-500/35",
  accent:
    "bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-semibold shadow-[0_4px_16px_rgba(20,184,166,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] hover:from-teal-400 hover:to-emerald-400 hover:shadow-[0_10px_26px_-4px_rgba(20,184,166,0.45),inset_0_1px_0_rgba(255,255,255,0.5)] focus-visible:ring-teal-400/50",
  secondary:
    "bg-surface-muted text-foreground hover:bg-slate-200/90 hover:shadow-[0_6px_16px_-6px_rgba(15,23,42,0.14)] focus-visible:ring-teal-500/30",
  outline:
    "border border-border bg-surface text-foreground shadow-2xs hover:bg-surface hover:border-teal-600/40 hover:shadow-[0_8px_18px_-6px_rgba(15,23,42,0.10)] focus-visible:ring-teal-500/30",
  outlineDark:
    "border border-white/15 bg-white/[0.04] text-slate-100 backdrop-blur-sm hover:bg-white/[0.11] hover:border-teal-400/45 hover:shadow-[0_8px_22px_-6px_rgba(20,184,166,0.22)] focus-visible:ring-teal-400/40",
  ghost:
    "text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:ring-teal-500/25",
  danger:
    "bg-danger text-white shadow-xs hover:bg-red-700 hover:shadow-[0_8px_20px_-6px_rgba(185,28,28,0.4)] focus-visible:ring-red-500/35",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-lg",
  lg: "h-11 px-5 text-sm gap-2 rounded-xl",
};

export function buttonStyles({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "licentra-btn-motion group inline-flex items-center justify-center font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none whitespace-nowrap",
    variantClasses[variant],
    sizeClasses[size],
    className
  );
}
