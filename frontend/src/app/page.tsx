import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  FolderCheck,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { LandingNav } from "@/components/landing/LandingNav";
import { BrandMark } from "@/components/ui/BrandMark";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { COMPLIANCE_DISCLAIMER } from "@/lib/mock/data";

const bentoCapabilities = [
  {
    code: "01 / ENTITY GRAPH",
    icon: Building2,
    title: "Multi-Entity Business Profiles",
    description:
      "Model legal entities, operating states, premises metadata, and food operational scopes cleanly in one structured repository.",
    span: "lg:col-span-7",
    accent: "text-teal-600 bg-teal-50 border-teal-200/70",
    detail: "Supports proprietorships, LLPs, partnerships, and private limited structures.",
  },
  {
    code: "02 / ASSESSMENT ENGINE",
    icon: ClipboardCheck,
    title: "Guided FSSAI Intake",
    description:
      "Structured operational questionnaires evaluated directly by the LICENTRA backend service—zero frontend guesswork.",
    span: "lg:col-span-5",
    accent: "text-emerald-600 bg-emerald-50 border-emerald-200/70",
    detail: "Backend-driven regulatory ruleset & structured result payloads.",
  },
  {
    code: "03 / DOCUMENT VAULT",
    icon: FolderCheck,
    title: "Document Readiness Matrix",
    description:
      "Track entity proofs, premises records, and hygiene documentation against assessment requirements prior to portal submission.",
    span: "lg:col-span-5",
    accent: "text-sky-700 bg-sky-50 border-sky-200/70",
    detail: "Clear status tracking from pending to verified preparation.",
  },
  {
    code: "04 / COMPLIANCE INTELLIGENCE",
    icon: FileBarChart2,
    title: "Audit-Ready Reports & AI Guidance",
    description:
      "Generate clean compliance preparation summaries and inspect contextual regulatory guidance in a disciplined enterprise workspace.",
    span: "lg:col-span-7",
    accent: "text-slate-900 bg-slate-100 border-slate-200",
    detail: "Built for founders, compliance leads, and food operations teams.",
  },
];

