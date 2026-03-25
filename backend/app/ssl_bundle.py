"""Use certifi's CA bundle for TLS so HTTPS clients (e.g. aiohttp → Tavily) verify correctly.

On some macOS/Python setups, the default trust store is incomplete and you see:
`SSLCertVerificationError: certificate verify failed: unable to get local issuer certificate`

Import this module before any code that opens HTTPS connections (see main.py).
"""

from __future__ import annotations

import os


def apply_certifi_ssl_env() -> None:
    try:
        import certifi
    except ImportError:
        return
    ca = certifi.where()
    os.environ.setdefault("SSL_CERT_FILE", ca)
    os.environ.setdefault("REQUESTS_CA_BUNDLE", ca)
    os.environ.setdefault("CURL_CA_BUNDLE", ca)


apply_certifi_ssl_env()
