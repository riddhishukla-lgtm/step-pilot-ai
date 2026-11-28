#!/usr/bin/env python3
"""Local static file server for STEP Pilot AI's mock portal.

Chrome content scripts can't be statically matched against chrome-extension://
pages, so the mock portal has to be loaded over plain HTTP from localhost or
127.0.0.1 for content/mock-portal-content.js to attach. This serves the
project root with Python's stdlib only — no extra dependencies.

Usage:
    python3 scripts/serve.py [port]   # default port 4000

Then, with the extension loaded in Chrome, click "Open mock portal" or
"Start" in the popup — it opens http://localhost:<port>/mock-portal/index.html
automatically. Keep DEFAULT_PORT in sync with modules/constants.js.
"""
import functools
import http.server
import socketserver
import sys
from pathlib import Path

DEFAULT_PORT = 4000
PROJECT_ROOT = Path(__file__).resolve().parent.parent


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    port = DEFAULT_PORT
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print(f"Invalid port: {sys.argv[1]!r}", file=sys.stderr)
            sys.exit(1)

    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=str(PROJECT_ROOT)
    )

    try:
        with ReusableTCPServer(("", port), handler) as httpd:
            print(f"Serving {PROJECT_ROOT}")
            print(f"  http://localhost:{port}/mock-portal/index.html")
            print(f"  http://127.0.0.1:{port}/mock-portal/index.html")
            print("Press Ctrl+C to stop.")
            httpd.serve_forever()
    except OSError as error:
        print(f"Could not start server on port {port}: {error}", file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
