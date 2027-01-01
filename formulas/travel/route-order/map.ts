const escapeXml = (t: string) =>
  t
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[^\u0020-\ud7ff\ue000-\ufffd]/g, (m) =>
      m.length === 2 ? m : ' ',
    )
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const f1 = (x: number) => x.toFixed(1);

/** Draws a route over points with y pointing up. `path` lists point indexes in order. */
export function drawRoute(
  xs: number[],
  ys: number[],
  names: string[],
  path: number[],
  elbows = false,
): string {
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const W = 520;
  const pad = 70;
  const spanX = x1 - x0;
  const spanY = y1 - y0;
  const k = Math.min(
    spanX > 0 ? (W - 2 * pad) / spanX : Infinity,
    spanY > 0 ? 340 / spanY : Infinity,
  );
  const s = Number.isFinite(k) ? k : 1;
  const H = Math.max(160, Math.round(spanY * s + 70));
  const X = xs.map((x) => W / 2 + (x - (x0 + x1) / 2) * s);
  const Y = ys.map((y) => H / 2 - (y - (y0 + y1) / 2) * s);
  const many = xs.length > 25;
  const r = many ? 4 : 9;

  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif" font-size="12">`;
  out += `<rect width="${W}" height="${H}" fill="#fff"/>`;
  const line: number[][] = [[X[path[0]], Y[path[0]]]];
  for (const i of path.slice(1)) {
    if (elbows) line.push([X[i], line[line.length - 1][1]]);
    line.push([X[i], Y[i]]);
  }
  out += `<polyline points="${line.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ')}" fill="none" stroke="#2340c8" stroke-width="2" stroke-linejoin="round"/>`;
  // Arrowheads midway along each leg.
  for (let i = 0; i + 1 < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i], line[i + 1]];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 4 * r) continue;
    const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    const pt = (u: number, v: number) => `${f1(mx + u * ux - v * uy)},${f1(my + u * uy + v * ux)}`;
    out += `<polygon points="${pt(6, 0)} ${pt(-4, 5)} ${pt(-4, -5)}" fill="#2340c8"/>`;
  }

  const stops = path[path.length - 1] === path[0] ? path.slice(0, -1) : path;
  const boxes = stops.map((i) => [X[i] - r, Y[i] - r, X[i] + r, Y[i] + r]);
  const overlap = (b: number[]) =>
    boxes.reduce(
      (t, o) =>
        t +
        Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) *
          Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1])),
      0,
    ) + (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2 ? 1e4 : 0);
  // Points along the legs, so labels keep off the lines.
  const dots: number[][] = [];
  if (!many)
    for (let i = 0; i + 1 < line.length; i++) {
      const [[ax, ay], [bx, by]] = [line[i], line[i + 1]];
      const k = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
      for (let j = 1; j < k; j++) dots.push([ax + ((bx - ax) * j) / k, ay + ((by - ay) * j) / k]);
    }
  const crossing = (b: number[]) => {
    let t = 0;
    for (const [x, y] of dots) if (x > b[0] - 2 && x < b[2] + 2 && y > b[1] && y < b[3]) t += 60;
    return t;
  };
  stops.forEach((i, at) => {
    const last = at === stops.length - 1 && path[path.length - 1] !== path[0];
    const fill = at === 0 ? '#ffcf33' : last ? '#141a33' : '#fff';
    out += `<circle cx="${f1(X[i])}" cy="${f1(Y[i])}" r="${r}" fill="${fill}" stroke="#141a33" stroke-width="1.5"/>`;
    if (many) return;
    out += `<text x="${f1(X[i])}" y="${f1(Y[i] + 3.5)}" font-size="10" font-weight="600" text-anchor="middle" fill="${last ? '#fff' : '#141a33'}">${at + 1}</text>`;
    const name = names[i].length > 18 ? `${names[i].slice(0, 17)}…` : names[i];
    const w = name.length * 6.6;
    const g = r + 4;
    const spots = [
      [X[i] + g, Y[i] - 7],
      [X[i] - g - w, Y[i] - 7],
      [X[i] - w / 2, Y[i] - g - 14],
      [X[i] - w / 2, Y[i] + g],
      [X[i] + g - 4, Y[i] - g - 12],
      [X[i] + g - 4, Y[i] + g - 2],
      [X[i] - g - w + 4, Y[i] - g - 12],
      [X[i] - g - w + 4, Y[i] + g - 2],
    ].map(([x, y]) => [x, y, x + w, y + 14]);
    let spot = spots[0];
    let low = Infinity;
    for (const b of spots) {
      const o = overlap(b) + crossing(b);
      if (o < low) {
        low = o;
        spot = b;
      }
    }
    boxes.push(spot);
    out += `<text x="${f1(spot[0])}" y="${f1(spot[3] - 3)}" fill="#141a33" stroke="#fff" stroke-width="3" paint-order="stroke">${escapeXml(name)}</text>`;
  });
  return `${out}</svg>`;
}
