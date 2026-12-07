import { Alert } from "@/components/app/ui";
import { googleConfigured, visitorLocaleForGoogle } from "@/lib/server/google";
import { translator } from "@/lib/i18n/messages";
import { asGoogleError } from "@/lib/google-claims";
import { GoogleButton } from "./GoogleButton";

/**
 * Google sign-in block for /login and /signup: an error from a failed attempt, the button and an "or" divider.
 * Renders nothing (no dead button) when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set.
 */
export async function GoogleSignIn({ mode, error }: { mode: "login" | "signup"; error?: string }) {
  const t = translator(await visitorLocaleForGoogle(), "googleAuth");
  const code = asGoogleError(error);
  const alert = code ? <div className="mb-4"><Alert tone="error">{t(`errors.${code}`)}</Alert></div> : null;
  if (!googleConfigured()) return alert;
  return (
    <div className="mb-5">
      {alert}
      <GoogleButton mode={mode} label={t("continue")} />
      <div className="mt-5 flex items-center gap-3 text-[12px] uppercase tracking-wider text-subtle" aria-hidden="true">
        <span className="h-px flex-1 bg-line-strong" />{t("or")}<span className="h-px flex-1 bg-line-strong" />
      </div>
    </div>
  );
}
