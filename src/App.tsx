import {
  BarChart3,
  Download,
  Gamepad2,
  KeyRound,
  LayoutDashboard,
  Settings,
  Tv,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "./lib/api";
import {
  checkForUpdate,
  downloadAndInstallUpdate,
  type AvailableUpdate,
} from "./lib/updater";
import { AccountsPage } from "./pages/AccountsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FinancePage } from "./pages/FinancePage";
import { RechargesPage } from "./pages/RechargesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SubscriptionsPage } from "./pages/SubscriptionsPage";
import type {
  Customer,
  DashboardSummary,
  FinanceSummary,
  PaymentMethod,
  ProviderAccount,
  RechargeItem,
  Service,
  SettingsMap,
  SubscriptionView,
  Transaction,
} from "./types";

type TabKey =
  | "dashboard"
  | "subscriptions"
  | "accounts"
  | "recharges"
  | "finance"
  | "settings";

export function App() {
  const [tab, setTab] = useState<TabKey>("dashboard");
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [accounts, setAccounts] = useState<ProviderAccount[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionView[]>([]);
  const [recharges, setRecharges] = useState<RechargeItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [settings, setSettings] = useState<SettingsMap>({});
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdate | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [dash, svs, custs, accs, subs, recs, txs, fin, sets, pms] = await Promise.all([
        api.getDashboardSummary(),
        api.listServices(),
        api.listCustomers(),
        api.listProviderAccounts(),
        api.listSubscriptions(),
        api.listRechargeItems(),
        api.listTransactions(),
        api.getFinanceSummary(),
        api.getSettings(),
        api.listPaymentMethods(),
      ]);
      setDashboard(dash);
      setServices(svs);
      setCustomers(custs);
      setAccounts(accs);
      setSubscriptions(subs);
      setRecharges(recs);
      setTransactions(txs);
      setFinance(fin);
      setSettings(sets);
      setPaymentMethods(pms);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), true);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      checkForUpdate()
        .then((u) => {
          if (u) setAvailableUpdate(u);
        })
        .catch(() => {});
    }, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  const handleInstallBannerUpdate = async () => {
    if (!availableUpdate) return;
    setUpdatingApp(true);
    try {
      await downloadAndInstallUpdate(availableUpdate, setUpdateProgress);
    } catch (err) {
      notify(
        `Error al actualizar: ${err instanceof Error ? err.message : String(err)}`,
        true
      );
      setUpdatingApp(false);
    }
  };

  const handleQuickRenew = async (sub: SubscriptionView) => {
    await api.renewSubscription({
      subscription_id: sub.id,
      new_expires_at: sub.expires_at,
      amount_usd: sub.price_usd || 3,
      payment_method: "Pago Móvil",
      record_income: true,
    });
    await loadAll();
  };

  const navItems: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
    { key: "dashboard", label: "Inicio", icon: LayoutDashboard },
    { key: "subscriptions", label: "Suscripciones", icon: Users },
    { key: "accounts", label: "Cuentas Madre", icon: KeyRound },
    { key: "recharges", label: "Recargas / Bs", icon: Gamepad2 },
    { key: "finance", label: "Finanzas", icon: BarChart3 },
    { key: "settings", label: "Configuración", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-slate-800/80 bg-slate-900/60 flex flex-col justify-between p-4">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-600/20">
              <Tv className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight text-slate-100">
                Streaming Manager
              </div>
              <div className="text-[11px] text-slate-400">SQLite Local · v1.2.0</div>
            </div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? "bg-emerald-600/20 text-emerald-300 border border-emerald-500/30"
                      : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
          <div className="text-slate-400">Tasa configurada</div>
          <div className="text-base font-bold text-emerald-400">
            {settings.tasa_bs || "965"} Bs/$
          </div>
          <div className="text-[11px] text-slate-500">
            {subscriptions.length} suscripciones · {accounts.length} cuentas
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 p-6 overflow-y-auto">
        {availableUpdate && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-indigo-950/70 border border-indigo-500/40 px-4 py-3 text-sm">
            <div className="flex items-center gap-2.5 text-indigo-100">
              <Download className="w-4 h-4 text-indigo-300 shrink-0" />
              <span>
                Nueva versión disponible: <strong>v{availableUpdate.version}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstallBannerUpdate}
                disabled={updatingApp}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {updatingApp
                  ? updateProgress !== null
                    ? `Descargando ${updateProgress}%...`
                    : "Instalando..."
                  : "Actualizar ahora"}
              </button>
              {!updatingApp && (
                <button
                  type="button"
                  onClick={() => setAvailableUpdate(null)}
                  className="p-1 rounded-lg text-indigo-300 hover:bg-indigo-900/50"
                  title="Ocultar aviso"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
        {tab === "dashboard" && (
          <DashboardPage
            summary={dashboard}
            settings={settings}
            paymentMethods={paymentMethods}
            onQuickRenew={handleQuickRenew}
            onNavigate={(next) => setTab(next)}
            onNotify={notify}
          />
        )}
        {tab === "subscriptions" && (
          <SubscriptionsPage
            subscriptions={subscriptions}
            services={services}
            customers={customers}
            accounts={accounts}
            settings={settings}
            paymentMethods={paymentMethods}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
        {tab === "accounts" && (
          <AccountsPage
            accounts={accounts}
            services={services}
            subscriptions={subscriptions}
            settings={settings}
            paymentMethods={paymentMethods}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
        {tab === "recharges" && (
          <RechargesPage
            items={recharges}
            settings={settings}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
        {tab === "finance" && (
          <FinancePage
            finance={finance}
            transactions={transactions}
            services={services}
            paymentMethods={paymentMethods}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
        {tab === "settings" && (
          <SettingsPage
            settings={settings}
            paymentMethods={paymentMethods}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
      </main>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border shadow-2xl text-sm font-medium ${
            toast.isError
              ? "bg-rose-950/95 border-rose-500/40 text-rose-200"
              : "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
