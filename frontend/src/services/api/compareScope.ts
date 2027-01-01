import { apiPost, type RequestOptions } from "@/services/api/client";
import type { ScopeComparisonRequest, ScopeComparisonResponse } from "@/types/contracts";

export async function compareScopeRequest(
  payload: ScopeComparisonRequest,
  options?: RequestOptions,
): Promise<ScopeComparisonResponse> {
  return apiPost<ScopeComparisonRequest, ScopeComparisonResponse>(
    "/api/v1/compare-scope",
    payload,
    options,
  );
}
