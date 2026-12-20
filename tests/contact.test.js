import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeWhatsappNumber } from '../src/lib/shop.js';
import { dictionary } from '../src/i18n/dictionary.js';

test('store WhatsApp number: international digits, Moroccan local format, empty clears, junk rejected', () => {
  assert.equal(normalizeWhatsappNumber('+212 6 12 34 56 78'), '212612345678');
  assert.equal(normalizeWhatsappNumber('0612345678'), '212612345678');
  assert.equal(normalizeWhatsappNumber('00212612345678'), '212612345678');
  assert.equal(normalizeWhatsappNumber('+٢١٢٦١٢٣٤٥٦٧٨'), '212612345678');   // Arabic-Indic digits
  assert.equal(normalizeWhatsappNumber('+33 6 12 34 56 78'), '33612345678');
  assert.equal(normalizeWhatsappNumber('   '), '');
  assert.equal(normalizeWhatsappNumber('12345'), null);
  assert.equal(normalizeWhatsappNumber('abc'), null);
  assert.equal(normalizeWhatsappNumber('+0612345678'), null);
  assert.equal(normalizeWhatsappNumber('+2126123456789012345'), null);
});

test('migration 17: read is public, write needs settings.manage, value validated, in one transaction', () => {
  const sql = readFileSync(new URL('../supabase/17_contact_whatsapp.sql', import.meta.url), 'utf8');
  assert.match(sql, /^begin;/m); assert.match(sql, /^commit;/m);
  assert.doesNotMatch(sql, /drop (table|function|schema)|delete from|truncate|alter table|create table|create policy/i);
  assert.match(sql, /set_contact_whatsapp[\s\S]*has_permission\('settings\.manage'\)/);
  assert.match(sql, /grant execute on function public\.get_contact_whatsapp\(\) to anon, authenticated/);
  assert.match(sql, /revoke all on function public\.set_contact_whatsapp\(text\) from public, anon/);
  assert.doesNotMatch(sql, /grant execute on function public\.set_contact_whatsapp[^;]*anon/);
  assert.match(sql, /invalid_whatsapp/);
});

test('translations: WhatsApp button, admin form and error exist in both languages', () => {
  for (const k of ['wa.label', 'wa.message', 'admin.wa.title', 'admin.wa.intro', 'admin.wa.current', 'admin.wa.none', 'admin.wa.label', 'admin.wa.hint', 'admin.wa.test', 'admin.wa.unavailable', 'err.invalid_whatsapp']) {
    assert.ok(dictionary.ar[k], `ar ${k}`); assert.ok(dictionary.fr[k], `fr ${k}`);
  }
  assert.equal(dictionary.ar['wa.message'], 'السلام عليكم، أريد الاستفسار عن منتجاتكم');
});
