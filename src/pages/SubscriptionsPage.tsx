import {
  KeyRound,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ExpiryBadge, ServicePill } from "../components/Badge";
import { Modal } from "../components/Modal";
import { api } from "../lib/api";
import { addDaysToIso, formatUsd, todayIso } from "../lib/format";
import { sendWhatsAppForSubscription, type WhatsAppActionType } from "../lib/whatsapp";
import type {
  Customer,
  PaymentMethod,
  ProviderAccount,
  Service,
  SettingsMap,
  SubscriptionInput,
  SubscriptionView,
} from "../types";

interface SubscriptionsPageProps {
  subscriptions: SubscriptionView[];
  services: Service[];
  customers: Customer[];
  accounts: ProviderAccount[];
  settings: SettingsMap;
  paymentMethods: PaymentMethod[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

type StatusFilter = "all" | "expired" | "due_soon" | "active";

export function SubscriptionsPage({
  subscriptions,
  services,
  customers,
  accounts,
  settings,
  paymentMethods,
  onRefresh,
  onNotify,
}: SubscriptionsPageProps) {
  const [search, setSearch] = useState("");
  const [serviceFilter, setServiceFilter] = useState<number | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<SubscriptionInput>({
    id: null,
    customer_id: null,
    new_customer_name: "",
    new_customer_phone: "",
    service_id: services[0]?.id ?? 1,
    provider_account_id: null,
    profile_slot: "",
    pin: "",
    extra_credentials: "",
    price_usd: 3,
    expires_at: addDaysToIso(todayIso(), 30),
    status: "active",
    notes: "",
    record_income: true,
  });
  const [useNewCustomer, setUseNewCustomer] = useState(true);
  const [saving, setSaving] = useState(false);

  const [renewTarget, setRenewTarget] = useState<SubscriptionView | null>(null);
  const [renewDate, setRenewDate] = useState("");
  const [renewAmount, setRenewAmount] = useState(3);
  const [renewMethod, setRenewMethod] = useState("Pago Móvil");
  const [renewRecordIncome, setRenewRecordIncome] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((s) => {
      if (serviceFilter !== "all" && s.service_id !== serviceFilter) return false;
      if (statusFilter === "expired" && (s.days_remaining === null || s.days_remaining >= 0))
        return false;
      if (
        statusFilter === "due_soon" &&
        (s.days_remaining === null || s.days_remaining < 0 || s.days_remaining > 3)
      )
        return false;
      if (statusFilter === "active" && s.status !== "active") return false;
      if (!q) return true;
      return (
        s.customer_name.toLowerCase().includes(q) ||
        s.customer_phone.toLowerCase().includes(q) ||
        s.account_email.toLowerCase().includes(q) ||
        s.extra_credentials.toLowerCase().includes(q) ||
        s.service_name.toLowerCase().includes(q)
      );
    });
  }, [subscriptions, search, serviceFilter, statusFilter]);

  const serviceAccounts = useMemo(
    () => accounts.filter((a) => a.service_id === form.service_id),
    [accounts, form.service_id]
  );

  const openCreate = () => {
    const defaultSvc =
      serviceFilter !== "all"
        ? services.find((s) => s.id === serviceFilter) ?? services[0]
        : services[0];
    setUseNewCustomer(true);
    setForm({
      id: null,
      customer_id: null,
      new_customer_name: "",
      new_customer_phone: "",
      service_id: defaultSvc?.id ?? 1,
      provider_account_id: null,
      profile_slot: "",
      pin: "",
      extra_credentials: "",
      price_usd: defaultSvc?.default_price_usd ?? 3,
      expires_at: addDaysToIso(todayIso(), 30),
      status: "active",
      notes: "",
      record_income: true,
    });
    setEditOpen(true);
  };

