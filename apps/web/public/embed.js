// Fits embedded formulas to their content.
// <div data-formulast="loan-payment" data-inputs="principal=100000&rate=5"></div>
// <script src="https://HOST/embed.js" async></script>
(() => {
  const me = document.currentScript;
  if (!me || window.__formulast) return;
  window.__formulast = true;
  const origin = new URL(me.src).origin;
  const frames = new Set();
  const mount = () => {
    for (const el of document.querySelectorAll('[data-formulast]')) {
      if (el.querySelector('iframe')) continue;
      const f = document.createElement('iframe');
      const q = el.getAttribute('data-inputs');
      f.src = `${origin}/embed/${encodeURIComponent(el.getAttribute('data-formulast'))}${q ? `?${q}` : ''}`;
      f.title = el.getAttribute('data-title') || 'Calculator';
      f.loading = 'lazy';
      f.style.cssText = 'display:block;width:100%;border:0;height:420px;color-scheme:light';
      frames.add(f);
      el.appendChild(f);
    }
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== origin || !e.data || e.data.type !== 'formulast:height') return;
    const h = Number(e.data.height);
    if (!(h > 0)) return;
    for (const f of frames)
      if (f.contentWindow === e.source) f.style.height = `${Math.min(h, 8000)}px`;
  });
  window.formulast = { mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
