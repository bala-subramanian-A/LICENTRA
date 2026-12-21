"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Save,
} from "lucide-react";
import { VoiceAssessmentAssistant } from "@/components/assessments/VoiceAssessmentAssistant";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/StateViews";
import { Textarea } from "@/components/ui/Textarea";
import { assessmentsApi } from "@/lib/api/services";
import { cn } from "@/lib/utils";
import type { AssessmentQuestion } from "@/types";

export default function AssessmentQuestionsPage() {
  const params = useParams<{ id: string }>();
  const { session } = useAuth();
  const { workspace, isBackendConfigured, isLoadingData } = useWorkspace();

  const [questions, setQuestions] = React.useState<AssessmentQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = React.useState(false);
  const [questionsError, setQuestionsError] = React.useState<string | null>(null);

  const assessment = workspace.assessments.find((a) => a.id === params.id);

  React.useEffect(() => {
    if (!isBackendConfigured || !params.id) return;

    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoadingQuestions(true);
      setQuestionsError(null);
      try {
        const data = await assessmentsApi.questions(
          params.id,
          session?.access_token
        );
        if (active) setQuestions(data);
      } catch (err) {
        if (active) {
          setQuestionsError(
            err instanceof Error
              ? err.message
              : "Unable to load assessment questions."
          );
        }
      } finally {
        if (active) setLoadingQuestions(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isBackendConfigured, params.id, session?.access_token]);

  if (isLoadingData || loadingQuestions) {
    return <SkeletonCard />;
  }

  if (!isBackendConfigured) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={<ClipboardCheck className="h-5 w-5" />}
          title="Assessment questionnaire awaiting backend API"
          description="Regulatory assessment questions and evaluation logic are supplied by the LICENTRA backend service. Configure NEXT_PUBLIC_API_BASE_URL once endpoints are ready."
          action={
            <Link
              href="/assessments/new"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              Back to Assessments
            </Link>
          }
        />
      </div>
    );
  }

  if (questionsError) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Unable to load questionnaire"
          description={questionsError}
        />
        <div className="flex justify-center">
          <Link
            href="/assessments/new"
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            Back to Assessments
          </Link>
        </div>
      </div>
    );
  }

  if (!assessment || questions.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={<ClipboardCheck className="h-5 w-5" />}
          title="No questionnaire loaded"
          description="This assessment record or its backend questions are not available yet."
          action={
            <Link
              href="/assessments/new"
              className={buttonStyles({ variant: "outline", size: "sm" })}
            >
              Back to Assessments
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <QuestionWizard
      key={assessment.id}
      assessmentId={assessment.id}
      questions={questions}
    />
  );
}

