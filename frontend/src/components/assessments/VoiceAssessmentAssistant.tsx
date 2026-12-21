"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Languages,
  Loader2,
  Mic,
  Send,
  ShieldCheck,
  Square,
  Volume2,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { InfoBanner } from "@/components/ui/StateViews";
import { Textarea } from "@/components/ui/Textarea";
import { voiceApi } from "@/lib/api/services";
import type {
  AssessmentQuestion,
  VoiceAssessmentIntakeResult,
} from "@/types";

const LANGUAGE_OPTIONS = [
  { value: "auto", label: "Auto-detect any mother tongue" },
  { value: "Tamil (தமிழ்)", label: "Tamil (தமிழ்)" },
  { value: "Hindi (हिन्दी)", label: "Hindi (हिन्दी)" },
  { value: "Telugu (తెలుగు)", label: "Telugu (తెలుగు)" },
  { value: "Kannada (ಕನ್ನಡ)", label: "Kannada (ಕನ್ನಡ)" },
  { value: "Malayalam (മലയാളം)", label: "Malayalam (മലയാളം)" },
  { value: "Marathi (मराठी)", label: "Marathi (मराठी)" },
  { value: "Bengali (বাংলা)", label: "Bengali (বাংলা)" },
  { value: "Gujarati (ગુજરાતી)", label: "Gujarati (ગુજરાતી)" },
  { value: "Punjabi (ਪੰਜਾਬੀ)", label: "Punjabi (ਪੰਜਾਬੀ)" },
  { value: "English", label: "English" },
];

const PREFERRED_AUDIO_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
];

function getSupportedRecordingMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return PREFERRED_AUDIO_TYPES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceAssessmentAssistant({
  assessmentId,
  questions,
  currentAnswers,
  isSubmitting,
  onApplyAnswers,
  onVerifyAndSubmit,
}: {
  assessmentId: string;
  questions: AssessmentQuestion[];
  currentAnswers: Record<string, string | string[]>;
  isSubmitting: boolean;
  onApplyAnswers: (answers: Record<string, string | string[]>) => void;
  onVerifyAndSubmit: () => Promise<void>;
}) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { notify } = useToast();

  const [isOpen, setIsOpen] = React.useState(false);
  const [languageHint, setLanguageHint] = React.useState("auto");
  const [isRecording, setIsRecording] = React.useState(false);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [showTextFallback, setShowTextFallback] = React.useState(false);
  const [nativeTextInput, setNativeTextInput] = React.useState("");
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [result, setResult] =
    React.useState<VoiceAssessmentIntakeResult | null>(null);
  const [verifiedChecked, setVerifiedChecked] = React.useState(false);

  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<BlobPart[]>([]);
  const timerRef = React.useRef<number | null>(null);
  const cancelRecordingRef = React.useRef(false);

  const stopMediaTracks = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stopMediaTracks();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopMediaTracks]);

  const speakText = React.useCallback(
    (text: string, langCode: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = langCode || "en-IN";
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const allRequiredAnswered = React.useMemo(() => {
    return questions.every((q) => {
      if (!q.required) return true;
      const val = currentAnswers[q.id];
      if (q.inputType === "multi_select") {
        return Array.isArray(val) && val.length > 0;
      }
      return typeof val === "string" && val.trim().length > 0;
    });
  }, [questions, currentAnswers]);

  const processVoice = React.useCallback(
    async ({
      audioBlob,
      audioMimeType,
      textInput,
    }: {
      audioBlob?: Blob | null;
      audioMimeType?: string | null;
      textInput?: string | null;
    }) => {
      setVoiceError(null);
      setIsProcessing(true);
      setVerifiedChecked(false);

      try {
        const res = await voiceApi.extractAssessment(
          {
            assessmentId,
            audioBlob,
            audioMimeType,
            textInput,
            languageHint,
            currentAnswers,
          },
          accessToken
        );
        setResult(res);
        onApplyAnswers(res.mergedAnswers);
        notify({
          variant: res.readyForVerification ? "success" : "info",
          title: res.readyForVerification
            ? "Assessment auto-filled from voice"
            : "Partial assessment answers filled",
          description: res.readyForVerification
            ? "Review all answers below and verify before submitting."
            : res.followUpQuestionEnglish ||
              "Speak the remaining answers to complete all questions.",
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not process voice assessment input.";
        setVoiceError(msg);
        notify({ variant: "error", title: "Voice processing failed", description: msg });
      } finally {
        setIsProcessing(false);
      }
    },
    [
      accessToken,
      assessmentId,
      currentAnswers,
      languageHint,
      notify,
      onApplyAnswers,
    ]
  );

  async function startRecording() {
    setVoiceError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "Microphone recording is unavailable in this browser. Type in your mother tongue below."
      );
      setShowTextFallback(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelRecordingRef.current = false;

      const mimeType = getSupportedRecordingMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data?.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const effectiveMime = recorder.mimeType || mimeType || "audio/webm";
        const recorded = chunksRef.current;
        chunksRef.current = [];
        stopMediaTracks();
        setIsRecording(false);
        setElapsedSeconds(0);
        if (cancelRecordingRef.current) return;

        const blob = new Blob(recorded, { type: effectiveMime });
        if (blob.size === 0) {
          setVoiceError("No audio captured. Please speak again.");
          return;
        }
        void processVoice({ audioBlob: blob, audioMimeType: effectiveMime });
      };

      recorder.start();
      setIsRecording(true);
      setElapsedSeconds(0);
      timerRef.current = window.setInterval(
        () => setElapsedSeconds((prev) => prev + 1),
        1000
      );
    } catch {
      stopMediaTracks();
      setVoiceError(
        "Microphone access denied or unavailable. Allow microphone permission or type below."
      );
    }
  }

  function stopAndSubmitRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      cancelRecordingRef.current = false;
      recorderRef.current.stop();
    }
  }

  function cancelRecording() {
    cancelRecordingRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      stopMediaTracks();
      setIsRecording(false);
      setElapsedSeconds(0);
    }
  }

  async function handleTextSubmit() {
    if (!nativeTextInput.trim()) return;
    const text = nativeTextInput.trim();
    setNativeTextInput("");
    await processVoice({ textInput: text });
  }

  return (
    <Card className="border-teal-500/30 bg-linear-to-br from-teal-50/60 via-surface to-surface">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Mic className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Voice Mode — Answer FSSAI Assessment Automatically</CardTitle>
              <Badge variant="accent">Multilingual AI</Badge>
            </div>
            <CardDescription>
              Describe your operations, turnover, production capacity, import/export, and whether the shop is rented or owned in your mother tongue.
            </CardDescription>
          </div>
        </div>

        <Button
          type="button"
          variant={isOpen ? "outline" : "primary"}
          size="sm"
          onClick={() => setIsOpen((prev) => !prev)}
          rightIcon={isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        >
          {isOpen ? "Hide Voice Mode" : "Open Voice Mode"}
        </Button>
      </CardHeader>

      {isOpen && (
        <CardContent className="space-y-4 border-t border-teal-500/15 pt-4">
          {voiceError && (
            <InfoBanner variant="error" title="Voice Mode Notice" description={voiceError} />
          )}

          <div className="grid gap-3 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <Select
                label="Mother Tongue (Optional)"
                value={languageHint}
                onChange={(e) => setLanguageHint(e.target.value)}
                options={LANGUAGE_OPTIONS}
              />
            </div>

            <div className="md:col-span-7 flex flex-wrap items-center gap-2">
              {!isRecording ? (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={isProcessing}
                  onClick={startRecording}
                  leftIcon={
                    isProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )
                  }
                >
                  {isProcessing
                    ? "Filling Answers..."
                    : result
                      ? "Speak Remaining Answers"
                      : "Speak Your Operations"}
                </Button>
              ) : (
                <>
                  <span className="inline-flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
                    <span className="h-2.5 w-2.5 rounded-full bg-danger animate-pulse" />
                    Listening... {formatDuration(elapsedSeconds)}
                  </span>
                  <Button
                    type="button"
                    variant="accent"
                    size="md"
                    onClick={stopAndSubmitRecording}
                    leftIcon={<Square className="h-4 w-4" />}
                  >
                    Stop &amp; Fill
                  </Button>
                  <Button type="button" variant="outline" size="md" onClick={cancelRecording}>
                    Cancel
                  </Button>
                </>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowTextFallback((prev) => !prev)}
                leftIcon={<Languages className="h-4 w-4" />}
              >
                {showTextFallback ? "Hide Text Input" : "Type in Mother Tongue"}
              </Button>
            </div>
          </div>

          {showTextFallback && (
            <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5">
              <Textarea
                label="Type or Paste Operational Details in Any Language"
                placeholder="Example: Single shop in Chennai, bakery making 50 kg per day, turnover below 12 lakhs, rented shop, no import/export, PAN & Aadhaar ready..."
                value={nativeTextInput}
                onChange={(e) => setNativeTextInput(e.target.value)}
                rows={2}
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={!nativeTextInput.trim() || isProcessing}
                  isLoading={isProcessing}
                  onClick={handleTextSubmit}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                >
                  Auto-Fill Assessment
                </Button>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-3">
              {result.followUpQuestionNative && !allRequiredAnswered && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                      <AlertTriangle className="h-4 w-4" />
                      <span>Remaining Questions ({result.missingQuestionIds.length})</span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        speakText(result.followUpQuestionNative || "", result.detectedLanguageCode)
                      }
                      leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                    >
                      Listen
                    </Button>
                  </div>
                  <p className="text-sm font-medium text-amber-950">{result.followUpQuestionNative}</p>
                  {result.followUpQuestionEnglish && (
                    <p className="text-xs text-amber-900">{result.followUpQuestionEnglish}</p>
                  )}
                </div>
              )}

              <div className="rounded-xl border-2 border-teal-600/30 bg-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-teal-600" />
                    <span className="text-xs font-bold text-foreground">
                      Verify Assessment Answers Before Classification
                    </span>
                    <Badge variant="accent">{result.detectedLanguage}</Badge>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      speakText(result.verificationSummaryNative, result.detectedLanguageCode)
                    }
                    leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                  >
                    Listen Summary
                  </Button>
                </div>

                <p className="text-xs text-foreground">{result.verificationSummaryNative}</p>
                {result.verificationSummaryEnglish !== result.verificationSummaryNative && (
                  <p className="text-xs text-muted-foreground">{result.verificationSummaryEnglish}</p>
                )}

                <label className="flex items-start gap-2 rounded-lg border border-teal-600/20 bg-teal-50/40 p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifiedChecked}
                    onChange={(e) => setVerifiedChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-teal-600"
                  />
                  <span className="text-xs font-medium text-foreground">
                    I have verified the auto-filled answers and want LICENTRA to determine my FSSAI license tier and required documents.
                  </span>
                </label>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled={!verifiedChecked || !allRequiredAnswered || isSubmitting}
                    isLoading={isSubmitting}
                    onClick={onVerifyAndSubmit}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    Verify &amp; Determine FSSAI Tier
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
