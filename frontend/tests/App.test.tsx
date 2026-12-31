import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/routes";
import { usePlatformStore } from "@/stores/usePlatformStore";

describe("BriefReady Frontend Foundation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePlatformStore.setState({
      health: null,
      profiles: [],
      isLoading: false,
      error: null,
    });
  });

  it("renders loading state, then health and domain profiles from backend", async () => {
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
                decision_fields: [
                  {
                    key: "required_pages",
                    label: "Required pages",
                    description: "Pages needed",
                    priority: "P1",
                    applicable_by_default: true,
                  },
                ],
                default_question_priorities: { required_pages: "P1" },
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

    await waitFor(() => {
      expect(screen.getByText("BriefReady API")).toBeInTheDocument();
      expect(screen.getByText("Website")).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
    expect(screen.getByText("Unclear")).toBeInTheDocument();
    expect(screen.getByText("Missing")).toBeInTheDocument();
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

  it("navigates to workspace foundation and 404 routes", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: "ok", app_name: "BriefReady API", app_version: "0.1.0" }), {
        status: 200,
      }),
    );

    const workspaceRouter = createMemoryRouter(appRoutes, {
      initialEntries: ["/workspace"],
    });
    const { unmount } = render(<RouterProvider router={workspaceRouter} />);
    expect(screen.getByText(/Analysis Workspace \(Coming in Phases 2–4\)/i)).toBeInTheDocument();
    unmount();

    const notFoundRouter = createMemoryRouter(appRoutes, {
      initialEntries: ["/does-not-exist"],
    });
    render(<RouterProvider router={notFoundRouter} />);
    expect(screen.getByText(/404 — Page Not Found/i)).toBeInTheDocument();
  });
});
