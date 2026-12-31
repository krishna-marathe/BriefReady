import { apiGet, type RequestOptions } from "@/services/api/client";
import type { HealthResponse } from "@/types/contracts";

export async function fetchHealth(options?: RequestOptions): Promise<HealthResponse> {
  return apiGet<HealthResponse>("/api/v1/health", options);
}
