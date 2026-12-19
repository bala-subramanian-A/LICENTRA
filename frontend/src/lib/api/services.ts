import { apiRequest } from "@/lib/api/client";
import type {
  AssessmentQuestion,
  AssessmentResult,
  AssessmentSummary,
  AssistantMessage,
  BusinessProfile,
  ComplianceReport,
  DocumentItem,
  DocumentStatus,
  GuidanceArticle,
} from "@/types";

export type BusinessInput = Omit<
  BusinessProfile,
  "id" | "createdAt" | "updatedAt"
>;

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
  update: (id: string, payload: BusinessInput, accessToken?: string | null) =>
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
};

export const documentsApi = {
  list: (accessToken?: string | null) =>
    apiRequest<DocumentItem[]>("/api/documents", { accessToken }),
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
};

export const guidanceApi = {
  list: (accessToken?: string | null) =>
    apiRequest<GuidanceArticle[]>("/api/guidance", { accessToken }),
};

export const assistantApi = {
  sendMessage: (
    payload: { prompt: string; businessId?: string },
    accessToken?: string | null
  ) =>
    apiRequest<AssistantMessage>("/api/assistant/messages", {
      method: "POST",
      body: payload,
      accessToken,
    }),
};

