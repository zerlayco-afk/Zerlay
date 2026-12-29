#!/usr/bin/env bash
# Runs the end-to-end suites against a fresh production build on :3100.
# Needs: a disposable local Postgres (TEST_PSQL / TEST_DATABASE_URL), `npm run build` done, Playwright + Chromium.
# WARNING: the suites delete users and other rows. Never point them at a real database.
cd "$(dirname "$0")"
P="${TEST_PSQL:-psql -h 127.0.0.1 -p 5433 -U postgres zerlay} -tAc"
OUT="${TEST_LOG_DIR:-/tmp}"
xpcfg() {
  $P "delete from app_config where key='xp'" >/dev/null
  [ -n "$1" ] && $P "insert into app_config (key, value) values ('xp', '$1')" >/dev/null
  bash ./start-server.sh >/dev/null
}
run() {
  $P "delete from rate_limits" >/dev/null
  node "./$1.js" > "$OUT/$1.out" 2>&1
  echo "$1: $(grep -c '^PASS' "$OUT/$1.out") pass, $(grep -c '^FAIL' "$OUT/$1.out") fail"
}
for s in ${@:-e2e2 s2 s3 s4 s5 s6 s7 s8 s9 s11 s12 s13 s14 s15 s16 s17 s18 s19 s20 s21 s22 s23 s24 s25 s26 s27 s28 s29 s30 s31 s32 s33 s34 s35 s36}; do
  case $s in
    e2e2) $P "delete from admin_audit; update app_config set updated_by = null; delete from users; delete from webhook_events; delete from waitlist; update store_items set min_level = 1 where id = 'title-early-bird'" >/dev/null; xpcfg '{"taskFocusPercent":0}' ;;
    s3) xpcfg '{"taskFocusPercent":0,"focusTier1Min":1,"focusTier1Xp":15,"focusXpPerDay":1}' ;;
    s7|s8|s9|s11|s12|s13|s14|s15|s16|s17|s18|s19|s20|s21|s22|s23|s24|s25|s26|s27|s28|s29|s30|s31|s32|s33|s34|s35|s36) xpcfg '' ;;
    *) xpcfg '{"taskFocusPercent":0}' ;;
  esac
  run "$s"
done
