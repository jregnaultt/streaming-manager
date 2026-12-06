import * as XLSX from "xlsx";
import type {
  ExcelImportPayload,
  ImportedProviderAccount,
  ImportedRecharge,
  ImportedSubscription,
} from "../types";

const IGNORED_SHEETS = new Set(["APPS", "MASTER", "PRECIOS"]);

function str(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function num(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const s = str(val).replace(",", ".").replace(/[^0-9.-]/g, "");
  const parsed = parseFloat(s);
  return Number.isFinite(parsed) ? parsed : 0;
}

function excelSerialToIso(serial: number): string {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return "";
  const utcDays = Math.floor(serial - 25569);
  const d = new Date(utcDays * 86400 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function normalizeExcelDate(val: unknown): string {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "number") return excelSerialToIso(val);
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = str(val).replace("!", "1");
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

  const matchFull = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (matchFull) {
    const day = Number(matchFull[1]);
    const month = Number(matchFull[2]);
    let year = Number(matchFull[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  const matchShort = s.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (matchShort) {
    const day = Number(matchShort[1]);
    const month = Number(matchShort[2]);
    const now = new Date();
    let year = now.getFullYear();
    // If current month is Nov/Dec and date is Jan/Feb, assume next year
    if (now.getMonth() >= 9 && month <= 2) year += 1;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return "";
}

function normalizeServiceName(sheetName: string): string {
  const s = sheetName.trim().toUpperCase();
  if (s.includes("DISNEY")) return "DISNEY+";
  if (s === "PRIME VID.") return "PRIME VIDEO";
  if (s === "YOUTUBE P") return "YOUTUBE PREMIUM";
  if (s === "CLARO VID") return "CLARO VIDEO";
  if (s === "VIKI R") return "VIKI RAKUTEN";
  return s;
}

function parseMasterSheet(ws: XLSX.WorkSheet): ImportedProviderAccount[] {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true });
  const accounts: ImportedProviderAccount[] = [];
  let headerRowIdx = -1;

  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const row = rows[i] ?? [];
    if (row.some((c) => str(c).toUpperCase().includes("NOMBRE DE LA CUENTA"))) {
      headerRowIdx = i;
      break;
    }
  }
  if (headerRowIdx === -1) return accounts;

  const headers = Array.from(rows[headerRowIdx] ?? [], (h) => str(h).toUpperCase());
  const colIdx = (kw: string) => headers.findIndex((h) => h.includes(kw));

  const idxName = colIdx("NOMBRE");
  const idxEmail = colIdx("CORREO");
  const idxBank = colIdx("BANCO");
  const idxPay = colIdx("METODO");
  const idxSvc = colIdx("SERVICIO");
  const idxExp = colIdx("VENCIMIENTO");

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const label = idxName >= 0 ? str(row[idxName]) : "";
    const email = idxEmail >= 0 ? str(row[idxEmail]) : "";
    const svc = idxSvc >= 0 ? str(row[idxSvc]) : "";
    if (!label && !email) continue;
    accounts.push({
      service_name: normalizeServiceName(svc || label.split(" ")[0] || "OTROS"),
      label: label || email,
      email,
      password: "",
      provider_name: "",
      bank_used: idxBank >= 0 ? str(row[idxBank]) : "",
      payment_method: idxPay >= 0 ? str(row[idxPay]) : "",
      cost_usd: 0,
      expires_at: idxExp >= 0 ? normalizeExcelDate(row[idxExp]) : "",
      max_slots: 6,
    });
  }
  return accounts;
}

function parsePreciosSheet(ws: XLSX.WorkSheet): {
  rate_bs: number | null;
  recharges: ImportedRecharge[];
} {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true });
  let rate_bs: number | null = null;
  const recharges: ImportedRecharge[] = [];

  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const row = rows[i] ?? [];
    const tIdx = row.findIndex((c) => str(c).toUpperCase().includes("TASA"));
    if (tIdx >= 0 && rows[i + 1]) {
      const candidate = num(rows[i + 1][tIdx]);
      if (candidate > 1) rate_bs = candidate;
    }
  }

  // Known sections in PRECIOS
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] ?? [];
    for (let c = 0; c < row.length; c++) {
      const cell = str(row[c]);
      const up = cell.toUpperCase();
      if (up.includes("DIAMANTES")) {
        const p = num(row[c + 3]);
        if (p > 0) recharges.push({ category: "Free Fire", name: cell, price_usd: p });
      } else if (/\bCP\b/i.test(cell)) {
        const p = num(row[c + 2]);
        if (p > 0) recharges.push({ category: "COD Mobile", name: cell, price_usd: p });
      } else if (up.includes("ROBUX") || cell === "400") {
        const p = num(row[c + 2]);
        if (p > 0)
          recharges.push({
            category: "Roblox",
            name: up.includes("ROBUX") ? cell : `${cell} Robux`,
            price_usd: p,
          });
      } else if (
        up.includes("PAVOS") ||
        up.includes("MESES") ||
        up === "1 MES" ||
        up.includes("PACK ")
      ) {
        const p = num(row[c + 3]);
        if (p > 0) recharges.push({ category: "Fortnite", name: cell, price_usd: p });
      } else if (up.includes("GEMAS")) {
        const p = num(row[c + 2]);
        if (p > 0) recharges.push({ category: "Clash Royale", name: cell, price_usd: p });
      }
    }
  }

  return { rate_bs, recharges };
}

