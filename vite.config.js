import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Link previews (WhatsApp, Facebook, X...) do not run JavaScript and need an ABSOLUTE og:image URL.
// The site address comes from VITE_SITE_URL, else from Netlify's own URL variable (your primary domain) at build time.
// When neither exists (local builds) index.html is left exactly as it is.
const absoluteOgImage = () => ({
  name: 'absolute-og-image',
  transformIndexHtml(html) {
    const base = String(process.env.VITE_SITE_URL || process.env.URL || '').replace(/\/+$/, '');
    if (!/^https:\/\/[^\s"<>]+$/.test(base)) return html;
    return html.replace('content="/brand/og-image.png"', `content="${base}/brand/og-image.png"`)
      .replace('<meta property="og:type" content="website" />', `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${base}/" />`);
  },
});

export default defineConfig({ plugins: [react(), absoluteOgImage()] });
