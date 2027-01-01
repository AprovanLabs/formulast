// Line drawings on a 24-unit grid, one per category and a few for the interface.

const PATHS: Record<string, string> = {
  everyday:
    'M6 18 18 6M7.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm9 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  units: 'M3 16 16 3l5 5L8 21l-5-5Zm4-4 2.5 2.5M10 9l2 2m1-5 2.5 2.5',
  datetime: 'M4 6h16v14H4V6Zm0 4h16M8 3v4m8-4v4m-8 7h2m4 0h2m-8 3h2',
  finance:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3-12.5c-.6-.9-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3.2 6 1.7 6 5 0 1.5-1.3 2.5-3 2.5-1.4 0-2.6-.6-3.2-1.6M12 5.5V7m0 9.8v1.7',
  investing: 'M3 17l6-6 4 4 8-8m-6 0h6v6',
  housing: 'M3 11 12 4l9 7M5 10v10h14V10m-9 10v-6h4v6',
  business: 'M3 8h18v12H3V8Zm5 0V5h8v3M3 13h18m-10 0v2h2v-2',
  tax: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h3',
  math: 'M3 12h3l3 8 4-16h8m-7 6 5 6m0-6-5 6',
  geometry: 'M4 20V5l16 15H4Zm0-5h5v5',
  stats: 'M2 19c5 0 5-14 10-14s5 14 10 14H2Zm10-14v14',
  physics:
    'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM4 7.5c1.2-2 5.8-1.6 10.2 1s7 6.3 5.8 8.3-5.8 1.6-10.2-1S2.8 9.5 4 7.5Zm16 0c1.2 2-1.4 5.7-5.8 8.3s-9 3-10.2 1 1.4-5.7 5.8-8.3 9-3 10.2-1Z',
  chemistry: 'M9 3h6m-5 0v6l-5.5 10a1.3 1.3 0 0 0 1.2 2h12.6a1.3 1.3 0 0 0 1.2-2L14 9V3M7 15h10',
  electronics: 'M13 2 5 13h6l-1 9 9-12h-6l0-8Z',
  engineering:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0-8a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-4v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.9 2.9m7 7 2.9 2.9m0-12.8-2.9 2.9m-7 7-2.9 2.9',
  construction:
    'M3 5h18v14H3V5Zm0 4.7h18M3 14.3h18M9 5v4.7m6-4.7v4.7M6 9.7v4.6m6-4.6v4.6m6-4.6v4.6M9 14.3V19m6-4.7V19',
  computing: 'M3 5h18v14H3V5Zm4 5 3 2.5L7 15m6 0h4',
  ai: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Zm7 0v3m-1.5-1.5h3',
  health:
    'M12 20S3 14.5 3 8.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.8C21 14.5 12 20 12 20ZM6 12h3l1.5-2.5 2.5 5L14.5 12H18',
  cooking:
    'M4 11h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6Zm-2 2h2m16 0h2M8 8c-1-1.5 1-2.5 0-4m4 4c-1-1.5 1-2.5 0-4m4 4c-1-1.5 1-2.5 0-4',
  garden: 'M12 21v-9m0 3C7 15 4 12 4 7c5 0 8 3 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8Z',
  travel: 'M4 16v-4l2-6h12l2 6v4H4Zm0-4h16M6 16v3m12-3v3m-11-5h1m8 0h1',
  earth:
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19',
  media: 'M3 7h4l2-3h6l2 3h4v13H3V7Zm9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  games: 'M4 4h16v16H4V4Zm4.5 4.5h.01m7 0h.01M12 12h.01m-3.5 3.5h.01m7 0h.01',
  text: 'M3 19 8 5l5 14M5 14h6m8 5v-5a3 3 0 0 0-5-2m5 3.5c-4-1-6 .5-5.5 2.3.6 2 4 1.5 5.5-1',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  check: 'M5 12.5 10 17 19 7',
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5',
  shuffle: 'M3 7h4l10 10h4m0 0-3-3m3 3-3 3M3 17h4l3-3m4-4 3-3h4m0 0-3-3m3 3-3 3',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Zm-3.5 9 2.5 2.5 4.5-5',
  bolt: 'M13 2 5 13h6l-1 9 9-12h-6l0-8Z',
  open: 'M14 4h6v6m0-6-9 9M18 14v6H4V6h6',
  down: 'M12 4v12m-5-5 5 5 5-5M5 20h14',
  agent: 'M5 8h14v11H5V8Zm7-5v5M9 13h.01M15 13h.01M2 13v2m20-2v2m-10 0h4',
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'games' || name === 'agent' ? 2.2 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] ?? 'M5 9h14M5 15h14'} />
    </svg>
  );
}

/** The mark: an equals sign on a tile. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#ffcf33" />
      <path d="M8.5 12.5h15M8.5 19.5h10" stroke="#141a33" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
