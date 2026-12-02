import "server-only";

/**
 * Sends transactional email through Resend (https://resend.com) when RESEND_API_KEY is set.
 * Without a provider it returns { sent: false }; in development the message is logged so
 * flows can be tested. It never reports an email as sent when it wasn't.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<{ sent: boolean }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "ZERLAY <no-reply@zerlay.co>";
  if (!key) {
    if (process.env.NODE_ENV !== "production") console.info(`[email:dev] to=${to} subject=${subject}\n${text}`);
    return { sent: false };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text }),
    });
    if (!res.ok) console.error("[email] send failed", res.status, await res.text().catch(() => ""));
    return { sent: res.ok };
  } catch (e) {
    console.error("[email] send error", e);
    return { sent: false };
  }
}

export function appUrl(path: string) {
  const base = process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path}`;
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);
/** Show verification/reset links on screen only in development without an email provider. */
export const showDevLinks = () => !emailConfigured() && process.env.NODE_ENV !== "production";
