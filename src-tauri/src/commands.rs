use crate::db::{days_until, get_rate_bs, init_schema_and_seed, today_iso, AppState};
use crate::models::*;
use rusqlite::{params, Connection};
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::State;

fn fetch_subscriptions_internal(conn: &Connection) -> Result<Vec<SubscriptionView>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT
                sub.id,
                sub.customer_id,
                c.name,
                c.phone,
                sub.service_id,
                sv.name,
                sv.color,
                sub.provider_account_id,
                COALESCE(pa.label, ''),
                COALESCE(pa.email, ''),
                COALESCE(pa.password, ''),
                sub.profile_slot,
                sub.pin,
                sub.extra_credentials,
                sub.price_usd,
                sub.expires_at,
                sub.status,
                sub.notes
             FROM subscriptions sub
             JOIN customers c ON c.id = sub.customer_id
             JOIN services sv ON sv.id = sub.service_id
             LEFT JOIN provider_accounts pa ON pa.id = sub.provider_account_id
             ORDER BY
               CASE WHEN TRIM(sub.expires_at) = '' THEN 1 ELSE 0 END,
               sub.expires_at ASC,
               sub.id DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let expires_at: String = row.get(15)?;
            Ok(SubscriptionView {
                id: row.get(0)?,
                customer_id: row.get(1)?,
                customer_name: row.get(2)?,
                customer_phone: row.get(3)?,
                service_id: row.get(4)?,
                service_name: row.get(5)?,
                service_color: row.get(6)?,
                provider_account_id: row.get(7)?,
                provider_label: row.get(8)?,
                account_email: row.get(9)?,
                account_password: row.get(10)?,
                profile_slot: row.get(11)?,
                pin: row.get(12)?,
                extra_credentials: row.get(13)?,
                price_usd: row.get(14)?,
                days_remaining: days_until(&expires_at),
                expires_at,
                status: row.get(16)?,
                notes: row.get(17)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

fn fetch_provider_accounts_internal(conn: &Connection) -> Result<Vec<ProviderAccount>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT
                pa.id,
                pa.service_id,
                sv.name,
                sv.color,
                pa.label,
                pa.email,
                pa.password,
                pa.provider_name,
                pa.bank_used,
                pa.payment_method,
                pa.cost_usd,
                pa.expires_at,
                pa.max_slots,
                (SELECT COUNT(*) FROM subscriptions s WHERE s.provider_account_id = pa.id AND s.status = 'active'),
                pa.notes,
                pa.status
             FROM provider_accounts pa
             JOIN services sv ON sv.id = pa.service_id
             ORDER BY
                CASE WHEN TRIM(pa.expires_at) = '' THEN 1 ELSE 0 END,
                pa.expires_at ASC,
                pa.id DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let expires_at: String = row.get(11)?;
            Ok(ProviderAccount {
                id: row.get(0)?,
                service_id: row.get(1)?,
                service_name: row.get(2)?,
                service_color: row.get(3)?,
                label: row.get(4)?,
                email: row.get(5)?,
                password: row.get(6)?,
                provider_name: row.get(7)?,
                bank_used: row.get(8)?,
                payment_method: row.get(9)?,
                cost_usd: row.get(10)?,
                days_remaining: days_until(&expires_at),
                expires_at,
                max_slots: row.get(12)?,
                used_slots: row.get(13)?,
                notes: row.get(14)?,
                status: row.get(15)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn get_dashboard_summary(state: State<AppState>) -> Result<DashboardSummary, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let subs = fetch_subscriptions_internal(&conn)?;
    let accounts = fetch_provider_accounts_internal(&conn)?;
    let rate_bs = get_rate_bs(&conn);

    let mut due_today = 0;
    let mut due_soon = 0;
    let mut expired = 0;
    let mut active = 0;
    let mut projected_mrr_usd = 0.0;
    let mut urgent_subs = Vec::new();

    for s in subs {
        if s.status == "active" {
            active += 1;
            projected_mrr_usd += s.price_usd;
            if let Some(days) = s.days_remaining {
                if days < 0 {
                    expired += 1;
                    urgent_subs.push(s);
                } else if days == 0 {
                    due_today += 1;
                    urgent_subs.push(s);
                } else if days <= 3 {
                    due_soon += 1;
                    urgent_subs.push(s);
                }
            }
        }
    }

    let mut accounts_expiring_soon = 0;
    let mut urgent_accounts = Vec::new();
    let total_accounts = accounts.len() as i64;
    for a in accounts {
        if a.status == "active" {
            if let Some(days) = a.days_remaining {
                if days <= 5 {
                    accounts_expiring_soon += 1;
                    urgent_accounts.push(a);
                }
            }
        }
    }

    let month_prefix = &today_iso()[..7];
    let (month_income_usd, month_expense_usd): (f64, f64) = conn
        .query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN tx_type = 'income' THEN amount_usd ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN tx_type = 'expense' THEN amount_usd ELSE 0 END), 0)
             FROM transactions
             WHERE substr(tx_date, 1, 7) = ?1",
            params![month_prefix],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    Ok(DashboardSummary {
        due_today,
        due_soon,
        expired,
        active,
        total_accounts,
        accounts_expiring_soon,
        month_income_usd,
        month_expense_usd,
        month_profit_usd: month_income_usd - month_expense_usd,
        projected_mrr_usd,
        rate_bs,
        urgent_subscriptions: urgent_subs,
        urgent_accounts,
    })
}

#[tauri::command]
pub fn list_services(state: State<AppState>) -> Result<Vec<Service>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, color, service_type, default_slots, default_price_usd, active FROM services ORDER BY name ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Service {
                id: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                service_type: r.get(3)?,
                default_slots: r.get(4)?,
                default_price_usd: r.get(5)?,
                active: r.get::<_, i64>(6)? != 0,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_service(state: State<AppState>, input: ServiceInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let name = input.name.trim().to_uppercase();
    if name.is_empty() {
        return Err("El nombre del servicio es obligatorio".to_string());
    }
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE services SET name=?1, color=?2, service_type=?3, default_slots=?4, default_price_usd=?5, active=?6 WHERE id=?7",
            params![name, input.color, input.service_type, input.default_slots, input.default_price_usd, if input.active { 1 } else { 0 }, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO services (name, color, service_type, default_slots, default_price_usd, active) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![name, input.color, input.service_type, input.default_slots, input.default_price_usd, if input.active { 1 } else { 0 }],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}

#[tauri::command]
pub fn delete_service(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM services WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_customers(state: State<AppState>) -> Result<Vec<Customer>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, phone, notes, created_at FROM customers ORDER BY name ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Customer {
                id: r.get(0)?,
                name: r.get(1)?,
                phone: r.get(2)?,
                notes: r.get(3)?,
                created_at: r.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_customer(state: State<AppState>, input: CustomerInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    if input.name.trim().is_empty() {
        return Err("El nombre del cliente es obligatorio".to_string());
    }
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE customers SET name=?1, phone=?2, notes=?3 WHERE id=?4",
            params![input.name.trim(), input.phone.trim(), input.notes.trim(), id],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO customers (name, phone, notes) VALUES (?1, ?2, ?3)",
            params![input.name.trim(), input.phone.trim(), input.notes.trim()],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}

#[tauri::command]
pub fn delete_customer(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM customers WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_provider_accounts(state: State<AppState>) -> Result<Vec<ProviderAccount>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    fetch_provider_accounts_internal(&conn)
}

#[tauri::command]
pub fn save_provider_account(state: State<AppState>, input: ProviderAccountInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    if input.label.trim().is_empty() && input.email.trim().is_empty() {
        return Err("Ingresa un nombre o correo para la cuenta".to_string());
    }
    let label = if input.label.trim().is_empty() {
        input.email.trim().to_string()
    } else {
        input.label.trim().to_string()
    };

    if let Some(id) = input.id {
        conn.execute(
            "UPDATE provider_accounts
             SET service_id=?1, label=?2, email=?3, password=?4, provider_name=?5, bank_used=?6, payment_method=?7, cost_usd=?8, expires_at=?9, max_slots=?10, notes=?11, status=?12
             WHERE id=?13",
            params![
                input.service_id,
                label,
                input.email.trim(),
                input.password.trim(),
                input.provider_name.trim(),
                input.bank_used.trim(),
                input.payment_method.trim(),
                input.cost_usd,
                input.expires_at.trim(),
                input.max_slots,
                input.notes.trim(),
                input.status,
                id
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO provider_accounts (service_id, label, email, password, provider_name, bank_used, payment_method, cost_usd, expires_at, max_slots, notes, status)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                input.service_id,
                label,
                input.email.trim(),
                input.password.trim(),
                input.provider_name.trim(),
                input.bank_used.trim(),
                input.payment_method.trim(),
                input.cost_usd,
                input.expires_at.trim(),
                input.max_slots,
                input.notes.trim(),
                input.status
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}

#[tauri::command]
pub fn delete_provider_account(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM provider_accounts WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_subscriptions(state: State<AppState>) -> Result<Vec<SubscriptionView>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    fetch_subscriptions_internal(&conn)
}

#[tauri::command]
pub fn save_subscription(state: State<AppState>, input: SubscriptionInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;

    let customer_id = if let Some(cid) = input.customer_id {
        cid
    } else {
        let name = input
            .new_customer_name
            .as_deref()
            .unwrap_or("")
            .trim()
            .to_string();
        if name.is_empty() {
            return Err("Selecciona un cliente o escribe un nombre nuevo".to_string());
        }
        let phone = input
            .new_customer_phone
            .as_deref()
            .unwrap_or("")
            .trim()
            .to_string();
        conn.execute(
            "INSERT INTO customers (name, phone, notes) VALUES (?1, ?2, '')",
            params![name, phone],
        )
        .map_err(|e| e.to_string())?;
        conn.last_insert_rowid()
    };

    let sub_id = if let Some(id) = input.id {
        conn.execute(
            "UPDATE subscriptions
             SET customer_id=?1, service_id=?2, provider_account_id=?3, profile_slot=?4, pin=?5, extra_credentials=?6, price_usd=?7, expires_at=?8, status=?9, notes=?10
             WHERE id=?11",
            params![
                customer_id,
                input.service_id,
                input.provider_account_id,
                input.profile_slot.trim(),
                input.pin.trim(),
                input.extra_credentials.trim(),
                input.price_usd,
                input.expires_at.trim(),
                input.status,
                input.notes.trim(),
                id
            ],
        )
        .map_err(|e| e.to_string())?;
        id
    } else {
        conn.execute(
            "INSERT INTO subscriptions (customer_id, service_id, provider_account_id, profile_slot, pin, extra_credentials, price_usd, expires_at, status, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                customer_id,
                input.service_id,
                input.provider_account_id,
                input.profile_slot.trim(),
                input.pin.trim(),
                input.extra_credentials.trim(),
                input.price_usd,
                input.expires_at.trim(),
                input.status,
                input.notes.trim()
            ],
        )
        .map_err(|e| e.to_string())?;
        let new_id = conn.last_insert_rowid();

        if input.record_income.unwrap_or(false) && input.price_usd > 0.0 {
            let service_name: String = conn
                .query_row(
                    "SELECT name FROM services WHERE id = ?1",
                    params![input.service_id],
                    |r| r.get(0),
                )
                .unwrap_or_default();
            let customer_name: String = conn
                .query_row(
                    "SELECT name FROM customers WHERE id = ?1",
                    params![customer_id],
                    |r| r.get(0),
                )
                .unwrap_or_default();
            let rate_bs = get_rate_bs(&conn);
            conn.execute(
                "INSERT INTO transactions (tx_type, subscription_id, service_name, description, amount_usd, rate_bs, amount_bs, payment_method, tx_date)
                 VALUES ('income', ?1, ?2, ?3, ?4, ?5, ?6, '', ?7)",
                params![
                    new_id,
                    service_name,
                    format!("Nueva suscripción: {customer_name}"),
                    input.price_usd,
                    rate_bs,
                    input.price_usd * rate_bs,
                    today_iso()
                ],
            )
            .map_err(|e| e.to_string())?;
        }

        new_id
    };

    Ok(sub_id)
}

#[tauri::command]
pub fn renew_subscription(state: State<AppState>, input: RenewInput) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE subscriptions SET expires_at = ?1, status = 'active' WHERE id = ?2",
        params![input.new_expires_at.trim(), input.subscription_id],
    )
    .map_err(|e| e.to_string())?;

    if input.record_income && input.amount_usd > 0.0 {
        let (service_name, customer_name): (String, String) = conn
            .query_row(
                "SELECT sv.name, c.name
                 FROM subscriptions sub
                 JOIN services sv ON sv.id = sub.service_id
                 JOIN customers c ON c.id = sub.customer_id
                 WHERE sub.id = ?1",
                params![input.subscription_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(|e| e.to_string())?;
        let rate_bs = get_rate_bs(&conn);
        conn.execute(
            "INSERT INTO transactions (tx_type, subscription_id, service_name, description, amount_usd, rate_bs, amount_bs, payment_method, tx_date)
             VALUES ('income', ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                input.subscription_id,
                service_name,
                format!("Renovación: {customer_name} (hasta {})", input.new_expires_at.trim()),
                input.amount_usd,
                rate_bs,
                input.amount_usd * rate_bs,
                input.payment_method.trim(),
                today_iso()
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
pub fn delete_subscription(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM subscriptions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_recharge_items(state: State<AppState>) -> Result<Vec<RechargeItem>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, category, name, price_usd, active FROM recharge_items ORDER BY category ASC, price_usd ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(RechargeItem {
                id: r.get(0)?,
                category: r.get(1)?,
                name: r.get(2)?,
                price_usd: r.get(3)?,
                active: r.get::<_, i64>(4)? != 0,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_recharge_item(state: State<AppState>, input: RechargeItemInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    if input.category.trim().is_empty() || input.name.trim().is_empty() {
        return Err("Categoría y nombre son obligatorios".to_string());
    }
    if let Some(id) = input.id {
        conn.execute(
            "UPDATE recharge_items SET category=?1, name=?2, price_usd=?3, active=?4 WHERE id=?5",
            params![input.category.trim(), input.name.trim(), input.price_usd, if input.active { 1 } else { 0 }, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO recharge_items (category, name, price_usd, active) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(category, name) DO UPDATE SET price_usd=excluded.price_usd, active=excluded.active",
            params![input.category.trim(), input.name.trim(), input.price_usd, if input.active { 1 } else { 0 }],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}

#[tauri::command]
pub fn delete_recharge_item(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM recharge_items WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn slugify_payment_name(raw: &str) -> String {
    let lower = raw
        .trim()
        .to_lowercase()
        .replace('á', "a")
        .replace('é', "e")
        .replace('í', "i")
        .replace('ó', "o")
        .replace('ú', "u")
        .replace('ñ', "n");
    let mut slug = String::new();
    let mut prev_underscore = false;
    for ch in lower.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch);
            prev_underscore = false;
        } else if !prev_underscore && !slug.is_empty() {
            slug.push('_');
            prev_underscore = true;
        }
    }
    let trimmed = slug.trim_end_matches('_').to_string();
    if trimmed.is_empty() {
        "metodo_pago".to_string()
    } else {
        trimmed
    }
}

#[tauri::command]
pub fn list_payment_methods(state: State<AppState>) -> Result<Vec<PaymentMethod>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, slug, details, active FROM payment_methods ORDER BY id ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(PaymentMethod {
                id: r.get(0)?,
                name: r.get(1)?,
                slug: r.get(2)?,
                details: r.get(3)?,
                active: r.get::<_, i64>(4)? != 0,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_payment_method(state: State<AppState>, input: PaymentMethodInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err("El nombre del método de pago es obligatorio".to_string());
    }
    let slug_raw = input
        .slug
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&name);
    let slug = slugify_payment_name(slug_raw);
    let active_int = if input.active { 1 } else { 0 };

    if let Some(id) = input.id {
        conn.execute(
            "UPDATE payment_methods SET name=?1, slug=?2, details=?3, active=?4 WHERE id=?5",
            params![name, slug, input.details.trim(), active_int, id],
        )
        .map_err(|e| e.to_string())?;
        Ok(id)
    } else {
        conn.execute(
            "INSERT INTO payment_methods (name, slug, details, active) VALUES (?1, ?2, ?3, ?4)",
            params![name, slug, input.details.trim(), active_int],
        )
        .map_err(|e| e.to_string())?;
        Ok(conn.last_insert_rowid())
    }
}

#[tauri::command]
pub fn delete_payment_method(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM payment_methods WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_transactions(state: State<AppState>) -> Result<Vec<Transaction>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, tx_type, subscription_id, provider_account_id, service_name, description, amount_usd, rate_bs, amount_bs, payment_method, tx_date, created_at
             FROM transactions ORDER BY tx_date DESC, id DESC LIMIT 500",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Transaction {
                id: r.get(0)?,
                tx_type: r.get(1)?,
                subscription_id: r.get(2)?,
                provider_account_id: r.get(3)?,
                service_name: r.get(4)?,
                description: r.get(5)?,
                amount_usd: r.get(6)?,
                rate_bs: r.get(7)?,
                amount_bs: r.get(8)?,
                payment_method: r.get(9)?,
                tx_date: r.get(10)?,
                created_at: r.get(11)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_transaction(state: State<AppState>, input: TransactionInput) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let rate_bs = get_rate_bs(&conn);
    let tx_date = if input.tx_date.trim().is_empty() {
        today_iso()
    } else {
        input.tx_date.trim().to_string()
    };
    conn.execute(
        "INSERT INTO transactions (tx_type, subscription_id, provider_account_id, service_name, description, amount_usd, rate_bs, amount_bs, payment_method, tx_date)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            input.tx_type,
            input.subscription_id,
            input.provider_account_id,
            input.service_name.trim(),
            input.description.trim(),
            input.amount_usd,
            rate_bs,
            input.amount_usd * rate_bs,
            input.payment_method.trim(),
            tx_date
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(conn.last_insert_rowid())
}

#[tauri::command]
pub fn delete_transaction(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM transactions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_finance_summary(state: State<AppState>) -> Result<FinanceSummary, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let rate_bs = get_rate_bs(&conn);

    let (total_income_usd, total_expense_usd): (f64, f64) = conn
        .query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN tx_type = 'income' THEN amount_usd ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN tx_type = 'expense' THEN amount_usd ELSE 0 END), 0)
             FROM transactions",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT
                sv.name,
                COALESCE((SELECT SUM(s.price_usd) FROM subscriptions s WHERE s.service_id = sv.id AND s.status = 'active'), 0) AS est_income,
                COALESCE((SELECT SUM(pa.cost_usd) FROM provider_accounts pa WHERE pa.service_id = sv.id AND pa.status = 'active'), 0) AS est_expense,
                (SELECT COUNT(*) FROM subscriptions s WHERE s.service_id = sv.id AND s.status = 'active') AS active_subs
             FROM services sv
             ORDER BY est_income DESC, sv.name ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            let inc: f64 = r.get(1)?;
            let exp: f64 = r.get(2)?;
            Ok(ServiceFinanceRow {
                service_name: r.get(0)?,
                income_usd: inc,
                expense_usd: exp,
                profit_usd: inc - exp,
                active_subs: r.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let by_service: Vec<ServiceFinanceRow> = rows
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?
        .into_iter()
        .filter(|row| row.active_subs > 0 || row.income_usd > 0.0 || row.expense_usd > 0.0)
        .collect();

    Ok(FinanceSummary {
        total_income_usd,
        total_expense_usd,
        net_profit_usd: total_income_usd - total_expense_usd,
        rate_bs,
        by_service,
    })
}

#[tauri::command]
pub fn get_settings(state: State<AppState>) -> Result<Vec<SettingItem>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT key, value FROM settings ORDER BY key ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(SettingItem {
                key: r.get(0)?,
                value: r.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_settings(state: State<AppState>, items: Vec<SettingItem>) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    for item in items {
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![item.key, item.value],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn get_db_path(state: State<AppState>) -> Result<String, String> {
    Ok(state.db_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn export_db_backup(state: State<AppState>, dest_path: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
        .map_err(|e| format!("Error preparando respaldo: {e}"))?;
    std::fs::copy(&state.db_path, PathBuf::from(&dest_path))
        .map_err(|e| format!("Error copiando archivo de respaldo: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn import_db_backup(state: State<AppState>, src_path: String) -> Result<(), String> {
    let src = PathBuf::from(&src_path);
    if !src.exists() {
        return Err("El archivo seleccionado no existe".to_string());
    }
    // Validate that the selected file is a readable SQLite database
    {
        let test_conn = Connection::open(&src).map_err(|e| format!("Archivo SQLite inválido: {e}"))?;
        let _: i64 = test_conn
            .query_row("SELECT COUNT(*) FROM sqlite_master", [], |r| r.get(0))
            .map_err(|e| format!("El archivo no es una base de datos válida: {e}"))?;
    }

    let mut conn_guard = state.db.lock().map_err(|e| e.to_string())?;
    conn_guard
        .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
        .ok();
    // Replace active connection temporarily with an in-memory one so Windows unlocks the file
    let dummy = Connection::open_in_memory().map_err(|e| e.to_string())?;
    let old_conn = std::mem::replace(&mut *conn_guard, dummy);
    drop(old_conn);

    for suffix in ["-wal", "-shm"] {
        let sidecar = PathBuf::from(format!("{}{}", state.db_path.display(), suffix));
        if sidecar.exists() {
            let _ = std::fs::remove_file(sidecar);
        }
    }

    std::fs::copy(&src, &state.db_path).map_err(|e| format!("Error restaurando respaldo: {e}"))?;
    let reopened = Connection::open(&state.db_path).map_err(|e| format!("Error reabriendo DB: {e}"))?;
    init_schema_and_seed(&reopened)?;
    *conn_guard = reopened;
    Ok(())
}

fn ensure_service(conn: &Connection, raw_name: &str, cache: &mut HashMap<String, i64>) -> Result<(i64, bool), String> {
    let name = raw_name.trim().to_uppercase();
    let canonical = if name.is_empty() { "OTROS".to_string() } else { name };
    if let Some(&id) = cache.get(&canonical) {
        return Ok((id, false));
    }
    if let Ok(id) = conn.query_row(
        "SELECT id FROM services WHERE UPPER(name) = ?1",
        params![canonical],
        |r| r.get::<_, i64>(0),
    ) {
        cache.insert(canonical, id);
        return Ok((id, false));
    }
    conn.execute(
        "INSERT INTO services (name, color, service_type, default_slots, default_price_usd) VALUES (?1, '#6366F1', 'shared', 5, 3.0)",
        params![canonical],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    cache.insert(canonical, id);
    Ok((id, true))
}

#[tauri::command]
pub fn import_excel_data(state: State<AppState>, payload: ExcelImportPayload) -> Result<ExcelImportResult, String> {
    let mut conn = state.db.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let mut services_created = 0;
    let mut accounts_imported = 0;
    let mut customers_created = 0;
    let mut subscriptions_imported = 0;
    let mut recharges_imported = 0;

    if let Some(rate) = payload.rate_bs {
        if rate > 0.0 {
            tx.execute(
                "INSERT INTO settings (key, value) VALUES ('tasa_bs', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![rate.to_string()],
            )
            .map_err(|e| e.to_string())?;
        }
    }

    let mut service_cache: HashMap<String, i64> = HashMap::new();
    let mut account_cache: HashMap<String, i64> = HashMap::new();

    for acc in payload.accounts {
        let (service_id, created) = ensure_service(&tx, &acc.service_name, &mut service_cache)?;
        if created {
            services_created += 1;
        }
        let key = format!("{}|{}", service_id, acc.email.trim().to_lowercase());
        if !acc.email.trim().is_empty() && account_cache.contains_key(&key) {
            continue;
        }
        let existing_id: Option<i64> = if !acc.email.trim().is_empty() {
            tx.query_row(
                "SELECT id FROM provider_accounts WHERE service_id = ?1 AND LOWER(email) = LOWER(?2) LIMIT 1",
                params![service_id, acc.email.trim()],
                |r| r.get(0),
            )
            .ok()
        } else {
            None
        };

        let acc_id = if let Some(eid) = existing_id {
            eid
        } else {
            let label = if acc.label.trim().is_empty() {
                acc.email.trim().to_string()
            } else {
                acc.label.trim().to_string()
            };
            tx.execute(
                "INSERT INTO provider_accounts (service_id, label, email, password, provider_name, bank_used, payment_method, cost_usd, expires_at, max_slots, notes, status)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, '', 'active')",
                params![
                    service_id,
                    label,
                    acc.email.trim(),
                    acc.password.trim(),
                    acc.provider_name.trim(),
                    acc.bank_used.trim(),
                    acc.payment_method.trim(),
                    acc.cost_usd,
                    acc.expires_at.trim(),
                    acc.max_slots.max(1)
                ],
            )
            .map_err(|e| e.to_string())?;
            accounts_imported += 1;
            tx.last_insert_rowid()
        };
        if !acc.email.trim().is_empty() {
            account_cache.insert(key, acc_id);
        }
    }

    for sub in payload.subscriptions {
        if sub.customer_name.trim().is_empty() {
            continue;
        }
        let (service_id, created) = ensure_service(&tx, &sub.service_name, &mut service_cache)?;
        if created {
            services_created += 1;
        }

        let customer_id: i64 = match tx.query_row(
            "SELECT id FROM customers WHERE LOWER(name) = LOWER(?1) AND phone = ?2 LIMIT 1",
            params![sub.customer_name.trim(), sub.customer_phone.trim()],
            |r| r.get(0),
        ) {
            Ok(cid) => cid,
            Err(_) => {
                tx.execute(
                    "INSERT INTO customers (name, phone, notes) VALUES (?1, ?2, '')",
                    params![sub.customer_name.trim(), sub.customer_phone.trim()],
                )
                .map_err(|e| e.to_string())?;
                customers_created += 1;
                tx.last_insert_rowid()
            }
        };

        let mut provider_account_id: Option<i64> = None;
        if !sub.account_email.trim().is_empty() {
            let key = format!("{}|{}", service_id, sub.account_email.trim().to_lowercase());
            if let Some(&aid) = account_cache.get(&key) {
                provider_account_id = Some(aid);
            } else if let Ok(aid) = tx.query_row(
                "SELECT id FROM provider_accounts WHERE service_id = ?1 AND LOWER(email) = LOWER(?2) LIMIT 1",
                params![service_id, sub.account_email.trim()],
                |r| r.get::<_, i64>(0),
            ) {
                account_cache.insert(key, aid);
                provider_account_id = Some(aid);
            } else {
                tx.execute(
                    "INSERT INTO provider_accounts (service_id, label, email, password, provider_name, bank_used, payment_method, cost_usd, expires_at, max_slots, notes, status)
                     VALUES (?1, ?2, ?3, ?4, '', '', '', 0, '', 5, 'Importado del Excel', 'active')",
                    params![service_id, sub.account_email.trim(), sub.account_email.trim(), sub.account_password.trim()],
                )
                .map_err(|e| e.to_string())?;
                let aid = tx.last_insert_rowid();
                accounts_imported += 1;
                account_cache.insert(key, aid);
                provider_account_id = Some(aid);
            }
        }

        tx.execute(
            "INSERT INTO subscriptions (customer_id, service_id, provider_account_id, profile_slot, pin, extra_credentials, price_usd, expires_at, status, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'active', '')",
            params![
                customer_id,
                service_id,
                provider_account_id,
                sub.profile_slot.trim(),
                sub.pin.trim(),
                sub.extra_credentials.trim(),
                sub.price_usd,
                sub.expires_at.trim()
            ],
        )
        .map_err(|e| e.to_string())?;
        subscriptions_imported += 1;
    }

    for rec in payload.recharges {
        if rec.category.trim().is_empty() || rec.name.trim().is_empty() {
            continue;
        }
        tx.execute(
            "INSERT INTO recharge_items (category, name, price_usd, active) VALUES (?1, ?2, ?3, 1)
             ON CONFLICT(category, name) DO UPDATE SET price_usd = excluded.price_usd",
            params![rec.category.trim(), rec.name.trim(), rec.price_usd],
        )
        .map_err(|e| e.to_string())?;
        recharges_imported += 1;
    }

    tx.commit().map_err(|e| e.to_string())?;

    Ok(ExcelImportResult {
        services_created,
        accounts_imported,
        customers_created,
        subscriptions_imported,
        recharges_imported,
    })
}
