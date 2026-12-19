"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { InfoBanner } from "@/components/ui/StateViews";
import { signInWithEmail } from "@/lib/supabase/auth";

interface LoginErrors {
  email?: string;
  password?: string;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect") || "/dashboard";

  const { user, isConfigured, refreshSession } = useAuth();
  const { notify } = useToast();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [errors, setErrors] = React.useState<LoginErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (user) {
      const safePath = redirectTarget.startsWith("/")
        ? redirectTarget
        : "/dashboard";
      router.replace(safePath);
    }
  }, [user, redirectTarget, router]);

  function validate(): boolean {
    const nextErrors: LoginErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!emailRegex.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Password is required.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    const result = await signInWithEmail({ email, password });
    if (!result.error) {
      await refreshSession();
    }
    setIsSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      notify({
        variant: "error",
        title: "Sign in failed",
        description: result.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: "Signed in",
      description: "Redirecting to your LICENTRA workspace.",
    });

    const safePath = redirectTarget.startsWith("/")
      ? redirectTarget
      : "/dashboard";
    router.push(safePath);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {!isConfigured && (
        <InfoBanner
          variant="warning"
          title="Supabase environment not configured"
          description="Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local to enable live authentication."
          action={
            <Link
              href="/dashboard"
              className="text-xs font-semibold text-foreground underline underline-offset-4 whitespace-nowrap"
            >
              View Workspace
            </Link>
          }
        />
      )}

      {formError && <InfoBanner variant="error" description={formError} />}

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

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="login-password"
            className="block text-[13px] font-medium text-foreground"
          >
            Password <span className="text-danger">*</span>
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Input
          id="login-password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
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
      </div>

      <Button
        type="submit"
        className="w-full mt-2"
        size="lg"
        isLoading={isSubmitting}
        rightIcon={<ArrowRight className="h-4 w-4" />}
      >
        Sign In
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in to LICENTRA"
      subtitle="Access your business profiles, FSSAI readiness assessments, and compliance workspace."
      footer={
        <span>
          New to LICENTRA?{" "}
          <Link
            href="/signup"
            className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
          >
            Create an account
          </Link>
        </span>
      }
    >
      <React.Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        }
      >
        <LoginForm />
      </React.Suspense>
    </AuthShell>
  );
}
