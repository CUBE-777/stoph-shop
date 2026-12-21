// Applies saved language/theme before first paint. Kept as an external file so the CSP can forbid inline scripts.
// Theme: dark is the default; only an explicit saved 'light' (stoph.theme) switches to light.
try {
  var l = localStorage.getItem('stoph.lang') || 'ar';
  var t = localStorage.getItem('stoph.theme') === 'light' ? 'light' : 'dark';
  document.documentElement.lang = l === 'fr' ? 'fr' : 'ar';
  document.documentElement.dir = l === 'fr' ? 'ltr' : 'rtl';
  document.documentElement.dataset.theme = t;
  var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#1F2780' : '#2D3AD8';
} catch (e) { /* storage unavailable: defaults from index.html (dark) */ }
