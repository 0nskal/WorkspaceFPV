import logoUrl from './logo.png';
/** Ikony inline SVG w stylu Lucide (stroke 1.75, bez wypelnien). */
const PATHS: Record<string, string> = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v5M12 17.5v.5"/>',
  minus: '<path d="M5 12h14"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  copy: '<rect x="8" y="8" width="12" height="12"/><path d="M4 16V4h12"/>',
  chip: '<rect x="5" y="5" width="14" height="14"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5C7 13.3 6 11.6 6 9.6a6 6 0 1 1 12 0c0 2-1 3.7-2.5 4.9-.6.5-1 1.2-1 2v.5h-5v-.5c0-.8-.4-1.5-1-2Z"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6l-8-3Z"/>',
  monitor: '<rect x="3" y="4" width="18" height="13"/><path d="M8 21h8M12 17v4"/>',
  battery: '<rect x="2" y="7" width="17" height="10"/><path d="M22 11v2"/><path d="M6 10v4M10 10v4"/>',
  fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 3 2 1.5 4L13.4 11M14 12c4 0 7 1 7 4 0 2-2 3-4 1.5L13 13.4M12 14c0 4-1 7-4 7-2 0-3-2-1.5-4l4-3.4M10 12c-4 0-7-1-7-4 0-2 2-3 4-1.5l3.6 4.1"/>',
  wave: '<path d="M2 12h3l3-7 4 14 3-9 2 4h5"/>',
  terminal: '<path d="m5 8 4 4-4 4M12 17h7"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>',
  paperclip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
  settings: '<path d="M10.08 4.85L10.45 2.22L13.55 2.22L13.92 4.85A7.40 7.40 0 0 1 15.70 5.59L17.82 3.99L20.01 6.18L18.41 8.30A7.40 7.40 0 0 1 19.15 10.08L21.78 10.45L21.78 13.55L19.15 13.92A7.40 7.40 0 0 1 18.41 15.70L20.01 17.82L17.82 20.01L15.70 18.41A7.40 7.40 0 0 1 13.92 19.15L13.55 21.78L10.45 21.78L10.08 19.15A7.40 7.40 0 0 1 8.30 18.41L6.18 20.01L3.99 17.82L5.59 15.70A7.40 7.40 0 0 1 4.85 13.92L2.22 13.55L2.22 10.45L4.85 10.08A7.40 7.40 0 0 1 5.59 8.30L3.99 6.18L6.18 3.99L8.30 5.59A7.40 7.40 0 0 1 10.08 4.85Z"/><circle cx="12" cy="12" r="3"/>',
  panel: '<rect x="3" y="4" width="18" height="16"/><path d="M15 4v16"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0V8ZM12 18v4"/>',
  play: '<path d="M7 4v16l13-8Z"/>',
  stop: '<rect x="5" y="5" width="14" height="14"/>',
  radio: '<path d="M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7"/><circle cx="12" cy="12" r="1.5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  gauge: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="m12 14 4-5"/><circle cx="12" cy="15" r="1.3"/>',
  pin: '<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
  drone: '<circle cx="5.5" cy="5.5" r="3"/><circle cx="18.5" cy="5.5" r="3"/><circle cx="5.5" cy="18.5" r="3"/><circle cx="18.5" cy="18.5" r="3"/><path d="m7.6 7.6 2.4 2.4M16.4 7.6 14 10M7.6 16.4l2.4-2.4M16.4 16.4 14 14"/><rect x="9.5" y="9" width="5" height="6" rx="1"/>',
  gamepad: '<path d="M4.5 9.5C5 7.6 6.3 7 8 7h8c1.7 0 3 .6 3.5 2.5l1.4 6.2c.4 1.9-.6 3.3-2.4 3.3H5.5c-1.8 0-2.8-1.4-2.4-3.3l1.4-6.2Z"/><circle cx="8" cy="13" r="2"/><circle cx="16" cy="13" r="2"/><path d="M9 7V3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5Z"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  external: '<path d="M14 4h6v6M20 4 10 14M18 14v6H4V6h6"/>',
};

export type IconName = keyof typeof PATHS | string;

export function icon(name: IconName, size = 15, extra = ''): string {
  return `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${PATHS[name] ?? ''}</svg>`;
}

/** WorkspaceFPV logo (app icon), rendered from assets/icon-source.png by scripts/make-icons.mjs. */
export function logo(size = 24): string {
  return `<img class="logo" src="${logoUrl}" width="${size}" height="${size}" alt="" aria-hidden="true">`;
}
