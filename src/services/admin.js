// Admin data layer. Every call runs as the signed-in staff user; RLS and the
// database functions decide what is allowed — nothing here is trusted by the server.
import { BUCKET, supabase } from '../lib/supabase.js';
import { slugify } from '../lib/shop.js';
import { optimizeImage, prepareImage } from '../lib/image.js';
import { IMAGE_MAX_INPUT_BYTES } from '../lib/imagePlan.js';
import { frameToRow } from '../lib/framing.js';

const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- auth ----
export const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password }).then(ok);
export const signOut = () => supabase.auth.signOut();
export const getSession = () => supabase.auth.getSession().then((r) => r.data.session);
export const onAuthChange = (cb) => supabase.auth.onAuthStateChange((_e, s) => cb(s)).data.subscription;
export const myPermissions = () => supabase.rpc('my_permissions').then(ok);

// ---- dashboard ----
export const dashboard = () => supabase.rpc('admin_dashboard').then(ok);

// ---- categories ----
export const adminCategories = () => supabase.from('categories').select('*').order('sort_order').order('name_fr').then(ok);
export async function saveCategory(c) {
  const row = { name_ar: c.name_ar.trim(), name_fr: c.name_fr.trim(), sort_order: Number(c.sort_order) || 0, is_active: !!c.is_active };
  if (!row.name_ar || !row.name_fr) throw new Error('invalid');
  if (c.id) return supabase.from('categories').update(row).eq('id', c.id).then(ok);
  const slug = `${slugify(row.name_fr) || 'category'}-${Math.random().toString(36).slice(2, 6)}`;
  return supabase.from('categories').insert({ ...row, slug }).then(ok);
}
export const deleteCategory = (id) => supabase.from('categories').delete().eq('id', id).then(ok);

// ---- products ----
export const adminProducts = () =>
  supabase.from('products').select('id, slug, name_ar, name_fr, price, sale_price, is_published, is_featured, is_available, product_variants(is_available), product_images(path, sort_order)')
    .order('created_at', { ascending: false }).then(ok);

export async function adminProduct(id) {
  const p = await supabase.from('products').select('*, product_variants(*), product_images(*)').eq('id', id).single().then(ok);
  p.product_variants.sort((a, b) => a.sort_order - b.sort_order);
  p.product_images.sort((a, b) => a.sort_order - b.sort_order);
  return p;
}

export const ALLOWED_IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = IMAGE_MAX_INPUT_BYTES;   // raw file limit: files are compressed in the browser, the bucket's own 5 MB limit applies to the result

