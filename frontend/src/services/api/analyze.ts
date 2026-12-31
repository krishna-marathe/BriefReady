import { apiPost, type RequestOptions } from "@/services/api/client";
import type { AnalysisRequest, AnalysisResult } from "@/types/contracts";

export async function analyzeProjectRequest(
  payload: AnalysisRequest,
  options?: RequestOptions,
): Promise<AnalysisResult> {
  return apiPost<AnalysisRequest, AnalysisResult>("/api/v1/analyze", payload, options);
}
