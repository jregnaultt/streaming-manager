import { openUrl } from "@tauri-apps/plugin-opener";
import type { PaymentMethod, SettingsMap, SubscriptionView } from "../types";

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  // Venezuela 10-digit mobile numbers without country code (412, 414, 416, 424, 426, 422)
  if (digits.length === 10 && /^4(12|14|16|22|24|26)/.test(digits)) {
    return `58${digits}`;
  }
  // Venezuela 11-digit starting with 0 (0412...)
  if (digits.length === 11 && digits.startsWith("0")) {
    return `58${digits.slice(1)}`;
  }
  return digits;
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(v);
  }
  // Clean empty lines created when optional fields like {pin}, {extra} or a payment variable are blank
  return out
    .split("\n")
    .filter((line) => !/:\*?\s*$/.test(line.trim()))
    .join("\n")
    .trim();
}

export function formatPaymentMethodsBlock(
  paymentMethods: PaymentMethod[],
  fallbackPaymentInfo = ""
): string {
  const activeWithDetails = paymentMethods.filter(
    (m) => m.active && m.details.trim().length > 0
  );
  if (activeWithDetails.length > 0) {
    return activeWithDetails
      .map((m) => `• *${m.name}:* ${m.details.trim()}`)
      .join("\n");
  }
  return fallbackPaymentInfo.trim();
}

export type WhatsAppActionType = "charge" | "credentials" | "update_password";

export async function sendWhatsAppForSubscription(
  sub: SubscriptionView,
  action: WhatsAppActionType,
  settings: SettingsMap,
  paymentMethods: PaymentMethod[] = []
): Promise<void> {
  const phone = normalizePhone(sub.customer_phone);
  if (!phone) {
    throw new Error(`El cliente "${sub.customer_name}" no tiene un número de teléfono válido.`);
  }

  const allPaymentsText = formatPaymentMethodsBlock(
    paymentMethods,
    settings.payment_info ?? ""
  );
  const days = sub.days_remaining ?? 0;

  const vars: Record<string, string> = {
    nombre: sub.customer_name,
    servicio: sub.service_name,
    dias: String(Math.abs(days)),
    correo: sub.account_email || sub.extra_credentials || "-",
    clave: sub.account_password || "-",
    perfil: sub.profile_slot || "",
    pin: sub.pin || "",
    extra: sub.extra_credentials || "",
    vencimiento: sub.expires_at || "Sin fecha",
    pago: allPaymentsText,
    metodos_pago: allPaymentsText,
  };

  for (const method of paymentMethods) {
    vars[method.slug] = method.active ? method.details.trim() : "";
  }

  let template = "";
  if (action === "charge") {
    template =
      days <= 0
        ? settings.tpl_expired ??
          "*🚨 Hola {nombre}.*\n\nSu cuenta _*{servicio}*_ venció. Por favor confirmar si continúa con el servicio.\n*{pago}*"
        : settings.tpl_reminder ??
          "*MENSAJE RECORDATORIO 🚨*\n\nHola, {nombre}.\nLe quedan {dias} días de su membresía en *_{servicio}_*.\n\n*Pago:* {pago}";
  } else if (action === "credentials") {
    template =
      settings.tpl_credentials ??
      "*_✅ CUENTA {servicio}_*\n\n*📧 Correo:* {correo}\n*🔑 Contraseña:* {clave}\n*👤 Perfil:* {perfil}\n*🔢 PIN:* {pin}\n*📍 Vence:* {vencimiento}";
  } else {
    template =
      settings.tpl_update_password ??
      "*_✅ ACTUALIZACIÓN DE CUENTA {servicio}_*\n\n💻 Correo: *{correo}*\n🔐 Nueva Contraseña: *{clave}*";
  }

  const text = renderTemplate(template, vars);
  const url = `https://api.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}`;
  await openUrl(url);
}
