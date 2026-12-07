export interface Service {
  id: number;
  name: string;
  color: string;
  service_type: "shared" | "individual" | string;
  default_slots: number;
  default_price_usd: number;
  active: boolean;
}

export interface ServiceInput {
  id: number | null;
  name: string;
  color: string;
  service_type: string;
  default_slots: number;
  default_price_usd: number;
  active: boolean;
}

export interface ProviderAccount {
  id: number;
  service_id: number;
  service_name: string;
  service_color: string;
  label: string;
  email: string;
  password: string;
  provider_name: string;
  bank_used: string;
  payment_method: string;
  cost_usd: number;
  expires_at: string;
  days_remaining: number | null;
  max_slots: number;
  used_slots: number;
  notes: string;
  status: string;
}

export interface ProviderAccountInput {
  id: number | null;
  service_id: number;
  label: string;
  email: string;
  password: string;
  provider_name: string;
  bank_used: string;
  payment_method: string;
  cost_usd: number;
  expires_at: string;
  max_slots: number;
  notes: string;
  status: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  notes: string;
  created_at: string;
}

export interface CustomerInput {
  id: number | null;
  name: string;
  phone: string;
  notes: string;
}

export interface SubscriptionView {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  service_id: number;
  service_name: string;
  service_color: string;
  provider_account_id: number | null;
  provider_label: string;
  account_email: string;
  account_password: string;
  profile_slot: string;
  pin: string;
  extra_credentials: string;
  price_usd: number;
  expires_at: string;
  days_remaining: number | null;
  status: string;
  notes: string;
}

export interface SubscriptionInput {
  id: number | null;
  customer_id: number | null;
  new_customer_name: string | null;
  new_customer_phone: string | null;
  service_id: number;
  provider_account_id: number | null;
  profile_slot: string;
  pin: string;
  extra_credentials: string;
  price_usd: number;
  expires_at: string;
  status: string;
  notes: string;
  record_income: boolean | null;
}

export interface RenewInput {
  subscription_id: number;
  new_expires_at: string;
  amount_usd: number;
  payment_method: string;
  record_income: boolean;
}

export interface Transaction {
  id: number;
  tx_type: "income" | "expense" | string;
  subscription_id: number | null;
  provider_account_id: number | null;
  service_name: string;
  description: string;
  amount_usd: number;
  rate_bs: number;
  amount_bs: number;
  payment_method: string;
  tx_date: string;
  created_at: string;
}

export interface TransactionInput {
  tx_type: "income" | "expense";
  subscription_id: number | null;
  provider_account_id: number | null;
  service_name: string;
  description: string;
  amount_usd: number;
  payment_method: string;
  tx_date: string;
}

export interface RechargeItem {
  id: number;
  category: string;
  name: string;
  price_usd: number;
  active: boolean;
}

export interface RechargeItemInput {
  id: number | null;
  category: string;
  name: string;
  price_usd: number;
  active: boolean;
}

export interface SettingItem {
  key: string;
  value: string;
}

export type SettingsMap = Record<string, string>;

export interface PaymentMethod {
  id: number;
  name: string;
  slug: string;
  details: string;
  active: boolean;
}

export interface PaymentMethodInput {
  id: number | null;
  name: string;
  slug: string | null;
  details: string;
  active: boolean;
}

export interface DashboardSummary {
  due_today: number;
  due_soon: number;
  expired: number;
  active: number;
  total_accounts: number;
  accounts_expiring_soon: number;
  month_income_usd: number;
  month_expense_usd: number;
  month_profit_usd: number;
  projected_mrr_usd: number;
  rate_bs: number;
  urgent_subscriptions: SubscriptionView[];
  urgent_accounts: ProviderAccount[];
}

export interface ServiceFinanceRow {
  service_name: string;
  income_usd: number;
  expense_usd: number;
  profit_usd: number;
  active_subs: number;
}

export interface FinanceSummary {
  total_income_usd: number;
  total_expense_usd: number;
  net_profit_usd: number;
  rate_bs: number;
  by_service: ServiceFinanceRow[];
}

export interface ImportedProviderAccount {
  service_name: string;
  label: string;
  email: string;
  password: string;
  provider_name: string;
  bank_used: string;
  payment_method: string;
  cost_usd: number;
  expires_at: string;
  max_slots: number;
}

export interface ImportedSubscription {
  service_name: string;
  customer_name: string;
  customer_phone: string;
  account_email: string;
  account_password: string;
  profile_slot: string;
  pin: string;
  extra_credentials: string;
  price_usd: number;
  expires_at: string;
}

export interface ImportedRecharge {
  category: string;
  name: string;
  price_usd: number;
}

export interface ExcelImportPayload {
  rate_bs: number | null;
  accounts: ImportedProviderAccount[];
  subscriptions: ImportedSubscription[];
  recharges: ImportedRecharge[];
}

export interface ExcelImportResult {
  services_created: number;
  accounts_imported: number;
  customers_created: number;
  subscriptions_imported: number;
  recharges_imported: number;
}
