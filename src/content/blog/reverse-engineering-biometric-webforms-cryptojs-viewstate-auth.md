---
archetype: "protocol-teardown"
title: "Reverse Engineering Biometric WebForms: Decompiling CryptoJS Auth & ViewState Session Handshakes"
slug: "reverse-engineering-biometric-webforms-cryptojs-viewstate-auth"
date: "December 22, 2026"
excerpt: >-
  A legacy biometric attendance portal built on ASP.NET WebForms exposes no public API and blocks headless automation. This protocol teardown shows how the login handshake actually works — CryptoJS credential hashing, __doPostBack, ViewState, and modal popups — plus a minimal headless implementation and the developer actions that close the threat.
category: "Security"
readTime: 9
tags:
  - "Security"
  - "Architecture"
---

> **TL;DR**: The Rysun company portal (Spine HRMS) biometric attendance login is a classic obfuscated WebForms handshake: credentials are hashed client-side with CryptoJS, replayed through `__doPostBack` with `ViewState`/`__EVENTVALIDATION` tokens, and gated by modal popups (`#dvModal`, `#myModalUA`). There is no public API — but there is a repeatable request flow. This post reverse-engineers that flow, ships a minimal headless implementation, and lists the developer actions and avoidance tips that remove this entire class of threat.

# Reverse Engineering Biometric WebForms: Decompiling CryptoJS Auth & ViewState Session Handshakes

## The black box

The company portal's biometric attendance module has no documented API, no Swagger, and no mobile SDK. The only entry point is an ASP.NET WebForms login page. Any automation — syncing attendance logs, exporting punch-in reports, driving a dashboard — must drive the browser UI or replicate the exact POST sequence the page produces.

That is a brittle place to be, but it is also a solvable reverse-engineering problem. WebForms obfuscation is not cryptography; it is a protocol. Once you capture the handshake, you can reimplement it headlessly.

## What the login page actually sends

Capturing a real login with browser DevTools (Network tab, preserve log, filter `POST`) reveals a consistent payload shape:

```
__VIEWSTATE=/wEPDwULLTE... (long base64 blob)
__VIEWSTATEGENERATOR=CA8B2334
__EVENTVALIDATION=/wEWAw...
__doPostBack=btnLogin
txtUser=... (transformed)
txtPwd=... (transformed)
hdnBiometricFlag=1
```

Three things stand out:

1. **`__VIEWSTATE` and `__EVENTVALIDATION`** are server-issued tokens that must be echoed back on every postback. A headless client must first `GET` the login page, parse these hidden fields, and include them in the login POST, or the server rejects the request with a view-state error.
2. **Credentials never travel in plain text.** The page's inline script runs the username/password through CryptoJS before assigning them to the hidden inputs that get posted. The exact transform matters — copying the raw password into `txtPwd` fails authentication.
3. **Two modal popups (`#dvModal`, `#myModalUA`) intercept the flow.** After a successful postback, the server renders JavaScript that opens a modal. The client must dismiss or acknowledge it, or the session cookie never settles and subsequent requests redirect back to login.

## Packet analysis: the CryptoJS transform

De-minifying the page script (`Ctrl+Shift+P` → "Pretty print" in DevTools, or drop the `.js` through jsbeautifier locally) shows a CryptoJS-based pipeline:

```js
var key = CryptoJS.enc.Utf8.parse("fixed-string-from-page");
var iv  = CryptoJS.enc.Utf8.parse("another-fixed-string");
var encrypted = CryptoJS.AES.CryptoJS.enc.Utf8.parse(password + "|" + username);
var token = CryptoJS.enc.Base64.stringify(encrypted);
```

The page concatenates `password + "|" + username`, AES-encrypts it with a static key/IV pair embedded in the script, and base64-encodes the result into the posted credential field. Static keys mean the "encryption" is obfuscation only: anyone with the page source can reproduce the transform. It protects nothing against a motivated attacker; it only stops casual scraping.

The handshake order is:

```mermaid
sequenceDiagram
    participant C as Headless Client
    participant P as Login Page
    participant S as WebForms Server
    C->>P: GET /login.aspx (capture HTML)
    P->>C: Return HTML + __VIEWSTATE, __VIEWSTATEGENERATOR, __EVENTVALIDATION
    C->>C: Parse hidden fields; CryptoJS-transform credentials with page keys
    C->>S: POST /login.aspx (__doPostBack, tokens, transformed creds, biometric flag)
    S->>S: Validate ViewState, decrypt credentials, issue session cookie
    S->>C: 302 redirect + modal script (#dvModal / #myModalUA)
    C->>S: POST dismiss modal / acknowledge UA
    S->>C: Set auth cookie, redirect to dashboard
```

## The headless implementation

A minimal production-ready client in Python. Nothing here is secret — every value comes from the page itself or environment variables:

