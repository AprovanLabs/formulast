// Downloads and file opening on behalf of a formula's frame.
import type { FileOut, Opened } from 'formulast/runtime';

const TAGS = new Set(
  'svg g defs title desc path rect circle ellipse line polyline polygon text tspan marker pattern clipPath mask linearGradient radialGradient stop symbol use'.split(
    ' ',
  ),
);
const ATTRS = new Set(
  (
    'id viewBox width height x y x1 y1 x2 y2 cx cy r rx ry fx fy d points transform fill fill-opacity ' +
    'fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap ' +
    'stroke-linejoin stroke-miterlimit opacity font-family font-size font-weight font-style ' +
    'text-anchor dominant-baseline alignment-baseline letter-spacing dx dy clip-path clip-rule mask ' +
    'marker-start marker-mid marker-end markerWidth markerHeight markerUnits refX refY orient ' +
    'patternUnits patternTransform patternContentUnits gradientUnits gradientTransform offset ' +
    'stop-color stop-opacity spreadMethod preserveAspectRatio vector-effect shape-rendering ' +
    'paint-order visibility display class style role aria-label'
  ).split(' '),
);
const SVG = 'http://www.w3.org/2000/svg';

/** Whether a value stays inside the drawing. */
const local = (v: string) =>
  !/\\|@import|expression|javascript:|image-set/i.test(v) &&
  !/url\s*\(/i.test(v.replace(/url\(\s*['"]?#[\w-]+['"]?\s*\)/gi, ''));

/** A copy of an SVG holding only plain drawing elements, or null when it isn't one. */
export function cleanSvg(text: string): string | null {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  const out = document.implementation.createDocument(SVG, 'svg');
  const copy = (from: Element, to: Element) => {
    for (const a of Array.from(from.attributes)) {
      if (a.localName === 'href' && from.localName === 'use' && /^#[\w-]+$/.test(a.value))
        to.setAttribute('href', a.value);
      else if (!a.namespaceURI && ATTRS.has(a.name) && local(a.value))
        to.setAttribute(a.name, a.value);
    }
    for (const n of Array.from(from.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) to.appendChild(out.createTextNode(n.nodeValue ?? ''));
      else if (n instanceof Element && TAGS.has(n.localName)) {
        const el = out.createElementNS(SVG, n.localName);
        copy(n, el);
        to.appendChild(el);
      }
    }
  };
  copy(root, out.documentElement);
  return new XMLSerializer().serializeToString(out);
}

let lastAt = 0;

/** Only a person who just clicked inside this frame may move files. */
function allowed(frame: HTMLIFrameElement | undefined) {
  const now = Date.now();
  if (!frame || document.activeElement !== frame) throw new Error('Not allowed');
  if (navigator.userActivation && !navigator.userActivation.isActive)
    throw new Error('Not allowed');
  if (now - lastAt < 500) throw new Error('Too fast');
  lastAt = now;
}

export function saveFile(file: FileOut, frame: HTMLIFrameElement | undefined) {
  allowed(frame);
  const text = file.kind === 'svg' ? cleanSvg(file.text) : file.text;
  if (text === null) throw new Error('Not an SVG');
  download({ ...file, text });
}

/** Hands the person a file. */
export function download({ name, type, text }: FileOut) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

let cancel: (() => void) | undefined;

export function openFile(limit: number, frame: HTMLIFrameElement | undefined): Promise<Opened> {
  allowed(frame);
  cancel?.();
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.hidden = true;
    input.accept =
      'text/*,.txt,.csv,.tsv,.json,.geojson,.md,.ics,.svg,.xml,.yaml,.yml,.toml,.sql,.css,.diff,.patch,.srt,.vtt,.log';
    const end = (got: Opened) => {
      input.remove();
      cancel = undefined;
      done(got);
    };
    cancel = () => end({});
    input.oncancel = () => end({});
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return end({});
      const long = { error: `That file is longer than ${limit.toLocaleString('en')} characters.` };
      if (f.size > limit * 4) return end(long);
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
        if (text.includes('\0')) return end({ error: 'Choose a plain text file.' });
        end(text.length > limit ? long : { text });
      } catch {
        end({ error: 'Choose a plain text file saved as UTF-8.' });
      }
    };
    document.body.append(input);
    input.click();
  });
}
