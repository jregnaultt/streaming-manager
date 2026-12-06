export function formatUsd(n: number): string {
  return `$${n.toFixed(2)}`;
}

export function formatBs(n: number): string {
  return `${n.toLocaleString("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} Bs`;
}

export function addDaysToIso(baseIso: string, days: number): string {
  const base =
    baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso)
      ? new Date(`${baseIso}T12:00:00`)
      : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function expiryBadgeInfo(days: number | null): {
  label: string;
  classes: string;
} {
  if (days === null) {
    return {
      label: "Sin fecha",
      classes: "bg-slate-800 text-slate-400 border-slate-700",
    };
  }
  if (days < 0) {
    return {
      label: `Vencido hace ${Math.abs(days)} d`,
      classes: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    };
  }
  if (days === 0) {
    return {
      label: "Vence hoy",
      classes: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    };
  }
  if (days <= 3) {
    return {
      label: `Quedan ${days} d`,
      classes: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    };
  }
  return {
    label: `Quedan ${days} d`,
    classes: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  };
}
