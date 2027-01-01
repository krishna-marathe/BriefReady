/**
 * TypeScript contracts mirroring backend Pydantic schemas (authoritative OpenAPI source).
 */

export type Classification = "confirmed" | "unclear" | "missing";

export type RequirementCategory =
  | "deliverable"
  | "feature"
  | "constraint"
  | "deadline"
  | "responsibility"
  | "exclusion";

export type Modality = "mandatory" | "optional" | "conditional" | "unspecified";

export type ScopeDirection = "inclusion" | "exclusion" | "unspecified";

export type PriorityLevel = "P1" | "P2" | "P3";

export type EvidenceOrigin = "original_request" | "client_clarification" | "user_edit";

export type HumanReviewStatus =
  | "pending_review"
  | "accepted"
  | "edited"
  | "rejected"
  | "not_applicable";

export type OwnerRole = "client" | "builder" | "shared" | "unspecified";

export type IssueType =
  | "vague_term"
  | "underspecified_workflow"
  | "conflict"
  | "missing_decision"
  | "unverified_claim";

export type ReadinessLevel = "Not Ready" | "Needs Clarification" | "Ready for Estimate";

export interface APIErrorDetail {
  code: string;
  message: string;
  request_id: string;
  retryable: boolean;
  details?: Array<Record<string, unknown>> | null;
}

export interface ErrorResponse {
  error: APIErrorDetail;
}

export interface HealthResponse {
  status: string;
  app_name: string;
  app_version: string;
}

export interface EvidenceSpan {
  source_document_id: string;
  quote: string;
  start_offset: number;
  end_offset: number;
  segment_index?: number | null;
  verified: boolean;
}

export interface SourceSegment {
  segment_index: number;
  text: string;
  start_offset: number;
  end_offset: number;
}

export interface PrivacyWarning {
  code: string;
  message: string;
  match_count: number;
}

export interface SourceDocument {
  id: string;
  raw_text: string;
  segments: SourceSegment[];
  privacy_warnings: PrivacyWarning[];
}

export interface DecisionField {
  key: string;
  label: string;
  description: string;
  priority: PriorityLevel;
  applicable_by_default: boolean;
  required_when?: string | null;
}

export interface ProjectProfile {
  profile_id: string;
  name: string;
  description: string;
  is_fallback: boolean;
  relevant_categories: RequirementCategory[];
  decision_fields: DecisionField[];
  default_question_priorities: Record<string, PriorityLevel>;
  relevance_conditions: string[];
  contextual_rules: string[];
}

export interface ProfilesResponse {
  profiles: ProjectProfile[];
}

export interface ProjectContext {
  profile_id: string;
  profile_name: string;
  selection_source: "auto_detected" | "user_selected" | "fallback";
  confidence_note?: string | null;
}

export interface Requirement {
  id: string;
  category: RequirementCategory;
  statement: string;
  classification: Classification;
  modality: Modality;
  scope_direction: ScopeDirection;
  condition?: string | null;
  owner: OwnerRole;
  evidence_spans: EvidenceSpan[];
  evidence_origin: EvidenceOrigin;
  issue_type?: IssueType | null;
  priority: PriorityLevel;
  human_review_status: HumanReviewStatus;
  related_ids: string[];
  ambiguity_reason?: string | null;
  vague_terms: string[];
}

export interface AmbiguityIssue {
  id: string;
  issue_type: IssueType;
  summary: string;
  explanation: string;
  flagged_terms: string[];
  evidence_spans: EvidenceSpan[];
  related_requirement_ids: string[];
}

export interface Conflict {
  id: string;
  summary: string;
  explanation: string;
  related_requirement_ids: string[];
  evidence_spans: EvidenceSpan[];
}

export interface MissingDecision {
  id: string;
  field_key: string;
  label: string;
  classification: "missing";
  priority: PriorityLevel;
  relevance: string;
  profile_id: string;
  human_review_status: HumanReviewStatus;
}

export interface ClarificationQuestion {
  id: string;
  priority: PriorityLevel;
  question: string;
  reason: string;
  linked_item_ids: string[];
  answer?: string | null;
}

export interface Deliverable {
  id: string;
  label: string;
  classification: "confirmed";
  scope_direction: ScopeDirection;
  source_requirement_id: string;
  origin: EvidenceOrigin;
  human_review_status: HumanReviewStatus;
  checked: boolean;
}

