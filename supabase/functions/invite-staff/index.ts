// OPTIONAL (Phase 2): Edge Function that e-mails an invitation to a new staff member.
// NOT deployed or tested in the build environment. Without it, invite people from
// Supabase Dashboard > Authentication > Users > "Invite user", then add them in /admin/staff.
//
// Security: the caller's JWT is checked in the database (has_permission('staff.manage')), and the
// role assignment itself goes through register_staff_by_email(), which re-applies every rule
// (no self-grant, only roles you already hold, owner role owner-only). The service_role key lives
// only here (injected by Supabase), never in the browser.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

// Origins allowed to call this function AND to be used as the invitation redirect. Set the Edge Function secret
// SITE_URLS (comma separated, e.g. "https://my-shop.netlify.app,https://www.my-shop.ma"). If it is not set,
// SITE_URL is used; if neither is set the redirect is ignored (the Supabase "Site URL" is used instead).
const allowedOrigins = new Set(
  (Deno.env.get('SITE_URLS') ?? Deno.env.get('SITE_URL') ?? '')
    .split(',').map((o) => { try { return new URL(o.trim()).origin; } catch { return ''; } }).filter(Boolean),
);
const corsFor = (req: Request) => {
  const origin = req.headers.get('Origin') ?? '';
  return {
    // Backward compatible: with no SITE_URLS/SITE_URL secret the old open CORS is kept (the call is authenticated by the
    // Authorization header, not by cookies); once the secret is set only our own origin(s) are answered.
    'Access-Control-Allow-Origin': allowedOrigins.size === 0 ? '*' : (allowedOrigins.has(origin) ? origin : [...allowedOrigins][0]),
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
};
// A redirect is accepted only when it points at one of our own origins (no open redirect / phishing via invitations).
const safeRedirect = (v: unknown): string | undefined => {
  if (typeof v !== 'string' || !v) return undefined;
  try { const u = new URL(v); return (u.protocol === 'https:' || u.protocol === 'http:') && allowedOrigins.has(u.origin) ? u.toString() : undefined; }
  catch { return undefined; }
};
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsFor(req), 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsFor(req) });
  if (req.method !== 'POST') return json(req, { error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: allowed } = await caller.rpc('has_permission', { p_key: 'staff.manage' }); // also false when MFA is required but not satisfied
  if (allowed !== true) return json(req, { error: 'forbidden' }, 403);

  let body: { email?: string; full_name?: string; role_ids?: string[]; redirect_to?: string };
  try { body = await req.json(); } catch { return json(req, { error: 'invalid_body' }, 400); }
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !Array.isArray(body.role_ids) || body.role_ids.length === 0) {
    return json(req, { error: 'invalid_body' }, 400);
  }

  // Phase 3: dry-run the grant rules BEFORE any e-mail is sent (a staff.manage holder who may not grant
  // these roles can no longer make the project mail arbitrary addresses). Needs migration 10.
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (body.role_ids.length > 10 || !body.role_ids.every((r) => typeof r === 'string' && uuid.test(r))) return json(req, { error: 'invalid_body' }, 400);
  const { data: canGrant } = await caller.rpc('can_grant_roles', { p_role_ids: body.role_ids });
  if (canGrant !== true) return json(req, { error: 'forbidden' }, 403);

  // Invite first (idempotent for existing users), then register through the rule-enforcing RPC.
  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: safeRedirect(body.redirect_to) });
  if (inviteError && !/already|registered|exists/i.test(inviteError.message)) return json(req, { error: 'invite_failed' }, 400);

  const { error } = await caller.rpc('register_staff_by_email', {
    p_email: email, p_full_name: body.full_name ?? '', p_role_ids: body.role_ids,
  });
  if (error) return json(req, { error: error.message }, 400);
  return json(req, { ok: true });
});
