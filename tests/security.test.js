// Static security checks (no browser, no database). DB behaviour is covered by tests/db/*.sql, CSP by tests/csp-check.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { isSafeInternalPath, isSafeHttpsUrl, resolveBannerLink } from '../src/lib/shop.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('banner links: no backslash, control char, protocol-relative or javascript: destination', () => {
  for (const bad of ['/\\evil.com', '/\\\\evil', '//evil.com', '/a b', '/x\ty', '/x\u0000y', 'javascript:alert(1)', 'evil.com', '']) assert.equal(isSafeInternalPath(bad), false, JSON.stringify(bad));
  for (const good of ['/', '/products', '/products?category=x', '/products/demo']) assert.equal(isSafeInternalPath(good), true, good);
  assert.equal(isSafeHttpsUrl('https://user:pw@evil.com'), false);
  assert.equal(isSafeHttpsUrl('http://example.com'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('https://example.com/x'), true);
  assert.equal(resolveBannerLink({ link_type: 'url', link_url: '/\\evil.com' }), null);
  assert.equal(resolveBannerLink({ link_type: 'url', link_url: 'javascript:alert(1)' }), null);
});

test('netlify.toml: CSP enforced and strict, security headers, SPA redirect and cache rules kept', () => {
  const t = read('netlify.toml');
  const csp = t.match(/^\s*Content-Security-Policy\s*=\s*"(.*)"\s*$/m)?.[1];
  assert.ok(csp, 'enforced Content-Security-Policy header missing');
  assert.doesNotMatch(csp, /unsafe-eval/);
  const script = csp.match(/script-src ([^;]*)/)[1];
  assert.equal(script.trim(), "'self'");
  for (const d of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) assert.ok(csp.includes(d), d);
  assert.match(csp, /img-src[^;]*blob:/);                       // admin previews use URL.createObjectURL
  assert.match(t, /Strict-Transport-Security = "max-age=31536000; includeSubDomains"/);
  assert.match(t, /X-Content-Type-Options = "nosniff"/);
  assert.match(t, /X-Frame-Options = "DENY"/);
  assert.match(t, /from = "\/\*"\s*\n\s*to = "\/index.html"\s*\n\s*status = 200/);
  assert.match(t, /for = "\/assets\/\*"[\s\S]*immutable/);
  assert.match(t, /for = "\/admin\/\*"[\s\S]*no-store/);
});

test('secrets hygiene: .gitignore covers env files, .env.example is a template, lockfile present', () => {
  const g = read('.gitignore');
  assert.match(g, /^\.env$/m); assert.match(g, /^\.env\.\*$/m); assert.match(g, /^!\.env\.example$/m); assert.match(g, /^node_modules\/$/m);
  const e = read('.env.example');
  assert.doesNotMatch(e, /eyJ[A-Za-z0-9_-]{20,}/);
  assert.doesNotMatch(e, /^SUPABASE_SERVICE_ROLE_KEY\s*=\s*\S+/m);
  assert.doesNotMatch(e, /^VITE_[A-Z_]*SERVICE[A-Z_]*=/m);
  assert.ok(read('package-lock.json').includes('"lockfileVersion"'));
});

test('dependencies: patched router and vite lines', () => {
  const p = JSON.parse(read('package.json'));
  assert.ok(parseInt(p.dependencies['react-router-dom'].replace(/^\D+/, ''), 10) >= 7, 'react-router-dom must be on the patched 7.x line');
  assert.ok(parseInt(p.devDependencies.vite.replace(/^\D+/, ''), 10) >= 7, 'vite must be >= 7');
});

test('invite-staff: permission + grant dry-run before e-mailing, redirect allow-list, pinned import, no key in the browser', () => {
  const f = read('supabase/functions/invite-staff/index.ts');
  assert.match(f, /esm\.sh\/@supabase\/supabase-js@\d+\.\d+\.\d+'/);
  assert.match(f, /has_permission[\s\S]*staff\.manage/);
  assert.ok(f.indexOf('can_grant_roles') < f.indexOf('inviteUserByEmail'), 'grant dry-run must come before the e-mail');
  assert.match(f, /redirectTo: safeRedirect\(/);
  assert.doesNotMatch(f, /redirectTo: body\.redirect_to/);
});

test('migrations: visitors only get the storefront RPCs; every SECURITY DEFINER pins search_path; no earlier migration edited by 16', () => {
  const sql = readdirSync(new URL('../supabase/', import.meta.url)).filter((n) => /^\d\d_.*\.sql$/.test(n) && n !== '05_seed_demo_optional.sql').map((n) => read(`supabase/${n}`)).join('\n');
  const anonGrants = [...sql.matchAll(/grant execute on function public\.(\w+)[^;]*\bto\b[^;]*\banon\b/gi)].map((m) => m[1]);
  const allowed = new Set(['create_order', 'quote_order', 'track_order', 'best_selling_products', 'get_free_shipping', 'get_contact_whatsapp']);
  for (const fn of anonGrants) assert.ok(allowed.has(fn), `${fn} granted to anon`);
  for (const m of sql.matchAll(/create or replace function[\s\S]*?(?=\$\$;|\$\$\s*;)/gi)) {
    if (/security definer/i.test(m[0])) assert.match(m[0], /set search_path/i, m[0].slice(0, 80));
  }
  const m16 = read('supabase/16_security_hardening.sql');
  assert.match(m16, /^begin;/m); assert.match(m16, /^commit;/m);
  assert.doesNotMatch(m16, /drop (table|function|schema)|delete from|truncate/i);
  assert.match(m16, /product_images_update[\s\S]*with check/);
});
