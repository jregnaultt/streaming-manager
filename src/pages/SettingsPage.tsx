import { open, save } from "@tauri-apps/plugin-dialog";
import {
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { listExcelSheets, parseExcelWorkbook } from "../lib/excelImporter";
import {
  checkForUpdate,
  downloadAndInstallUpdate,
  type AvailableUpdate,
} from "../lib/updater";
import { formatPaymentMethodsBlock } from "../lib/whatsapp";
import type { ExcelImportPayload, PaymentMethod, SettingsMap } from "../types";

interface SettingsPageProps {
  settings: SettingsMap;
  paymentMethods: PaymentMethod[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SettingsPage({
  settings,
  paymentMethods,
  onRefresh,
  onNotify,
}: SettingsPageProps) {
  const [form, setForm] = useState<SettingsMap>(settings);
  const [methodsDraft, setMethodsDraft] = useState<PaymentMethod[]>(paymentMethods);
  const [newMethodName, setNewMethodName] = useState("");
  const [newMethodDetails, setNewMethodDetails] = useState("");
  const [savingMethods, setSavingMethods] = useState(false);

  const [dbPath, setDbPath] = useState("");
  const [saving, setSaving] = useState(false);

  const [excelBuffer, setExcelBuffer] = useState<ArrayBuffer | null>(null);
  const [availableSheets, setAvailableSheets] = useState<string[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [excelPreview, setExcelPreview] = useState<ExcelImportPayload | null>(null);
  const [excelFileName, setExcelFileName] = useState("");
  const [importing, setImporting] = useState(false);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [foundUpdate, setFoundUpdate] = useState<AvailableUpdate | null>(null);
  const [updateMsg, setUpdateMsg] = useState("");
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [installProgress, setInstallProgress] = useState<number | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setMethodsDraft(paymentMethods);
  }, [paymentMethods]);

  useEffect(() => {
    api.getDbPath().then(setDbPath).catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings(form);
      await onRefresh();
      onNotify("Configuración y plantillas guardadas");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSaving(false);
    }
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const sheets = listExcelSheets(buf);
      const spotifySheet = sheets.find((s) => s.trim().toUpperCase() === "SPOTIFY");
      const initialSelected = spotifySheet ? [spotifySheet] : sheets;
      const parsed = parseExcelWorkbook(buf, initialSelected);
      setExcelBuffer(buf);
      setAvailableSheets(sheets);
      setSelectedSheets(initialSelected);
      setExcelPreview(parsed);
      setExcelFileName(file.name);
    } catch (err) {
      onNotify(
        `Error leyendo el Excel: ${err instanceof Error ? err.message : String(err)}`,
        true
      );
    }
  };

  const updateSheetSelection = (nextSheets: string[]) => {
    setSelectedSheets(nextSheets);
    if (excelBuffer) {
      setExcelPreview(parseExcelWorkbook(excelBuffer, nextSheets));
    }
  };

  const toggleSheet = (sheetName: string) => {
    const exists = selectedSheets.includes(sheetName);
    const next = exists
      ? selectedSheets.filter((s) => s !== sheetName)
      : [...selectedSheets, sheetName];
    updateSheetSelection(next);
  };

  const confirmExcelImport = async () => {
    if (!excelPreview) return;
    setImporting(true);
    try {
      const res = await api.importExcelData(excelPreview);
      setExcelBuffer(null);
      setAvailableSheets([]);
      setSelectedSheets([]);
      setExcelPreview(null);
      setExcelFileName("");
      await onRefresh();
      onNotify(
        `Importación lista: ${res.subscriptions_imported} suscripciones, ${res.accounts_imported} cuentas madre, ${res.customers_created} clientes nuevos, ${res.recharges_imported} recargas.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setImporting(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const dest = await save({
        title: "Guardar copia de seguridad SQLite",
        defaultPath: `respaldo_streaming_${new Date().toISOString().slice(0, 10)}.db`,
        filters: [{ name: "SQLite DB", extensions: ["db"] }],
      });
      if (!dest) return;
      await api.exportDbBackup(dest);
      onNotify("Copia de seguridad guardada correctamente");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleRestoreBackup = async () => {
    try {
      const src = await open({
        title: "Seleccionar respaldo SQLite (.db)",
        multiple: false,
        filters: [{ name: "SQLite DB", extensions: ["db"] }],
      });
      if (!src || typeof src !== "string") return;
      if (
        !window.confirm(
          "¿Restaurar este respaldo? Reemplazará los datos actuales en la base de datos."
        )
      )
        return;
      await api.importDbBackup(src);
      await onRefresh();
      onNotify("Base de datos restaurada correctamente");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleSavePaymentMethods = async () => {
    setSavingMethods(true);
    try {
      for (const m of methodsDraft) {
        await api.savePaymentMethod({
          id: m.id,
          name: m.name,
          slug: m.slug,
          details: m.details,
          active: m.active,
        });
      }
      await onRefresh();
      onNotify("Métodos de pago guardados");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSavingMethods(false);
    }
  };

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMethodName.trim()) return;
    setSavingMethods(true);
    try {
      await api.savePaymentMethod({
        id: null,
        name: newMethodName.trim(),
        slug: null,
        details: newMethodDetails.trim(),
        active: true,
      });
      setNewMethodName("");
      setNewMethodDetails("");
      await onRefresh();
      onNotify("Método de pago agregado");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setSavingMethods(false);
    }
  };

  const handleDeletePaymentMethod = async (m: PaymentMethod) => {
    if (!window.confirm(`¿Eliminar el método "${m.name}"?`)) return;
    try {
      await api.deletePaymentMethod(m.id);
      await onRefresh();
      onNotify("Método de pago eliminado");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg("");
    try {
      const u = await checkForUpdate();
      setFoundUpdate(u);
      setUpdateMsg(
        u
          ? `Nueva versión v${u.version} lista para instalar.`
          : "Ya tienes la última versión instalada (v1.2.0)."
      );
    } catch (err) {
      setUpdateMsg(
        `No se pudo comprobar actualizaciones: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallFoundUpdate = async () => {
    if (!foundUpdate) return;
    setInstallingUpdate(true);
    try {
      await downloadAndInstallUpdate(foundUpdate, setInstallProgress);
    } catch (err) {
      onNotify(
        `Error instalando actualización: ${err instanceof Error ? err.message : String(err)}`,
        true
      );
      setInstallingUpdate(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">
          Configuración, Importador Excel y Respaldos
        </h1>
        <p className="text-sm text-slate-400">
          Personaliza los mensajes de WhatsApp, importa tu Excel actual o haz respaldo de la DB
        </p>
      </div>

      {/* Excel Importer */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="font-semibold text-slate-100">
              Importar desde Excel (.xlsx)
            </h2>
            <p className="text-xs text-slate-400">
              Lee automáticamente las hojas de servicios, cuentas madre, clientes y precios
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-100 cursor-pointer border border-slate-700">
          <Upload className="w-4 h-4 text-emerald-400" />
          <span>Seleccionar archivo .xlsx</span>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleExcelFile}
            className="hidden"
          />
        </label>

        {excelPreview && (
          <div className="bg-slate-950/80 border border-emerald-500/30 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium text-emerald-300">
                Vista previa de "{excelFileName}" ({selectedSheets.length} hoja{selectedSheets.length === 1 ? "" : "s"} seleccionada{selectedSheets.length === 1 ? "" : "s"}):
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const sp = availableSheets.find((s) => s.trim().toUpperCase() === "SPOTIFY");
                    updateSheetSelection(sp ? [sp] : []);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-medium"
                >
                  Solo SPOTIFY
                </button>
                <button
                  type="button"
                  onClick={() => updateSheetSelection(availableSheets)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium"
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => updateSheetSelection([])}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-xs"
                >
                  Ninguna
                </button>
              </div>
            </div>

            {availableSheets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg bg-slate-900/80 border border-slate-800">
                {availableSheets.map((sheet) => {
                  const active = selectedSheets.includes(sheet);
                  return (
                    <button
                      key={sheet}
                      type="button"
                      onClick={() => toggleSheet(sheet)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                        active
                          ? "bg-emerald-600/25 text-emerald-200 border-emerald-500/50"
                          : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200"
                      }`}
                    >
                      {active ? "✓ " : ""}
                      {sheet}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-slate-400">Suscripciones</div>
                <div className="text-lg font-bold text-slate-100">
                  {excelPreview.subscriptions.length}
                </div>
              </div>
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-slate-400">Cuentas Madre</div>
                <div className="text-lg font-bold text-slate-100">
                  {excelPreview.accounts.length}
                </div>
              </div>
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-slate-400">Paquetes Recarga</div>
                <div className="text-lg font-bold text-slate-100">
                  {excelPreview.recharges.length}
                </div>
              </div>
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-slate-400">Tasa Detectada</div>
                <div className="text-lg font-bold text-emerald-400">
                  {excelPreview.rate_bs ? `${excelPreview.rate_bs} Bs` : "Sin cambio"}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={confirmExcelImport}
                disabled={importing}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50"
              >
                {importing ? "Importando..." : "Confirmar e Importar a SQLite"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExcelBuffer(null);
                  setAvailableSheets([]);
                  setSelectedSheets([]);
                  setExcelPreview(null);
                  setExcelFileName("");
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Backups */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-indigo-400" />
          <div>
            <h2 className="font-semibold text-slate-100">Base de Datos Local (SQLite)</h2>
            <p className="text-xs text-slate-400 font-mono break-all">
              Ubicación: {dbPath || "streaming_manager.db"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            Exportar Respaldo (.db)
          </button>
          <button
            type="button"
            onClick={handleRestoreBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm border border-slate-700"
          >
            <Upload className="w-4 h-4" />
            Restaurar Respaldo (.db)
          </button>
        </div>
      </div>

      {/* Payment Methods */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-semibold text-slate-100">Métodos de Pago</h2>
              <p className="text-xs text-slate-400">
                Configura Pago Móvil, Binance Pay, Zinli, Zelle, etc. Todo lo activo con datos se incluirá en{" "}
                <code className="text-emerald-300">{"{pago}"}</code> y{" "}
                <code className="text-emerald-300">{"{metodos_pago}"}</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSavePaymentMethods}
            disabled={savingMethods}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingMethods ? "Guardando..." : "Guardar Métodos"}
          </button>
        </div>

        <div className="space-y-2.5">
          {methodsDraft.map((m, idx) => (
            <div
              key={m.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-950/60 border border-slate-800 rounded-xl p-2.5"
            >
              <label className="md:col-span-3 flex items-center gap-2 text-sm text-slate-100 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.active}
                  onChange={(e) => {
                    const next = [...methodsDraft];
                    next[idx] = { ...m, active: e.target.checked };
                    setMethodsDraft(next);
                  }}
                />
                <input
                  type="text"
                  value={m.name}
                  onChange={(e) => {
                    const next = [...methodsDraft];
                    next[idx] = { ...m, name: e.target.value };
                    setMethodsDraft(next);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100"
                />
              </label>

              <div className="md:col-span-6">
                <input
                  type="text"
                  value={m.details}
                  onChange={(e) => {
                    const next = [...methodsDraft];
                    next[idx] = { ...m, details: e.target.value };
                    setMethodsDraft(next);
                  }}
                  placeholder={`Datos de ${m.name} (ej. correo, ID, teléfono, cédula...)`}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600"
                />
              </div>

              <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
                <code className="px-2 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] text-emerald-300">
                  {`{${m.slug}}`}
                </code>
                <button
                  type="button"
                  onClick={() => handleDeletePaymentMethod(m)}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20"
                  title="Eliminar método"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddPaymentMethod}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-800"
        >
          <input
            type="text"
            value={newMethodName}
            onChange={(e) => setNewMethodName(e.target.value)}
            placeholder="Nuevo método (ej. Wally, Airtm...)"
            className="sm:col-span-4 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600"
          />
          <input
            type="text"
            value={newMethodDetails}
            onChange={(e) => setNewMethodDetails(e.target.value)}
            placeholder="Datos / correo / cuenta..."
            className="sm:col-span-6 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600"
          />
          <button
            type="submit"
            disabled={savingMethods || !newMethodName.trim()}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar
          </button>
        </form>
      </div>

      {/* WhatsApp Templates & Rate */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <h2 className="font-semibold text-slate-100">
          Tasa y Plantillas de WhatsApp
        </h2>
        <div className="text-xs text-slate-400 space-y-1.5">
          <div>
            Variables generales:{" "}
            <code className="text-emerald-300">
              {"{nombre} {servicio} {dias} {correo} {clave} {perfil} {pin} {extra} {vencimiento} {pago} {metodos_pago}"}
            </code>
          </div>
          {methodsDraft.length > 0 && (
            <div>
              Variables por método de pago:{" "}
              <code className="text-indigo-300">
                {methodsDraft.map((m) => `{${m.slug}}`).join(" ")}
              </code>
            </div>
          )}
        </div>

        <div className="max-w-xs">
          <label className="block text-xs text-slate-400 mb-1">Tasa Bs/$</label>
          <input
            type="text"
            value={form.tasa_bs ?? ""}
            onChange={(e) => setForm({ ...form, tasa_bs: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100"
          />
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
          <div className="text-slate-400 font-medium">
            Vista previa de <code className="text-emerald-300">{"{pago}"}</code> /{" "}
            <code className="text-emerald-300">{"{metodos_pago}"}</code>:
          </div>
          <pre className="whitespace-pre-wrap font-sans text-slate-200">
            {formatPaymentMethodsBlock(methodsDraft, form.payment_info ?? "") ||
              "(Sin métodos con datos todavía — llena al menos uno arriba en Métodos de Pago)"}
          </pre>
        </div>

        {(
          [
            ["tpl_reminder", "Plantilla: Recordatorio (por vencer)"],
            ["tpl_expired", "Plantilla: Servicio Vencido"],
            ["tpl_credentials", "Plantilla: Enviar Credenciales (💻)"],
            ["tpl_update_password", "Plantilla: Actualización de Contraseña (🔐)"],
          ] as const
        ).map(([key, label]) => (
          <div key={key}>
            <label className="block text-xs text-slate-400 mb-1">{label}</label>
            <textarea
              rows={3}
              value={form[key] ?? ""}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100"
            />
          </div>
        ))}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
          >
            <Save className="w-4 h-4" />
            {saving ? "Guardando..." : "Guardar Configuración"}
          </button>
        </div>
      </form>

      {/* Auto Update */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="font-semibold text-slate-100">Actualizaciones de la App</h2>
            <p className="text-xs text-slate-400">
              Versión instalada: v1.2.0 · Las actualizaciones mantienen intacta tu base de datos SQLite
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate || installingUpdate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm border border-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checkingUpdate ? "animate-spin" : ""}`} />
              {checkingUpdate ? "Buscando..." : "Buscar actualizaciones"}
            </button>
            {foundUpdate && (
              <button
                type="button"
                onClick={handleInstallFoundUpdate}
                disabled={installingUpdate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {installingUpdate
                  ? installProgress !== null
                    ? `Descargando ${installProgress}%...`
                    : "Instalando..."
                  : `Instalar v${foundUpdate.version}`}
              </button>
            )}
          </div>
        </div>
        {updateMsg && <p className="text-xs text-slate-300">{updateMsg}</p>}
      </div>
    </div>
  );
}
