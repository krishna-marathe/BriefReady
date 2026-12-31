import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/routes";
import { usePlatformStore } from "@/stores/usePlatformStore";

describe("BriefReady Landing & Navigation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePlatformStore.setState({
      health: null,
      profiles: [],
      isLoading: false,
      error: null,
    });
  });

  it("renders landing page, loading state, then live health and domain profiles", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            app_name: "BriefReady API",
            app_version: "0.1.0",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith("/api/v1/profiles")) {
        return new Response(
          JSON.stringify({
            profiles: [
              {
                profile_id: "website",
                name: "Website",
                description: "Marketing or booking websites.",
                is_fallback: false,
                relevant_categories: ["deliverable"],
                decision_fields: [],
                default_question_priorities: {},
                relevance_conditions: [],
                contextual_rules: [],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const router = createMemoryRouter(appRoutes, { initialEntries: ["/"] });
    render(<RouterProvider router={router} />);

    expect(screen.getByText(/Checking backend availability/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start a project review/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/BriefReady API v0\.1\.0/i)).toBeInTheDocument();
      expect(screen.getByText(/1 domain profiles loaded: Website/i)).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("handles API connection errors gracefully", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    const router = createMemoryRouter(appRoutes, { initialEntries: ["/"] });
    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText(/Backend unavailable/i)).toBeInTheDocument();
    });
  });

  it("navigates to help, privacy, workspace, and 404 routes", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ profiles: [] }), { status: 200 }),
    );

    for (const [path, text] of [
      ["/help", /How to Use BriefReady/i],
      ["/privacy", /Privacy & Data Handling/i],
      ["/workspace", /Project Brief Review Workspace/i],
      ["/missing-route", /404 — Page Not Found/i],
    ] as const) {
      const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
      const { unmount } = render(<RouterProvider router={router} />);
      expect(screen.getByText(text)).toBeInTheDocument();
      unmount();
    }
  });
});
