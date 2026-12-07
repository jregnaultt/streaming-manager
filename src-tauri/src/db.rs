use chrono::{Local, NaiveDate};
use rusqlite::{params, Connection};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub db_path: PathBuf,
}

pub fn days_until(expires_at: &str) -> Option<i64> {
    let trimmed = expires_at.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsed = NaiveDate::parse_from_str(trimmed, "%Y-%m-%d").ok()?;
    let today = Local::now().date_naive();
    Some((parsed - today).num_days())
}

pub fn today_iso() -> String {
    Local::now().date_naive().format("%Y-%m-%d").to_string()
}

pub fn open_and_init(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Error creando carpeta DB: {e}"))?;
    }
    let conn = Connection::open(db_path).map_err(|e| format!("Error abriendo SQLite: {e}"))?;
    init_schema_and_seed(&conn)?;
    Ok(conn)
}

pub fn init_schema_and_seed(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS services (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            color TEXT NOT NULL DEFAULT '#10b981',
            service_type TEXT NOT NULL DEFAULT 'shared',
            default_slots INTEGER NOT NULL DEFAULT 5,
            default_price_usd REAL NOT NULL DEFAULT 3.0,
            active INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS provider_accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
            label TEXT NOT NULL,
            email TEXT NOT NULL DEFAULT '',
            password TEXT NOT NULL DEFAULT '',
            provider_name TEXT NOT NULL DEFAULT '',
            bank_used TEXT NOT NULL DEFAULT '',
            payment_method TEXT NOT NULL DEFAULT '',
            cost_usd REAL NOT NULL DEFAULT 0,
            expires_at TEXT NOT NULL DEFAULT '',
            max_slots INTEGER NOT NULL DEFAULT 5,
            notes TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'active',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
            provider_account_id INTEGER REFERENCES provider_accounts(id) ON DELETE SET NULL,
            profile_slot TEXT NOT NULL DEFAULT '',
            pin TEXT NOT NULL DEFAULT '',
            extra_credentials TEXT NOT NULL DEFAULT '',
            price_usd REAL NOT NULL DEFAULT 0,
            expires_at TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'active',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tx_type TEXT NOT NULL,
            subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL,
            provider_account_id INTEGER REFERENCES provider_accounts(id) ON DELETE SET NULL,
            service_name TEXT NOT NULL DEFAULT '',
            description TEXT NOT NULL DEFAULT '',
            amount_usd REAL NOT NULL DEFAULT 0,
            rate_bs REAL NOT NULL DEFAULT 0,
            amount_bs REAL NOT NULL DEFAULT 0,
            payment_method TEXT NOT NULL DEFAULT '',
            tx_date TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS recharge_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            name TEXT NOT NULL,
            price_usd REAL NOT NULL DEFAULT 0,
            active INTEGER NOT NULL DEFAULT 1,
            UNIQUE(category, name)
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS payment_methods (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            slug TEXT UNIQUE NOT NULL,
            details TEXT NOT NULL DEFAULT '',
            active INTEGER NOT NULL DEFAULT 1
        );
        ",
    )
    .map_err(|e| format!("Error inicializando tablas: {e}"))?;

    seed_defaults(conn)?;
    Ok(())
}