export interface BriefSection {
  key: string;
  title: string;
  content: string;
  is_to_be_confirmed: boolean;
  source_requirement_ids: string[];
  origin: EvidenceOrigin;
}

export interface ProjectBrief {
  overview: string;
  sections: BriefSection[];
}

export interface AnalysisRequest {
  raw_text: string;
  profile_id?: string | null;
  acknowledge_hosted_processing?: boolean;
  confirm_relevance?: boolean;
}

export interface ValidationAudit {
  candidates_extracted: number;
  candidates_rejected: number;
  candidates_downgraded: number;
  duplicates_reconciled: number;
  provider_calls: number;
  warnings: string[];
}

export type ReadinessFactorStatus = "confirmed" | "unclear" | "missing" | "excluded_irrelevant";

export interface ReadinessFactor {
  category: string;
  label: string;
  weight: number;
  earned_points: number;
  status: ReadinessFactorStatus;
  reason: string;
}

export interface ReadinessAssessment {
  level: ReadinessLevel;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  p1_blocker_count: number;
  summary: string;
  score?: number;
  max_score?: number;
  factors?: ReadinessFactor[];
  excluded_categories?: string[];
  blocking_decisions?: string[];
  recommended_actions?: string[];
  confidence_disclaimer?: string;
}

export type RiskType =
  | "missing_deadline"
  | "undefined_budget"
  | "vague_requirements"
  | "scope_contradiction"
  | "unassigned_responsibility"
  | "missing_acceptance_criteria"
  | "conditional_feature"
  | "unresolved_dependency";

export interface ProjectRisk {
  id: string;
  risk_type: RiskType;
  title: string;
  reason: string;
  severity: "high" | "medium" | "low";
  priority: PriorityLevel;
  supporting_evidence: EvidenceSpan[];
  related_requirement_ids: string[];
  recommended_action: string;
}

export interface AnalysisResult {
  request_id: string;
  source_document: SourceDocument;
  project_context: ProjectContext;
  requirements: Requirement[];
  ambiguities: AmbiguityIssue[];
  conflicts: Conflict[];
  missing_decisions: MissingDecision[];
  questions: ClarificationQuestion[];
  secondary_questions: ClarificationQuestion[];
  deliverables_checklist: Deliverable[];
  brief: ProjectBrief;
  readiness: ReadinessAssessment;
  risks?: ProjectRisk[];
  validation_audit: ValidationAudit;
  processing_notice: string;
}

export interface ClarificationAnswer {
  question_id: string;
  question_text: string;
  answer_text: string;
  origin: EvidenceOrigin;
}

export interface ReviewState {
  analysis: AnalysisResult;
  clarification_answers: ClarificationAnswer[];
  has_unsaved_edits: boolean;
  last_updated_iso?: string | null;
}

export type ReplySourceType = "email" | "chat" | "meeting_notes" | "other";

export interface ClientReplyRecord {
  id: string;
  reply_text: string;
  source_type: ReplySourceType;
  reply_date: string;
  related_question_ids: string[];
  source_document_id?: string | null;
}

export interface RevalidationRequest {
  previous_analysis: AnalysisResult;
  client_replies: ClientReplyRecord[];
  acknowledge_hosted_processing: boolean;
}

export interface RequirementTransition {
  id: string;
  change_type: "resolved" | "new_requirement" | "contradiction" | "downgraded" | "unchanged";
  requirement_id: string;
  previous_statement?: string | null;
  proposed_statement: string;
  previous_classification?: Classification | null;
  proposed_classification: Classification;
  supporting_evidence: EvidenceSpan[];
  reply_id?: string | null;
  explanation: string;
}

export interface RevalidationPreviewResponse {
  request_id: string;
  revalidation_token: string;
  transitions: RequirementTransition[];
  proposed_analysis: AnalysisResult;
  privacy_warnings: PrivacyWarning[];
  processing_notice: string;
}

export interface ClarificationHistoryEntry {
  id: string;
  timestamp_iso: string;
  revalidation_token: string;
  replies: ClientReplyRecord[];
  transitions: RequirementTransition[];
  questions_snapshot: ClarificationQuestion[];
}
