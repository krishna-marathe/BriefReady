import { Link } from "react-router-dom";
import { ArrowLeft, Construction } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function WorkspacePage() {
  return (
    <div className="mx-auto max-w-2xl py-6">
      <Card>
        <CardHeader>
          <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 border border-amber-200">
            <Construction className="h-3.5 w-3.5" aria-hidden="true" />
            Phase 1 Foundation Shell
          </div>
          <CardTitle>Analysis Workspace (Coming in Phases 2–4)</CardTitle>
          <CardDescription>
            The interactive request intake, evidence review, editable brief, and clarification
            questions workspace is intentionally not mocked in Phase 1.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-slate-600">
          <p>
            In Phases 2–4, this workspace will connect to <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">POST /api/v1/analyze</code> to
            extract requirements, verify verbatim source quotes, flag vague wording, and assemble
            an editable brief using confirmed facts only.
          </p>
          <Link to="/">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Overview
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