// Upload one object to Storage with REAL byte progress (supabase-js does not expose it). Same endpoint, headers and
// cache-control as supabase.storage.upload; the bucket policies still decide whether the user may write.
async function uploadProductObject(path, file, onBytes) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('forbidden');
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('Cache-Control', 'max-age=31536000');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onBytes?.(e.loaded); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 401 || xhr.status === 403 ? 'forbidden' : 'upload_failed')));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(file);
  });
}
const IMG_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// Saves product, variants and images. These are separate requests (not one DB
// transaction): if one step fails the earlier steps stay saved and the error is shown.
// Images: new files are prepared first (already optimised in the form; compressed here only if a caller skipped that), then uploaded;
// removed images are deleted LAST (row first, then the file) so a failed upload never leaves a product without its old photo.
// onProgress({ loaded, total }) reports uploaded bytes.
export async function saveProduct({ product, variants, removedVariantIds, images, removedImages, sizeGuide, onProgress }) {
  const row = {
    category_id: product.category_id || null,
    name_ar: product.name_ar.trim(), name_fr: product.name_fr.trim(),
    description_ar: product.description_ar || '', description_fr: product.description_fr || '',
    price: Number(product.price),
    sale_price: product.sale_price === '' || product.sale_price == null ? null : Number(product.sale_price),
    is_published: !!product.is_published, is_featured: !!product.is_featured, is_available: !!product.is_available,
    sale_starts_at: product.sale_starts_at ? new Date(product.sale_starts_at).toISOString() : null,
    sale_ends_at: product.sale_ends_at ? new Date(product.sale_ends_at).toISOString() : null,
  };

  // Prepare every new file BEFORE touching the database: an invalid image then aborts the save with nothing written.
  const files = new Map();
  for (const im of images) {
    if (im.id) continue;
    files.set(im, im.optimized ? im.file : (await optimizeImage(im.file)).file);
  }

  let id = product.id;
  if (id) await supabase.from('products').update(row).eq('id', id).then(ok);
  else {
    const slug = `${slugify(row.name_fr) || 'product'}-${Math.random().toString(36).slice(2, 7)}`;
    id = (await supabase.from('products').insert({ ...row, slug }).select('id').single().then(ok)).id;
  }

  if (removedVariantIds.length) await supabase.from('product_variants').delete().in('id', removedVariantIds).then(ok);
  for (const [i, v] of variants.entries()) {
    const vr = {
      product_id: id, label_ar: v.label_ar.trim(), label_fr: v.label_fr.trim(),
      color: v.color || null, size: v.size || null, capacity: v.capacity || null,
      is_available: !!v.is_available, sort_order: i,
    };
    if (v.id) await supabase.from('product_variants').update(vr).eq('id', v.id).then(ok);
    else await supabase.from('product_variants').insert(vr).then(ok);
  }

  const total = [...files.values()].reduce((n, f) => n + f.size, 0);
  let done = 0;
  for (const [i, im] of images.entries()) {
    if (im.id) { await supabase.from('product_images').update({ sort_order: i, color: im.color || null, ...frameToRow(im) }).eq('id', im.id).then(ok); continue; }
    const file = files.get(im);
    const path = `${id}/${crypto.randomUUID()}.${IMG_EXT[file.type]}`;
    await uploadProductObject(path, file, (loaded) => onProgress?.({ loaded: done + loaded, total }));
    done += file.size; onProgress?.({ loaded: done, total });
    try {
      await supabase.from('product_images').insert({ product_id: id, path, alt: row.name_fr, sort_order: i, color: im.color || null, ...frameToRow(im) }).then(ok);
    } catch (e) {
      await supabase.storage.from(BUCKET).remove([path]).catch(() => {});   // no orphan file when the row could not be saved
      throw e;
    }
  }

  if (removedImages.length) {
    await supabase.from('product_images').delete().in('id', removedImages.map((r) => r.id)).then(ok);
    await supabase.storage.from(BUCKET).remove(removedImages.map((r) => r.path)).catch(() => {});   // after the rows are gone: worst case a stray file, never a broken link
  }
  if (sizeGuide) await saveSizeGuide(id, sizeGuide);
  return id;
}

// false only when migration 18 has not been applied (Postgres "undefined column").
export const sizeGuideReady = () => supabase.from('products').select('size_guide').limit(1).then(({ error }) => error?.code !== '42703');

// { value: object | null, file: File | null, oldImage: path | null }. Same bucket and upload routine as product photos.
// The new diagram is uploaded first; the old file is removed only after the row points elsewhere.
async function saveSizeGuide(id, { value, file, oldImage }) {
  let path = null;
  if (file) {
    path = `${id}/guide-${crypto.randomUUID()}.${IMG_EXT[file.type]}`;
    await uploadProductObject(path, file);
  }
  const next = path ? { ...value, image: path } : value;
  try {
    await supabase.from('products').update({ size_guide: next }).eq('id', id).then(ok);
  } catch (e) {
    if (path) await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
    throw e;
  }
  if (oldImage && oldImage !== next?.image) await supabase.storage.from(BUCKET).remove([oldImage]).catch(() => {});
}

// Quick toggles from the product list. Only these two flags can be changed this way (RLS still checks products.update).
export function setProductFlags(id, patch) {
  const row = {};
  if ('is_published' in patch) row.is_published = !!patch.is_published;
  if ('is_available' in patch) row.is_available = !!patch.is_available;
  if (Object.keys(row).length === 0) throw new Error('invalid');
  return supabase.from('products').update(row).eq('id', id).then(ok);
}

export async function deleteProduct(id) {
  const imgs = await supabase.from('product_images').select('path').eq('product_id', id).then(ok);
  const guide = await supabase.from('products').select('size_guide').eq('id', id).maybeSingle().then((r) => r.data?.size_guide?.image, () => null);   // absent before migration 18
  const res = await supabase.from('products').delete().eq('id', id).then(ok);           // rows first: if this fails the photos are untouched
  const files = [...imgs.map((i) => i.path), ...(guide ? [guide] : [])];
  if (files.length) await supabase.storage.from(BUCKET).remove(files).catch(() => {});
  return res;
}

