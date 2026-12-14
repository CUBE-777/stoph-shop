// Small inline SVG icon set (no icon library = no extra download). Decorative by default: pair with a text label or aria-label.
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false' };
const I = (d) => function Icon({ filled, ...p }) { return <svg {...base} {...(filled ? { fill: 'currentColor' } : {})} {...p}>{d}</svg>; };
export const IconSearch = I(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>);
export const IconHeart = I(<path d="M12 20.5s-7.5-4.6-9.2-9.3C1.7 8 3.6 5 6.8 5c1.9 0 3.3 1 4.2 2.4h2C13.9 6 15.3 5 17.2 5c3.2 0 5.1 3 4 6.2-1.7 4.7-9.2 9.3-9.2 9.3Z" />);
export const IconCart = I(<><path d="M3 4h2.2l2.1 10.2a1.6 1.6 0 0 0 1.6 1.3h8.2a1.6 1.6 0 0 0 1.6-1.2L20.5 8H6" /><circle cx="9.5" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></>);
export const IconHome = I(<><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></>);
export const IconGrid = I(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></>);
export const IconBox = I(<><path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z" /><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21" /></>);
export const IconMenu = I(<path d="M4 7h16M4 12h16M4 17h16" />);
export const IconClose = I(<path d="m6 6 12 12M18 6 6 18" />);
export const IconSun = I(<><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5" /></>);
export const IconMoon = I(<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />);
export const IconGlobe = I(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9S14.600 18.400 12 21c-2.6-2.6-3.8-5.6-3.8-9S9.400 5.600 12 3Z" /></>);
export const IconChevron = I(<path d="m9 6 6 6-6 6" />);      // points to the inline-end; flipped by CSS in RTL
export const IconPause = I(<path d="M8 5v14M16 5v14" />);
export const IconPlay = I(<path d="m8 5 11 7-11 7Z" />);
export const IconTruck = I(<><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" /><circle cx="7.500" cy="17.500" r="1.600" /><circle cx="17" cy="17.500" r="1.600" /></>);
export const IconShield = I(<path d="M12 3 4.500 6v5.500c0 4.500 3.200 8 7.500 9.500 4.300-1.500 7.500-5 7.500-9.500V6L12 3Z" />);
export const IconPhone = I(<path d="M6.500 3.500h3l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2 2C10.800 19.500 4.500 13.200 4.500 5.500a2 2 0 0 1 2-2Z" />);
export const IconDots = I(<><circle cx="5.500" cy="12" r="1.300" /><circle cx="12" cy="12" r="1.300" /><circle cx="18.500" cy="12" r="1.300" /></>);
export const IconChart = I(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />);

// ---- redesign additions ----
export const IconArrow = I(<path d="M5 12h14m-5-5 5 5-5 5" />);          // points to the inline-end; add className="i-dir" so RTL flips it
export const IconArrowUp = I(<path d="M12 19V5m-6 6 6-6 6 6" />);
export const IconCheck = I(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const IconPlus = I(<path d="M12 5v14M5 12h14" />);
export const IconMinus = I(<path d="M5 12h14" />);
export const IconTrash = I(<><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12.2a1.6 1.6 0 0 0 1.6 1.4h6.8a1.6 1.6 0 0 0 1.6-1.4L18 7M9 7V4.6A.6.6 0 0 1 9.600 4h4.800a.6.6 0 0 1 .6.6V7" /></>);
export const IconZoom = I(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.200-4.200M11 8.500v5M8.500 11h5" /></>);
export const IconBag = I(<><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6.500a3 3 0 0 1 6 0V8" /></>);
export const IconAlert = I(<><circle cx="12" cy="12" r="9" /><path d="M12 7.500v5.500M12 16.300v.2" /></>);
export const IconRefresh = I(<><path d="M20 11a8 8 0 0 0-14.500-3.500M4 5v3.500h3.500" /><path d="M4 13a8 8 0 0 0 14.500 3.500M20 19v-3.500h-3.500" /></>);
export const IconSearchOff = I(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.500-3.500M8.500 8.500l5 5M13.500 8.500l-5 5" /></>);
export const IconLock = I(<><rect x="5" y="10.500" width="14" height="9.500" rx="2" /><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" /></>);
export const IconCopy = I(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></>);
export const IconWhatsapp = I(<><path d="M4 20l1.200-4.100A8 8 0 1 1 8.300 19L4 20Z" /><path d="M9.200 8.800c.2 2.400 2.800 5 5.600 5.500l1-1.300-2.100-1-.8.700c-.8-.3-1.700-1.200-2-2l.7-.8-1-2.100-1.400 1Z" /></>);
export const IconMail = I(<><rect x="3.500" y="5.500" width="17" height="13" rx="2" /><path d="m4 7.500 8 6 8-6" /></>);
export const IconPin = I(<><path d="M12 21s6.500-5.500 6.500-11a6.500 6.500 0 0 0-13 0c0 5.500 6.500 11 6.500 11Z" /><circle cx="12" cy="10" r="2.300" /></>);

// Eight-point star (khatim): the brand's geometric motif, drawn from two overlapping squares.
export function Khatim({ size = 24, className = '', ...p }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className} {...p}>
      <path d="M6 6h12v12H6Z" /><path d="M12 2.200 21.800 12 12 21.800 2.200 12Z" />
    </svg>
  );
}

// ---- admin icons ----
export const IconUsers = I(<><circle cx="9" cy="8" r="3.200" /><path d="M3.500 19a5.500 5.500 0 0 1 11 0M16 5.200a3.200 3.200 0 0 1 0 5.600M18 14.200a5.500 5.500 0 0 1 2.500 4.800" /></>);
export const IconTag = I(<><path d="M4 12.500V5a1 1 0 0 1 1-1h7.500l7.300 7.300a1.500 1.500 0 0 1 0 2.100l-5.400 5.400a1.500 1.500 0 0 1-2.100 0L4 12.500Z" /><circle cx="8.500" cy="8.500" r="1.200" /></>);
export const IconImage = I(<><rect x="3.500" y="4.500" width="17" height="15" rx="2.500" /><circle cx="9" cy="10" r="1.800" /><path d="m4 17 5-4.500 4 3.500 3-2.500 4 3.500" /></>);
export const IconSliders = I(<><path d="M4 7h9m4 0h3M4 17h3m4 0h9M4 12h3m4 0h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /><circle cx="9" cy="12" r="0.100" /></>);
export const IconList = I(<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />);
export const IconReturn = I(<><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>);
export const IconLogout = I(<><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="m10 16-4-4 4-4M6 12h10" /></>);
export const IconExternal = I(<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />);
export const IconPipette = I(<><path d="m14.5 6 3.5 3.5" /><path d="M16.800 3.800a2.100 2.100 0 0 1 3 3L18 8.600 15.400 6 16.800 3.800Z" /><path d="m14.600 7.400-9.200 9.200a1.500 1.500 0 0 0-.4.800l-.3 2.300 2.300-.3a1.500 1.500 0 0 0 .8-.4l9.200-9.200" /></>);
