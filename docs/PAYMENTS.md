# Payments in ZERLAY

This document covers how payments work in the code and what has to happen outside the code before ZERLAY can take real money. Read it before you switch off test mode.

> **Important: the founder is under 18.** Merchant agreements with Epoint and PASHA Bank are legal contracts. They need a registered business, identity verification (ASAN İmza or an in-person contract) and a business bank card or account. A minor cannot sign them and must not try to get around them. **A parent/guardian or another adult who legally represents a registered business has to complete every step marked 🔒 below.** The money settles to that business's account, not to a personal card. Nothing in this codebase bypasses age, identity, onboarding or contract requirements, and nothing should be changed to do so.

---

## 1. How it works (code)

```
Pricing page ──► startCheckout (server action)
                   │  amount comes from server-side config (never from the browser)
                   │  a payment_orders row is stored: user, plan, amount, currency, status=pending
                   ▼
            provider.createCheckout ──► customer pays on the PROVIDER's hosted page
                                         (card number and CVV are typed there, never on zerlay.co)
                   ┌──────────────────────────────┘
                   ▼
   POST /api/payments/<provider>   ◄── signed server-to-server notification
        1. signature verified (rejected ones are logged and ignored)
        2. order looked up; amount AND currency must match what we stored
        3. idempotency: one row per provider transaction id in payment_events
        4. order → paid, payments row, subscription period extended, user notified
                   │
   Customer's browser is redirected to /app/billing?order=…  → shows the status FROM THE DATABASE.
   The redirect itself never activates anything.
```

| Piece | File |
| --- | --- |
| Provider interface | `lib/server/payments/types.ts` |
| Signing (base64 JSON + SHA-1, Epoint style) | `lib/server/payments/signing.ts` |
| Notification handling, activation, refunds | `lib/server/payments/index.ts` |
| Epoint adapter (**unverified, disabled by default**) | `lib/server/payments/epoint.ts` |
| PASHA Bank adapter (**placeholder, refuses to run**) | `lib/server/payments/pasha.ts` |
| Sandbox (test mode) | `lib/server/payments/sandbox.ts`, `app/pay/sandbox/[orderId]` |
| Notification endpoint | `app/api/payments/[provider]/route.ts` |
| Checkout action | `lib/actions/billing.ts` |
| Admin: orders, notification log, refunds, revenue | `/admin?tab=payments` |
| Database | `supabase/migrations/006_platform.sql`, `008_prepaid.sql` |

**Plans are prepaid.** A payment buys 1 month, 6 months or 1 year (`billing_interval` = `month`, `half_year`, `year`; migration `026_half_year_billing.sql`). Buying the same plan again adds time after the current end date. Switching plans starts the new plan now and converts unused time at the price ratio, so no paid time is lost. Downgrading while a higher plan is active is blocked until it ends. Plans don't renew automatically. A daily job reminds users 3 days before the end (see `docs/OPERATIONS.md`). This avoids assuming recurring billing before the merchant contract confirms it's allowed (see §4).

**What is stored:** order id, plan, amount, currency, status, provider transaction id, the *masked* card number the provider sends (e.g. `4169********1234`) and the raw notification fields. **Never stored:** full card numbers, CVV/CVC, expiry dates, or any card data typed by the customer. Card details never touch ZERLAY servers.

