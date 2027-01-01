import { type AnchorHTMLAttributes, useSyncExternalStore } from 'react';

const hear = (f: () => void) => {
  addEventListener('popstate', f);
  return () => removeEventListener('popstate', f);
};
export const useUrl = () => {
  const href = useSyncExternalStore(hear, () => location.pathname + location.search);
  return new URL(href, location.origin);
};

export function go(to: string, replace = false) {
  if (replace) history.replaceState(null, '', to);
  else {
    history.pushState(null, '', to);
    scrollTo(0, 0);
  }
  dispatchEvent(new PopStateEvent('popstate'));
}

export function Link({
  href,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          return;
        e.preventDefault();
        go(href);
      }}
    />
  );
}
