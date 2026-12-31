import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900">Privacy &amp; Data Handling</h1>
        <p className="text-sm text-slate-600">
          How BriefReady handles pasted project requests, hosted AI processing, and local drafts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Hosted AI Processing Notice</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-700">
          <p>
            When you submit a project request for analysis, the text is sent from the BriefReady
            backend to the configured hosted LLM provider to extract and verify requirements.
            Explicit acknowledgment is required before submission.
          </p>
          <p>
            BriefReady runs a preflight check to block obvious high-severity credentials (such as
            API keys, passwords, or private keys) before hosted transmission. Please remove
            unnecessary personal or confidential data before pasting.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stateless Backend &amp; Browser-Local Drafts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-700">
          <p>
            The BriefReady backend processes requests statelessly and does not store client
            project requests or generated briefs in a server-side database by default.
          </p>
          <p>
            If you choose to save a draft in the workspace, it is stored only in your current
            browser&apos;s <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">localStorage</code>{" "}
            and is not cloud-synchronized. You can delete individual drafts or clear all drafts at
            any time.
          </p>
        </CardContent>
      </Card>

      <div>
        <Link to="/workspace">
          <Button>Open Workspace</Button>
        </Link>
      </div>
    </div>
  );
}
