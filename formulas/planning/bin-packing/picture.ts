const INKS = ['#2340c8', '#17705b'];

const escapeXml = (t: string) =>
  t
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[^\u0020-\ud7ff\ue000-\ufffd]/g, (m) =>
      m.length === 2 ? m : ' ',
    )
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** One bar per bin, split into its items. Draws the first 24 bins. */
export function picture(bins: { name: string; share: number }[][]): string {
  const shown = bins.slice(0, 24);
  const [left, width, row] = [52, 600, 32];
  const more = bins.length - shown.length;
  const height = shown.length * row + (more ? 26 : 4);
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="660" height="${height}" viewBox="0 0 660 ${height}" font-family="system-ui, sans-serif" font-size="12">`;
  out += `<rect width="660" height="${height}" fill="#fff"/>`;
  shown.forEach((parts, k) => {
    const y = k * row + 4;
    out += `<text x="0" y="${y + 16}" fill="#3a4260">Bin ${k + 1}</text>`;
    out += `<rect x="${left}" y="${y}" width="${width}" height="24" fill="#f1efe6" stroke="#b9b7ad"/>`;
    let x = left;
    parts.forEach((p, j) => {
      const w = p.share * width;
      out += `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="24" fill="${INKS[j % 2]}" stroke="#fff"/>`;
      const room = Math.floor((w - 8) / 7);
      if (room >= 3) {
        const t = p.name.length > room ? `${p.name.slice(0, room - 1)}…` : p.name;
        out += `<text x="${(x + 5).toFixed(1)}" y="${y + 16}" fill="#fff">${escapeXml(t)}</text>`;
      }
      x += w;
    });
  });
  if (more)
    out += `<text x="${left}" y="${height - 8}" fill="#5c6480">and ${more} more bins</text>`;
  return `${out}</svg>`;
}
