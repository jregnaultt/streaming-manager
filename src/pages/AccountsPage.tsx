import { KeyRound, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { ExpiryBadge, ServicePill } from "../components/Badge";
import { Modal } from "../components/Modal";
import { api } from "../lib/api";
import { addDaysToIso, formatUsd, todayIso } from "../lib/format";
import { sendWhatsAppForSubscription } from "../lib/whatsapp";
import type {
  PaymentMethod,
  ProviderAccount,
  ProviderAccountInput,
  Service,
  SettingsMap,
  SubscriptionView,
} from "../types";

interface AccountsPageProps {
  accounts: ProviderAccount[];
  services: Service[];
  subscriptions: SubscriptionView[];
  settings: SettingsMap;
  paymentMethods: PaymentMethod[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function AccountsPage({
  accounts,
  services,
  subscriptions,
  settings,
  paymentMethods,
  onRefresh,
  onNotify,
}: AccountsPageProps) {
  const [search, setSearch] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clientsModalAccount, setClientsModalAccount] = useState<ProviderAccount | null>(
    null
  );

  const [form, setForm] = useState<ProviderAccountInput>({
    id: null,
    service_id: services[0]?.id ?? 1,
    label: "",
    email: "",
    password: "",
    provider_name: "",
    bank_used: "",
    payment_method: "",
    cost_usd: 0,
    expires_at: addDaysToIso(todayIso(), 30),
    max_slots: 5,
    notes: "",
    status: "active",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.service_name.toLowerCase().includes(q) ||
        a.bank_used.toLowerCase().includes(q) ||
        a.provider_name.toLowerCase().includes(q)
    );
  }, [accounts, search]);

  const linkedSubs = useMemo(() => {
    if (!clientsModalAccount) return [];
    return subscriptions.filter(
      (s) => s.provider_account_id === clientsModalAccount.id
    );
  }, [subscriptions, clientsModalAccount]);

  const openCreate = () => {
    const sv = services[0];
    setForm({
      id: null,
      service_id: sv?.id ?? 1,
      label: "",
      email: "",
      password: "",
      provider_name: "",
      bank_used: "",
      payment_method: "",
      cost_usd: 0,
      expires_at: addDaysToIso(todayIso(), 30),
      max_slots: sv?.default_slots ?? 5,
      notes: "",
      status: "active",
    });
    setEditOpen(true);
  };

  const openEdit = (acc: ProviderAccount) => {
    setForm({
      id: acc.id,
      service_id: acc.service_id,
      label: acc.label,
      email: acc.email,
      password: acc.password,
      provider_name: acc.provider_name,
      bank_used: acc.bank_used,
      payment_method: acc.payment_method,
      cost_usd: acc.cost_usd,
      expires_at: acc.expires_at,
      max_slots: acc.max_slots,
      notes: acc.notes,
      status: acc.status,
    });
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.saveProviderAccount(form);
      setEditOpen(false);
      await onRefresh();
      onNotify(form.id ? "Cuenta madre actualizada" : "Cuenta madre agregada");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (acc: ProviderAccount) => {
    if (!window.confirm(`¿Eliminar la cuenta "${acc.email || acc.label}"?`)) return;
    try {
      await api.deleteProviderAccount(acc.id);
      await onRefresh();
      onNotify("Cuenta madre eliminada");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleSendNewPassword = async (sub: SubscriptionView) => {
    try {
      await sendWhatsAppForSubscription(
        sub,
        "update_password",
        settings,
        paymentMethods
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Cuentas Madre (Inventario)</h1>
          <p className="text-sm text-slate-400">
            Controla cupos disponibles, bancos utilizados, costos y vencimientos de proveedor
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nueva Cuenta Madre
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por correo, banco, proveedor o servicio..."
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((acc) => {
          const pct = Math.min(
            100,
            Math.round((acc.used_slots / Math.max(1, acc.max_slots)) * 100)
          );
          const free = Math.max(0, acc.max_slots - acc.used_slots);
          return (
            <div
              key={acc.id}
              className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <ServicePill name={acc.service_name} color={acc.service_color} />
                  <ExpiryBadge days={acc.days_remaining} />
                </div>

                <div>
                  <div className="font-semibold text-slate-100 truncate" title={acc.label}>
                    {acc.label}
                  </div>
                  <div className="text-xs font-mono text-slate-400 truncate">
                    {acc.email || "Sin correo"} {acc.password ? `· ${acc.password}` : ""}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">
                  <div>
                    <span className="text-slate-500">Banco / Tarjeta:</span>
                    <div className="text-slate-200 truncate">
                      {acc.bank_used || "-"} {acc.payment_method ? `(${acc.payment_method})` : ""}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Costo / Vence:</span>
                    <div className="text-slate-200">
                      {formatUsd(acc.cost_usd)} · {acc.expires_at || "Sin fecha"}
                    </div>
                  </div>
                </div>

                {/* Slot bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-400">
                      Cupos: {acc.used_slots} / {acc.max_slots}
                    </span>
                    <span className={free > 0 ? "text-emerald-400" : "text-amber-400"}>
                      {free > 0 ? `${free} libres` : "Llena"}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        free > 0 ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setClientsModalAccount(acc)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-sky-200"
                >
                  <Users className="w-3.5 h-3.5" />
                  Clientes / Clave ({acc.used_slots})
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
                    title="Editar"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(acc)}
                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Account Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={form.id ? "Editar Cuenta Madre" : "Nueva Cuenta Madre"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Servicio *</label>
              <select
                value={form.service_id}
                onChange={(e) => {
                  const sid = Number(e.target.value);
                  const sv = services.find((s) => s.id === sid);
                  setForm({
                    ...form,
                    service_id: sid,
                    max_slots: form.id ? form.max_slots : sv?.default_slots ?? 5,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Etiqueta / Nombre</label>
              <input
                type="text"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Ej. SPOTIFY JULIO o Correo"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Correo de la Cuenta</label>
              <input
                type="text"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Contraseña</label>
              <input
                type="text"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Proveedor</label>
              <input
                type="text"
                value={form.provider_name}
                onChange={(e) => setForm({ ...form, provider_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Banco Utilizado</label>
              <input
                type="text"
                value={form.bank_used}
                onChange={(e) => setForm({ ...form, bank_used: e.target.value })}
                placeholder="Ej. KUDA NIGERIA 1"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Últimos 4 / Tarjeta</label>
              <input
                type="text"
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                placeholder="Ej. 5124"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Costo (USD)</label>
              <input
                type="number"
                step="0.01"
                value={form.cost_usd}
                onChange={(e) =>
                  setForm({ ...form, cost_usd: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Cupos Máx.</label>
              <input
                type="number"
                min={1}
                value={form.max_slots}
                onChange={(e) =>
                  setForm({ ...form, max_slots: parseInt(e.target.value, 10) || 1 })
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white"
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Linked Clients Modal */}
      <Modal
        open={Boolean(clientsModalAccount)}
        onClose={() => setClientsModalAccount(null)}
        title={`Clientes en ${clientsModalAccount?.email || clientsModalAccount?.label || ""}`}
      >
        {clientsModalAccount && (
          <div className="space-y-3">
            <p className="text-xs text-slate-400">
              Clave actual:{" "}
              <span className="font-mono text-slate-200">
                {clientsModalAccount.password || "(sin clave)"}
              </span>
              . Usa el botón de WhatsApp para avisar a cada cliente si cambiaste la contraseña.
            </p>
            {linkedSubs.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">
                No hay clientes asignados a esta cuenta todavía.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
                {linkedSubs.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-slate-950/50"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-100">
                        {sub.customer_name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {sub.profile_slot ? `Perfil ${sub.profile_slot} · ` : ""}
                        {sub.customer_phone || "Sin teléfono"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSendNewPassword(sub)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/30 text-xs font-medium"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Enviar Clave
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