// ---- orders ----
// Server-side search + pagination (Casablanca day boundaries, no LIKE injection). Returns { rows, total }.
export const ORDERS_PAGE = 25;
export async function adminOrders(f = {}, page = 0) {
  const rows = await supabase.rpc('admin_search_orders', {
    p_number: f.number && /^\d{1,12}$/.test(String(f.number).trim()) ? Number(f.number) : null,
    p_status: f.status || null, p_phone: f.phone || null, p_city: f.city || null,
    p_from: f.from || null, p_to: f.to || null, p_limit: ORDERS_PAGE, p_offset: page * ORDERS_PAGE,
  }).then(ok);
  return { rows, total: rows[0]?.total_count ?? 0 };
}
export const adminOrder = (id) => supabase.from('orders').select('*, order_items(*)').eq('id', id).single().then(ok);
export const orderHistory = (id) => supabase.from('order_status_history').select('*').eq('order_id', id).order('created_at').order('id').then(ok);
export const setOrderStatus = (id, status, note) =>
  supabase.rpc('set_order_status', { p_order_id: id, p_status: status, p_note: note || null }).then(ok);
export const newOrdersFeed = (since) => supabase.rpc('admin_new_orders', { p_since: since }).then(ok);

// ---- customers ----
export const adminCustomers = (search) => supabase.rpc('admin_customers', { p_search: search || null, p_limit: 100 }).then(ok);
export const adminCustomer = (id) => supabase.from('customers').select('*').eq('id', id).single().then(ok);
export const sharedPhoneCustomers = (phone, exceptId) => supabase.from('customers').select('id, full_name').eq('phone', phone).neq('id', exceptId).then(ok);
export const customerOrders = (id) =>
  supabase.from('orders').select('id, order_number, status, total, city, created_at').eq('customer_id', id).order('created_at', { ascending: false }).then(ok);
export const updateCustomer = (id, c) =>
  supabase.from('customers').update({ full_name: c.full_name.trim(), staff_notes: c.staff_notes?.trim() || null }).eq('id', id).then(ok);

// ---- coupons ----
export const adminCoupons = () => supabase.from('coupons').select('*').order('created_at', { ascending: false }).then(ok);
export function saveCoupon(c) {
  const num = (v) => (v === '' || v == null ? null : Number(v));
  const row = {
    code: String(c.code).trim().toUpperCase(), description: c.description?.trim() || null,
    discount_type: c.discount_type, value: Number(c.value),
    max_discount: num(c.max_discount), min_order: Number(c.min_order) || 0,
    starts_at: c.starts_at ? new Date(c.starts_at).toISOString() : null,
    ends_at: c.ends_at ? new Date(c.ends_at).toISOString() : null,
    max_uses: num(c.max_uses), one_per_phone: !!c.one_per_phone, is_active: !!c.is_active,
  };
  return c.id ? supabase.from('coupons').update(row).eq('id', c.id).then(ok) : supabase.from('coupons').insert(row).then(ok);
}
export const deleteCoupon = (id) => supabase.from('coupons').delete().eq('id', id).then(ok);

// ---- reports / audit ----
export const adminReport = (from, to, group = 'day') => supabase.rpc('admin_report', { p_from: from, p_to: to, p_group: group }).then(ok);
export const auditLogs = () => supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200).then(ok);

// ---- staff & roles (all writes go through server functions that enforce the rules) ----
export const listStaff = () => supabase.rpc('list_staff').then(ok);
export const listRoles = async () => {
  const [roles, perms, links] = await Promise.all([
    supabase.from('roles').select('*').order('key').then(ok),
    supabase.from('permissions').select('*').order('key').then(ok),
    supabase.from('role_permissions').select('*').then(ok),
  ]);
  return { roles, perms, links };
};
export const registerStaff = (email, fullName, roleIds) =>
  supabase.rpc('register_staff_by_email', { p_email: email.trim(), p_full_name: fullName || '', p_role_ids: roleIds }).then(ok);