fn seed_defaults(conn: &Connection) -> Result<(), String> {
    let default_services = [
        ("SPOTIFY", "#1DB954", "shared", 6, 3.0),
        ("CLUB FORTNITE", "#7C3AED", "individual", 1, 5.0),
        ("NETFLIX", "#E50914", "shared", 5, 3.5),
        ("CRUNCHYROLL", "#F47521", "shared", 5, 2.5),
        ("DISNEY+", "#113CCF", "shared", 7, 3.0),
        ("MAX", "#2563EB", "shared", 5, 3.0),
        ("PRIME VIDEO", "#00A8E1", "shared", 6, 2.5),
        ("PARAMOUNT+", "#0064FF", "shared", 5, 2.5),
        ("MAGIS TV", "#EF4444", "shared", 3, 3.0),
        ("CANVA", "#00C4CC", "shared", 5, 3.0),
        ("YOUTUBE PREMIUM", "#FF0000", "shared", 5, 3.0),
        ("APPLE TV", "#64748B", "shared", 5, 3.0),
        ("DIRECTV GO", "#0EA5E9", "shared", 4, 4.0),
        ("VIX", "#F59E0B", "shared", 4, 2.5),
    ];

    for (name, color, stype, slots, price) in default_services {
        conn.execute(
            "INSERT OR IGNORE INTO services (name, color, service_type, default_slots, default_price_usd) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![name, color, stype, slots, price],
        )
        .map_err(|e| format!("Error seeding services: {e}"))?;
    }

    let default_recharges = [
        ("Free Fire", "100 DIAMANTES", 1.8),
        ("Free Fire", "310 DIAMANTES", 4.0),
        ("Free Fire", "520 DIAMANTES", 6.0),
        ("Free Fire", "1060 DIAMANTES", 11.0),
        ("Free Fire", "2180 DIAMANTES", 23.0),
        ("Free Fire", "5600 DIAMANTES", 58.0),
        ("COD Mobile", "160 CP", 1.5),
        ("COD Mobile", "400 CP", 6.0),
        ("COD Mobile", "800 CP", 12.0),
        ("COD Mobile", "2000 CP", 27.0),
        ("COD Mobile", "4000 CP", 62.5),
        ("COD Mobile", "8000 CP", 110.0),
        ("Roblox", "40 Robux", 1.49),
        ("Roblox", "80 Robux", 2.19),
        ("Roblox", "400 Robux", 6.99),
        ("Roblox", "1000 Robux", 11.99),
        ("Roblox", "2000 Robux", 23.0),
        ("Roblox", "5250 Robux", 54.99),
        ("Fortnite", "Club 1 Mes", 6.0),
        ("Fortnite", "Club 3 Meses", 15.0),
        ("Fortnite", "Club 6 Meses", 26.0),
        ("Fortnite", "800 PAVOS", 8.0),
        ("Fortnite", "2400 PAVOS", 19.0),
        ("Fortnite", "4500 PAVOS", 29.0),
        ("Fortnite", "12500 PAVOS", 65.0),
        ("Fortnite", "PACK 600 PAVOS", 5.5),
        ("Fortnite", "PACK LEYENDAS", 8.5),
        ("Fortnite", "PACK AGENCIA RENEGADA", 10.5),
        ("Clash Royale", "80 Gemas", 1.0),
        ("Clash Royale", "500 Gemas", 3.0),
        ("Clash Royale", "1200 Gemas", 6.0),
        ("Clash Royale", "2500 Gemas", 12.0),
        ("Clash Royale", "6500 Gemas", 30.0),
        ("Clash Royale", "14000 Gemas", 60.0),
    ];

    for (cat, name, price) in default_recharges {
        conn.execute(
            "INSERT OR IGNORE INTO recharge_items (category, name, price_usd) VALUES (?1, ?2, ?3)",
            params![cat, name, price],
        )
        .map_err(|e| format!("Error seeding recharges: {e}"))?;
    }

    let default_settings = [
        ("tasa_bs", "965"),
        ("payment_info", ""),
        ("business_name", "Streaming Manager"),
        (
            "tpl_reminder",
            "*MENSAJE RECORDATORIO 🚨*\n\nHola, {nombre}.\nLe quedan {dias} días restantes de su membresía en *_{servicio}_*.\n\n*Datos de pago:* {pago}",
        ),
        (
            "tpl_expired",
            "*🚨 Hola {nombre}.*\n\nSu cuenta _*{servicio}*_ venció. Por favor confirmar si continúa o no con el servicio.\n*{pago}*\n*Muchas gracias 🫱🏼‍🫲🏼*",
        ),
        (
            "tpl_credentials",
            "*_✅ CUENTA {servicio}_*\n\n*📧 Correo / Usuario:* {correo}\n*🔑 Contraseña:* {clave}\n*👤 Perfil:* {perfil}\n*🔢 PIN:* {pin}\n*🎮 Extra:* {extra}\n\n*📍 Vence:* {vencimiento}",
        ),
        (
            "tpl_update_password",
            "*_✅ ACTUALIZACIÓN DE CUENTA {servicio}_*\n\n💻 Correo: *{correo}*\n🔐 Nueva Contraseña: *{clave}*",
        ),
    ];

    for (k, v) in default_settings {
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?1, ?2)",
            params![k, v],
        )
        .map_err(|e| format!("Error seeding settings: {e}"))?;
    }

    let default_payment_methods = [
        ("Pago Móvil", "pago_movil"),
        ("Binance Pay", "binance"),
        ("Zinli", "zinli"),
        ("Zelle", "zelle"),
        ("PayPal", "paypal"),
    ];

    for (name, slug) in default_payment_methods {
        conn.execute(
            "INSERT OR IGNORE INTO payment_methods (name, slug, details, active) VALUES (?1, ?2, '', 1)",
            params![name, slug],
        )
        .map_err(|e| format!("Error seeding payment_methods: {e}"))?;
    }

    Ok(())
}

pub fn get_rate_bs(conn: &Connection) -> f64 {
    conn.query_row(
        "SELECT value FROM settings WHERE key = 'tasa_bs'",
        [],
        |r| r.get::<_, String>(0),
    )
    .ok()
    .and_then(|s| s.replace(',', ".").parse::<f64>().ok())
    .unwrap_or(1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schema_seeds_and_wal_work() {
        let conn = Connection::open_in_memory().unwrap();
        init_schema_and_seed(&conn).unwrap();

        let service_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM services", [], |r| r.get(0))
            .unwrap();
        assert!(service_count >= 10);

        let recharge_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM recharge_items", [], |r| r.get(0))
            .unwrap();
        assert!(recharge_count >= 30);

        let payment_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM payment_methods", [], |r| r.get(0))
            .unwrap();
        assert!(payment_count >= 5);

        // Idempotent second run
        init_schema_and_seed(&conn).unwrap();
        let service_count2: i64 = conn
            .query_row("SELECT COUNT(*) FROM services", [], |r| r.get(0))
            .unwrap();
        assert_eq!(service_count, service_count2);
    }
}
