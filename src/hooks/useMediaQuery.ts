import { useSyncExternalStore } from 'react';

/**
 * Track a CSS media query from React.
 *
 * Layouts that differ by breakpoint should render one tree or the other, not
 * both with one hidden by CSS: a hidden panel still mounts, still runs its
 * canvas loops and still subscribes to the store.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind's `lg` breakpoint. */
export const DESKTOP_QUERY = '(min-width: 1024px)';
