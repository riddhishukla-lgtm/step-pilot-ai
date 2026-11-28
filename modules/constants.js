// modules/constants.js
// The mock portal must be served over plain HTTP on localhost/127.0.0.1 —
// Chrome's static content_scripts matches cannot target chrome-extension://
// pages, so content/mock-portal-content.js only attaches to pages loaded
// from here. Start the server with: python3 scripts/serve.py
// Keep MOCK_PORTAL_PORT in sync with scripts/serve.py's DEFAULT_PORT.

export const MOCK_PORTAL_PORT = 4000;
export const MOCK_PORTAL_URL = `http://localhost:${MOCK_PORTAL_PORT}/mock-portal/index.html`;
