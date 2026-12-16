import { useCallback, useSyncExternalStore } from "react";

const CHANGE_EVENT = "paragraffe:navigate";

export type Route = { view: "studio"; readingId: string | null } | { view: "ledger" };

export function parseRoute(pathname: string): Route {
  if (/^\/ledger\/?$/.test(pathname)) return { view: "ledger" };
  const readingId = pathname.match(/^\/reading\/([^/]+)\/?$/)?.[1];
  return { view: "studio", readingId: readingId ? decodeURIComponent(readingId) : null };
}

export function readingPath(id: string): string {
  return `/reading/${encodeURIComponent(id)}`;
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useRoute() {
  const pathname = useSyncExternalStore(subscribe, () => window.location.pathname);
  const navigate = useCallback((path: string, mode: "push" | "replace" = "push") => {
    if (path === window.location.pathname) return;
    if (mode === "push") window.history.pushState(null, "", path);
    else window.history.replaceState(null, "", path);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { route: parseRoute(pathname), navigate };
}
