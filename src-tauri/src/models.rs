use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Service {
    pub id: i64,
    pub name: String,
    pub color: String,
    pub service_type: String,
    pub default_slots: i64,
    pub default_price_usd: f64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceInput {
    pub id: Option<i64>,
    pub name: String,
    pub color: String,
    pub service_type: String,
    pub default_slots: i64,
    pub default_price_usd: f64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderAccount {
    pub id: i64,
    pub service_id: i64,
    pub service_name: String,
    pub service_color: String,
    pub label: String,
    pub email: String,
    pub password: String,
    pub provider_name: String,
    pub bank_used: String,
    pub payment_method: String,
    pub cost_usd: f64,
    pub expires_at: String,
    pub days_remaining: Option<i64>,
    pub max_slots: i64,
    pub used_slots: i64,
    pub notes: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderAccountInput {
    pub id: Option<i64>,
    pub service_id: i64,
    pub label: String,
    pub email: String,
    pub password: String,
    pub provider_name: String,
    pub bank_used: String,
    pub payment_method: String,
    pub cost_usd: f64,
    pub expires_at: String,
    pub max_slots: i64,
    pub notes: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Customer {
    pub id: i64,
    pub name: String,
    pub phone: String,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomerInput {
    pub id: Option<i64>,
    pub name: String,
    pub phone: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscriptionView {
    pub id: i64,
    pub customer_id: i64,
    pub customer_name: String,
    pub customer_phone: String,
    pub service_id: i64,
    pub service_name: String,
    pub service_color: String,
    pub provider_account_id: Option<i64>,
    pub provider_label: String,
    pub account_email: String,
    pub account_password: String,
    pub profile_slot: String,
    pub pin: String,
    pub extra_credentials: String,
    pub price_usd: f64,
    pub expires_at: String,
    pub days_remaining: Option<i64>,
    pub status: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscriptionInput {
    pub id: Option<i64>,
    pub customer_id: Option<i64>,
    pub new_customer_name: Option<String>,
    pub new_customer_phone: Option<String>,
    pub service_id: i64,
    pub provider_account_id: Option<i64>,
    pub profile_slot: String,
    pub pin: String,
    pub extra_credentials: String,
    pub price_usd: f64,
    pub expires_at: String,
    pub status: String,
    pub notes: String,
    pub record_income: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenewInput {
    pub subscription_id: i64,
    pub new_expires_at: String,
    pub amount_usd: f64,
    pub payment_method: String,
    pub record_income: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Transaction {
    pub id: i64,
    pub tx_type: String,
    pub subscription_id: Option<i64>,
    pub provider_account_id: Option<i64>,
    pub service_name: String,
    pub description: String,
    pub amount_usd: f64,
    pub rate_bs: f64,
    pub amount_bs: f64,
    pub payment_method: String,
    pub tx_date: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransactionInput {
    pub tx_type: String,
    pub subscription_id: Option<i64>,
    pub provider_account_id: Option<i64>,
    pub service_name: String,
    pub description: String,
    pub amount_usd: f64,
    pub payment_method: String,
    pub tx_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RechargeItem {
    pub id: i64,
    pub category: String,
    pub name: String,
    pub price_usd: f64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RechargeItemInput {
    pub id: Option<i64>,
    pub category: String,
    pub name: String,
    pub price_usd: f64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SettingItem {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentMethod {
    pub id: i64,
    pub name: String,
    pub slug: String,
    pub details: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentMethodInput {
    pub id: Option<i64>,
    pub name: String,
    pub slug: Option<String>,
    pub details: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardSummary {
    pub due_today: i64,
    pub due_soon: i64,
    pub expired: i64,
    pub active: i64,
    pub total_accounts: i64,
    pub accounts_expiring_soon: i64,
    pub month_income_usd: f64,
    pub month_expense_usd: f64,
    pub month_profit_usd: f64,
    pub projected_mrr_usd: f64,
    pub rate_bs: f64,
    pub urgent_subscriptions: Vec<SubscriptionView>,
    pub urgent_accounts: Vec<ProviderAccount>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceFinanceRow {
    pub service_name: String,
    pub income_usd: f64,
    pub expense_usd: f64,
    pub profit_usd: f64,
    pub active_subs: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinanceSummary {
    pub total_income_usd: f64,
    pub total_expense_usd: f64,
    pub net_profit_usd: f64,
    pub rate_bs: f64,
    pub by_service: Vec<ServiceFinanceRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportedProviderAccount {
    pub service_name: String,
    pub label: String,
    pub email: String,
    pub password: String,
    pub provider_name: String,
    pub bank_used: String,
    pub payment_method: String,
    pub cost_usd: f64,
    pub expires_at: String,
    pub max_slots: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportedSubscription {
    pub service_name: String,
    pub customer_name: String,
    pub customer_phone: String,
    pub account_email: String,
    pub account_password: String,
    pub profile_slot: String,
    pub pin: String,
    pub extra_credentials: String,
    pub price_usd: f64,
    pub expires_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportedRecharge {
    pub category: String,
    pub name: String,
    pub price_usd: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcelImportPayload {
    pub rate_bs: Option<f64>,
    pub accounts: Vec<ImportedProviderAccount>,
    pub subscriptions: Vec<ImportedSubscription>,
    pub recharges: Vec<ImportedRecharge>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExcelImportResult {
    pub services_created: i64,
    pub accounts_imported: i64,
    pub customers_created: i64,
    pub subscriptions_imported: i64,
    pub recharges_imported: i64,
}
