# Phase 1 — storefront visual redesign

**Identity.** Majorelle blue `#2D3AD8` (actions, hero, brand moments), ink `#0C1033` (text, footer), saffron `#FFB51F` (discounts, accents). Logo: blue squircle "S." mark + monoline "stoph" wordmark, both inline SVG (no image download; the wordmark follows the text colour). Motif: a zellige eight-point star (`--pat-light` / `--pat-ink` tiles in `src/styles.css`). Fonts (Google Fonts, already allowed by the CSP): Bricolage Grotesque (Latin headings), Instrument Sans (Latin body), IBM Plex Sans Arabic (Arabic).

**Default theme is now light** (better for product photography). Dark is still available through the toggle; a visitor's saved choice is kept.

**Where things live**
- Tokens, themes, all storefront styles: `src/styles.css` (admin rules are carried over at the end and recoloured through the same tokens).
- Brand: `src/components/ui.jsx` (`Logo`, `LogoMark`, `Wordmark`), `public/brand/*` (SVG sources + regenerated PNG icons and OG image), `public/favicon.svg`.
- Layout: `src/components/Layout.jsx` (announcement bar with utility links, header, category navigation, mobile drawer, bottom nav, footer).
- Pages: `Home`, `Products`, `ProductDetail` (gallery + full-screen viewer), `Cart`, `Checkout`, `Misc` (order success, info, contact, 404), `Favorites`, `Track`.
- States: `Async`, `StateView`, `Skeleton*`, `Spinner` in `ui.jsx`.
- New strings: `src/i18n/redesign.js` (both languages, merged last; covered by the key-parity tests).

**Unchanged:** routes, Supabase calls, cart/favorites/coupon/shipping/order logic, admin screens, SQL, migrations, dependencies.

## Phase 1.1 — fixes and admin redesign
- **Category pages:** opening a category directly could crash `Products` (it read `.length` of data that had not loaded yet) and leave a blank screen. Fixed; an `ErrorBoundary` now wraps the app and each page so a bug shows a message with reload/home buttons instead of a blank page.
- **Arabic menu:** the mobile drawer never opened in RTL (CSS specificity). Fixed.
- **Sticky gallery / order summary** used a fixed offset and slid under the header; they now follow the live header height (`--sticky-top`).
- **Admin:** new app shell — sidebar with grouped navigation and icons on desktop, top bar with language/theme/store link/sign-out, bottom navigation on phones; card-style tables, stat cards, forms, tinted status pills, centred sign-in card. All scoped under `.admin` / `.login` in `src/styles.css`.