function parseServiceSheet(
  sheetName: string,
  ws: XLSX.WorkSheet
): {
  accounts: ImportedProviderAccount[];
  subscriptions: ImportedSubscription[];
} {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true });
  const accounts: ImportedProviderAccount[] = [];
  const subscriptions: ImportedSubscription[] = [];
  const serviceName = normalizeServiceName(sheetName);

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const row = Array.from(rows[i] ?? [], (x) => str(x).toUpperCase());
    if (
      row.some((c) => c === "NOMBRE" || c === "CLIENTE") &&
      row.some((c) => c === "CELULAR" || c === "CONTACTO")
    ) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) return { accounts, subscriptions };

  const headers = Array.from(rows[headerIdx] ?? [], (h) => str(h).toUpperCase());
  const findCol = (names: string[], maxCol = headers.length) =>
    headers.findIndex((h, idx) => idx < maxCol && names.some((n) => h === n || h.includes(n)));

  const perfilesSep = headers.findIndex((h) => h === "PERFILES");
  const leftMax = perfilesSep > 0 ? perfilesSep : headers.length;

  const colPerfil = headers.findIndex((h, idx) => idx < leftMax && h === "PERFIL");
  const colName = findCol(["NOMBRE", "CLIENTE"], leftMax);
  const colPhone = findCol(["CELULAR", "CONTACTO"], leftMax);
  const colPin = findCol(["PIN"], leftMax);
  const colEmail = findCol(["CORREO", "USUARIO"], leftMax);
  const colPass = findCol(["CLAVE", "CONTRASEÑA"], leftMax);
  const colExtra = findCol(["XBOX", "URL"], leftMax);
  const colPrice = findCol(["PRECIO"], leftMax);
  const colExp = findCol(["EXPIRACIÓN", "EXPIRACION", "FECHA FINAL"], leftMax);

  // Right-side provider account columns (after PERFILES)
  const rightStart = perfilesSep > 0 ? perfilesSep + 1 : headers.length;
  const colProv = headers.findIndex(
    (h, idx) => idx >= rightStart && (h.includes("PROVEEDOR") || h.includes("PROEVEDOR") || h.includes("CORREO"))
  );
  const colProvPrice = headers.findIndex((h, idx) => idx >= rightStart && h === "PRECIO");
  const colProvExp = headers.findIndex(
    (h, idx) => idx >= rightStart && (h.includes("EXPIRACIÓN") || h.includes("EXPIRACION"))
  );

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];

    // Right-side account entry
    if (colProv >= 0) {
      const provVal = str(row[colProv]);
      if (provVal && provVal.toUpperCase() !== "SPOTIFY PEDRO") {
        const isEmail = provVal.includes("@");
        accounts.push({
          service_name: serviceName,
          label: provVal,
          email: isEmail ? provVal.split(/\s+/)[0] : "",
          password: isEmail && provVal.includes(" ") ? provVal.split(/\s+/).slice(1).join(" ") : "",
          provider_name: isEmail ? "" : provVal,
          bank_used: "",
          payment_method: "",
          cost_usd: colProvPrice >= 0 ? num(row[colProvPrice]) : 0,
          expires_at: colProvExp >= 0 ? normalizeExcelDate(row[colProvExp]) : "",
          max_slots: 6,
        });
      }
    }

    const customerName = colName >= 0 ? str(row[colName]) : "";
    const customerPhone = colPhone >= 0 ? str(row[colPhone]) : "";
    const email = colEmail >= 0 ? str(row[colEmail]) : "";
    const pass = colPass >= 0 ? str(row[colPass]) : "";
    const extra = colExtra >= 0 ? str(row[colExtra]) : "";
    const exp = colExp >= 0 ? normalizeExcelDate(row[colExp]) : "";

    if (!customerName) continue;
    // Skip obvious test/placeholder rows from original sheet
    if (customerName.toUpperCase() === "MARIANA LARES") continue;

    subscriptions.push({
      service_name: serviceName,
      customer_name: customerName,
      customer_phone: customerPhone.startsWith("-") ? "" : customerPhone,
      account_email: email,
      account_password: pass,
      profile_slot: colPerfil >= 0 ? str(row[colPerfil]) : "",
      pin: colPin >= 0 ? str(row[colPin]) : "",
      extra_credentials: extra,
      price_usd: colPrice >= 0 ? num(row[colPrice]) : 0,
      expires_at: exp,
    });
  }

  return { accounts, subscriptions };
}

