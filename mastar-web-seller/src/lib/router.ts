import { useEffect, useState } from 'react';
import type { AdminSection } from '../types/mastar';

export type PublicRoute =
  | '/'
  | '/pricing'
  | '/security'
  | '/docs'
  | '/changelog'
  | '/status'
  | '/contact'
  | '/terms'
  | '/privacy'
  | '/dpa'
  | '/aup'
  | '/cookies';

export type AuthRoute = '/login' | '/signup' | '/forgot-password' | '/reset-password';

const PUBLIC_ROUTE_SET = new Set<string>([
  '/',
  '/pricing',
  '/security',
  '/docs',
  '/changelog',
  '/status',
  '/contact',
  '/terms',
  '/privacy',
  '/dpa',
  '/aup',
  '/cookies',
]);

const AUTH_ROUTE_SET = new Set<string>([
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
]);

export const SECTION_TO_PATH: Record<AdminSection, string> = {
  dashboard: '/dashboard',
  products: '/products',
  landing_pages: '/landing-pages',
  orders: '/orders',
  reviews: '/reviews',
  messages: '/messages',
  design: '/design',
  payments: '/payments',
  billing: '/billing',
  notifications: '/notifications',
  coupons: '/coupons',
  customers: '/customers',
  blocklist: '/blocklist',
  marketing: '/marketing',
  account: '/account',
  support: '/support',
};

const PATH_TO_SECTION: Record<string, AdminSection> = Object.entries(SECTION_TO_PATH).reduce(
  (acc, [section, path]) => {
    acc[path] = section as AdminSection;
    return acc;
  },
  {} as Record<string, AdminSection>
);

export function normalizePathname(raw: string): string {
  const clean = (raw || '/').split('?')[0].split('#')[0].trim();
  if (!clean || clean === '/') return '/';
  const withSlash = clean.startsWith('/') ? clean : `/${clean}`;
  return withSlash.replace(/\/+$/, '').toLowerCase() || '/';
}

export function isPublicRoute(pathname: string): pathname is PublicRoute {
  return PUBLIC_ROUTE_SET.has(normalizePathname(pathname));
}

export function isAuthRoute(pathname: string): pathname is AuthRoute {
  return AUTH_ROUTE_SET.has(normalizePathname(pathname));
}

export function pathToSection(pathname: string): AdminSection | null {
  return PATH_TO_SECTION[normalizePathname(pathname)] ?? null;
}

export function sectionToPath(section: AdminSection): string {
  return SECTION_TO_PATH[section] || '/dashboard';
}

const ROUTE_EVENT = 'mastar:navigate';

export function navigate(to: string, opts?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  const target = to.startsWith('/') ? to : `/${to}`;
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (current === target) {
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }
  if (opts?.replace) {
    window.history.replaceState(window.history.state, '', target);
  } else {
    window.history.pushState(null, '', target);
  }
  window.dispatchEvent(new Event(ROUTE_EVENT));
  window.scrollTo({ top: 0, behavior: 'auto' });
}

export function usePathname(): string {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window === 'undefined' ? '/' : normalizePathname(window.location.pathname)
  );

  useEffect(() => {
    const sync = () => setPathname(normalizePathname(window.location.pathname));
    window.addEventListener('popstate', sync);
    window.addEventListener(ROUTE_EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(ROUTE_EVENT, sync);
    };
  }, []);

  return pathname;
}
