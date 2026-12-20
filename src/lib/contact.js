import { useAsync } from './hooks.js';
import { getContactWhatsapp } from '../services/catalog.js';

// The store's WhatsApp number { digits, loading }: digits are in international format without '+'.
// The number set in /admin (migration 17) wins; VITE_CONTACT_WHATSAPP is the fallback. While loading, digits is '' so a stale number is never linked.
export function useContactWhatsapp() {
  const s = useAsync(getContactWhatsapp, []);
  if (s.loading) return { digits: '', loading: true };
  return { digits: s.data || String(import.meta.env.VITE_CONTACT_WHATSAPP || '').replace(/\D/g, ''), loading: false };
}
