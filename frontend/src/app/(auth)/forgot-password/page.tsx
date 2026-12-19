"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { InfoBanner } from "@/components/ui/StateViews";
import {
  requestPasswordReset,
  updateUserPassword,
} from "@/lib/supabase/auth";

function ForgotPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isResetMode = searchParams.get("mode") === "reset";

  const { isConfigured } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [emailError, setEmailError] = React.useState<string | undefined>();
  const [passwordError, setPasswordError] = React.useState<string | undefined>();
  const [confirmError, setConfirmError] = React.useState<string | undefined>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [emailSentTo, setEmailSentTo] = React.useState<string | null>(null);

  async function handleRequestReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setEmailError(undefined);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      setEmailError("Email address is required.");
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setEmailError("Enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    const result = await requestPasswordReset(email);
    setIsSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      notify({
        variant: "error",
        title: "Reset request failed",
        description: result.error,
      });
      return;
    }

    setEmailSentTo(email.trim());
    notify({
      variant: "success",
      title: "Reset instructions sent",
      description: "Check your email inbox for the recovery link.",
    });
  }

  async function handleUpdatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setPasswordError(undefined);
    setConfirmError(undefined);

    let hasError = false;
    if (!newPassword || newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters long.");
      hasError = true;
    } else if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPasswordError("Include at least one letter and one number.");
      hasError = true;
    }

    if (confirmPassword !== newPassword) {
      setConfirmError("Passwords do not match.");
      hasError = true;
    }

    if (hasError) return;

    setIsSubmitting(true);
    const result = await updateUserPassword(newPassword);
    setIsSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      notify({
        variant: "error",
        title: "Unable to update password",
        description: result.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: "Password updated",
      description: "You can now continue in your LICENTRA workspace.",
    });
    router.push("/dashboard");
  }

  if (emailSentTo) {
    return (
      <div className="space-y-4 text-center py-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold text-foreground">
            Check your inbox
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            If an account exists for{" "}
            <span className="font-medium text-foreground">{emailSentTo}</span>,
            you will receive password reset instructions shortly.
          </p>
        </div>
        <div className="pt-2 flex flex-col gap-2">
          <Link
            href="/login"
            className={buttonStyles({ variant: "primary", className: "w-full" })}
          >
            Return to Sign In
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEmailSentTo(null)}
          >
            Try another email address
          </Button>
        </div>
      </div>
    );
  }

  if (isResetMode) {
    return (
      <form onSubmit={handleUpdatePassword} className="space-y-4" noValidate>
        {formError && <InfoBanner variant="error" description={formError} />}

        <Input
          label="New Password"
          name="newPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          error={passwordError}
          leftAdornment={<Lock className="h-4 w-4" />}
          rightAdornment={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="p-1 text-muted hover:text-foreground cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          }
          required
        />

        <Input
          label="Confirm New Password"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={confirmError}
          leftAdornment={<Lock className="h-4 w-4" />}
          required
        />

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          Update Password
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
      {!isConfigured && (
        <InfoBanner
          variant="warning"
          title="Supabase environment not configured"
          description="Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local to send password reset emails."
        />
      )}

      {formError && <InfoBanner variant="error" description={formError} />}

      <Input
        label="Registered Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="name@company.in"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={emailError}
        hint="We will send a secure recovery link to this address."
        leftAdornment={<Mail className="h-4 w-4" />}
        required
      />

      <Button
        type="submit"
        className="w-full"
        size="lg"
        isLoading={isSubmitting}
        rightIcon={<ArrowRight className="h-4 w-4" />}
      >
        Send Reset Link
      </Button>
    </form>
  );
}

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Recover access to your LICENTRA compliance workspace."
      footer={
        <span>
          Remembered your password?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
          >
            Back to Sign In
          </Link>
        </span>
      }
    >
      <React.Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        }
      >
        <ForgotPasswordForm />
      </React.Suspense>
    </AuthShell>
  );
}
