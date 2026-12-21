export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  organizationRole?: string;
  organizationName?: string;
  createdAt?: string;
}

export type BusinessEntityType =
  | "proprietorship"
  | "partnership"
  | "llp"
  | "private_limited"
  | "public_limited"
  | "trust_or_society"
  | "other";

export type FoodBusinessCategory =
  | "cloud_kitchen"
  | "restaurant_cafe"
  | "bakery_confectionery"
  | "dairy_processing"
  | "packaged_foods_manufacturing"
  | "wholesale_distribution"
  | "retail_grocery"
  | "catering_events";

export interface BusinessProfile {
  id: string;
  name: string;
  legalName?: string;
  entityType: BusinessEntityType;
  foodCategory: FoodBusinessCategory;
  foodCategorySummary?: string;
  addressLine1: string;
  state: string;
  city: string;
  district: string;
  pincode: string;
  annualTurnoverBand?: string;
  contactEmail?: string;
  contactPhone?: string;
  createdAt: string;
  updatedAt: string;
}

export type AssessmentStatus =
  | "draft"
  | "in_progress"
  | "submitted"
  | "completed";

export interface AssessmentSummary {
  id: string;
  businessId: string;
  businessName: string;
  framework: "FSSAI";
  title: string;
  status: AssessmentStatus;
  recommendedTierLabel?: string | null;
  answers: Record<string, string | string[]>;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentQuestion {
  id: string;
  section: string;
  prompt: string;
  helpText?: string;
  inputType: "single_select" | "multi_select" | "text" | "number" | "boolean";
  required: boolean;
  options?: Array<{ value: string; label: string; description?: string }>;
}

export interface FssaiFormFieldItem {
  key: string;
  label: string;
  value: string;
  section: string;
}

export interface FssaiFormPacket {
  formType: "form_a" | "form_b";
  formTitle: string;
  tierClassification: string;
  verifiedByUser: boolean;
  verifiedAt?: string | null;
  fields: FssaiFormFieldItem[];
  filingSteps: string[];
}

export interface AssessmentResult {
  assessmentId: string;
  businessId: string;
  businessName: string;
  framework: "FSSAI";
  tierTitle: string;
  summary: string;
  rationalePoints: string[];
  nextSteps: string[];
  requiredDocuments: string[];
  aiExplanation?: string | null;
  disclaimer: string;
  generatedAt: string;
  fssaiPacket?: FssaiFormPacket | null;
}

export interface VoiceAssessmentIntakeResult {
  detectedLanguage: string;
  detectedLanguageCode: string;
  transcript: string;
  englishTranslation: string;
  mergedAnswers: Record<string, string | string[]>;
  missingQuestionIds: string[];
  followUpQuestionNative?: string | null;
  followUpQuestionEnglish?: string | null;
  verificationSummaryNative: string;
  verificationSummaryEnglish: string;
  readyForVerification: boolean;
}

export type DocumentStatus =
  | "pending"
  | "uploaded"
  | "verified"
  | "needs_attention";

export interface DocumentItem {
  id: string;
  businessId: string;
  businessName: string;
  assessmentId?: string | null;
  checklistDocumentId?: string | null;
  title: string;
  category: string;
  status: DocumentStatus;
  fileName?: string;
  fileType?: string;
  fileSizeBytes?: number;
  previewUrl?: string;
  notes?: string;
  updatedAt: string;
}

export interface ComplianceReport {
  id: string;
  businessId: string;
  businessName: string;
  assessmentId?: string;
  title: string;
  summary: string;
  highlights: string[];
  actionItems: string[];
  generatedAt: string;
  status: "ready" | "generating";
  hasPdf?: boolean;
}

export interface WorkspaceNotification {
  id: string;
  title: string;
  description: string;
  category: "assessment" | "document" | "business" | "system";
  href?: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  action: string;
  target: string;
  category: "business" | "assessment" | "document" | "report" | "auth";
  timestamp: string;
}

export interface GuidanceArticle {
  id: string;
  category:
  | "Licensing Tiers"
  | "Premises & Hygiene"
  | "Documentation"
  | "Renewals & Filings";
  title: string;
  summary: string;
  keyPoints: string[];
  checklist: string[];
  updatedLabel: string;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  businessContext?: string;
  timestamp: string;
}

export interface WorkspaceSettings {
  emailAlerts: boolean;
  documentReminders: boolean;
  compactTables: boolean;
}

export interface WorkspaceState {
  businesses: BusinessProfile[];
  assessments: AssessmentSummary[];
  results: Record<string, AssessmentResult>;
  documents: DocumentItem[];
  reports: ComplianceReport[];
  notifications: WorkspaceNotification[];
  activities: ActivityLogItem[];
  assistantMessages: AssistantMessage[];
  profile: UserProfile | null;
  settings: WorkspaceSettings;
}

export interface ApiErrorPayload {
  message: string;
  code?: string;
  status: number;
  details?: unknown;
}

export interface VoiceExtractedBusinessFields {
  name?: string | null;
  legalName?: string | null;
  entityType?: BusinessEntityType | null;
  foodCategory?: FoodBusinessCategory | null;
  foodCategorySummary?: string | null;
  addressLine1?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  annualTurnoverBand?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

export interface VoiceMissingField {
  field: string;
  label: string;
}

export interface VoiceFieldIssue {
  field: string;
  label: string;
  reason: string;
}

export interface VoiceBusinessIntakeResult {
  detectedLanguage: string;
  detectedLanguageCode: string;
  transcript: string;
  englishTranslation: string;
  extractedFields: VoiceExtractedBusinessFields;
  mergedFields: VoiceExtractedBusinessFields;
  missingRequiredFields: VoiceMissingField[];
  fieldIssues: VoiceFieldIssue[];
  followUpQuestionNative?: string | null;
  followUpQuestionEnglish?: string | null;
  verificationSummaryNative: string;
  verificationSummaryEnglish: string;
  readyForVerification: boolean;
}
