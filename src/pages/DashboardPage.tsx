import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  RefreshCw,
  Send,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { ExpiryBadge, ServicePill } from "../components/Badge";
import { addDaysToIso, formatBs, formatUsd, todayIso } from "../lib/format";
import { sendWhatsAppForSubscription } from "../lib/whatsapp";
import type {
  DashboardSummary,
  PaymentMethod,
  SettingsMap,
  SubscriptionView,
} from "../types";

interface DashboardPageProps {
  summary: DashboardSummary | null;
  settings: SettingsMap;
  paymentMethods: PaymentMethod[];
  onQuickRenew: (sub: SubscriptionView) => Promise<void>;
  onNavigate: (tab: "subscriptions" | "accounts" | "finance") => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function DashboardPage({
  summary,
  settings,
  paymentMethods,
  onQuickRenew,
  onNavigate,
  onNotify,
}: DashboardPageProps) {
  if (!summary) {
    return (
      <div className="p-8 text-slate-400 text-sm">Cargando resumen del negocio...</div>
    );
  }

  const handleCharge = async (sub: SubscriptionView) => {
    try {
      await sendWhatsAppForSubscription(sub, "charge", settings, paymentMethods);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleRenew30 = async (sub: SubscriptionView) => {
    try {
      const base =
        sub.days_remaining !== null && sub.days_remaining > 0
          ? sub.expires_at
          : todayIso();
      const nextDate = addDaysToIso(base, 30);
      await onQuickRenew({ ...sub, expires_at: nextDate });
      onNotify(`Renovado ${sub.customer_name} hasta ${nextDate}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Resumen del Día</h1>
          <p className="text-sm text-slate-400">
            Tasa activa: <span className="text-emerald-400 font-semibold">{summary.rate_bs} Bs/$</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onNavigate("subscriptions")}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
          >
            Ver todas las suscripciones
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-slate-900/90 border border-rose-500/30 rounded-2xl p-4">
          <div className="flex items-center justify-between text-rose-400 text-xs font-medium uppercase">
            <span>Vencidos</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-100">{summary.expired}</p>
          <p className="mt-1 text-xs text-slate-400">Requieren cobro o corte</p>
        </div>

        <div className="bg-slate-900/90 border border-amber-500/30 rounded-2xl p-4">
          <div className="flex items-center justify-between text-amber-400 text-xs font-medium uppercase">
            <span>Vencen Hoy</span>
            <Clock className="w-4 h-4" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-100">{summary.due_today}</p>
          <p className="mt-1 text-xs text-slate-400">
            +{summary.due_soon} en los próximos 3 días
          </p>
        </div>

        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4">
          <div className="flex items-center justify-between text-emerald-400 text-xs font-medium uppercase">
            <span>Activos</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-100">{summary.active}</p>
          <p className="mt-1 text-xs text-slate-400">
            Ingreso mensual est.: {formatUsd(summary.projected_mrr_usd)}
          </p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-indigo-400 text-xs font-medium uppercase">
            <span>Cuentas Madre</span>
            <ShieldAlert className="w-4 h-4" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-100">{summary.total_accounts}</p>
          <p className="mt-1 text-xs text-slate-400">
            {summary.accounts_expiring_soon} por vencer pronto
          </p>
        </div>

        <div
          onClick={() => onNavigate("finance")}
          className="cursor-pointer bg-slate-900/90 border border-emerald-500/20 hover:border-emerald-500/40 rounded-2xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-emerald-400 text-xs font-medium uppercase">
            <span>Ganancia Mes</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {formatUsd(summary.month_profit_usd)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {formatBs(summary.month_profit_usd * summary.rate_bs)}
          </p>
        </div>
      </div>

      {/* Urgent Subscriptions */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Cobros y Vencimientos Urgentes ({summary.urgent_subscriptions.length})
            </h2>
            <p className="text-xs text-slate-400">
              Clientes vencidos, que vencen hoy o en los próximos 3 días
            </p>
          </div>
          <DollarSign className="w-5 h-5 text-emerald-400" />
        </div>

        {summary.urgent_subscriptions.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            No hay clientes vencidos ni por vencer en los próximos 3 días.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Servicio</th>
                  <th className="px-4 py-3">Cuenta / Perfil</th>
                  <th className="px-4 py-3">Precio</th>
                  <th className="px-4 py-3">Vencimiento</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {summary.urgent_subscriptions.slice(0, 25).map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-100">{sub.customer_name}</div>
                      <div className="text-xs text-slate-400">
                        {sub.customer_phone || "Sin teléfono"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ServicePill name={sub.service_name} color={sub.service_color} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      <div>{sub.account_email || sub.extra_credentials || "-"}</div>
                      {sub.profile_slot && (
                        <div className="text-slate-400">Perfil {sub.profile_slot}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-200">
                      {formatUsd(sub.price_usd)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <ExpiryBadge days={sub.days_remaining} />
                        <span className="text-xs text-slate-500">{sub.expires_at}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCharge(sub)}
                          title="Enviar cobro por WhatsApp"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-medium transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Cobrar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRenew30(sub)}
                          title="Renovar +30 días y registrar ingreso"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-medium transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          +30d
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Urgent Provider Accounts */}
      {summary.urgent_accounts.length > 0 && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Cuentas Madre por Vencer ({summary.urgent_accounts.length})
              </h2>
              <p className="text-xs text-slate-400">
                Renueva con el proveedor antes de que se caigan los perfiles
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("accounts")}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
            >
              Ir a Cuentas Madre →
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {summary.urgent_accounts.map((acc) => (
              <div
                key={acc.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <ServicePill name={acc.service_name} color={acc.service_color} />
                  <div>
                    <div className="text-sm font-medium text-slate-100">
                      {acc.email || acc.label}
                    </div>
                    <div className="text-xs text-slate-400">
                      Proveedor: {acc.provider_name || "-"} · Banco: {acc.bank_used || "-"} ·{" "}
                      {acc.used_slots}/{acc.max_slots} perfiles
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-slate-200">
                    {formatUsd(acc.cost_usd)}
                  </span>
                  <ExpiryBadge days={acc.days_remaining} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