function QuestionWizard({
  assessmentId,
  questions,
}: {
  assessmentId: string;
  questions: AssessmentQuestion[];
}) {
  const router = useRouter();
  const { workspace, saveAssessmentAnswers, submitAssessment } = useWorkspace();
  const { notify } = useToast();

  const assessment = workspace.assessments.find((a) => a.id === assessmentId)!;
  const [stepIndex, setStepIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, string | string[]>>(
    () => assessment.answers ?? {}
  );
  const [stepError, setStepError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const totalSteps = questions.length;
  const question = questions[stepIndex];
  const currentValue = answers[question.id];
  const progressPercent = Math.round(((stepIndex + 1) / totalSteps) * 100);

  function handleSelectSingle(value: string) {
    setStepError(null);
    setAnswers((prev) => ({ ...prev, [question.id]: value }));
  }

  function handleToggleMulti(value: string) {
    setStepError(null);
    setAnswers((prev) => {
      const existing = Array.isArray(prev[question.id])
        ? (prev[question.id] as string[])
        : [];
      const next = existing.includes(value)
        ? existing.filter((v) => v !== value)
        : [...existing, value];
      return { ...prev, [question.id]: next };
    });
  }

  function validateCurrentStep(): boolean {
    if (!question.required) return true;
    if (question.inputType === "multi_select") {
      return Array.isArray(currentValue) && currentValue.length > 0;
    }
    if (typeof currentValue === "string") {
      return currentValue.trim().length > 0;
    }
    return false;
  }

  async function handleSaveDraft() {
    const result = await saveAssessmentAnswers(assessment.id, answers);
    if (!result.ok) {
      notify({
        variant: "error",
        title: "Unable to save draft",
        description: result.error,
      });
      return;
    }
    notify({
      variant: "info",
      title: "Draft saved",
      description: "Your assessment progress has been saved.",
    });
  }

  async function handleNext() {
    if (!validateCurrentStep()) {
      setStepError("Please select an option to continue.");
      return;
    }
    setStepError(null);
    await saveAssessmentAnswers(assessment.id, answers);
    if (stepIndex < totalSteps - 1) {
      setStepIndex((prev) => prev + 1);
    }
  }

  async function submitAllAnswers(nextAnswers: Record<string, string | string[]>) {
    setIsSubmitting(true);
    const result = await submitAssessment(assessment.id, nextAnswers);
    setIsSubmitting(false);

    if (!result.ok) {
      notify({
        variant: "error",
        title: "Unable to submit assessment",
        description: result.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: "Assessment submitted",
      description: "Your FSSAI tier, required documents, and pre-filled form are ready.",
    });
    router.push(`/assessments/${assessment.id}/results`);
  }

  async function handleSubmit() {
    if (!validateCurrentStep()) {
      setStepError("Please complete this step before submitting.");
      return;
    }
    await submitAllAnswers(answers);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/assessments/new"
          className={buttonStyles({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>All Assessments</span>
        </Link>

        <Button
          variant="ghost"
          size="sm"
          onClick={handleSaveDraft}
          leftIcon={<Save className="h-3.5 w-3.5" />}
        >
          Save Draft
        </Button>
      </div>

      {/* Progress Header */}
      <VoiceAssessmentAssistant
        assessmentId={assessment.id}
        questions={questions}
        currentAnswers={answers}
        isSubmitting={isSubmitting}
        onApplyAnswers={(merged) => {
          setStepError(null);
          setAnswers(merged);
        }}
        onVerifyAndSubmit={() => submitAllAnswers(answers)}
      />

      <Card>
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted truncate">
                {assessment.businessName}
              </p>
              <h2 className="font-display text-base font-semibold text-foreground truncate">
                {assessment.title}
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold text-accent shrink-0">
              Step {stepIndex + 1} / {totalSteps}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setStepError(null);
                  setStepIndex(idx);
                }}
                className={cn(
                  "rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                  idx === stepIndex
                    ? "bg-primary text-white"
                    : "bg-surface-muted text-muted-foreground hover:text-foreground"
                )}
              >
                0{idx + 1}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Active Question Card */}
      <Card>
        <CardHeader>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            {question.section}
          </p>
          <CardTitle className="text-lg">{question.prompt}</CardTitle>
          {question.helpText && (
            <CardDescription>{question.helpText}</CardDescription>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          {question.inputType === "single_select" &&
            question.options?.map((opt) => {
              const selected = currentValue === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectSingle(opt.value)}
                  className={cn(
                    "flex w-full items-start justify-between gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer",
                    selected
                      ? "border-teal-600 bg-teal-50/70 ring-2 ring-teal-500/15"
                      : "border-border bg-surface hover:border-border-strong hover:bg-slate-50/60"
                  )}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      {opt.label}
                    </p>
                    {opt.description && (
                      <p className="text-xs text-muted-foreground">
                        {opt.description}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                      selected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-border-strong bg-surface"
                    )}
                  >
                    {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })}

          {question.inputType === "multi_select" &&
            question.options?.map((opt) => {
              const selectedList = Array.isArray(currentValue)
                ? currentValue
                : [];
              const selected = selectedList.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleToggleMulti(opt.value)}
                  className={cn(
                    "flex w-full items-start justify-between gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer",
                    selected
                      ? "border-teal-600 bg-teal-50/70 ring-2 ring-teal-500/15"
                      : "border-border bg-surface hover:border-border-strong hover:bg-slate-50/60"
                  )}
                >
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      {opt.label}
                    </p>
                    {opt.description && (
                      <p className="text-xs text-muted-foreground">
                        {opt.description}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                      selected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-border-strong bg-surface"
                    )}
                  >
                    {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })}

          {question.inputType === "text" && (
            <Textarea
              placeholder="Enter any additional operational details (optional)..."
              value={typeof currentValue === "string" ? currentValue : ""}
              onChange={(e) => {
                setStepError(null);
                setAnswers((prev) => ({
                  ...prev,
                  [question.id]: e.target.value,
                }));
              }}
            />
          )}

          {stepError && (
            <p className="text-xs font-medium text-danger" role="alert">
              {stepError}
            </p>
          )}
        </CardContent>

        <CardFooter>
          <Button
            variant="outline"
            size="md"
            disabled={stepIndex === 0}
            onClick={() => {
              setStepError(null);
              setStepIndex((prev) => Math.max(0, prev - 1));
            }}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Previous
          </Button>

          {stepIndex < totalSteps - 1 ? (
            <Button
              variant="primary"
              size="md"
              onClick={handleNext}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Next Question
            </Button>
          ) : (
            <Button
              variant="accent"
              size="md"
              isLoading={isSubmitting}
              onClick={handleSubmit}
              rightIcon={<CheckCircle2 className="h-4 w-4" />}
            >
              Submit Assessment
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
