# 14 — Security hardening (final pass)

## Apply manually (in this order)
1. **Backup**, then run `supabase/16_security_hardening.sql` in the Supabase SQL Editor (one transaction, idempotent).
2. Run `tests/db/db_tests_hardening.sql` (read-only) — expect "all hardening checks passed".
   Optionally `tests/db/db_tests_hardening_behaviour.sql` (rolled back) — expect "ALL HARDENING BEHAVIOUR TESTS PASSED".
3. Edge Function `invite-staff`: set the secret `SITE_URLS` (e.g. `https://your-shop.netlify.app`) and redeploy it.
4. Deploy on Netlify (`netlify.toml` now pins Node 22 and ENFORCES the CSP). Open the shop and `/admin`, add a product image,
   and watch the browser console once. Rollback: rename the header to `Content-Security-Policy-Report-Only`.
5. Owner: enroll TOTP, then enable MFA enforcement in Admin > Security (off by default so nobody gets locked out).
6. Supabase Auth: make sure "Allow new users to sign up" is OFF.
7. Banners that already contain a backslash in their link: `select id, title_fr, link_url from public.banners where strpos(link_url, chr(92)) > 0;`

## Known remaining risks
- No CAPTCHA on checkout (limits are per phone and per IP only).
- CSP `connect-src`/`img-src` allow any `*.supabase.co`; narrow them to your project host.
- Signed-in admin screens were not exercised under the enforced CSP in an automated browser.
