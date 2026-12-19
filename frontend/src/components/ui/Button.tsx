"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  buttonStyles,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/buttonStyles";

export { buttonStyles, type ButtonSize, type ButtonVariant };

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={buttonStyles({ variant, size, className })}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon && (
            <span className="shrink-0 licentra-icon-interactive">{leftIcon}</span>
          )
        )}
        <span>{children}</span>
        {!isLoading && rightIcon && (
          <span className="shrink-0 licentra-icon-arrow">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";

