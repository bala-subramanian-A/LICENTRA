import { apiDownloadBlob, apiRequest } from "@/lib/api/client";
import type {
  AssessmentQuestion,
  AssessmentResult,
  AssessmentSummary,
  AssistantMessage,
  BusinessProfile,
  ComplianceReport,
  DocumentItem,
  DocumentStatus,
  FssaiFormPacket,
  GuidanceArticle,
  VoiceAssessmentIntakeResult,
  VoiceBusinessIntakeResult,
  VoiceExtractedBusinessFields,
} from "@/types";

export type BusinessInput = Omit<
  BusinessProfile,
  "id" | "createdAt" | "updatedAt"
>;

export type BusinessUpdateInput = {
  name?: string;
  legalName?: string | null;
  entityType?: BusinessProfile["entityType"];
  foodCategory?: BusinessProfile["foodCategory"] | null;
  foodCategorySummary?: string | null;
  addressLine1?: string;
  city?: string | null;
  district?: string;
  state?: string;
  pincode?: string;
  annualTurnoverBand?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
};

/**
 * Reusable backend integration service layer.
 * Paths and payloads can be aligned with the backend API contract once endpoints are live.
 */
export const businessesApi = {
  list: (accessToken?: string | null) =>
    apiRequest<BusinessProfile[]>("/api/businesses", { accessToken }),
  create: (payload: BusinessInput, accessToken?: string | null) =>
    apiRequest<BusinessProfile>("/api/businesses", {
      method: "POST",
      body: payload,
      accessToken,
    }),
  update: (
    id: string,
    payload: BusinessUpdateInput,
    accessToken?: string | null
  ) =>
    apiRequest<BusinessProfile>(`/api/businesses/${id}`, {
      method: "PATCH",
      body: payload,
      accessToken,
    }),
  remove: (id: string, accessToken?: string | null) =>
    apiRequest<void>(`/api/businesses/${id}`, {
      method: "DELETE",
      accessToken,
    }),
};

export const assessmentsApi = {
  list: (accessToken?: string | null) =>
    apiRequest<AssessmentSummary[]>("/api/assessments", { accessToken }),
  create: (
    payload: { businessId: string; title?: string },
    accessToken?: string | null
  ) =>
    apiRequest<AssessmentSummary>("/api/assessments", {
      method: "POST",
      body: payload,
      accessToken,
    }),
  questions: (assessmentId: string, accessToken?: string | null) =>
    apiRequest<AssessmentQuestion[]>(
      `/api/assessments/${assessmentId}/questions`,
      { accessToken }
    ),
  saveDraft: (
    assessmentId: string,
    answers: Record<string, string | string[]>,
    accessToken?: string | null
  ) =>
    apiRequest<AssessmentSummary>(`/api/assessments/${assessmentId}/draft`, {
      method: "PUT",
      body: { answers },
      accessToken,
    }),
  submit: (
    assessmentId: string,
    answers: Record<string, string | string[]>,
    accessToken?: string | null
  ) =>
    apiRequest<AssessmentResult>(`/api/assessments/${assessmentId}/submit`, {
      method: "POST",
      body: { answers },
      accessToken,
    }),
  result: (assessmentId: string, accessToken?: string | null) =>
    apiRequest<AssessmentResult>(`/api/assessments/${assessmentId}/result`, {
      accessToken,
    }),
  verifyPacket: (assessmentId: string, accessToken?: string | null) =>
    apiRequest<FssaiFormPacket>(
      `/api/assessments/${assessmentId}/verify-packet`,
      {
        method: "POST",
        accessToken,
      }
    ),
};

