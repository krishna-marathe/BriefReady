import { apiGet, type RequestOptions } from "@/services/api/client";
import type { ProfilesResponse } from "@/types/contracts";

export async function fetchProfiles(options?: RequestOptions): Promise<ProfilesResponse> {
  return apiGet<ProfilesResponse>("/api/v1/profiles", options);
}
