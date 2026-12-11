import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-500 ring-1 ring-emerald-500/30">
        <CheckCircle2 className="h-3 w-3" />
        {label}
      </span>
    );
  }

  if (risk === "review") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-500 ring-1 ring-amber-500/30">
        <Info className="h-3 w-3" />
        {label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-500 ring-1 ring-rose-500/30">
      <AlertTriangle className="h-3 w-3" />
      {label}
    </span>
  );
}