export function listExcelSheets(buffer: ArrayBuffer): string[] {
  const wb = XLSX.read(buffer, { type: "array", bookSheets: true });
  return wb.SheetNames.filter((name) => name.trim().toUpperCase() !== "APPS");
}

export function parseExcelWorkbook(
  buffer: ArrayBuffer,
  selectedSheets?: string[]
): ExcelImportPayload {
  const wb = XLSX.read(buffer, { type: "array", cellDates: false });
  const accounts: ImportedProviderAccount[] = [];
  const subscriptions: ImportedSubscription[] = [];
  let rate_bs: number | null = null;
  let recharges: ImportedRecharge[] = [];

  const upperNames = wb.SheetNames.map((n) => n.trim().toUpperCase());
  const selectedUpper = new Set<string>();
  if (selectedSheets !== undefined) {
    for (const s of selectedSheets) {
      selectedUpper.add(s.trim().toUpperCase());
    }
  } else if (upperNames.includes("SPOTIFY")) {
    selectedUpper.add("SPOTIFY");
  } else {
    for (const name of wb.SheetNames) {
      const up = name.trim().toUpperCase();
      if (up !== "APPS") selectedUpper.add(up);
    }
  }

  if (selectedUpper.has("MASTER") && wb.Sheets["MASTER"]) {
    accounts.push(...parseMasterSheet(wb.Sheets["MASTER"]));
  }
  if (selectedUpper.has("PRECIOS") && wb.Sheets["PRECIOS"]) {
    const parsedPrecios = parsePreciosSheet(wb.Sheets["PRECIOS"]);
    rate_bs = parsedPrecios.rate_bs;
    recharges = parsedPrecios.recharges;
  }

  for (const name of wb.SheetNames) {
    const up = name.trim().toUpperCase();
    if (IGNORED_SHEETS.has(up) || !selectedUpper.has(up)) continue;
    const res = parseServiceSheet(name, wb.Sheets[name]);
    accounts.push(...res.accounts);
    subscriptions.push(...res.subscriptions);
  }

  return {
    rate_bs,
    accounts,
    subscriptions,
    recharges,
  };
}
