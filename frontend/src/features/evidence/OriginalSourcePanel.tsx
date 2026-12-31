import { FileText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SourceDocument } from "@/types/contracts";

export interface OriginalSourcePanelProps {
  sourceDocument: SourceDocument;
}

export function OriginalSourcePanel({ sourceDocument }: OriginalSourcePanelProps) {
  return (
    <Card className="h-fit">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
          Original Client Request
        </CardTitle>
        <CardDescription>
          Immutable source text ({sourceDocument.raw_text.length.toLocaleString()} characters,{" "}
          {sourceDocument.segments.length} segment(s))
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {sourceDocument.privacy_warnings.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            {sourceDocument.privacy_warnings.map((w) => (
              <p key={w.code}>
                <strong>{w.code}:</strong> {w.message} ({w.match_count})
              </p>
            ))}
          </div>
        )}
        <div
          className="max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800"
          data-testid="original-source-text"
        >
          {sourceDocument.raw_text}
        </div>
      </CardContent>
    </Card>
  );
}
