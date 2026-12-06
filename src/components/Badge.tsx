import { expiryBadgeInfo } from "../lib/format";

export function ExpiryBadge({ days }: { days: number | null }) {
  const info = expiryBadgeInfo(days);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${info.classes}`}
    >
      {info.label}
    </span>
  );
}

export function ServicePill({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-800/90 text-slate-200 border border-slate-700/80">
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: color || "#10b981" }}
      />
      {name}
    </span>
  );
}
