import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { type Lang, translations } from "@/i18n/translations";
import type { RiskLevel } from "@/types/cleaner";

interface RiskBadgeProps {
  risk: RiskLevel;
  lang: Lang;
}

export function RiskBadge({ risk, lang }: RiskBadgeProps) {
  const label = translations[lang].risk[risk];

  if (risk === "safe") {
    return (
      <Badge tone="safe">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Badge>
    );
  }

  if (risk === "review") {
    return (
      <Badge tone="review">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Badge>
    );
  }

  return (
    <Badge tone="danger">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}