  const openEdit = (sub: SubscriptionView) => {
    setUseNewCustomer(false);
    setForm({
      id: sub.id,
      customer_id: sub.customer_id,
      new_customer_name: null,
      new_customer_phone: null,
      service_id: sub.service_id,
      provider_account_id: sub.provider_account_id,
      profile_slot: sub.profile_slot,
      pin: sub.pin,
      extra_credentials: sub.extra_credentials,
      price_usd: sub.price_usd,
      expires_at: sub.expires_at,
      status: sub.status,
      notes: sub.notes,
      record_income: false,
    });
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: SubscriptionInput = {
        ...form,
        customer_id: useNewCustomer ? null : form.customer_id,
        new_customer_name: useNewCustomer ? form.new_customer_name : null,
        new_customer_phone: useNewCustomer ? form.new_customer_phone : null,
      };
      await api.saveSubscription(payload);
      setEditOpen(false);
      await onRefresh();
      onNotify(form.id ? "Suscripción actualizada" : "Suscripción creada");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (sub: SubscriptionView) => {
    if (!window.confirm(`¿Eliminar la suscripción de "${sub.customer_name}"?`)) return;
    try {
      await api.deleteSubscription(sub.id);
      await onRefresh();
      onNotify("Suscripción eliminada");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const openRenew = (sub: SubscriptionView) => {
    const base =
      sub.days_remaining !== null && sub.days_remaining > 0 ? sub.expires_at : todayIso();
    setRenewTarget(sub);
    setRenewDate(addDaysToIso(base, 30));
    setRenewAmount(sub.price_usd || 3);
    setRenewMethod("Pago Móvil");
    setRenewRecordIncome(true);
  };

  const submitRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget) return;
    setSaving(true);
    try {
      await api.renewSubscription({
        subscription_id: renewTarget.id,
        new_expires_at: renewDate,
        amount_usd: renewAmount,
        payment_method: renewMethod,
        record_income: renewRecordIncome,
      });
      setRenewTarget(null);
      await onRefresh();
      onNotify(`Suscripción renovada hasta ${renewDate}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsApp = async (sub: SubscriptionView, action: WhatsAppActionType) => {
    try {
      await sendWhatsAppForSubscription(sub, action, settings, paymentMethods);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Suscripciones y Perfiles</h1>
          <p className="text-sm text-slate-400">
            {filtered.length} registros mostrados de {subscriptions.length} totales
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nueva Suscripción
        </button>
      </div>

      {/* Filters */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por cliente, teléfono, correo o cuenta Xbox..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            {(
              [
                ["all", "Todos"],
                ["expired", "Vencidos"],
                ["due_soon", "Por vencer (0-3d)"],
                ["active", "Activos"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === val
                    ? "bg-emerald-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Service chips */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setServiceFilter("all")}
            className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
              serviceFilter === "all"
                ? "bg-slate-100 text-slate-900 border-slate-100"
                : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200"
            }`}
          >
            Todos los servicios
          </button>
          {services.map((sv) => (
            <button
              key={sv.id}
              type="button"
              onClick={() => setServiceFilter(sv.id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors inline-flex items-center gap-1.5 ${
                serviceFilter === sv.id
                  ? "bg-slate-800 text-white border-emerald-500/60"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: sv.color }}
              />
              {sv.name}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-950/70 text-slate-400 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Servicio</th>
                <th className="px-4 py-3">Cuenta / Credenciales</th>
                <th className="px-4 py-3">Perfil / PIN</th>
                <th className="px-4 py-3">Precio</th>
                <th className="px-4 py-3">Vencimiento</th>
                <th className="px-4 py-3 text-center">WhatsApp</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No se encontraron suscripciones con esos filtros.
                  </td>
                </tr>
              ) : (
                filtered.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-100">{sub.customer_name}</div>
                      <div className="text-xs text-slate-400">
                        {sub.customer_phone || "Sin teléfono"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ServicePill name={sub.service_name} color={sub.service_color} />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="text-slate-200 font-mono">
                        {sub.account_email || sub.extra_credentials || "-"}
                      </div>
                      {sub.account_email && sub.extra_credentials && (
                        <div className="text-slate-400 mt-0.5">{sub.extra_credentials}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {sub.profile_slot ? `Perfil ${sub.profile_slot}` : "-"}
                      {sub.pin ? ` · PIN ${sub.pin}` : ""}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-200">
                      {formatUsd(sub.price_usd)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <ExpiryBadge days={sub.days_remaining} />
                        <span className="text-xs text-slate-500">
                          {sub.expires_at || "Sin fecha"}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(sub, "charge")}
                          title="Cobrar / Recordatorio por WhatsApp"
                          className="p-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(sub, "update_password")}
                          title="Enviar actualización de clave"
                          className="p-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/30 transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(sub, "credentials")}
                          title="Enviar datos completos de la cuenta"
                          className="p-2 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/30 transition-colors"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openRenew(sub)}
                          title="Renovar suscripción"
                          className="p-2 rounded-lg text-indigo-300 hover:bg-indigo-500/20 transition-colors"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(sub)}
                          title="Editar"
                          className="p-2 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sub)}
                          title="Eliminar"
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/20 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={form.id ? "Editar Suscripción" : "Nueva Suscripción"}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-3 pb-2 border-b border-slate-800">
            <button
              type="button"
              onClick={() => setUseNewCustomer(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                useNewCustomer
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Cliente Nuevo
            </button>
            <button
              type="button"
              onClick={() => setUseNewCustomer(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                !useNewCustomer
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Cliente Existente ({customers.length})
            </button>
          </div>

          {useNewCustomer ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nombre del Cliente *</label>
                <input
                  required
                  type="text"
                  value={form.new_customer_name ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, new_customer_name: e.target.value })
                  }
                  placeholder="Ej. Carlos Pérez"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">WhatsApp / Teléfono</label>
                <input
                  type="text"
                  value={form.new_customer_phone ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, new_customer_phone: e.target.value })
                  }
                  placeholder="Ej. +58 412-1234567"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-slate-400 mb-1">Seleccionar Cliente *</label>
              <select
                required
                value={form.customer_id ?? ""}
                onChange={(e) =>
                  setForm({ ...form, customer_id: Number(e.target.value) || null })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              >
                <option value="">-- Elige un cliente --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Servicio *</label>
              <select
                value={form.service_id}
                onChange={(e) => {
                  const sid = Number(e.target.value);
                  const sv = services.find((x) => x.id === sid);
                  setForm({
                    ...form,
                    service_id: sid,
                    provider_account_id: null,
                    price_usd: form.id ? form.price_usd : sv?.default_price_usd ?? form.price_usd,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              >
                {services.map((sv) => (
                  <option key={sv.id} value={sv.id}>
                    {sv.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Cuenta Madre (opcional)
              </label>
              <select
                value={form.provider_account_id ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    provider_account_id: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              >
                <option value="">-- Sin cuenta madre vinculada --</option>
                {serviceAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.email || acc.label} ({acc.used_slots}/{acc.max_slots} ocupados)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Perfil / Cupo</label>
              <input
                type="text"
                value={form.profile_slot}
                onChange={(e) => setForm({ ...form, profile_slot: e.target.value })}
                placeholder="Ej. 1, 2..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">PIN</label>
              <input
                type="text"
                value={form.pin}
                onChange={(e) => setForm({ ...form, pin: e.target.value })}
                placeholder="Ej. 3435"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Precio (USD)</label>
              <input
                type="number"
                step="0.01"
                value={form.price_usd}
                onChange={(e) =>
                  setForm({ ...form, price_usd: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Vencimiento</label>
              <input
                type="date"
                value={form.expires_at}
                onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Credenciales / Cuenta Xbox / Nota adicional
            </label>
            <input
              type="text"
              value={form.extra_credentials}
              onChange={(e) =>
                setForm({ ...form, extra_credentials: e.target.value })
              }
              placeholder="Ej. correo@hotmail.com clave123 (ideal para Club Fortnite Xbox)"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
          </div>

          {!form.id && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(form.record_income)}
                onChange={(e) => setForm({ ...form, record_income: e.target.checked })}
                className="rounded border-slate-700 bg-slate-950"
              />
              Registrar el pago de {formatUsd(form.price_usd)} como ingreso hoy en Finanzas
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Renew Modal */}
      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title={`Renovar: ${renewTarget?.customer_name ?? ""}`}
        maxWidthClass="max-w-md"
      >
        {renewTarget && (
          <form onSubmit={submitRenew} className="space-y-4">
            <div className="text-xs text-slate-400">
              Servicio: <strong className="text-slate-200">{renewTarget.service_name}</strong> ·
              Vence actualmente: <strong className="text-slate-200">{renewTarget.expires_at || "Sin fecha"}</strong>
            </div>

            <div className="flex gap-2">
              {[30, 60, 90].map((d) => {
                const base =
                  renewTarget.days_remaining !== null && renewTarget.days_remaining > 0
                    ? renewTarget.expires_at
                    : todayIso();
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setRenewDate(addDaysToIso(base, d))}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  >
                    +{d} días
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Nueva Fecha de Vencimiento</label>
              <input
                required
                type="date"
                value={renewDate}
                onChange={(e) => setRenewDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Monto Cobrado (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  value={renewAmount}
                  onChange={(e) => setRenewAmount(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Método de Pago</label>
                <input
                  type="text"
                  list="renew-payment-methods"
                  value={renewMethod}
                  onChange={(e) => setRenewMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
                />
                <datalist id="renew-payment-methods">
                  {paymentMethods
                    .filter((m) => m.active)
                    .map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                </datalist>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={renewRecordIncome}
                onChange={(e) => setRenewRecordIncome(e.target.checked)}
              />
              Registrar ingreso en Finanzas
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white"
              >
                Confirmar Renovación
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
