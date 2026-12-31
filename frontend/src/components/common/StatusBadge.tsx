import { AlertCircle, CheckCircle2, HelpCircle } from "lucide-react";
import type { Classification } from "@/types/contracts";
import { cn } from "@/utils/cn";

const STATUS_CONFIG: Record<
  Classification,
  { label: string; classes: string; Icon: typeof CheckCircle2 }
> = {
  confirmed: {
    label: "Confirmed",
    classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
    Icon: CheckCircle2,
  },
  unclear: {
    label: "Unclear",
    classes: "border-amber-200 bg-amber-50 text-amber-800",
    Icon: HelpCircle,
  },
  missing: {
    label: "Missing",
    classes: "border-rose-200 bg-rose-50 text-rose-800",
    Icon: AlertCircle,
  },
};

export interface StatusBadgeProps {
  status: Classification;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const { label, classes, Icon } = STATUS_CONFIG[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        classes,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