export const setStaffRoles = (userId, roleIds) => supabase.rpc('set_staff_roles', { p_user: userId, p_role_ids: roleIds }).then(ok);
export const setStaffActive = (userId, active) => supabase.rpc('set_staff_active', { p_user: userId, p_active: active }).then(ok);
export const createRole = (key, name) => supabase.rpc('create_role', { p_key: key, p_name: name }).then(ok);
export const setRolePermissions = (roleId, keys) => supabase.rpc('set_role_permissions', { p_role_id: roleId, p_keys: keys }).then(ok);
// Optional: requires the invite-staff Edge Function to be deployed (see README).
export const inviteStaff = async (email, fullName, roleIds) => {
  const { data, error } = await supabase.functions.invoke('invite-staff', {
    body: { email, full_name: fullName, role_ids: roleIds, redirect_to: `${window.location.origin}/admin` },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
};
export const updatePassword = (password) => supabase.auth.updateUser({ password }).then(ok);

// ---- shipping ----
export const adminShipping = () => supabase.from('shipping_rates').select('*').order('is_default', { ascending: false }).order('city').then(ok);
export async function saveShipping(r) {
  const fee = Number(r.fee);
  if (!(fee >= 0)) throw new Error('invalid');
  if (r.id) return supabase.from('shipping_rates').update({ fee, is_active: !!r.is_active, ...(r.is_default ? {} : { city: r.city.trim() }) }).eq('id', r.id).then(ok);
  if (!r.city?.trim()) throw new Error('invalid');
  return supabase.from('shipping_rates').insert({ city: r.city.trim(), fee, is_active: true }).then(ok);
}
export const deleteShipping = (id) => supabase.from('shipping_rates').delete().eq('id', id).eq('is_default', false).then(ok);
// Free delivery: read/write go through two SQL functions (migration 14); the table behind them stays closed to the browser.
export const adminFreeShipping = () => supabase.rpc('get_free_shipping').then(ok);
export const saveFreeShipping = (mode, min) => supabase.rpc('set_free_shipping', { p_mode: mode, p_min: mode === 'min' ? Number(String(min).replace(',', '.')) : null }).then(ok);
// Store WhatsApp number (migration 17): same two-function pattern.
export const adminContactWhatsapp = () => supabase.rpc('get_contact_whatsapp').then(ok);
export const saveContactWhatsapp = (digits) => supabase.rpc('set_contact_whatsapp', { p_number: digits }).then(ok);
export const isOwner = () => supabase.rpc('is_owner').then(ok);

// ---- Phase 3: cancellations & returns (all writes through server functions) ----
export const cancelOrder = (orderId, reason, note) =>
  supabase.rpc('cancel_order', { p_order_id: orderId, p_reason: reason, p_note: note || null }).then(ok);
export const registerReturn = (orderId, reason, note, received = false) =>
  supabase.rpc('register_return', { p_order_id: orderId, p_reason: reason, p_note: note || null, p_received: !!received }).then(ok);
export const updateReturn = (id, status, adminNotes) =>
  supabase.rpc('update_return', { p_return_id: id, p_status: status, p_admin_notes: adminNotes || null }).then(ok);
export const RETURNS_PAGE = 25;
export async function adminReturns(status, page = 0) {
  const rows = await supabase.rpc('admin_returns', { p_status: status || null, p_limit: RETURNS_PAGE, p_offset: page * RETURNS_PAGE }).then(ok);
  return { rows, total: rows[0]?.total_count ?? 0 };
}
export const orderReturns = (orderId) => supabase.rpc('admin_order_returns', { p_order_id: orderId }).then(ok);

// ---- Phase 3: MFA (Supabase Auth TOTP; no custom crypto) ----
export const mfaStatus = () => supabase.rpc('mfa_status').then(ok);
export const mfaAal = () => supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(ok);
export const mfaFactors = () => supabase.auth.mfa.listFactors().then(ok);        // { totp: [...verified], all: [...] }
export const mfaEnroll = (friendlyName) => supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName }).then(ok); // { id, totp: { qr_code, secret } }
export async function mfaVerify(factorId, code) {
  const ch = await supabase.auth.mfa.challenge({ factorId }).then(ok);
  return supabase.auth.mfa.verify({ factorId, challengeId: ch.id, code: String(code).replace(/\s/g, '') }).then(ok);
}
export const mfaUnenroll = (factorId) => supabase.auth.mfa.unenroll({ factorId }).then(ok);   // needs an aal2 session
export const setMfaEnforcement = (on) => supabase.rpc('set_mfa_enforcement', { p_on: on }).then(ok);
export const setRoleRequiresMfa = (roleId, on) => supabase.rpc('set_role_requires_mfa', { p_role_id: roleId, p_on: on }).then(ok);

// ---- Storefront: promotional banners & carousel settings (migration 12). RLS + banners.manage guard every write. ----
import { BANNER_BUCKET, bannerImageUrl } from '../lib/supabase.js';
const BANNER_COLS = '*, products(name_ar, name_fr, slug), categories(name_ar, name_fr, slug)';
export const listBannersAdmin = () => supabase.from('banners').select(BANNER_COLS).order('sort_order').order('created_at').then(ok);
export const listProductsLite = () => supabase.from('products').select('id, slug, name_ar, name_fr').order('name_fr').limit(500).then(ok);
export const getCarouselSettingsAdmin = () => supabase.from('carousel_settings').select('autoplay, interval_seconds, transition').eq('id', 1).maybeSingle().then(ok);
export const saveCarouselSettings = (s) => supabase.from('carousel_settings')
  .update({ autoplay: !!s.autoplay, interval_seconds: Math.max(3, Math.min(15, Math.round(Number(s.interval_seconds)) || 5)), transition: s.transition === 'fade' ? 'fade' : 'slide' })
  .eq('id', 1).select().then(ok);

