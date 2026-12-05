#!/usr/bin/env bash
# Starts the production build on :3100 against a local test database. Test-only values, no real secrets.
set -e
cd "$(dirname "$0")/../.."
# Next renames its process to "next-server", so match that too, then wait for the port to free up.
pkill -f "next start -p 3100" 2>/dev/null || true
pkill -f "^next-server" 2>/dev/null || true
for i in $(seq 1 20); do curl -s -o /dev/null --max-time 1 http://127.0.0.1:3100/ || break; sleep 0.5; done
export DATABASE_URL="${TEST_DATABASE_URL:-postgres://postgres@127.0.0.1:5433/zerlay}"
export ADMIN_EMAILS=admin@zerlay.test APP_URL=http://127.0.0.1:3100 CRON_SECRET=cron-test-secret-0123456789
export PAYMENT_PROVIDER=sandbox PAYMENT_SANDBOX_SECRET=sandbox-test-secret-0123456789 PAYMENT_SANDBOX_ALLOW=1
export STRIPE_SECRET_KEY=sk_test_dummy STRIPE_WEBHOOK_SECRET=whsec_testsecret STRIPE_PRICE_GOLD_MONTHLY=price_gold_m
node scripts/migrate.mjs >/dev/null
nohup npx next start -p 3100 -H 127.0.0.1 > "${TEST_LOG_DIR:-/tmp}/zerlay-test-server.log" 2>&1 &
for i in $(seq 1 30); do curl -sf -o /dev/null http://127.0.0.1:3100/ && break; sleep 1; done
curl -s -o /dev/null -w "server: %{http_code}\n" http://127.0.0.1:3100/