const workflowStages = [
  {
    step: "01",
    tag: "PROFILE",
    title: "Establish your entity context",
    description:
      "Capture business entity structure, operating location, and food activity classification as a persistent workspace record.",
  },
  {
    step: "02",
    tag: "EVALUATE",
    title: "Complete structured FSSAI intake",
    description:
      "Answer clear, unambiguous operational questions. Responses are processed by the backend regulatory engine to produce your preparation plan.",
  },
  {
    step: "03",
    tag: "PREPARE",
    title: "Assemble records & review reports",
    description:
      "Work through your tailored document checklist, verify regulatory guidance, and export preparation summaries before official portal filing.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <LandingNav />

      <main className="flex-1">
        {/* Midnight Futuristic Hero */}
        <section className="relative overflow-hidden bg-midnight-atmosphere text-white border-b border-white/[0.08]">
          {/* Masked architectural grid overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-grid-dark [mask-image:radial-gradient(ellipse_85%_75%_at_50%_20%,#000_55%,transparent_100%)]"
          />

          <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center lg:gap-10">
              {/* Left Asymmetric Narrative */}
              <div className="lg:col-span-6 space-y-7 animate-fade-up">
                <div className="inline-flex items-center gap-2.5 rounded-full border border-teal-400/25 bg-teal-400/10 px-3.5 py-1.5 text-xs font-medium text-teal-200 backdrop-blur-sm">
                  <span
                    className="h-2 w-2 rounded-full bg-teal-400 animate-beacon"
                    aria-hidden="true"
                  />
                  <span>India Regulatory Preparation · FSSAI Architecture</span>
                </div>

                <h1 className="font-display text-4xl font-extrabold tracking-[-0.035em] leading-[1.05] text-white sm:text-5xl lg:text-[3.5rem]">
                  Regulatory clarity,{" "}
                  <span className="bg-gradient-to-r from-teal-300 via-emerald-300 to-sky-300 bg-clip-text text-transparent">
                    engineered before you file.
                  </span>
                </h1>

                <p className="max-w-xl text-base text-slate-300 sm:text-lg leading-relaxed">
                  LICENTRA turns fragmented FSSAI licensing preparation into a
                  structured, audit-ready system—unifying business profiles,
                  guided readiness assessments, and document checklists in one
                  command workspace.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Link
                    href="/signup"
                    className={buttonStyles({ variant: "accent", size: "lg" })}
                  >
                    <span>Start Readiness Prep</span>
                    <ArrowRight className="h-4 w-4 licentra-icon-arrow" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/login"
                    className={buttonStyles({ variant: "outlineDark", size: "lg" })}
                  >
                    <span>Sign In to Workspace</span>
                  </Link>
                </div>

                {/* Precision micro-specs */}
                <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6 max-w-lg">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-teal-300">
                      01 · Scope
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-200">
                      FSSAI Preparation
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-teal-300">
                      02 · Logic
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-200">
                      Backend-Evaluated
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-teal-300">
                      03 · Auth
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-200">
                      Supabase Secured
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Layered Console Preview (Schema Preview — zero fake metrics) */}
              <div className="lg:col-span-6 animate-fade-up-delay-1">
                <div className="relative mx-auto max-w-xl lg:max-w-none">
                  {/* Ambient radial aura behind console */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-teal-500/20 via-emerald-500/10 to-sky-500/15 blur-2xl"
                  />

                  {/* Primary Dark Frosted-Glass Console */}
                  <div className="licentra-dark-glass relative rounded-2xl border p-5 sm:p-6">
                    {/* Console Top Chrome */}
                    <div className="flex items-center justify-between border-b border-white/10 pb-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex items-center gap-1.5" aria-hidden="true">
                          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
                          <span className="h-2.5 w-2.5 rounded-full bg-teal-400/80" />
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">
                          workspace / fssai-readiness
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/25 bg-teal-400/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-teal-300">
                        Schema Preview
                      </span>
                    </div>

                    {/* Console Grid Content */}
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Entity Record
                          </span>
                          <Building2
                            className="h-4 w-4 text-teal-400"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-2.5 text-sm font-semibold text-white">
                          Business Profile Layer
                        </p>
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                          Legal structure, operating state, and premises scope
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Rule Pipeline
                          </span>
                          <Layers
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-2.5 text-sm font-semibold text-white">
                          Guided Intake Flow
                        </p>
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                          Operational inputs evaluated on the backend
                        </p>
                      </div>
                    </div>

                    {/* Layered Readiness Matrix */}
                    <div className="mt-3 rounded-xl border border-white/10 bg-[#060B16]/90 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-semibold text-slate-200">
                          Preparation Modules
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          4 WORKFLOWS
                        </span>
                      </div>
                      <div className="space-y-2">
                        {[
                          {
                            icon: ClipboardCheck,
                            name: "Assessment Questionnaire",
                            tag: "BACKEND SYNC",
                            tone: "text-teal-300 border-teal-400/20 bg-teal-400/10",
                          },
                          {
                            icon: FolderCheck,
                            name: "Document Checklist",
                            tag: "EVIDENCE PREP",
                            tone: "text-emerald-300 border-emerald-400/20 bg-emerald-400/10",
                          },
                          {
                            icon: Sparkles,
                            name: "Regulatory Guidance Q&A",
                            tag: "ASSISTED",
                            tone: "text-sky-300 border-sky-400/20 bg-sky-400/10",
                          },
                        ].map((row) => {
                          const Icon = row.icon;
                          return (
                            <div
                              key={row.name}
                              className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 transition-colors hover:border-teal-400/30"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Icon
                                  className="h-4 w-4 shrink-0 text-slate-300"
                                  aria-hidden="true"
                                />
                                <span className="text-xs font-medium text-slate-100 truncate">
                                  {row.name}
                                </span>
                              </div>
                              <span
                                className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${row.tone}`}
                              >
                                {row.tag}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Floating subtle foreground glass badge */}
                    <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-teal-400/30 bg-gradient-to-r from-teal-500/18 via-emerald-500/10 to-white/[0.04] px-4 py-3 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] animate-float-slow">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Lock
                          className="h-4 w-4 shrink-0 text-teal-300"
                          aria-hidden="true"
                        />
                        <p className="text-[11px] text-slate-300 leading-snug">
                          Results &amp; determinations are supplied exclusively by the
                          LICENTRA backend service.
                        </p>
                      </div>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-teal-300"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bento Architecture Section (Crisp Architectural Light Contrast) */}
        <section id="capabilities" className="relative py-20 sm:py-24 bg-background">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-grid-light [mask-image:linear-gradient(to_bottom,#000_65%,transparent_100%)]"
          />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl space-y-2.5">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  Platform Architecture
                </p>
                <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-foreground sm:text-4xl">
                  Built like financial infrastructure for regulatory readiness.
                </h2>
              </div>
              <p className="max-w-md text-sm text-muted-foreground leading-relaxed">
                Every workflow cleanly separates user data capture from backend
                regulatory evaluation—giving teams clarity without ambiguity.
              </p>
            </div>

            <div className="mt-12 grid gap-5 lg:grid-cols-12">
              {bentoCapabilities.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.code}
                    className={`${item.span} licentra-card-interactive group relative rounded-2xl border border-border bg-surface p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04)]`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono text-[11px] font-semibold tracking-wider text-muted">
                        {item.code}
                      </span>
                      <div
                        className={`licentra-icon-interactive flex h-10 w-10 items-center justify-center rounded-xl border ${item.accent}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                    </div>

                    <h3 className="mt-6 font-display text-xl font-semibold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>

                    <div className="mt-6 border-t border-border/80 pt-4 text-xs font-medium text-slate-500">
                      {item.detail}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Three-Stage Execution Pipeline */}
        <section
          id="workflow"
          className="border-y border-border bg-surface py-20 sm:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                Preparation Pipeline
              </p>
              <h2 className="font-display text-3xl font-bold tracking-[-0.03em] text-foreground sm:text-4xl">
                Three disciplined stages from onboarding to filing readiness.
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {workflowStages.map((stage) => (
                <div
                  key={stage.step}
                  className="licentra-card-interactive relative rounded-2xl border border-border bg-background p-7"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1 font-mono text-xs font-semibold text-foreground shadow-2xs">
                      <span className="text-accent">{stage.step}</span>
                      <span className="text-slate-300">/</span>
                      <span>{stage.tag}</span>
                    </span>
                  </div>

                  <h3 className="mt-6 font-display text-lg font-semibold tracking-tight text-foreground">
                    {stage.title}
                  </h3>
                  <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed">
                    {stage.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Midnight Scope & Trust Callout */}
        <section id="trust" className="py-20 sm:py-24 bg-background">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-midnight-atmosphere p-8 sm:p-12 text-white shadow-[0_24px_60px_rgba(5,9,18,0.22)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-grid-dark opacity-40"
              />

              <div className="relative grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-8 space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-400/10 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-teal-300">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Regulatory Scope &amp; Integrity</span>
                  </div>

                  <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-white sm:text-3xl">
                    Built for verifiable accuracy—never inflated claims.
                  </h2>

                  <p className="max-w-2xl text-sm text-slate-300 leading-relaxed">
                    {COMPLIANCE_DISCLAIMER}
                  </p>

                  <div className="flex flex-wrap gap-x-6 gap-y-2.5 pt-2 text-xs text-slate-200">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-teal-400" />
                      No fabricated approval percentages
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      Supabase-authenticated access
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Layers className="h-4 w-4 text-sky-400" />
                      Strict backend separation
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
                  <Link
                    href="/signup"
                    className={buttonStyles({
                      variant: "accent",
                      size: "lg",
                      className: "w-full sm:w-auto lg:w-60 justify-center",
                    })}
                  >
                    <span>Create Account</span>
                    <ArrowRight className="h-4 w-4 licentra-icon-arrow" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/dashboard"
                    className={buttonStyles({
                      variant: "outlineDark",
                      size: "lg",
                      className: "w-full sm:w-auto lg:w-60 justify-center",
                    })}
                  >
                    Open Dashboard
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Enterprise Footer */}
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="space-y-1.5">
            <BrandMark href="/" />
            <p className="text-xs text-muted">
              AI-assisted business licensing and regulatory preparation for India.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-muted-foreground">
            <Link href="/login" className="hover:text-foreground transition-colors">
              Sign In
            </Link>
            <Link href="/signup" className="hover:text-foreground transition-colors">
              Create Account
            </Link>
            <Link
              href="/forgot-password"
              className="hover:text-foreground transition-colors"
            >
              Reset Password
            </Link>
            <Link
              href="/dashboard"
              className="hover:text-foreground transition-colors"
            >
              Workspace
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
