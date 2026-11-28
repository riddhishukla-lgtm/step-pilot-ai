// modules/domain-allowlist.js
// Turns a user-entered domain into the Chrome match patterns / origin
// strings needed for optional host permissions and dynamic content script
// registration. Kept separate from storage.js (persistence) and
// service-worker.js (orchestration) so the validation/pattern logic is
// independently testable as the allowlist grows more rules in later phases.

const DOMAIN_RE = /^(?!-)[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+$/i;

export function isValidDomain(domain) {
  return typeof domain === "string" && DOMAIN_RE.test(domain.trim());
}

export function normalizeDomain(domain) {
  return domain.trim().toLowerCase();
}

// Origins to request via chrome.permissions.request — covers the bare
// domain and any subdomain, over both http and https.
export function domainToOrigins(domain) {
  const d = normalizeDomain(domain);
  return [`https://${d}/*`, `http://${d}/*`, `https://*.${d}/*`, `http://*.${d}/*`];
}

// Same patterns, used as `matches` for chrome.scripting.registerContentScripts.
export function domainToMatchPatterns(domain) {
  return domainToOrigins(domain);
}

export function contentScriptIdFor(domain) {
  return `step-pilot-portal-reader-${normalizeDomain(domain)}`;
}
