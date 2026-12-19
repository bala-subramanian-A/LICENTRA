import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  ClipboardCheck,
  FolderCheck,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";

const authHighlights = [
  {
    icon: Building2,
    title: "Multi-entity workspace",
    detail: "Organize legal structures, states, and food premises records.",
  },
  {
    icon: ClipboardCheck,
    title: "Backend-evaluated intake",
    detail: "Structured FSSAI operational questionnaires with zero guesswork.",
  },
  {
    icon: FolderCheck,
    title: "Audit-ready preparation",
    detail: "Centralized checklists, reports, and regulatory guidance.",
  },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[470px_1fr] bg-background">
      {/* Left Midnight Atmospheric Brand Rail */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-midnight-atmosphere px-10 py-10 text-white border-r border-white/[0.08]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_90%_80%_at_30%_20%,#000_50%,transparent_100%)]"
        />

        <div className="relative space-y-10">
          <BrandMark href="/" dark />

          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-400/10 px-3 py-1 text-xs font-medium text-teal-200">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              <span>FSSAI Compliance Infrastructure</span>
            </div>

            <h1 className="font-display text-[1.75rem] font-bold tracking-[-0.03em] text-white leading-[1.18]">
              Precision regulatory preparation for Indian food businesses.
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              Sign in to manage entity profiles, complete guided FSSAI
              readiness checks, and organize compliance documentation.
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            {authHighlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-400/20 bg-teal-400/10 text-teal-300">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative space-y-3 border-t border-white/10 pt-6">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-300">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Regulatory Preparation Scope</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            {COMPLIANCE_DISCLAIMER}
          </p>
        </div>
      </aside>

      {/* Right Crisp Architectural Form Surface */}
      <main className="relative flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-grid-light [mask-image:radial-gradient(ellipse_75%_65%_at_50%_40%,#000_40%,transparent_100%)]"
        />

        {/* Top bar */}
        <div className="relative flex items-center justify-between">
          <div className="lg:hidden">
            <BrandMark href="/" />
          </div>
          <Link
            href="/"
            className="licentra-btn-motion ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-2xs backdrop-blur-sm hover:border-teal-600/35 hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Centered Auth Card */}
        <div className="relative mx-auto my-8 w-full max-w-[430px] animate-fade-up">
          <div className="mb-6 space-y-1.5">
            <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-foreground sm:text-[1.7rem]">
              {title}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {subtitle}
            </p>
          </div>

          <div className="licentra-floating-glass rounded-2xl border p-6 sm:p-8">
            {children}
          </div>

          {footer && (
            <div className="mt-6 text-center text-sm text-muted-foreground">
              {footer}
            </div>
          )}
        </div>

        {/* Bottom footnote */}
        <div className="relative flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted">
          <span>
            Secured with Supabase Authentication · Browser-safe public keys only.
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            LICENTRA · IN
          </span>
        </div>
      </main>
    </div>
  );
}
