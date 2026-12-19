"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Input } from "@/components/ui/Input";
import { InfoBanner } from "@/components/ui/StateViews";
import { signUpWithEmail } from "@/lib/supabase/auth";

interface SignUpErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
}

export default function SignUpPage() {
  const router = useRouter();
  const { user, isConfigured, refreshSession } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [errors, setErrors] = React.useState<SignUpErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [verificationEmail, setVerificationEmail] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  function validate(): boolean {
    const nextErrors: SignUpErrors = {};

    if (!fullName.trim() || fullName.trim().length < 2) {
      nextErrors.fullName = "Please enter your full name (at least 2 characters).";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      nextErrors.email = "Work email is required.";
    } else if (!emailRegex.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Password is required.";
    } else if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters long.";
    } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      nextErrors.password = "Include at least one letter and one number.";
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (!acceptedTerms) {
      nextErrors.terms =
        "Please acknowledge the regulatory guidance scope to continue.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!validate()) return;

    setIsSubmitting(true);
    const result = await signUpWithEmail({
      fullName,
      email,
      password,
    });
    if (!result.error && !result.data?.needsEmailVerification) {
      await refreshSession();
    }
    setIsSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      notify({
        variant: "error",
        title: "Sign up failed",
        description: result.error,
      });
      return;
    }

    if (result.data?.needsEmailVerification) {
      setVerificationEmail(email.trim());
      notify({
        variant: "success",
        title: "Verification link sent",
        description: "Check your inbox to verify your email address.",
      });
      return;
    }

    notify({
      variant: "success",
      title: "Account created",
      description: "Welcome to your LICENTRA workspace.",
    });
    router.push("/dashboard");
  }

  if (verificationEmail) {
    return (
      <AuthShell
        title="Verify your email"
        subtitle="One quick step before entering your LICENTRA compliance workspace."
        footer={
          <span>
            Already verified?{" "}
            <Link
              href="/login"
              className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
            >
              Sign in
            </Link>
          </span>
        }
      >
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-foreground">
              Confirmation email sent
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              We sent a verification link to{" "}
              <span className="font-medium text-foreground">
                {verificationEmail}
              </span>
              . Confirm your email address, then sign in to get started.
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/login"
              className={buttonStyles({ variant: "primary", className: "w-full" })}
            >
              Continue to Sign In
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setVerificationEmail(null)}
            >
              Use a different email
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your workspace to manage business entities and FSSAI readiness."
      footer={
        <span>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!isConfigured && (
          <InfoBanner
            variant="warning"
            title="Supabase environment not configured"
            description="Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local to enable account creation."
          />
        )}

        {formError && <InfoBanner variant="error" description={formError} />}

        <Input
          label="Full Name"
          name="fullName"
          type="text"
          autoComplete="name"
          placeholder="e.g. Aarav Mehta"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.fullName}
          leftAdornment={<User className="h-4 w-4" />}
          required
        />

        <Input
          label="Work Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@company.in"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          leftAdornment={<Mail className="h-4 w-4" />}
          required
        />

        <Input
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="Use at least 8 characters with letters and numbers."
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
          label="Confirm Password"
          name="confirmPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          leftAdornment={<Lock className="h-4 w-4" />}
          required
        />

        <div className="space-y-1.5 pt-1">
          <label className="flex items-start gap-2.5 text-xs text-muted-foreground leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border-strong text-primary focus:ring-primary/30"
            />
            <span>
              I understand LICENTRA provides FSSAI licensing preparation and
              guidance only, and does not issue government licences or guarantee
              approval.
            </span>
          </label>
          {errors.terms && (
            <p className="text-xs font-medium text-danger" role="alert">
              {errors.terms}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full mt-2"
          size="lg"
          isLoading={isSubmitting}
          rightIcon={<ArrowRight className="h-4 w-4" />}
        >
          Create Account
        </Button>
      </form>
    </AuthShell>
  );
}
