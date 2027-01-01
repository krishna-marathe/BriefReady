import { apiGet, apiPost, type RequestOptions } from "@/services/api/client";
import type {
  ProfilesResponse,
  ProfileSwitchPreviewRequest,
  ProfileSwitchPreviewResponse,
} from "@/types/contracts";

export async function fetchProfiles(options?: RequestOptions): Promise<ProfilesResponse> {
  return apiGet<ProfilesResponse>("/api/v1/profiles", options);
}

export async function previewProfileSwitchRequest(
  payload: ProfileSwitchPreviewRequest,
  options?: RequestOptions,
): Promise<ProfileSwitchPreviewResponse> {
  return apiPost<ProfileSwitchPreviewRequest, ProfileSwitchPreviewResponse>(
    "/api/v1/profiles/preview-switch",
    payload,
    options,
  );
}
