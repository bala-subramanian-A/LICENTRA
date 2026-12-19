"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      hint,
      error,
      leftAdornment,
      rightAdornment,
      className,
      required,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-[13px] font-medium text-foreground"
          >
            {label}
            {required && (
              <span className="ml-0.5 text-danger" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative flex items-center group">
          {leftAdornment && (
            <span className="pointer-events-none absolute left-3.5 text-slate-400 transition-colors group-focus-within:text-accent flex items-center">
              {leftAdornment}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              "h-11 w-full rounded-xl border bg-slate-50/50 px-3.5 text-sm text-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] placeholder:text-slate-400 transition-all duration-200 focus:bg-surface focus:outline-none focus:ring-4 focus:ring-offset-0 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted",
              error
                ? "border-danger focus:border-danger focus:ring-red-500/15"
                : "border-border hover:border-teal-600/35 focus:border-teal-600 focus:ring-teal-500/15",
              leftAdornment ? "pl-10" : undefined,
              rightAdornment ? "pr-10" : undefined,
              className
            )}
            {...props}
          />

          {rightAdornment && (
            <span className="absolute right-3 flex items-center text-slate-400">
              {rightAdornment}
            </span>
          )}
        </div>

        {error && (
          <p id={errorId} className="text-xs font-medium text-danger" role="alert">
            {error}
          </p>
        )}
        {!error && hint && (
          <p id={hintId} className="text-xs text-muted">
            {hint}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