// Upload with REAL progress (XMLHttpRequest exposes upload progress; fetch/supabase-js do not). The bucket and its policies
// only accept "<uuid>.<jpg|png|webp>" from users holding banners.manage, so a forged call from the console is rejected too.
export async function uploadBannerImage(file, onProgress) {
  const prepared = await prepareImage(file, { max: 1920, quality: 0.85 });
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[prepared.type];
  if (!ext) throw new Error('invalid_image');
  if (prepared.size > 3 * 1024 * 1024) throw new Error('image_too_large');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('forbidden');
  const path = `${crypto.randomUUID()}.${ext}`;
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${BANNER_BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY);
    xhr.setRequestHeader('Content-Type', prepared.type);
    xhr.setRequestHeader('Cache-Control', 'max-age=31536000');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 401 || xhr.status === 403 ? 'forbidden' : 'upload_failed')));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(prepared);
  });
  return path;
}
const removeBannerFiles = (paths) => { const p = paths.filter(Boolean); return p.length ? supabase.storage.from(BANNER_BUCKET).remove(p).catch(() => {}) : Promise.resolve(); };

// banner: form values; files: { desktop?: File, mobile?: File }; removeMobile: boolean. Returns the saved row.
export async function saveBanner(banner, files = {}, { removeMobile = false, onProgress } = {}) {
  const prev = banner.id ? { image: banner.image_path, mobile: banner.mobile_image_path } : {};
  const row = {
    title_ar: banner.title_ar.trim(), title_fr: banner.title_fr.trim(),
    subtitle_ar: banner.subtitle_ar?.trim() || null, subtitle_fr: banner.subtitle_fr?.trim() || null,
    button_ar: banner.button_ar?.trim() || null, button_fr: banner.button_fr?.trim() || null,
    link_type: banner.link_type,
    product_id: banner.link_type === 'product' ? banner.product_id || null : null,
    category_id: banner.link_type === 'category' ? banner.category_id || null : null,
    page_path: banner.link_type === 'page' ? banner.page_path || null : null,
    link_url: banner.link_type === 'url' ? banner.link_url?.trim() || null : null,
    image_alt_ar: banner.image_alt_ar?.trim() || null, image_alt_fr: banner.image_alt_fr?.trim() || null,
    starts_at: banner.starts_at || null, ends_at: banner.ends_at || null,
    is_active: !!banner.is_active, sort_order: Number.isFinite(Number(banner.sort_order)) ? Number(banner.sort_order) : 0,
    image_path: banner.image_path || null, mobile_image_path: removeMobile ? null : banner.mobile_image_path || null,
  };
  const uploaded = [];
  try {
    if (files.desktop) { row.image_path = await uploadBannerImage(files.desktop, (p) => onProgress?.('desktop', p)); uploaded.push(row.image_path); }
    if (files.mobile) { row.mobile_image_path = await uploadBannerImage(files.mobile, (p) => onProgress?.('mobile', p)); uploaded.push(row.mobile_image_path); }
    const q = banner.id ? supabase.from('banners').update(row).eq('id', banner.id) : supabase.from('banners').insert(row);
    const saved = await q.select(BANNER_COLS).single().then(ok);
    await removeBannerFiles([files.desktop ? prev.image : null, files.mobile || removeMobile ? prev.mobile : null]);   // old files only after the row points to the new ones
    return saved;
  } catch (e) {
    await removeBannerFiles(uploaded);                                    // do not leave orphan uploads behind
    throw e;
  }
}
export const setBannerActive = (id, on) => supabase.from('banners').update({ is_active: !!on }).eq('id', id).select().then(ok);
export async function moveBanner(list, id, dir) {
  const i = list.findIndex((b) => b.id === id); const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  // Re-number everything 10,20,30… in the new order (avoids duplicate sort_order values breaking the swap).
  const order = [...list]; [order[i], order[j]] = [order[j], order[i]];
  for (let k = 0; k < order.length; k += 1) {
    if (order[k].sort_order !== (k + 1) * 10) await supabase.from('banners').update({ sort_order: (k + 1) * 10 }).eq('id', order[k].id).then(ok);
  }
}
export async function deleteBanner(banner) {
  await supabase.from('banners').delete().eq('id', banner.id).then(ok);
  await removeBannerFiles([banner.image_path, banner.mobile_image_path]);
}
export { bannerImageUrl };
