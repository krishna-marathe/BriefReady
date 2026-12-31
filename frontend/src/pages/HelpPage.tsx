import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900">How to Use BriefReady</h1>
        <p className="text-sm text-slate-600">
          Understanding requirement classifications, evidence grounding, and human review.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>1. Requirement Classifications</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700">
          <div className="flex items-start gap-3">
            <StatusBadge status="confirmed" className="mt-0.5 shrink-0" />
            <p>
              Explicitly stated in the client request, backed by a verified verbatim quotation and
              deterministic consistency checks.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <StatusBadge status="unclear" className="mt-0.5 shrink-0" />
            <p>
              Present in the request with a source quotation, but subjective, vague (e.g.,
              &ldquo;modern&rdquo;, &ldquo;ASAP&rdquo;), or conflicting.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <StatusBadge status="missing" className="mt-0.5 shrink-0" />
            <p>
              Important project decisions surfaced by the selected project profile that were not
              addressed by the client. Missing decisions never fabricate source quotes.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Optional, Conditional &amp; Excluded Scope</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-700">
          <p>
            <strong>Conditional</strong> items (e.g., &ldquo;if the budget allows&rdquo;) and{" "}
            <strong>Optional</strong> items (&ldquo;nice to have&rdquo;) are kept separate from
            mandatory commitments and preserve their condition text.
          </p>
          <p>
            <strong>Explicit exclusions</strong> (e.g., &ldquo;No payment gateway&rdquo;) are
            recorded under Explicit Exclusions and never appear as included deliverables.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. Editing, Local Drafts &amp; Human Approval</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-700">
          <p>
            You can edit brief sections inline, toggle checklist items, and refine client
            questions. User edits are marked separately and do not overwrite the original client
            request or pretend to be client-confirmed facts.
          </p>
          <p>
            AI-assisted extraction can miss nuances or require judgment; always review the original
            source wording before sending a brief or quote to a client.
          </p>
        </CardContent>
      </Card>

      <div>
        <Link to="/workspace">
          <Button>Go to Workspace</Button>
        </Link>
      </div>
    </div>
  );
}