export const documentsApi = {
  list: (accessToken?: string | null) =>
    apiRequest<DocumentItem[]>("/api/documents", { accessToken }),
  upload: (
    payload: {
      businessId: string;
      title: string;
      category: string;
      documentId?: string;
      notes?: string;
      file: File;
    },
    accessToken?: string | null
  ) => {
    const formData = new FormData();
    formData.append("businessId", payload.businessId);
    formData.append("title", payload.title);
    formData.append("category", payload.category);
    if (payload.documentId) {
      formData.append("documentId", payload.documentId);
    }
    if (payload.notes?.trim()) {
      formData.append("notes", payload.notes.trim());
    }
    formData.append("file", payload.file);
    return apiRequest<DocumentItem>("/api/documents/upload", {
      method: "POST",
      body: formData,
      accessToken,
    });
  },
  updateStatus: (
    docId: string,
    status: DocumentStatus,
    accessToken?: string | null
  ) =>
    apiRequest<DocumentItem>(`/api/documents/${docId}`, {
      method: "PATCH",
      body: { status },
      accessToken,
    }),
  remove: (docId: string, accessToken?: string | null) =>
    apiRequest<void>(`/api/documents/${docId}`, {
      method: "DELETE",
      accessToken,
    }),
  downloadBlob: (docId: string, accessToken?: string | null) =>
    apiDownloadBlob(`/api/documents/${docId}/download`, accessToken),
};

export const reportsApi = {
  list: (accessToken?: string | null) =>
    apiRequest<ComplianceReport[]>("/api/reports", { accessToken }),
  generate: (assessmentId: string, accessToken?: string | null) =>
    apiRequest<ComplianceReport>("/api/reports", {
      method: "POST",
      body: { assessmentId },
      accessToken,
    }),
  downloadPdf: (reportId: string, accessToken?: string | null) =>
    apiDownloadBlob(`/api/reports/${reportId}/download`, accessToken),
};

export const guidanceApi = {
  list: (accessToken?: string | null) =>
    apiRequest<GuidanceArticle[]>("/api/guidance", { accessToken }),
};

export const assistantApi = {
  sendMessage: (
    payload: {
      prompt: string;
      businessId?: string;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
    },
    accessToken?: string | null
  ) =>
    apiRequest<AssistantMessage>("/api/assistant/messages", {
      method: "POST",
      body: payload,
      accessToken,
    }),
};

export const voiceApi = {
  extractBusiness: (
    payload: {
      audioBlob?: Blob | null;
      audioMimeType?: string | null;
      textInput?: string | null;
      languageHint?: string;
      currentDraft: VoiceExtractedBusinessFields;
    },
    accessToken?: string | null
  ) => {
    const formData = new FormData();

    if (payload.audioBlob) {
      const mime = payload.audioMimeType || payload.audioBlob.type || "audio/webm";
      const ext = mime.includes("mp4")
        ? "mp4"
        : mime.includes("ogg")
          ? "ogg"
          : mime.includes("wav")
            ? "wav"
            : mime.includes("mpeg") || mime.includes("mp3")
              ? "mp3"
              : "webm";
      formData.append("audio", payload.audioBlob, `voice-intake.${ext}`);
    }
    if (payload.textInput?.trim()) {
      formData.append("text_input", payload.textInput.trim());
    }
    formData.append("language_hint", payload.languageHint || "auto");
    formData.append(
      "current_draft_json",
      JSON.stringify(payload.currentDraft ?? {})
    );

    return apiRequest<VoiceBusinessIntakeResult>("/api/voice/business-intake", {
      method: "POST",
      body: formData,
      accessToken,
    });
  },
  extractAssessment: (
    payload: {
      assessmentId: string;
      audioBlob?: Blob | null;
      audioMimeType?: string | null;
      textInput?: string | null;
      languageHint?: string;
      currentAnswers: Record<string, string | string[]>;
    },
    accessToken?: string | null
  ) => {
    const formData = new FormData();
    formData.append("assessment_id", payload.assessmentId);

    if (payload.audioBlob) {
      const mime = payload.audioMimeType || payload.audioBlob.type || "audio/webm";
      const ext = mime.includes("mp4")
        ? "mp4"
        : mime.includes("ogg")
          ? "ogg"
          : mime.includes("wav")
            ? "wav"
            : mime.includes("mpeg") || mime.includes("mp3")
              ? "mp3"
              : "webm";
      formData.append("audio", payload.audioBlob, `voice-assessment.${ext}`);
    }
    if (payload.textInput?.trim()) {
      formData.append("text_input", payload.textInput.trim());
    }
    formData.append("language_hint", payload.languageHint || "auto");
    formData.append(
      "current_answers_json",
      JSON.stringify(payload.currentAnswers ?? {})
    );

    return apiRequest<VoiceAssessmentIntakeResult>(
      "/api/voice/assessment-intake",
      {
        method: "POST",
        body: formData,
        accessToken,
      }
    );
  },
};

