import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { AppShell, THEME_STORAGE_KEY } from "@/components/layout/AppShell";
import { OriginalSourcePanel } from "@/features/evidence/OriginalSourcePanel";
import { buildUnicodePdf } from "@/features/export/unicodePdf";
import {
  detectImportFormat,
  extractDocumentText,
  parseEmlContent,
} from "@/features/intake/documentImporter";
import { validateOcrImageFile } from "@/features/intake/screenshotOcr";
import { isVoiceDictationSupported } from "@/features/intake/voiceDictation";
import { useWorkspaceStore } from "@/stores/useWorkspaceStore";

describe("Phase 5E Document Import, OCR & Voice Fallback", () => {
  it("extracts TXT, Markdown, and EML without executing scripts and rejects invalid files", async () => {
    expect(detectImportFormat("brief.pdf")).toBe("pdf");
    expect(detectImportFormat("notes.docx")).toBe("docx");
    expect(detectImportFormat("malware.exe")).toBeNull();

    const eml = "Subject: Website Brief\nDate: 2027-01-01\n\n<html><script>alert(1)</script><p>Build 3 pages.</p></html>";
    const parsedEml = parseEmlContent(eml);
    expect(parsedEml).toContain("Subject: Website Brief");
    expect(parsedEml).toContain("Build 3 pages.");
    expect(parsedEml).not.toContain("<script>");

    const txtFile = new File(["Build a website with contact form."], "req.txt", {
      type: "text/plain",
    });
    const res = await extractDocumentText(txtFile);
    expect(res.text).toBe("Build a website with contact form.");
    expect(res.metadata.format).toBe("txt");

    const badFile = new File(["abc"], "bad.exe", { type: "application/octet-stream" });
    await expect(extractDocumentText(badFile)).rejects.toThrow(/Unsupported file type/i);

    const emptyFile = new File([""], "empty.txt", { type: "text/plain" });
    await expect(extractDocumentText(emptyFile)).rejects.toThrow(/empty/i);
  });

  it("validates OCR screenshot files and detects unsupported voice browser cleanly", () => {
    const validPng = new File([new Uint8Array([137, 80, 78, 71])], "chat.png", {
      type: "image/png",
    });
    expect(validateOcrImageFile(validPng)).toBeNull();

    const badImg = new File(["x"], "doc.gif", { type: "image/gif" });
    expect(validateOcrImageFile(badImg)).toMatch(/Unsupported image format/i);

    expect(isVoiceDictationSupported()).toBe(false);
  });
});

describe("Phase 5E Unified Evidence, Unicode PDF & Theme Persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    useWorkspaceStore.getState().resetWorkspace();
  });

  it("switches between initial request and client reply in Unified Source Evidence", () => {
    useWorkspaceStore.setState({
      clientReplies: [
        {
          id: "r1",
          reply_text: "Launch by 2027-04-15.",
          source_type: "email",
          reply_date: "2027-01-01",
          related_question_ids: [],
          source_document_id: "reply_doc_r1",
        },
      ],
    });

    render(
      <OriginalSourcePanel
        sourceDocument={{
          id: "doc_1",
          raw_text: "Build a website.",
          segments: [],
          privacy_warnings: [],
          detected_language: "english",
          language_note: "English detected.",
        }}
      />,
    );

    expect(screen.getByText(/Language: English detected\./i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Client Reply #1" }));
    expect(screen.getByTestId("original-source-text")).toHaveTextContent("Launch by 2027-04-15.");
  });

  it("warns explicitly when Devanagari or rupee symbol requires Unicode print/Markdown fallback", async () => {
    const res = await buildUnicodePdf({
      title: "BriefReady Report",
      bodyText: "वेबसाइट बजेट ₹50,000",
    });
    expect(res.blob.type).toBe("application/pdf");
    expect(res.hasUnsupportedScripts).toBe(true);
    expect(res.warning).toMatch(/Devanagari or non-Latin Unicode/i);
  });

  it("persists dark/light theme toggle in localStorage", () => {
    render(
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>,
    );

    const toggle = screen.getByLabelText("Switch to dark theme");
    fireEvent.click(toggle);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
