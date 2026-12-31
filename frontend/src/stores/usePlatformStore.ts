import { create } from "zustand";
import { ApiClientError } from "@/services/api/client";
import { fetchHealth } from "@/services/api/health";
import { fetchProfiles } from "@/services/api/profiles";
import type { HealthResponse, ProjectProfile } from "@/types/contracts";

interface PlatformState {
  health: HealthResponse | null;
  profiles: ProjectProfile[];
  isLoading: boolean;
  error: string | null;
  loadPlatformStatus: (signal?: AbortSignal) => Promise<void>;
}

export const usePlatformStore = create<PlatformState>((set) => ({
  health: null,
  profiles: [],
  isLoading: false,
  error: null,
  loadPlatformStatus: async (signal?: AbortSignal) => {
    set({ isLoading: true, error: null });
    try {
      const [health, profilesRes] = await Promise.all([
        fetchHealth({ signal }),
        fetchProfiles({ signal }),
      ]);
      set({
        health,
        profiles: profilesRes.profiles,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Unexpected error while connecting to backend.";
      set({
        health: null,
        profiles: [],
        isLoading: false,
        error: message,
      });
    }
  },
}));
