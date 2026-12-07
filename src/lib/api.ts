import { invoke } from "@tauri-apps/api/core";
import type {
  Customer,
  CustomerInput,
  DashboardSummary,
  ExcelImportPayload,
  ExcelImportResult,
  FinanceSummary,
  PaymentMethod,
  PaymentMethodInput,
  ProviderAccount,
  ProviderAccountInput,
  RechargeItem,
  RechargeItemInput,
  RenewInput,
  Service,
  ServiceInput,
  SettingItem,
  SettingsMap,
  SubscriptionInput,
  SubscriptionView,
  Transaction,
  TransactionInput,
} from "../types";

export const api = {
  getDashboardSummary: () => invoke<DashboardSummary>("get_dashboard_summary"),

  listServices: () => invoke<Service[]>("list_services"),
  saveService: (input: ServiceInput) => invoke<number>("save_service", { input }),
  deleteService: (id: number) => invoke<void>("delete_service", { id }),

  listCustomers: () => invoke<Customer[]>("list_customers"),
  saveCustomer: (input: CustomerInput) => invoke<number>("save_customer", { input }),
  deleteCustomer: (id: number) => invoke<void>("delete_customer", { id }),

  listProviderAccounts: () => invoke<ProviderAccount[]>("list_provider_accounts"),
  saveProviderAccount: (input: ProviderAccountInput) =>
    invoke<number>("save_provider_account", { input }),
  deleteProviderAccount: (id: number) => invoke<void>("delete_provider_account", { id }),

  listSubscriptions: () => invoke<SubscriptionView[]>("list_subscriptions"),
  saveSubscription: (input: SubscriptionInput) => invoke<number>("save_subscription", { input }),
  renewSubscription: (input: RenewInput) => invoke<void>("renew_subscription", { input }),
  deleteSubscription: (id: number) => invoke<void>("delete_subscription", { id }),

  listRechargeItems: () => invoke<RechargeItem[]>("list_recharge_items"),
  saveRechargeItem: (input: RechargeItemInput) => invoke<number>("save_recharge_item", { input }),
  deleteRechargeItem: (id: number) => invoke<void>("delete_recharge_item", { id }),

  listPaymentMethods: () => invoke<PaymentMethod[]>("list_payment_methods"),
  savePaymentMethod: (input: PaymentMethodInput) => invoke<number>("save_payment_method", { input }),
  deletePaymentMethod: (id: number) => invoke<void>("delete_payment_method", { id }),

  listTransactions: () => invoke<Transaction[]>("list_transactions"),
  addTransaction: (input: TransactionInput) => invoke<number>("add_transaction", { input }),
  deleteTransaction: (id: number) => invoke<void>("delete_transaction", { id }),
  getFinanceSummary: () => invoke<FinanceSummary>("get_finance_summary"),

  getSettings: async (): Promise<SettingsMap> => {
    const items = await invoke<SettingItem[]>("get_settings");
    const map: SettingsMap = {};
    for (const item of items) {
      map[item.key] = item.value;
    }
    return map;
  },
  updateSettings: (map: SettingsMap) => {
    const items: SettingItem[] = Object.entries(map).map(([key, value]) => ({ key, value }));
    return invoke<void>("update_settings", { items });
  },

  getDbPath: () => invoke<string>("get_db_path"),
  exportDbBackup: (destPath: string) => invoke<void>("export_db_backup", { destPath }),
  importDbBackup: (srcPath: string) => invoke<void>("import_db_backup", { srcPath }),

  importExcelData: (payload: ExcelImportPayload) =>
    invoke<ExcelImportResult>("import_excel_data", { payload }),
};