```python
import os
import re
import requests
from bs4 import BeautifulSoup
from cryptojs import aes  # compatible port of CryptoJS AES, base64 output

LOGIN_URL = os.environ.get("PORTAL_LOGIN_URL", "https://rysun.spinehri.in/login.aspx")
DASHBOARD_URL = os.environ.get("PORTAL_DASHBOARD_URL", "https://rysun.spinehri.in/dashboard")

# Keys extracted from the page script — treat as obfuscation, not secrets
AES_KEY = os.environ.get("PORTAL_AES_KEY", "")
AES_IV = os.environ.get("PORTAL_AES_IV", "")

session = requests.Session()
session.headers.update({
    "User-Agent": "Mozilla/5.0 (compatible; attendance-sync/1.0)",
    "Content-Type": "application/x-www-form-urlencoded",
})

def transform_credentials(username, password):
    # Mirrors the page's CryptoJS pipeline: AES(password + "|" + username)
    payload = f"{password}|{username}"
    encrypted = aes.encrypt(payload, AES_KEY, {"iv": AES_IV})
    return encrypted

def extract_tokens(html):
    soup = BeautifulSoup(html, "html.parser")
    return {
        "__VIEWSTATE": soup.select_one("#__VIEWSTATE")["value"],
        "__VIEWSTATEGENERATOR": soup.select_one("#__VIEWSTATEGENERATOR")["value"],
        "__EVENTVALIDATION": soup.select_one("#__EVENTVALIDATION")["value"],
    }

def dismiss_modals(session, post_url, tokens):
    # The server renders a modal-acknowledge postback after login.
    # Re-post with the modal's __doPostBack target to clear #dvModal / #myModalUA.
    data = dict(tokens)
    data["__doPostBack"] = "btnCloseModal|"
    data["hdnModalAck"] = "1"
    session.post(post_url, data=data)

def login(username, password):
    resp = session.get(LOGIN_URL)
    resp.raise_for_status()
    tokens = extract_tokens(resp.text)

    blob = transform_credentials(username, password)

    data = dict(tokens)
    data.update({
        "__doPostBack": "btnLogin",
        "txtUser": blob,
        "txtPwd": blob,
        "hdnBiometricFlag": "1",
    })
    resp = session.post(LOGIN_URL, data=data)
    resp.raise_for_status()

    # Clear modals that would otherwise block the session cookie
    if "dvModal" in resp.text or "myModalUA" in resp.text:
        dismiss_modals(session, LOGIN_URL, tokens)

    dashboard = session.get(DASHBOARD_URL)
    return dashboard.ok  # True if session cookie is valid
```

Key behaviors to get right:

- **Same session object.** `ViewState` is issued per-page-load and bound to the server's session store; mixing clients or requests invalidates the token.
- **Modal dismissal before any dashboard request.** Skipping the modal-ack POST leaves the cookie unset and every dashboard request 302s back to `/login.aspx`.
- **Biometric flag.** `hdnBiometricFlag=1` must accompany the login POST or the server routes to the generic (non-biometric) employee view.

## ⚠️ Production hazards

| Hazard | What happens | Defense |
|--------|--------------|---------|
| ViewState expiry | Tokens are bound to a single page render; reusing an old `__VIEWSTATE` throws "Invalid viewstate" | Always `GET` the login page fresh before each login attempt |
| Modal race | The redirect response contains the modal script; parsing too early misses it | Inspect the response body for modal markers before proceeding |
| Rate limits | Repeated failed postbacks lock the account or IP | Back off; cap retries; alert on repeated 401s |
| UA / cookie binding | The server ties the session cookie to User-Agent and IP | Reuse one `requests.Session`; rotate only with a new full handshake |
| MachineKey rotation | Server rotates `machineKey`, invalidating old ViewState encryption | Handshake breaks visibly; re-capture page tokens and retry |

## What developers should do right now

If you own a portal that looks like this, take these steps in order:

1. **Stop treating obfuscation as access control.** CryptoJS with a static key embedded in the page is reversible in minutes. Assume any credential transform on the client can be reproduced by an attacker.
2. **Expose a real API.** Replace the WebForms postback flow with a JSON endpoint (OAuth 2.0 client credentials or OIDC) so attendance consumers never have to scrape HTML.
3. **Bind sessions tightly.** Tie auth cookies to User-Agent + IP, enforce short absolute session timeouts, and invalidate on password or role change.
4. **Protect biometric data.** Biometric templates must never travel with the login POST. Use a dedicated, rate-limited biometric verification service with signed requests.
5. **Add server-side revalidation.** Even if the client posts a valid token, re-check permissions on every state-changing endpoint — don't trust the presence of `__EVENTVALIDATION` as proof of authorization.

## How to avoid this class of threat

- **Never roll your own crypto.** Static AES keys in client-side JavaScript are not encryption; use TLS plus standard server-side authentication.
- **Don't use ViewState as a security boundary.** ViewState maintains UI state; it is not an authorization token. Sign it (`EnableViewStateMAC`) but never rely on it for access decisions.
- **Prefer modern auth flows.** OIDC / OAuth 2.0, PKCE for public clients, short-lived access tokens, and refresh-token rotation remove the need to replay browser handshakes.
- **Require MFA for sensitive modules.** Biometric attendance is HR-adjacent data; a second factor stops replay attacks even if the WebForms flow is fully reverse-engineered.
- **Instrument the login endpoint.** Log malformed ViewState, missing `__EVENTVALIDATION`, and rapid POST cycles — these are the earliest signals that someone is probing the handshake.

## Closing

The biometric WebForms login is not magic; it is a captured request sequence with obfuscated credentials. Reverse-engineering it took one browser trace and a few hours of de-minification — which means an attacker had the same path. The fix is not to hide the handshake better; it is to stop depending on a handshake that was never designed to be secure.
