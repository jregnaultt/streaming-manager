import { ArrowDownCircle, ArrowUpCircle, Plus, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { Modal } from "../components/Modal";
import { api } from "../lib/api";
import { formatBs, formatUsd, todayIso } from "../lib/format";
import type {
  FinanceSummary,
  PaymentMethod,
  Service,
  Transaction,
  TransactionInput,
} from "../types";

interface FinancePageProps {
  finance: FinanceSummary | null;
  transactions: Transaction[];
  services: Service[];
  paymentMethods: PaymentMethod[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function FinancePage({
  finance,
  transactions,
  services,
  paymentMethods,
  onRefresh,
  onNotify,
}: FinancePageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<TransactionInput>({
    tx_type: "income",
    subscription_id: null,
    provider_account_id: null,
    service_name: services[0]?.name ?? "SPOTIFY",
    description: "",
    amount_usd: 3,
    payment_method: "Pago Móvil",
    tx_date: todayIso(),
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addTransaction(form);
      setModalOpen(false);
      await onRefresh();
      onNotify("Movimiento registrado");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("¿Eliminar este movimiento?")) return;
    try {
      await api.deleteTransaction(id);
      await onRefresh();
      onNotify("Movimiento eliminado");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Finanzas y Ganancias</h1>
          <p className="text-sm text-slate-400">
            Control de ingresos, pagos a proveedores y proyección por servicio
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Registrar Movimiento
        </button>
      </div>

      {finance && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-emerald-400 text-xs font-medium uppercase">
              <span>Ingresos Registrados</span>
              <ArrowUpCircle className="w-4 h-4" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-100">
              {formatUsd(finance.total_income_usd)}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {formatBs(finance.total_income_usd * finance.rate_bs)}
            </p>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between text-rose-400 text-xs font-medium uppercase">
              <span>Egresos Registrados</span>
              <ArrowDownCircle className="w-4 h-4" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-100">
              {formatUsd(finance.total_expense_usd)}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {formatBs(finance.total_expense_usd * finance.rate_bs)}
            </p>
          </div>

          <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4">
            <div className="flex items-center justify-between text-emerald-400 text-xs font-medium uppercase">
              <span>Ganancia Neta</span>
              <Wallet className="w-4 h-4" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-400">
              {formatUsd(finance.net_profit_usd)}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {formatBs(finance.net_profit_usd * finance.rate_bs)}
            </p>
          </div>
        </div>
      )}

      {/* Breakdown by service */}
      {finance && finance.by_service.length > 0 && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">
              Rentabilidad Estimada por Servicio (Suscripciones vs Cuentas Activas)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5">Servicio</th>
                  <th className="px-4 py-2.5">Clientes Activos</th>
                  <th className="px-4 py-2.5">Ingresos Est.</th>
                  <th className="px-4 py-2.5">Egresos Cuentas</th>
                  <th className="px-4 py-2.5">Ganancia Est.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {finance.by_service.map((row) => (
                  <tr key={row.service_name} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-medium text-slate-200">
                      {row.service_name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{row.active_subs}</td>
                    <td className="px-4 py-2.5 text-emerald-400">
                      {formatUsd(row.income_usd)}
                    </td>
                    <td className="px-4 py-2.5 text-rose-400">
                      {formatUsd(row.expense_usd)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-100">
                      {formatUsd(row.profit_usd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Transactions history */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800">
          <h2 className="text-sm font-semibold text-slate-100">
            Historial de Movimientos ({transactions.length})
          </h2>
        </div>
        {transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Aún no hay movimientos registrados. Se agregan automáticamente al renovar clientes o
            puedes registrar uno manual arriba.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5">Fecha</th>
                  <th className="px-4 py-2.5">Tipo</th>
                  <th className="px-4 py-2.5">Servicio</th>
                  <th className="px-4 py-2.5">Descripción</th>
                  <th className="px-4 py-2.5">Monto USD</th>
                  <th className="px-4 py-2.5">Monto Bs</th>
                  <th className="px-4 py-2.5 text-right">Eliminar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-xs text-slate-400">{tx.tx_date}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          tx.tx_type === "income"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {tx.tx_type === "income" ? "Ingreso" : "Egreso"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-200">{tx.service_name || "-"}</td>
                    <td className="px-4 py-2.5 text-slate-300">{tx.description}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-100">
                      {formatUsd(tx.amount_usd)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400">
                      {formatBs(tx.amount_bs)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(tx.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar Movimiento Manual"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tipo</label>
              <select
                value={form.tx_type}
                onChange={(e) =>
                  setForm({ ...form, tx_type: e.target.value as "income" | "expense" })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              >
                <option value="income">Ingreso (Cobro / Venta)</option>
                <option value="expense">Egreso (Pago Proveedor / Gasto)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Servicio / Rubro</label>
              <input
                type="text"
                value={form.service_name}
                onChange={(e) => setForm({ ...form, service_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Descripción *</label>
            <input
              required
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Ej. Recarga 520 diamantes o Pago cuenta Spotify"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Monto USD *</label>
              <input
                required
                type="number"
                step="0.01"
                value={form.amount_usd}
                onChange={(e) =>
                  setForm({ ...form, amount_usd: parseFloat(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Método</label>
              <input
                type="text"
                list="finance-payment-methods"
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
              <datalist id="finance-payment-methods">
                {paymentMethods
                  .filter((m) => m.active)
                  .map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Fecha</label>
              <input
                type="date"
                value={form.tx_date}
                onChange={(e) => setForm({ ...form, tx_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-sm text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-medium text-white"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
