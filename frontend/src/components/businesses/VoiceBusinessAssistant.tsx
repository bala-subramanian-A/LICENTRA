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
import {
  ENTITY_TYPE_LABELS,
  FOOD_CATEGORY_LABELS,
} from "@/lib/constants/business";
import type {
  VoiceBusinessIntakeResult,
  VoiceExtractedBusinessFields,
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
  { value: "Odia (ଓଡ଼ିଆ)", label: "Odia (ଓଡ଼ିଆ)" },
  { value: "Urdu (اردو)", label: "Urdu (اردو)" },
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

export function VoiceBusinessAssistant({
  mode,
  initialOpen = false,
  isBackendConfigured,
  currentDraft,
  hasRequiredFormFields,
  isSubmitting,
  onApplyExtractedFields,
  onVerifyAndSubmit,
  onFocusManualForm,
}: {
  mode: "create" | "edit";
  initialOpen?: boolean;
  isBackendConfigured: boolean;
  currentDraft: VoiceExtractedBusinessFields;
  hasRequiredFormFields: boolean;
  isSubmitting: boolean;
  onApplyExtractedFields: (fields: VoiceExtractedBusinessFields) => void;
  onVerifyAndSubmit: () => Promise<void>;
  onFocusManualForm: () => void;
}) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { notify } = useToast();

  const [isOpen, setIsOpen] = React.useState(initialOpen);
  const [languageHint, setLanguageHint] = React.useState("auto");
  const [isRecording, setIsRecording] = React.useState(false);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [showTextFallback, setShowTextFallback] = React.useState(false);
  const [nativeTextInput, setNativeTextInput] = React.useState("");
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<VoiceBusinessIntakeResult | null>(
    null
  );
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

  const speakText = React.useCallback((text: string, langCode: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      notify({
        variant: "info",
        title: "Voice playback unavailable",
        description: "Your browser does not support speech playback.",
      });
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode || "en-IN";
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }, [notify]);

  const processVoiceIntake = React.useCallback(
    async ({
      audioBlob,
      audioMimeType,
      textInput,
    }: {
      audioBlob?: Blob | null;
      audioMimeType?: string | null;
      textInput?: string | null;
    }) => {
      if (!isBackendConfigured) {
        setVoiceError(
          "Backend API is not connected. Set NEXT_PUBLIC_API_BASE_URL to use Voice Mode."
        );
        return;
      }

      setVoiceError(null);
      setIsProcessing(true);
      setVerifiedChecked(false);

      try {
        const extractedResult = await voiceApi.extractBusiness(
          {
            audioBlob,
            audioMimeType,
            textInput,
            languageHint,
            currentDraft,
          },
          accessToken
        );

        setResult(extractedResult);
        onApplyExtractedFields(extractedResult.mergedFields);

        if (extractedResult.readyForVerification) {
          notify({
            variant: "success",
            title: "Form auto-filled from voice",
            description:
              "All required details are filled. Verify them carefully below before applying.",
          });
        } else {
          notify({
            variant: "info",
            title: "Partial details captured",
            description:
              extractedResult.followUpQuestionEnglish ||
              "Speak the remaining required details or review them below.",
          });
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not process voice input. Please try again.";
        setVoiceError(message);
        notify({
          variant: "error",
          title: "Voice processing failed",
          description: message,
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [
      accessToken,
      currentDraft,
      isBackendConfigured,
      languageHint,
      notify,
      onApplyExtractedFields,
    ]
  );

  async function startRecording() {
    setVoiceError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "Microphone recording is not supported in this browser. Use the text option below in your mother tongue."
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
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const effectiveMime = recorder.mimeType || mimeType || "audio/webm";
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];
        stopMediaTracks();
        setIsRecording(false);
        setElapsedSeconds(0);

        if (cancelRecordingRef.current) {
          return;
        }

        const blob = new Blob(recordedChunks, { type: effectiveMime });
        if (blob.size === 0) {
          setVoiceError("No audio was captured. Please try speaking again.");
          return;
        }

        void processVoiceIntake({
          audioBlob: blob,
          audioMimeType: effectiveMime,
        });
      };

      recorder.start();
      setIsRecording(true);
      setElapsedSeconds(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      stopMediaTracks();
      setVoiceError(
        "Microphone permission was denied or no microphone was found. Allow microphone access or type in your mother tongue below."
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
    await processVoiceIntake({ textInput: text });
  }

  const reviewRows = [
    { label: "Business / Brand Name", value: currentDraft.name, required: true },
    {
      label: "Registered Legal Name",
      value: currentDraft.legalName || currentDraft.name,
      required: false,
    },
    {
      label: "Legal Entity Type",
      value: currentDraft.entityType
        ? ENTITY_TYPE_LABELS[currentDraft.entityType]
        : null,
      required: true,
    },
    {
      label: "Primary Food Category",
      value: currentDraft.foodCategory
        ? FOOD_CATEGORY_LABELS[currentDraft.foodCategory]
        : null,
      required: true,
    },
    {
      label: "Annual Turnover Band",
      value: currentDraft.annualTurnoverBand,
      required: false,
    },
    {
      label: "Operational Activity Summary",
      value: currentDraft.foodCategorySummary,
      required: false,
    },
    {
      label: "Premises Address",
      value: currentDraft.addressLine1,
      required: true,
    },
    { label: "City", value: currentDraft.city, required: true },
    { label: "District", value: currentDraft.district, required: true },
    { label: "State / UT", value: currentDraft.state, required: true },
    { label: "PIN Code", value: currentDraft.pincode, required: true },
    {
      label: "Compliance Contact Email",
      value: currentDraft.contactEmail,
      required: false,
    },
    {
      label: "Contact Phone",
      value: currentDraft.contactPhone,
      required: false,
    },
  ];

  return (
    <Card className="border-teal-500/30 bg-linear-to-br from-teal-50/70 via-surface to-surface">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
            <Mic className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Voice Mode — Mother Tongue Auto-Fill</CardTitle>
              <Badge variant="accent">AI Voice Assisted</Badge>
            </div>
            <CardDescription>
              Speak naturally in Tamil, Hindi, Telugu, Kannada, Malayalam,
              Marathi, Bengali, or any language. AI fills the form for you, then
              asks you to verify every detail before applying.
            </CardDescription>
          </div>
        </div>

        <Button
          type="button"
          variant={isOpen ? "outline" : "primary"}
          size="sm"
          onClick={() => setIsOpen((prev) => !prev)}
          rightIcon={
            isOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )
          }
        >
          {isOpen ? "Hide Voice Mode" : "Open Voice Mode"}
        </Button>
      </CardHeader>

      {isOpen && (
        <CardContent className="space-y-5 border-t border-teal-500/15 pt-5">
          {voiceError && (
            <InfoBanner
              variant="error"
              title="Voice Mode Notice"
              description={voiceError}
            />
          )}

          {/* Controls row */}
          <div className="grid gap-4 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <Select
                label="Preferred Mother Tongue (Optional)"
                value={languageHint}
                onChange={(e) => setLanguageHint(e.target.value)}
                options={LANGUAGE_OPTIONS}
              />
            </div>

            <div className="md:col-span-7 flex flex-wrap items-center gap-2.5">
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
                    ? "AI Understanding & Filling Form..."
                    : result
                      ? "Speak More / Correct Details"
                      : "Start Speaking Your Business Details"}
                </Button>
              ) : (
                <>
                  <div className="inline-flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">
                    <span className="h-2.5 w-2.5 rounded-full bg-danger animate-pulse" />
                    <span>Listening... {formatDuration(elapsedSeconds)}</span>
                  </div>
                  <Button
                    type="button"
                    variant="accent"
                    size="md"
                    onClick={stopAndSubmitRecording}
                    leftIcon={<Square className="h-4 w-4" />}
                  >
                    Stop &amp; Fill Form
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={cancelRecording}
                  >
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
                {showTextFallback
                  ? "Hide Text Input"
                  : "Type in Mother Tongue Instead"}
              </Button>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Tip: Speak your business name, food type, entity type (e.g.
            proprietorship or private limited), full address, city, district,
            state, 6-digit PIN code, turnover, and phone/email in one go or across
            multiple recordings.
          </p>

          {showTextFallback && (
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
              <Textarea
                label="Dictate or Paste in Any Language"
                placeholder="Example: எங்கள் கடை பெயர் அன்னை பேக்கரி, தமிழ்நாடு சென்னை அண்ணா நகர் 12 காந்தி தெரு, பின்கோடு 600040, வருமானம் 12 லட்சத்திற்கு கீழ்..."
                value={nativeTextInput}
                onChange={(e) => setNativeTextInput(e.target.value)}
                rows={3}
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
                  Understand &amp; Auto-Fill Form
                </Button>
              </div>
            </div>
          )}

          {/* Transcript & Missing Fields */}
          {result && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="accent">{result.detectedLanguage}</Badge>
                    <span className="text-xs font-semibold text-foreground">
                      What AI Understood
                    </span>
                  </div>
                </div>
                <p className="text-sm text-foreground">{result.transcript}</p>
                {result.englishTranslation &&
                  result.englishTranslation !== result.transcript && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold">English:</span>{" "}
                      {result.englishTranslation}
                    </p>
                  )}
              </div>

              {(result.followUpQuestionNative ||
                result.fieldIssues.length > 0 ||
                !hasRequiredFormFields) && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-semibold">
                        Some details still need your voice or manual check
                      </span>
                    </div>
                    {result.followUpQuestionNative && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          speakText(
                            result.followUpQuestionNative || "",
                            result.detectedLanguageCode
                          )
                        }
                        leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                      >
                        Listen Question
                      </Button>
                    )}
                  </div>

                  {result.followUpQuestionNative && (
                    <p className="text-sm font-medium text-amber-950">
                      {result.followUpQuestionNative}
                    </p>
                  )}
                  {result.followUpQuestionEnglish &&
                    result.followUpQuestionEnglish !==
                      result.followUpQuestionNative && (
                      <p className="text-xs text-amber-900/90">
                        {result.followUpQuestionEnglish}
                      </p>
                    )}

                  {result.fieldIssues.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-amber-950 space-y-1">
                      {result.fieldIssues.map((issue) => (
                        <li key={issue.field}>
                          <span className="font-semibold">{issue.label}:</span>{" "}
                          {issue.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Mandatory Final User Verification Gate */}
              <div className="rounded-2xl border-2 border-teal-600/30 bg-surface p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-teal-600 mt-0.5 shrink-0" />
                    <div>
                      <h4 className="font-display text-sm font-bold text-foreground">
                        Final Verification Before Applying
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Nothing has been submitted yet. Confirm every field AI
                        filled below before applying to your database.
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      speakText(
                        result.verificationSummaryNative,
                        result.detectedLanguageCode
                      )
                    }
                    leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                  >
                    Listen Summary
                  </Button>
                </div>

                <div className="rounded-xl border border-border bg-surface-muted/60 p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    Summary ({result.detectedLanguage})
                  </p>
                  <p className="text-sm text-foreground leading-relaxed">
                    {result.verificationSummaryNative}
                  </p>
                  {result.verificationSummaryEnglish &&
                    result.verificationSummaryEnglish !==
                      result.verificationSummaryNative && (
                      <p className="text-xs text-muted-foreground pt-1 border-t border-border/60">
                        <span className="font-semibold">English Summary:</span>{" "}
                        {result.verificationSummaryEnglish}
                      </p>
                    )}
                </div>

                {/* Live Review Table synced with BusinessForm values */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {reviewRows.map((row) => {
                    const hasValue = Boolean(row.value && row.value.trim());
                    return (
                      <div
                        key={row.label}
                        className={`rounded-xl border p-2.5 text-xs ${
                          !hasValue && row.required
                            ? "border-danger/40 bg-danger-soft/50"
                            : "border-border bg-surface"
                        }`}
                      >
                        <p className="font-medium text-muted-foreground">
                          {row.label}
                          {row.required ? " *" : ""}
                        </p>
                        <p
                          className={`mt-0.5 font-semibold ${
                            hasValue
                              ? "text-foreground"
                              : row.required
                                ? "text-danger"
                                : "text-muted"
                          }`}
                        >
                          {hasValue
                            ? row.value
                            : row.required
                              ? "Missing — speak or enter manually"
                              : "Not provided"}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-teal-600/25 bg-teal-50/50 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifiedChecked}
                    onChange={(e) => setVerifiedChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-border accent-teal-600"
                  />
                  <span className="text-xs font-medium text-foreground">
                    I have verified all auto-filled business details above and
                    confirm they are accurate before applying.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onFocusManualForm}
                  >
                    Review / Edit in Form
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={
                      !verifiedChecked ||
                      !hasRequiredFormFields ||
                      isSubmitting ||
                      !isBackendConfigured
                    }
                    isLoading={isSubmitting}
                    onClick={onVerifyAndSubmit}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    {mode === "create"
                      ? "Verify & Apply Business"
                      : "Verify & Save Changes"}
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
