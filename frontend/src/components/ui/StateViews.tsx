import * as React from "react";
import { AlertCircle, Info, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "animate-fade-up flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface/90 text-center",
        compact ? "px-5 py-8" : "px-6 py-12",
        className
      )}
    >
      {icon && (
        <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl border border-teal-200/70 bg-[#E8F2F2] text-[#078674] shadow-2xs">
          {icon}
        </div>
      )}
      <h3 className="font-display text-base font-semibold text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs sm:text-sm text-muted-foreground leading-relaxed">
        {description}
      </p>
      {action && (
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          {action}
        </div>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Unable to load data",
  description,
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-red-200 bg-danger-soft/60 px-6 py-10 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-danger">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground leading-relaxed">
        {description}
      </p>
      {onRetry && (
        <div className="mt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function InfoBanner({
  title,
  description,
  variant = "info",
  action,
  className,
}: {
  title?: string;
  description: string;
  variant?: "info" | "warning" | "error";
  action?: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: "border-sky-200 bg-info-soft text-slate-800",
    warning: "border-amber-200 bg-warning-soft text-slate-800",
    error: "border-red-200 bg-danger-soft text-slate-800",
  }[variant];

  const iconColor = {
    info: "text-info",
    warning: "text-warning",
    error: "text-danger",
  }[variant];

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        styles,
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <Info className={cn("mt-0.5 h-4 w-4 shrink-0", iconColor)} aria-hidden="true" />
        <div>
          {title && <p className="font-semibold text-foreground">{title}</p>}
          <p className="text-muted-foreground leading-relaxed">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

