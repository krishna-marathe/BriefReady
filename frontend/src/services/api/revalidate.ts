import { apiPost, type RequestOptions } from "@/services/api/client";
import type { RevalidationPreviewResponse, RevalidationRequest } from "@/types/contracts";

export async function revalidateProjectRequest(
  payload: RevalidationRequest,
  options?: RequestOptions,
): Promise<RevalidationPreviewResponse> {
  return apiPost<RevalidationRequest, RevalidationPreviewResponse>(
    "/api/v1/revalidate",
    payload,
    options,
  );
}