**Secrets:** provider keys live only in server environment variables (Vercel → Project → Settings → Environment Variables). They are read by `server-only` modules and never sent to the browser. Never commit them.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `PAYMENT_PROVIDER` | `sandbox`, `epoint`, `pasha` or `stripe`. If unset, paid plans are not on sale (Stripe is used if it's fully configured). |
| `PAYMENT_CURRENCY` | Currency for prepaid providers. Default `AZN`. Prices are set per plan in Admin → XP, levels & plans ("local" columns). |
| `PAYMENT_SANDBOX_SECRET` | 16+ random characters. Enables test mode. Ignored on hosted deployments (Render, Netlify, Vercel production). |
| `PAYMENT_SANDBOX_ALLOW` | Set to `1` only on a local or test machine running a production build (`next start`). Without it the sandbox stays off when `NODE_ENV=production`. Has no effect on Render, Netlify or Vercel production. |
| `EPOINT_PUBLIC_KEY`, `EPOINT_PRIVATE_KEY` | Issued by Epoint after merchant approval 🔒 |
| `EPOINT_INTEGRATION_VERIFIED` | Set to `true` only after §3 is done. The adapter refuses to run without it. |
| `EPOINT_TEST_MODE` | `true` while using Epoint test credentials (labels payments as tests). |
| `EPOINT_API_BASE` | Optional override, default `https://epoint.az/api/1`. |

---

### Student discount (10%)

Students get 10% off every paid plan and period, **only** while they are an active member of a teacher's class on ZERLAY (`class_members.status = 'active'`, class not archived, not their own class). Choosing "student" as the account type is not enough.

- The discount is checked on the server in `startCheckout` (`studentDiscountPct` in `lib/server/payments/index.ts`). The browser never sends a price.
- The discounted amount is stored on the order, and the provider's notification must match that amount exactly.
- The pricing page shows the discounted price only where checkout will apply it.
- Stripe (optional): the discount needs a 10%-off coupon made in the Stripe dashboard by the account owner (an adult), with its id in `STRIPE_COUPON_STUDENT`. Without it, Stripe checkout has no student discount and none is shown. 6-month Stripe prices go in `STRIPE_PRICE_<TIER>_SEMIANNUAL` (a recurring price with interval month and interval count 6).

## 2. Test mode (available now)

1. Set `PAYMENT_PROVIDER=sandbox` and `PAYMENT_SANDBOX_SECRET=<random 32 chars>`.
2. Pricing → choose a plan. You land on a page clearly marked **TEST MODE · No real money moves**.
3. "Simulate successful payment" or "Simulate declined card". The page builds the same signed notification a bank would send and runs it through the real verification code.
4. Check `/app/billing` (status, period, history) and `/admin?tab=payments` (order, notification log, refund).

The sandbox never runs on Render, Netlify or Vercel production, and on other production builds only with `PAYMENT_SANDBOX_ALLOW=1`. Sandbox rows are labelled as test data everywhere.

---

## 3. Going live with Epoint

**What is publicly confirmed (epoint.az, checked Dec 2026):** Epoint is licensed by the Central Bank of Azerbaijan (licence ÖT-002, 24 July 2024). It offers API integration and plugins, recurring payments (a one-time customer consent, then monthly or weekly charges), and payouts 24/7 to a business card at any Azerbaijani bank. Online registration takes "about 3 minutes" with a **business card and ASAN İmza**, or a physical contract can be signed instead.

**What is not confirmed:** the developer documentation (developer.epoint.az) blocked automated access while this was built, so endpoint names, field names and status values in `epoint.ts` come from Epoint's commonly published format and **must be checked**. Fees, settlement timing, refund rules, chargeback handling, foreign-card acceptance and recurring-payment limits are not published. Ask Epoint for them in writing.

Steps:

1. 🔒 **Register the business.** An adult must register it (sole proprietor/VÖEN or LLC) and hold a business bank card/account. This could be the parent/guardian, or a registered business that agrees to sell ZERLAY subscriptions.
2. 🔒 **Apply to Epoint** as that business (business card + ASAN İmza, or the paper contract). Read the merchant agreement: fees, payout schedule, refunds, chargebacks, prohibited goods, and whether subscriptions for a digital product sold by a business run with a minor's involvement need anything extra.
3. 🔒 Ask Epoint for, and keep in writing:
   - test credentials and the official API documentation;
   - transaction fees and any monthly fees;
   - payout timing to the business card;
   - whether foreign (non-AZ) cards are accepted;
   - refund rules (full or partial) and the refund API;
   - chargeback process and fees;
   - recurring payment rules (consent wording, maximum amounts, retries).
4. **Verify the adapter** against the official docs (a developer can do this). Check:
   - the request endpoint and every field (`public_key`, `amount`, `currency`, `language`, `order_id`, `description`, success/error redirect URLs, `result_url`);
   - the signature formula;
   - the notification fields (`order_id`, `status` values, `transaction`, `amount`, `currency`, `card_mask`, error fields);
   - the refund ("reverse") call.

   Fix any differences in `epoint.ts`, then run a test-credential payment end to end.
5. Set the result URL in the Epoint merchant panel (if asked) to `https://zerlay.co/api/payments/epoint`.
6. Set `EPOINT_PUBLIC_KEY`, `EPOINT_PRIVATE_KEY`, `EPOINT_TEST_MODE=true`, `PAYMENT_PROVIDER=epoint`, then `EPOINT_INTEGRATION_VERIFIED=true`. Test: success, decline, duplicate notification, refund.
7. 🔒 Switch to live keys, set `EPOINT_TEST_MODE=false`, make one small real payment and refund it.
8. Update the Terms, Privacy Policy and Refund Policy to name the legal business as the seller (🔒 the business owner approves the final text).

---

## 4. Going live with PASHA Bank

**Publicly confirmed (pashabank.az):** E-commerce/Virtual POS accepts Visa and Mastercard. It supports recurring payments, saved cards, online full or partial refunds, and pre-authorisation (block, then confirm). Onboarding: open an online business account, apply for e-commerce, and the bank sends the integration details.

**Not public:** technical documentation, endpoints, certificates, fees. That's why `pasha.ts` is a placeholder that refuses to run. Nothing was guessed.

Steps:

1. 🔒 An adult representative of the registered business opens a PASHA Bank business account and applies for e-commerce.
2. 🔒 Receive the integration package (endpoints, merchant id, certificates/keys, test environment) and the fee schedule. Ask the same questions as §3 step 3.
3. A developer implements `PrepaidProvider` in `pasha.ts` following the bank's documents:
   - `createCheckout` opens the hosted page;
   - `verifyNotification` checks the bank's signature or certificate and maps the status;
   - `refund` uses the bank's refund API.

   Keep the rule that only a verified server notification activates a plan.
4. Test in the bank's test environment, set `PAYMENT_PROVIDER=pasha`, then go live as in §3 steps 7–8.

---

## 5. Refunds, failures and disputes

- **Failed payments:** the order is marked failed, a failed row appears in the user's history and the user is notified. No plan change happens.
- **Refunds:** Admin → Payments → Refund calls the provider's refund API (sandbox: simulated; Epoint: unverified "reverse" call; PASHA: not available yet). Then it removes the time that payment granted and notifies the user. If a provider's API can't refund, refund in the provider's merchant portal; recording such manual refunds in the admin panel isn't built yet.
- **Chargebacks:** handled through the provider's merchant portal under the merchant agreement. There is no chargeback API in the code. If one occurs, refund or remove access manually and keep the provider's records.
- **Amount or currency mismatch:** the notification is rejected and logged, and the order keeps a failure note. Investigate in the notification log.

## 6. Stripe (optional)

The earlier Stripe Billing integration (recurring subscriptions, customer portal, signed webhooks at `/api/stripe/webhook`) is still in the code and runs when `PAYMENT_PROVIDER=stripe`. Stripe does not currently onboard businesses based in Azerbaijan, so it only makes sense if the selling business is registered in a supported country. The same 🔒 rules apply.
