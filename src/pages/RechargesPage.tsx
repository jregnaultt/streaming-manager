import { Copy, Gamepad2, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Modal } from "../components/Modal";
import { api } from "../lib/api";
import { formatBs, formatUsd } from "../lib/format";
import type { RechargeItem, RechargeItemInput, SettingsMap } from "../types";

interface RechargesPageProps {
  items: RechargeItem[];
  settings: SettingsMap;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function RechargesPage({
  items,
  settings,
  onRefresh,
  onNotify,
}: RechargesPageProps) {
  const initialRate = parseFloat(settings.tasa_bs || "965") || 965;
  const [rateInput, setRateInput] = useState(String(initialRate));
  const [savingRate, setSavingRate] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<RechargeItemInput>({
    id: null,
    category: "Free Fire",
    name: "",
    price_usd: 1,
    active: true,
  });

  const rate = parseFloat(rateInput.replace(",", ".")) || initialRate;

  const grouped = useMemo(() => {
    const map = new Map<string, RechargeItem[]>();
    for (const item of items) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [items]);

  const handleSaveRate = async () => {
    if (!rate || rate <= 0) {
      onNotify("Ingresa una tasa válida mayor a 0", true);
      return;
    }
    setSavingRate(true);
    try {
      await api.updateSettings({ ...settings, tasa_bs: String(rate) });
      await onRefresh();
      onNotify(`Tasa actualizada a ${rate} Bs/$`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSavingRate(false);
    }
  };

  const copyCategoryForWhatsApp = async (category: string, catItems: RechargeItem[]) => {
    const lines = catItems
      .filter((i) => i.active)
      .map((i) => `• *${i.name}*: ${formatUsd(i.price_usd)} / ${formatBs(i.price_usd * rate)}`);
    const text = `*🎮 LISTA DE PRECIOS - ${category.toUpperCase()}*\n_Tasa del día: ${rate} Bs_\n\n${lines.join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Lista de ${category} copiada para WhatsApp`);
    } catch {
      onNotify("No se pudo copiar al portapapeles", true);
    }
  };

  const openCreate = (category = "Free Fire") => {
    setForm({ id: null, category, name: "", price_usd: 1, active: true });
    setEditOpen(true);
  };

  const openEdit = (item: RechargeItem) => {
    setForm({
      id: item.id,
      category: item.category,
      name: item.name,
      price_usd: item.price_usd,
      active: item.active,
    });
    setEditOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveRechargeItem(form);
      setEditOpen(false);
      await onRefresh();
      onNotify("Paquete de recarga guardado");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleDeleteItem = async (item: RechargeItem) => {
    if (!window.confirm(`¿Eliminar "${item.name}" de ${item.category}?`)) return;
    try {
      await api.deleteRechargeItem(item.id);
      await onRefresh();
      onNotify("Paquete eliminado");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Recargas y Precios en Bs</h1>
          <p className="text-sm text-slate-400">
            Cambia la tasa del día una sola vez y copia las listas listas para WhatsApp
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-2">
          <span className="text-xs text-slate-400 pl-2">Tasa del día (Bs/$):</span>
          <input
            type="number"
            step="0.01"
            value={rateInput}
            onChange={(e) => setRateInput(e.target.value)}
            className="w-28 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-semibold text-emerald-400"
          />
          <button
            type="button"
            onClick={handleSaveRate}
            disabled={savingRate}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
          >
            {savingRate ? "Guardando..." : "Guardar Tasa"}
          </button>
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo Paquete
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {grouped.map(([category, catItems]) => (
          <div
            key={category}
            className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
              <div className="flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-indigo-400" />
                <h2 className="font-semibold text-slate-100">{category}</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyCategoryForWhatsApp(category, catItems)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-medium"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => openCreate(category)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                  title="Agregar paquete"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-800/70">
              {catItems.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-800/30"
                >
                  <div className="font-medium text-sm text-slate-200">{item.name}</div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-xs text-slate-400">{formatUsd(item.price_usd)}</div>
                      <div className="text-sm font-semibold text-emerald-400">
                        {formatBs(item.price_usd * rate)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={form.id ? "Editar Paquete" : "Nuevo Paquete de Recarga"}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Juego / Categoría *</label>
            <input
              required
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="Ej. Free Fire, Roblox, Fortnite..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nombre del Paquete *</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ej. 520 DIAMANTES"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Precio (USD) *</label>
            <input
              required
              type="number"
              step="0.01"
              value={form.price_usd}
              onChange={(e) =>
                setForm({ ...form, price_usd: parseFloat(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
            />
            <p className="mt-1 text-xs text-emerald-400">
              Equivalente actual: {formatBs(form.price_usd * rate)}
            </p>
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
