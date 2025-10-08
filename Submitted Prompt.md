# WEBPAY — sBTC Payments Hub (POC)

**Definitive Architecture & Requirements**
*Status: Draft v1 (for review and sign‑off)*

---

## 1. Purpose & Scope

WEBPAY is a **hosted checkout for sBTC** with three surfaces:

1. **Public**: magic‑link invoice pages, redirect checkout (`/checkout/:storeId`).
2. **Merchant Control Panel**: POS (`/pos/:storeId`), stores, invoices, subscriptions, branding.
3. **Admin Control Panel**: tenants, API keys, feature flags, audit.

WEBPAY is **server‑rendered (SSR)** with **tiny client islands**. All reads/writes to persistence and chain bridging are delegated to the existing **Bridge (Node “bridge to Clarity”)** via **server‑to‑server** calls.
*View Engine: EJS.*

**Interfacing applications** (already built):

| App                  | Runs        | Responsibilities                                                 | External              |
| -------------------- | ----------- | ---------------------------------------------------------------- | --------------------- |
| **Bridge**           | Node        | Persistence, unsigned call builders, `u` mint, webhooks, pollers | Stacks RPC/API        |
| **Wallet (Connect)** | User device | Signs/broadcasts                                                 | Stacks RPC via wallet |

---

## 2. Non‑Negotiable Architecture Rules

1. **Browser → WEBPAY only.** The browser never calls Bridge. Bridge endpoints are private (no CORS for WEBPAY pages). All browser polling/streams go to WEBPAY endpoints (e.g., `/status/:invoiceId`); only WEBPAY calls Bridge upstream. Bridge endpoints may expose CORS for SDK/diagnostics; WEBPAY pages never use them.
2. **WEBPAY server → Bridge** for **all** reads & writes (adds `X-API-Key`, verifies `u`).
3. **No hybrid classes.** Server files never touch DOM; client files never import Express or secret‑bearing services.
4. **Magic‑link pages**: WEBPAY verifies `u` **server‑side**, then the page runs **Stacks Connect** using data from `u`. **No `/create-tx` in the browser.**
5. **Status updates**: the UI polls `GET https://example.webpay.com/status/:invoiceId`. On each poll, WEBPAY calls Bridge `GET /i/:invoiceId` and returns a normalized DTO. No SSE in this POC. Bridge emits the invoice‑paid webhook (HMAC). WEBPAY runs no pollers.
6. **Secrets never leave WEBPAY** (API keys, HMAC secrets, admin creds).
7. **SSR first**: pages render from server templates; JS islands are minimal and page‑scoped.
8. **Output**: HTML pages via SSR + JSON for BFF endpoints (never raw Bridge passthrough).

---

## 3. Module Breakdown (Server‑Side)

### 3.1 Express App & Routing

* **Public routes**: `/`, `/checkout/:storeId`, `/invoice/:invoiceId`, `/status/:invoiceId` (JSON poll), `/w/:storeId/:invoiceId`.
* **Merchant routes** (auth required): `/merchant/*` — stores, invoices, subscriptions, branding, API key issuance.
* **POS** (merchant tool): `/pos/:storeId` (top‑level route, merchant context).
* **Admin routes** (admin auth): `/admin/*` — tenants, users, keys, feature flags, audit.

**Rule on URL ownership**
**Any route that starts with `https://example.webpay.com/…` is implemented by WEBPAY.**
**All other routes referenced here are Bridge‑hosted; WEBPAY interfaces with them server‑to‑server.**

#### 3.1.1 Public surface

* **GET `https://example.webpay.com/`** — Root landing.
* **POST `https://example.webpay.com/checkout/:storeId`** — Checkout Redirect API (merchant → WEBPAY; then WEBPAY redirects shopper to the magic‑link).
* **GET `https://example.webpay.com/invoice/:invoiceId`** — Invoice page (SSR preview/details).
* **GET `https://example.webpay.com/status/:invoiceId`** — JSON poll for status (UI → WEBPAY).
* **GET `https://example.webpay.com/w/:storeId/:invoiceId`** — Magic‑link page (public). WEBPAY verifies `u` server‑side; on success, the page opens the wallet via Connect. (Distinct from `/invoice/...`; `/w/...` is the wallet‑opening page.)

#### 3.1.2 Merchant Console

* **GET `https://example.webpay.com/pos/:storeId`** — POS application entry (merchant tool).
* **GET `https://example.webpay.com/merchant/:storeId`** — Merchant Control Panel entry.
* **`https://example.webpay.com/merchant/*` (auth)** — Merchant SSR routes (stores, invoices, subscriptions, branding, keys).
  *(Paths are grouped as `/merchant/*`; specific subpaths aren’t enumerated.)*

#### 3.1.3 Admin Console

* **GET `https://example.webpay.com/admin`** — Admin Control Panel entry.
* **`https://example.webpay.com/admin/*` (admin auth)** — Admin SSR routes (tenants, users, keys, feature flags, audit).

#### 3.1.4 Subscriptions (public links)

* **GET `https://example.webpay.com/s/:storeId/:subscriptionId?u=…`** — Subscription Pay Link (direct mode).
* **GET `https://example.webpay.com/s/:storeId/:subscriptionId/manage?u=…`** — *Intended* merchant‑only cancel/manage. **POC note:** no auth yet; the route may be publicly reachable but is only surfaced inside the Merchant Console (UI‑gated). When auth lands, restrict to authenticated merchants.

### 3.2 View Layer (SSR)

* **Templates**: EJS (with `ejs-mate` layouts), Tailwind CSS.
* Delivers fully rendered HTML with minimal data blobs for islands (e.g., `window.__PAGE__ = { invoiceId, magicLink, returnUrl, connectConfig }`).

### 3.3 Domain Services (BFF)

* `BridgeClient` (server‑only): signs requests, sets `X-API-Key`, maps errors to friendly messages.
* `MagicLinkService`: parse & verify `u` (HMAC, TTL, store binding); resolve invoice context. Sole owner of `u` verification. `BridgeClient` does not verify `u`.
* `InvoiceService`: create invoice, read by id, compute payable, status mapping, emit server events.
* `SubscriptionService`: CRUD subscriptions, plan lookup.
* `StoreService`: CRUD stores, POS config, redirect rules.
* `BrandingService`: fetch/cache theme/logo from Bridge.
* `AuthService`: sessions for Merchant/Admin; CSRF; rate limiting.

**Output:** typed DTOs for controllers & views; never raw Bridge payloads.

### 3.4 Client Islands

Small, page‑scoped TypeScript modules. **No secrets. No direct Bridge calls.**

* **Magic‑link opener** (`/w/:storeId/:invoiceId`): initializes Stacks Connect using **server‑rendered Connect config** (`connectConfig`); enforces `postConditionMode: 'deny'` and sBTC FT post‑condition; **polls `GET https://example.webpay.com/status/:invoiceId`** while `status === 'unpaid'`.
* **Status strip** (invoice page): polls **`GET https://example.webpay.com/status/:invoiceId`** (WEBPAY) on an interval and renders status.
* **POS screen**: renders QR of the **magic‑link** and a Cancel button; **polls `GET https://example.webpay.com/status/:invoiceId`** while unpaid.

---

## 4. Orientative Folder Structure

```
/webpay
  /src
    /server                # Server‑only Node code (never imported by client)
      app.ts               # Express init, middlewares, error boundaries
      /routes              # Route files (thin)
        public.ts
        merchant.ts
        admin.ts
      /controllers         # Request→service orchestration (no DOM)
        public/
        merchant/
        admin/
      /services            # Domain/BFF services (Bridge adapters, magic‑link verify)
        adapters/
          BridgeClient.ts
        MagicLinkService.ts
        InvoiceService.ts
        SubscriptionService.ts
        StoreService.ts
        BrandingService.ts
        AuthService.ts
      /middlewares
        csp.ts
        auth.ts
        errorHandler.ts
      /infra               # logging, config, http client, metrics
        config.ts
        logger.ts
        http.ts
        metrics.ts
      /views               # EJS templates + partials (canonical path)
        /_partials
          header.ejs
          footer.ejs
          status-strip.ejs
          toasts.ejs
        /layouts
          base.ejs
        /public
          landing.ejs
          magic-link.ejs
          invoice.ejs
          subscription-pay.ejs
        /merchant
          layout-merchant.ejs
          dashboard.ejs
          invoices.ejs
          invoice-detail-drawer.ejs
          subscriptions.ejs
          subscription-detail-drawer.ejs
          settings.ejs
          api-keys.ejs
          pos.ejs
          subscription-manage.ejs
        /admin
          layout-admin.ejs
          admin-home.ejs
          stores.ejs
          keys.ejs
          token-config.ejs
          poller.ejs
          webhooks.ejs
        error.ejs
    /client                # Browser code (tiny islands; page‑scoped)
      /islands
        magic-link.ts
        status-strip.ts
        pos.ts
      /styles
        tailwind.css
    /shared                # Isomorphic types/utilities (no secrets)
      /types
        dto.ts
      /utils
        base64url.ts
    /scripts               # CI lint/grep guards
      verify-no-bridge-in-client.mjs
      check-csp.e2e.mjs
  /public                  # Static assets served at /static/*
    /css
      app.css              # Tailwind build output
```

---

## 5. The *magic‑link*

A **magic‑link** is a WEBPAY‑hosted HTTPS URL that opens the wallet for a specific invoice:

```
https://example.webpay.com/w/<storeId>/<invoiceId>?u=...(&return)
```

* The **`u` blob is produced and HMAC‑signed by Bridge**, and **verified by WEBPAY** before rendering the page.
* The **link string is constructed by Bridge** (it knows WEBPAY’s base URL), then returned to WEBPAY and surfaced to the merchant/UI.

#### What it serves

A super‑small HTML page that immediately runs Stacks **Connect** and calls the wallet with a **contract call** for `pay-invoice`. If the browser blocks auto‑open, it shows a single **“Open wallet”** button.

#### Where it’s used

* **Web checkout redirect:** merchant → WEBPAY → magic‑link page opens wallet.
* **POS QR:** the QR shown on the terminal is **exactly** the magic‑link.
* **Emails/subscriptions:** email contains the **magic‑link**. Users click it; the wallet opens and they pay.

> No separate “checkout‑link”. The UI that previews amount/branding/expiry can be the same page if desired, but the link we surface externally is always the **magic‑link**.

---

### 5.1 Magic‑link page example

**This page is served only after WEBPAY verifies `u` server‑side.** Client checks are defense‑in‑depth.

The **WEBPAY checkout page** (opened by the magic‑link):

1. Shows amount, USD snapshot, TTL countdown, brand from `public-profile`.
2. Calls **Connect** with the embedded `unsignedCall` from `u`.
3. Displays a **QR of the same magic‑link** (for device handoff), not a raw wallet URI.
4. UI polls **`GET https://example.webpay.com/status/:invoiceId`** → WEBPAY polls Bridge `GET /i/:invoiceId`.
5. Shows a timer for expiration.

```html
<!doctype html>
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>WEBPAY — Open your wallet</title>
<div id="ui" style="font:14px system-ui;padding:24px">Opening your wallet…</div>
<script type="module">
  import { request } from 'https://cdn.skypack.dev/@stacks/connect';

  const q = new URL(location.href).searchParams;
  const b64u = q.get('u') || '';
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');

  function hasFtPcDeny(uc) {
    const deny = uc.postConditionMode === 'deny';
    const ft = Array.isArray(uc.postConditions) &&
               uc.postConditions.some(pc => pc.type?.includes('ft') || pc.type === 'ft-postcondition');
    return deny && ft;
  }

  function parseU() {
    try {
      const data = JSON.parse(atob(b64));
      const now = Math.floor(Date.now()/1000);
      if (!data?.unsignedCall || !hasFtPcDeny(data.unsignedCall)) throw new Error('invalid-uc');
      if (typeof data.exp !== 'number' || data.exp < now) throw new Error('expired');
      return data;
    } catch {
      return null;
    }
  }

  const data = parseU();
  const ui = document.getElementById('ui');

  if (!data) {
    ui.textContent = 'This link is invalid or expired.'; // no wallet button
  } else {
    let opened = false;
    async function openWallet() {
      if (opened) return; opened = true;
      const uc = data.unsignedCall;
      const res = await request('stx_callContract', {
        contract: uc.contractId,
        functionName: uc.function,
        functionArgs: uc.args,
        postConditions: uc.postConditions,
        postConditionMode: 'deny',
        network: uc.network
      });
      const txid = res.txid || res.txId;
      ui.textContent = `Broadcasted: ${txid}`;
      const back = q.get('return');
      if (back) location.href = `${back}?txid=${encodeURIComponent(txid)}`;
    }

    openWallet().catch(() => {
      const b = document.createElement('button');
      b.textContent = 'Open wallet';
      Object.assign(b.style, { padding:'12px 16px', marginTop:'12px', borderRadius:'10px' });
      b.onclick = openWallet;
      ui.textContent = 'Ready to pay:';
      ui.appendChild(b);
    });
  }
</script>
```

**Before generating the checkout page**, WEBPAY must parse and validate `u`. If `u` is missing/invalid/expired → **render error UI and DO NOT open the wallet**.

1. **Require `u`** — if missing → **400** “Invalid link”.
2. **Decode + parse** — `u` is **base64url(JSON)**. Decode and `JSON.parse`. If parse fails → **400**.
3. **HMAC verification (anti‑tamper)** — JSON contains `sig` (HMAC‑SHA256). Compute:

   * `payload := JSON.stringify({ v, storeId, invoiceId, unsignedCall, exp })` (exact key order)
   * `mac := HMAC_SHA256(store.hmacSecret, payload)` (base64url)
   * Constant‑time compare with `sig`; mismatch → **403**.

* **Stability:** Use a stable/canonical stringify (or build the payload object in one literal) before HMAC to avoid key‑order drift.

  * *Provisioning:* WEBPAY holds the per‑store `hmacSecret` to verify `u`. Bridge also holds it to mint `u`. On rotate‑keys, both are updated.

4. **Path invariants** — `data.storeId === req.params.storeId` and `data.invoiceId === req.params.invoiceId`; else **400**.
5. **Expiry** — `nowSec := Math.floor(Date.now()/1000)`.

   * If `data.exp < nowSec` → **410 Gone** “Expired”.
   * If `data.exp - nowSec > 1800` → **400** “TTL too long”. *(TTL range is 120..1800s.)*
6. **Unsigned call shape (safety gate)**

   * `data.unsignedCall.function === "pay-invoice"`
   * `data.unsignedCall.postConditionMode === "deny"` (required)
   * `data.unsignedCall.postConditions` **includes at least one** FT post‑condition on the **payer** with **`willSendEq amountSats`** for the **sBTC** SIP‑010 asset id.
7. **Cross‑check against public DTO (fresh state)** — call Bridge `GET /i/:invoiceId` and verify:

   * `status === 'unpaid'` (reject `paid|expired|canceled` → **409**)
   * `amountSats` equals the FT PC amount
   * `quoteExpiresAt ≥ now` (defense‑in‑depth with step 5)
8. **Network** — `unsignedCall.network` must match deployment (`mainnet`/`testnet`) served by this WEBPAY instance; else **400**.

**On any validation failure, render `error.ejs` and set the corresponding HTTP status (400/403/409/410).**

**Only if all checks pass**, render the page and immediately open the wallet via Connect:

```ts
await request('stx_callContract', {
  contract: data.unsignedCall.contractId,
  functionName: data.unsignedCall.function,
  functionArgs: data.unsignedCall.args,
  postConditions: data.unsignedCall.postConditions,
  postConditionMode: 'deny',
  network: data.unsignedCall.network
});
```

**Client‑side guard (defense‑in‑depth)** — before calling Connect, the page re‑checks `u` locally (decode/parse/expiry; `postConditionMode === 'deny'`; presence of FT PC). If any check fails → show **invalid/expired** with **no** “Open wallet” button.

**`u` payload (signed JSON, base64url)**

```json
{
  "v": 1,
  "storeId": "store_abc",
  "invoiceId": "inv_8x3...",
  "unsignedCall": {
    "contractId": "SP...webpay",
    "function": "pay-invoice",
    "args": ["0x...invoiceId", "u25000"],
    "postConditions": [
      {
        "type": "ft-postcondition",
        "address": "<TX_SENDER or payerPrincipal>",
        "asset": "SP...sbtc-token::sbtc",
        "condition": "eq",
        "amount": "25000"
      }
    ],
    "postConditionMode": "deny",
    "network": "mainnet"
  },
  "exp": 1737324800,
  "sig": "<base64url HMAC-SHA256 over JSON.stringify({v,storeId,invoiceId,unsignedCall,exp})>"
}
```

---

### 5.2 Merchant → WEBPAY “Checkout Redirect API”

**Purpose:** a merchant starts a payment without holding WEBPAY/Bridge credentials.

**Route (public; no merchant secret in browser; caller = shopper’s browser):**

`POST /checkout/:storeId`

**Body (JSON or form‑encoded):**

```json
{
  "amount_sats": number,
  "ttl_seconds": number,         // 120..1800
  "memo": string,
  "orderId": string?,            // optional idempotency
  "payerPrincipal": string?,     // optional: if known by the merchant site
  "return": string?              // optional: absolute URL to return to after broadcast
}
```

**Response:** WEBPAY returns **302** to the shopper → `Location: magicLink`.

**WEBPAY server behavior:**

1. Validate basic shape (amount>0; TTL in [120..1800]).
2. **Server‑to‑server** call to Bridge: `POST /api/v1/stores/:storeId/prepare-invoice` with the stored per‑store `X-API-Key`.
3. Expect `{ invoice, magicLink, unsignedCall }` from Bridge.
4. **302 Redirect** shopper to `magicLink`.

> From the shopper’s perspective: Merchant → WEBPAY `/checkout/:storeId` → **redirect** to magic‑link → wallet opens.

```
POST /checkout/store_abc HTTP/1.1
Content-Type: application/json

{"amount_sats":25000,"ttl_seconds":900,"memo":"Order #123","payerPrincipal":"SP3...","return":"https://merchant.tld/thanks"}

HTTP/1.1 302 Found
Location: https://example.webpay.com/w/store_abc/inv_8x3...?u=...&return=https%3A%2F%2Fmerchant.tld%2Fthanks
```

---

## 6. Bridge API (called by WEBPAY)

> All endpoints below are **hosted by Bridge**. WEBPAY is their caller (with `X-API-Key` where required). Admin/Merchant consoles in WEBPAY are **just UIs** that drive these endpoints.

### 6.1 Key material provisioning (Bridge)

* **Rotate keys (admin/merchant)**

  * `POST /api/admin/stores/:storeId/rotate-keys` → `{ apiKey, hmacSecret }` (one‑time reveal).
  * `POST /api/v1/stores/:storeId/rotate-keys` (optional).
    WEBPAY stores both **apiKey** (to call Bridge) and **hmacSecret** (to **verify `u`** on magic‑link).

### 6.2 `POST /api/v1/stores/:storeId/prepare-invoice` (Bridge)

**Host:** Bridge. **Caller:** WEBPAY server (never the merchant browser). Returns `{ invoice, magicLink, unsignedCall }`. Bridge **mints `u`** and **builds the magic‑link** string.

*These pre‑creation gates are enforced in Bridge. WEBPAY and the magic‑link page only consume the payload.*

* `magicLink` is **constructed by Bridge**, pointing to WEBPAY `/w/...` with a freshly signed `u`.
* `unsignedCall` is what WEBPAY validates and what the page passes to Connect.

Validate inputs (amount>0; TTL ∈ [120..1800]). Bridge persists the invoice as unpaid with `quoteExpiresAt = now + ttl` and returns `{ invoice, magicLink, unsignedCall }`.

```json
{
  "invoice": {
    "invoiceId": "inv_8x3…",
    "storeId": "store_abc",
    "status": "unpaid",
    "amountSats": 25000,
    "usdAtCreate": "17.19",
    "quoteExpiresAt": "2025-09-18T12:34:56Z",
    "merchantPrincipal": "SPxxxxx",
    "memo": "Order #123"
  },
  "magicLink": "https://example.webpay.com/w/<storeId>/<invoiceId>",
  "unsignedCall": {
    "contractId": "SPxxxx.webpay",
    "function": "pay-invoice",
    "args": ["0x…invoiceId", "u25000"],
    "postConditions": [
      {
        "type": "ft-postcondition",
        "address": "<TX_SENDER or payerPrincipal>",
        "asset": "<SBTC_CONTRACT>::sbtc",
        "condition": "eq",
        "amount": "25000"
      }
    ],
    "postConditionMode": "deny",
    "network": "mainnet"
  }
}
```

> `magicLink` goes into **QR**, **redirects**, and **emails**. `unsignedCall` feeds `@stacks/connect`.

### 6.3 `GET /i/:invoiceId`

**Host:** Bridge. **Caller:** WEBPAY server only (no browser access, no CORS).

WEBPAY pages poll **`GET https://example.webpay.com/status/:invoiceId`**; WEBPAY then calls Bridge **`GET /i/:invoiceId`** upstream and returns a normalized DTO.

```json
{
  "invoiceId": "inv_8x3…",
  "idHex": "e3a1…9bc0",
  "storeId": "store_abc",
  "amountSats": 25000,
  "usdAtCreate": "17.19",
  "quoteExpiresAt": "2025-09-18T12:34:56Z",
  "merchantPrincipal": "SP3…",
  "status": "unpaid",
  "payer": "SP2…",
  "txId": "0xabc…",
  "memo": "Order #123",
  "subscriptionId": "sub_…",
  "createdAt": "2025-09-18T12:00:01Z",
  "refundAmount": 1000,
  "refundTxId": "0xdef…",
  "store": { "displayName": "Acme", "logoUrl": "https://…", "brandColor": "#FF7A00" }
}
```

---

## 7. Canonical flows

### 7.1 A) Merchant web checkout (redirect)

#### 7.1.1 Sequence

1. **Customer** clicks **Pay with sBTC** on the merchant site.
2. Shopper’s browser **POSTs to `https://example.webpay.com/checkout/:storeId`** (form or fetch; no secrets).

```
POST https://example.webpay.com/checkout/:storeId
Content-Type: application/json
{
  "amount_sats": 25000,
  "ttl_seconds": 900,
  "memo": "Order #123",
  "orderId": "123",
  "payerPrincipal": "SP..."
}
```

3. **WEBPAY server** calls Bridge (server‑to‑server): `POST /api/v1/stores/:storeId/prepare-invoice` (with stored `X-API-Key`).

**Bridge response**

```json
{
  "invoice": {
    "invoiceId": "inv_8x3...",
    "storeId": "store_abc",
    "status": "unpaid",
    "amountSats": 25000,
    "usdAtCreate": "17.19",
    "quoteExpiresAt": "2025-09-18T12:34:56Z",
    "merchantPrincipal": "SP...",
    "memo": "Order #123"
  },
  "magicLink": "https://example.webpay.com/w/store_abc/inv_8x3...?u=...&return=https%3A%2F%2Fmerchant.tld%2Fthanks",
  "unsignedCall": { /* same shape as in §5 — u payload */ }
}
```

4. WEBPAY responds **302** to the shopper → redirects to `magicLink`.
5. **WEBPAY magic‑link page** validates `u`, then calls `request('stx_callContract', …)` (wallet opens). On broadcast, show **Broadcasted** and, if `return=` was present in the magic‑link, redirect to it with `?txid=...`.
6. **UI** polls `GET https://example.webpay.com/status/:invoiceId` → WEBPAY calls Bridge `GET /i/:invoiceId` at every UI poll; Bridge emits the `invoice-paid` webhook (HMAC).

**Notes**

* **Fees/nonce** previews (for UX) can be computed using your node: `GET /v2/accounts/{principal}` and `POST /v2/fees/transaction`.

#### 7.1.2 Node.js calls consumed by this operation

##### 7.1.2.1 A1. Merchant creates an invoice

**WEBPAY action:** Merchant server hits WEBPAY to prepare an invoice, then 302‑redirects shopper to `magicLink`.

**Bridge interface:** `POST /api/v1/stores/:storeId/prepare-invoice`

**Request (from merchant → WEBPAY):**

* `amount_sats` (number) — from merchant order.
* `ttl_seconds` (120..1800) — from merchant config/UI.
* `memo` (string) — from merchant order.
* `orderId` (string, optional) — idempotency key.
* `payerPrincipal` (string, optional) — if merchant knows payer (locks FT PC principal).

**Response (WEBPAY → merchant) and usage:**

* `invoice` DTO → merchant may store.
* `magicLink` (e.g., `https://example.webpay.com/w/<storeId>/<invoiceId>?u=...&return=...`) → merchant **redirect target** and **QR content**.
* `unsignedCall` → exact spec the magic‑link page passes to Connect (serialized args + FT PC + `postConditionMode:'deny'`).

##### 7.1.2.2 A2. Shopper lands on the magic‑link page

**WEBPAY action:** the page itself opens the wallet via Connect with the embedded unsigned call.

**Bridge interface:** **None** (page uses `u=`; no fetch).

##### 7.1.2.3 A3. Status updates after broadcast

**WEBPAY action:** Any UI (page, POS, merchant) polls `GET https://example.webpay.com/status/:invoiceId`.

**Bridge interface:** `GET /i/:invoiceId`

**Response (WEBPAY → client):** DTO with `status`, `txId`, `payer`, branding `store` fields.

---

### 7.2 B) POS (terminal/app)

* Step 1: Clerk enters amount in **WEBPAY POS**; WEBPAY → Bridge `POST /api/v1/stores/:storeId/prepare-invoice` (short TTL).
* Step 2: Bridge returns `{ invoice, magicLink, unsignedCall }`.
* Step 3: WEBPAY renders **QR = magic‑link**. Customer scans → lands on WEBPAY magic‑link page → Connect opens with pre‑minted `u`.
* Step 4: POS polls WEBPAY `GET https://example.webpay.com/status/:invoiceId` until `paid`. (WEBPAY polls Bridge `GET /i/:invoiceId` upstream.)

> POS runs on **WEBPAY**. Only WEBPAY server uses the store `X-API-Key` to call Bridge; never expose the key to browsers or devices.

#### 7.2.1 POS architecture — detailed

**Actors**

* **Clerk on POS device** (your app)
* **WEBPAY** (your server)
* **Customer’s wallet** opened via **Connect**
* **Stacks infra** (Node RPC + Blockchain API) for reads/broadcast/confirmations

**Golden rule:** POS shows a **QR of the magic‑link** (`https://example.webpay.com/w/<storeId>/<invoiceId>?u=...&return=`). The wallet is only opened **from that page** via Connect; POS never shows a custom wallet URI.

#### 7.2.2 Happy path (sequence + data)

**App entry:** `GET https://example.webpay.com/pos/:storeId`

1. **Clerk enters amount** in WEBPAY‑hosted POS UI (merchant context) and submits.
2. **WEBPAY server → Bridge**: `POST /api/v1/stores/:storeId/prepare-invoice` (short TTL) using the store’s API key.

```http
POST /api/v1/stores/:storeId/prepare-invoice
Content-Type: application/json
X-API-Key: <merchant key>
{
  "amount_sats": 75000,
  "ttl_seconds": 300,
  "memo": "POS #7 sale",
  "orderId": "POS7-2025-09-19-001"
}
```

**Bridge response**

```json
{
  "invoice": {
    "invoiceId": "inv_8x3...",
    "storeId": "store_abc",
    "status": "unpaid",
    "amountSats": 75000,
    "usdAtCreate": "51.49",
    "quoteExpiresAt": "2025-09-19T11:22:33Z",
    "merchantPrincipal": "SP....",
    "memo": "POS #7 sale"
  },
  "magicLink": "https://example.webpay.com/w/<storeId>/<invoiceId>...",
  "unsignedCall": {
    "contractId": "SP....webpay",
    "function": "pay-invoice",
    "args": ["0x<invoiceIdHex>", "u75000"],
    "postConditions": [
      { "type": "ft-postcondition", "address": "<TX_SENDER>", "asset": "SP...sbtc-token::sbtc", "condition": "eq", "amount": "75000" }
    ],
    "postConditionMode": "deny",
    "network": "mainnet"
  }
}
```

3. **WEBPAY renders the QR = `magicLink`**. Customer scans → lands on the magic‑link page → wallet opens via Connect using the embedded `u`.
4. **Polling & completion:** POS polls `GET https://example.webpay.com/status/:invoiceId` until terminal status.

   * On `paid` → stop → show Paid ✓ (`txId`) → *New sale*.
   * On `expired` or `canceled` → stop → show Not paid → *Create new invoice* (prefill).
   * POS never relies on wallet callbacks; **status** is the source of truth.

#### 7.2.3 POS UI spec

* **New Sale**

  * Amount input (sats or fiat with preview)
  * TTL picker (default 2–5 min)
  * **Create** → calls prepare‑invoice; **renders magic‑link QR** + countdown + cancel button
  * Status strip: *Awaiting scan → Wallet opened (optional) → Broadcast seen → Paid ✓*
  * On expiry, offer **Create new invoice** (same amount)

* **End of transaction**

  * Paid → big Paid ✓, short `txId`, sound cue, *New sale* button
  * Not paid (Expired/Canceled) → status banner, *Create new invoice* (prefill)

* **Cancel option** (merchant)

  * Button near the QR: `POST /api/v1/stores/:id/invoices/:invoiceId/cancel/create-tx` (preferred on‑chain) or DTO fallback; after cancel, public builders for this invoice must refuse.

#### 7.2.4 Failure & edge cases

* **Expired before payment** — Magic‑link page shows **Expired**; CTA: “Ask clerk to regenerate”. POS flips to **Expired**; button: **New invoice**.
* **Customer never opened wallet / device issue** — POS continues polling; on TTL hit status becomes **Expired**. Magic‑link page keeps an **Open wallet** fallback.
* **Broadcast pending** — POS continues polling `/status/:invoiceId`; optionally show “Pending…” via Blockchain API.
* **Refunds / cancels (post‑sale)** — From the **Merchant dashboard**. POS may expose “Refund last sale” (unsigned `refund` → Connect).

> **Note:** Cancel is available in POS and Merchant Console only; the public magic‑link page does **not** expose a cancel action.

#### 7.2.5 Networking, auth, CORS

* POS is a merchant‑context client to WEBPAY (cookie/session/JWT when auth is added).
* API keys never appear in the browser. WEBPAY adds `X-API-Key` on server‑to‑server calls to Bridge.
* **All wallet opens happen on the magic‑link page via Connect** — never directly from POS.

#### 7.2.6 Why this is robust for POS

* **One QR type** (the magic‑link) keeps the terminal simple and multi‑wallet compatible.
* **Wallet UX** is delegated to Connect; FT post‑conditions + **Deny** mode provide safety.

#### 7.2.7 Minimal POS pseudo‑code

```ts
// create (browser → WEBPAY; WEBPAY calls Bridge with X-API-Key server-side)
const res = await fetch(`https://example.webpay.com/merchant/stores/${storeId}/prepare-invoice`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ amount_sats, ttl_seconds, memo })
});
const { invoice, magicLink } = await res.json();
showQR(magicLink);
startCountdown(invoice.quoteExpiresAt);

// poll (browser → WEBPAY; WEBPAY polls Bridge /i/:invoiceId upstream)
const poll = setInterval(async () => {
  const dto = await fetch(`https://example.webpay.com/status/${invoice.invoiceId}`).then(r => r.json());
  if (dto.status === 'paid') { clearInterval(poll); beepGreen(); showPaid(dto.txId); }
  if (dto.status === 'expired' || dto.status === 'canceled') { clearInterval(poll); showExpired(); }
}, 1200);

// cancel (operator) — preferred on-chain path with unsigned cancel from WEBPAY
async function cancelInvoice() {
  const r = await fetch(`https://example.webpay.com/merchant/stores/${storeId}/invoices/${invoice.invoiceId}/cancel/create-tx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });

  if (r.ok) {
    const data = await r.json(); // { unsignedCall } or { canceled: true }
    if (data.unsignedCall) {
      const uc = data.unsignedCall;
      const res = await request('stx_callContract', {
        contract: uc.contractId,
        functionName: uc.function,
        functionArgs: uc.args,
        postConditions: uc.postConditions,
        postConditionMode: 'deny',
        network: uc.network
      });
      console.log('Cancel broadcasted:', res.txid || res.txId);
    } else if (data.canceled) {
      showExpired();
    }
  } else {
    const f = await fetch(`https://example.webpay.com/merchant/stores/${storeId}/invoices/${invoice.invoiceId}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (f.ok) showExpired();
  }
}
```

### 7.3 C) Subscriptions

#### 7.3.1 Subscription Pay page (direct mode)

**Route:** `GET /s/:storeId/:subscriptionId?u=…`
**Purpose:** Open wallet to execute `pay-subscription` when due.

`u` for subscription **pay** and **manage** links is **created and signed by Bridge**; links are **hosted by WEBPAY** under `/s/...` and validated like invoice links.

* **Collection mode:** **invoice‑mode**. Subscriptions generate periodic **invoices**; customers pay them via the **same magic‑link flow** (see §5, §6.2, §6.3).
* **Emailing:** send **magic‑link** on subscription invoice creation; no extra email management (POC scope).

#### 7.3.2 Merchant Console — Subscriptions

WEBPAY calls **Bridge** endpoints; the UI calls **WEBPAY** only. Responses include `magicLink` + `unsignedCall` minted by Bridge.

* **Index:** columns = Subscriber, Amount (sats), Interval (blocks), Status, Next due, Last billed, Mode (always `invoice`). Filters = Status, Next‑due window, text search.

* **Create Subscription (modal):** `POST /api/v1/stores/:storeId/subscriptions` → toast “Subscription created”.

* **Row actions:**

  * **Generate invoice now** → `POST /api/v1/stores/:storeId/subscriptions/:id/invoice` `{ ttl_seconds, memo? }` → success sheet with **Amount**, **Expires**, **Copy Link**, **Send Email**.
  * **Send email** → WEBPAY emailer with returned **magicLink**.
  * **Cancel subscription** → `POST /api/v1/stores/:storeId/subscriptions/:id/cancel` → may return unsigned cancel (sign via Connect); on success mark **Cancelled**.
  * **Details drawer** → schedule/history/linked invoices (with **Copy Link** and **Open invoice**).

* **Manage Link**: `GET /s/:storeId/:subscriptionId/manage?u=…` — intended merchant‑only; **POC:** UI‑gated, not linked publicly; enforce with auth later.

---

## 8. Admin Console

All **Admin endpoints** (`/api/admin/...`) are Bridge‑hosted. The WEBPAY Admin UI is a client. The **poller** and **webhook dispatcher** run in Bridge.
**Console entry:** `GET https://example.webpay.com/admin`

### 8.1 Shop Management Flows

**Create store (idempotent) + list**

* `POST /api/admin/stores` body: `{ principal, name, display_name, logo_url, brand_color, allowed_origins, webhook_url }`
* `GET /api/admin/stores` (on 409 to resolve idempotency)

**Activate / Deactivate store**

* `PATCH /api/admin/stores/:storeId/activate` body: `{ active: true|false }` → `{ active }`
* Effect: when **inactive**, builders (e.g., `/create-tx`) return 4xx; on‑chain `pay-invoice` aborts. Magic‑link may still open wallet; surface reason after confirm.

### 8.2 Admin Functions

**Admin bootstrap (on‑chain)**

1. `POST /api/admin/bootstrap` → `{ call }` (unsigned).
2. Broadcast via wallet (Connect). Treat `abort_by_response u1` as idempotent success.

**Rotate API/HMAC keys**

* Admin: `POST /api/admin/stores/:storeId/rotate-keys` → 1st call returns `{ apiKey, hmacSecret }`; subsequent calls do not re‑expose.
* Merchant (optional): `POST /api/v1/stores/:storeId/rotate-keys`.

> On rotate, WEBPAY stores both: `apiKey` (to call Bridge) and `hmacSecret` (to verify `u`). Bridge stores `hmacSecret` to mint `u`.

**Set sBTC token (required before builders work)**

* `POST /api/admin/set-sbtc-token` `{ contractAddress, contractName }` → `{ call }` (unsigned) → sign in wallet.

**On‑chain sync helper (admin)**

* `POST /api/admin/stores/:storeId/sync-onchain` → `{ calls: UnsignedCall[] }`

**Poller controls & admin logs**

* `GET /api/admin/poller` → `{ running, lastRunAt, lastHeight, lastTxId, lagBlocks }`
* `POST /api/admin/poller/restart` → `{ running }`
* `GET /api/admin/webhooks?status=all|failed&storeId=…`
* `POST /api/admin/webhooks/retry` `{ webhookLogId }`

---

## 9. Merchant Console

The WEBPAY Merchant UI calls WEBPAY endpoints; the WEBPAY server calls Bridge `/api/v1/...` using a server‑side session that carries the store’s **API key** (never exposed to browsers).
**Console entry:** `GET https://example.webpay.com/merchant/:storeId`

### 9.1 Private profile & branding (incl. CORS & webhook)

* `GET /api/v1/stores/:storeId/profile`
* `PATCH /api/v1/stores/:storeId/profile` `{ displayName, brandColor, allowedOrigins, webhookUrl }`
* Public preview: `GET /api/v1/stores/:storeId/public-profile`

### 9.2 Invoice Management

**Manual Invoice (dashboard DTO path)**

```
POST /api/v1/stores/:storeId/prepare-invoice
→ { invoice, magicLink, unsignedCall }
```

**Invoice Ledger — one table, state‑driven actions**

| Status     | Actions (row)                                          |
| ---------- | ------------------------------------------------------ |
| `unpaid`   | Copy Link · Open Checkout · **Cancel** · (POS) Show QR |
| `paid`     | **Refund** (drawer) · Print/Receipt · View Tx          |
| `expired`  | Create New (prefill) · Archive                         |
| `canceled` | —                                                      |

* **Cancel unpaid** — preferred: `POST /api/v1/stores/:storeId/invoices/:invoiceId/cancel/create-tx` → sign via Connect. Fallback: `POST /api/v1/stores/:storeId/invoices/:invoiceId/cancel` → `{ canceled: true }`.
* **Refunds** — `POST /api/v1/stores/:storeId/refunds/create-tx` `{ invoiceId, amount_sats, memo }` → unsigned `refund-invoice`.
* **Listings & details** — `GET /api/v1/stores/:storeId/invoices?status=…` · `GET /api/v1/stores/:storeId/invoices/:invoiceId`.

### 9.3 Refunds (partial / full)

Rules (contract‑enforced, surfaced in UI): must be paid; amount ≤ remaining; correct token (sBTC). On success, reflect `refundAmount`; webhook `invoice-refunded` may fire (HMAC).

### 9.4 Webhooks — merchant logs

* `GET /api/v1/stores/:storeId/webhooks`

---

## 10. Public Builder & Checkout (shared UI)

These endpoints are **Bridge‑hosted** for SDK/diagnostics. **WEBPAY magic‑link pages never call them.** WEBPAY starts checkout via **`POST https://example.webpay.com/checkout/:storeId`** and redirects to the magic‑link.

* **Bridge builder:** `POST /create-tx` `{ invoiceId, payerPrincipal }` → unsigned `pay-invoice`
  • Bad/unknown UUID → 4xx
  • **Expired/Cancelled/Inactive** → **409 invalid_state**
  • CORS preflight allowed (`OPTIONS /create-tx`)

* **Wallet & fees:** Wallet opens via Connect and returns `txId` upon broadcast. Fee/nonce estimates via Node RPC to improve totals UX.

> To start checkout via WEBPAY, merchants call **WEBPAY**: `POST https://example.webpay.com/checkout/:storeId` with `{ amount_sats, ttl_seconds, memo, orderId?, payerPrincipal? }`. WEBPAY calls Bridge `prepare-invoice` and redirects to the **magic‑link**.

---

## 11. Subscriptions (invoice‑mode + direct)

### 11.1 Subscriptions — links & UI

**Pay Link**
`https://example.webpay.com/s/<storeId>/<subscriptionId>?u=...`

* `u` is a short‑lived, signed blob with the prepared **`pay-subscription`** call (when due).
* Page: validate `u` → **Open wallet** via Connect → show result. If **not due**, show **Not due yet** and **next due** time.

**Manage Link (cancel)**
`https://example.webpay.com/s/<storeId>/<subscriptionId>/manage?u=...`
Exposed inside the Merchant Console; **POC:** publicly reachable but UI‑gated; requires merchant auth once implemented.

---

# Views & Templates Specs

### A.1 SSR boot (app.ts)

```ts
// app.ts
import express from 'express';
import path from 'node:path';
import ejsMate from 'ejs-mate';

app.engine('ejs', ejsMate);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use('/static', express.static(path.join(__dirname, '..', '..', 'public')));
```

### A.2 Branding Profile Injection (MUST)

Every rendered view **must** receive **branding** props sourced server‑side before render:

* For **public pages**: `GET /api/v1/stores/:storeId/public-profile` (WEBPAY → Bridge) → fields used: `displayName`, `logoUrl`, `brandColor`, `supportEmail`, `supportUrl`.
* For **merchant/admin** pages: `GET /api/v1/stores/:storeId/profile` (or admin aggregates) → at minimum `displayName`, `brandColor`; include `logoUrl` if available.

**Base layout** sets:

* CSS variables: `--brand: <brandColor || #111827>` (fallback slate‑900); derive shades as needed.
* Header: Logo (if `logoUrl`), else initial badge; Merchant name.
* Footer: Support link/email if provided.

> **Rule:** No page renders without a branding object; if fetch fails, the controller provides a safe default (neutral theme + generic name) and logs a warning.

> **Security note:** Coerce/sanitize `brandColor` server-side to `#[0-9A-Fa-f]{6}` (or reject) to prevent style injection; fall back to a neutral color when invalid.

### A.3 Tailwind, Typography & Components (MUST)

Use Tailwind utilities.
Headings: `text-2xl` (page), `text-xl` (section), `text-lg` (drawer).
Buttons: primary `bg-[color:var(--brand)] text-white rounded-2xl px-4 py-2`; destructive `bg-red-600 text-white rounded-2xl px-4 py-2`.
Cards: `rounded-2xl shadow-sm ring-1 ring-black/5 bg-white`.
Inputs: `border rounded-xl px-3 py-2 focus:ring-2 focus:ring-[color:var(--brand)]`.
Layouts: `max-w-3xl` public; `max-w-6xl` consoles.

**Build & static:** Tailwind builds to `public/css/app.css` (served at `/static/css/app.css`). **DoD:** `GET /` returns HTML referencing `/static/css/app.css` (200).

### A.4 Security & CSP (MUST)

Strict CSP; islands are page‑scoped scripts with hashes.
**CSRF** on merchant/admin POST forms only. Exempt public endpoints: `/checkout/:storeId`, `/status/:invoiceId`, `/w/*`, `/s/*`.

### A.5 Hydration Contract (MUST)

Each page that needs client behavior exposes `window.__PAGE__` before island scripts load.

```html
<script>
  window.__PAGE__ = <%- JSON.stringify(hydration || {}) %>;
</script>
```

**Never** include secrets. Islands read from `window.__PAGE__` only.
**Canonical hydration:** `{ invoiceId, magicLink, returnUrl, connectConfig? }`.

### A.6 Error Rendering (MUST)

* `error.ejs` exists and is used by the error middleware.
* Shows brand header + a friendly message + optional `error.code`.
* Never exposes stack traces in production.

---

## B. Public Surface Templates

### Magic Link — `GET /w/:storeId/:invoiceId?u=...(&return=...)`

**View**: `public/magic-link.ejs`
**Purpose**: Validate `u` server‑side, render a minimal page that immediately opens the wallet via Connect, and show state while polling status.

**Server validations (MUST, prior to render)** — see §5.1 steps 1–8.

**Props to view**: `branding`; `invoice` subset `{ invoiceId, amountSats, usdAtCreate, quoteExpiresAt, memo }`; `magicLink` (Pay Now Button); `returnUrl` (optional); `hydration: { invoiceId, magicLink, returnUrl?, connectConfig? }`.

**HTTP caching (MUST):** `Cache-Control: no-store, max-age=0`, `Pragma: no-cache`.

**UI contents (MUST)**: Amount, USD snapshot, Memo, Countdown, **QR = magic‑link**, Status strip, fallback **Open wallet** button.

**Islands**: `magic-link.ts` (Connect call using `u`; draws QR of the **current page URL**); `status-strip.ts` (polls `/status/:invoiceId`).

---

## C. Merchant Console Templates

**Base path:** `/merchant/:storeId`
**View**: `merchant/dashboard.ejs`

**Data**:

* High‑level metrics (optional in POC): count of unpaid/paid today, last invoices, upcoming subscriptions.

**UI**:

* KPI cards, recent items list, links to Invoices/Subscriptions.

---

### C.2 Invoices Ledger — `GET /merchant/:storeId/invoices`

**View**: `merchant/invoices.ejs`

**Data** (via WEBPAY → Bridge):

* List endpoint `GET /api/v1/stores/:storeId/invoices?status=…` (server-side fetch with filters).
* Per-row minimum fields: `invoiceId, createdAt, amountSats, usdAtCreate, status, txId?, memo, subscriptionId?`.

**UI**:

* Filters: status multi-select, date range, search by ID/memo.
* Table columns: *Invoice ID* · *Memo* · *Amount (sats)* · *USD at create* · *Created* · *Status* · *Tx* · *Actions*.
* Row actions by status:

  * `unpaid`: **Copy Link** · **Open Checkout** (opens `/w/...`) · **Cancel** · **Show QR** (POS style).
  * `paid`: **Refund** · **View Tx** · **Print/Receipt**.
  * `expired`: **Create New (prefill)** · **Archive**.
  * `canceled`: —
* **Invoice detail drawer**: `merchant/invoice-detail-drawer.ejs` with full DTO, history/webhooks summary.

**Refund flow (drawer)**:

* UI collects `{ amount_sats, memo }`.
* WEBPAY calls `POST /api/v1/stores/:storeId/refunds/create-tx` → unsigned `refund-invoice` → open wallet via Connect (island).
* Status updates reflected in ledger after broadcast.

**Cancel flow**:

* Preferred: `POST /api/v1/stores/:storeId/invoices/:invoiceId/cancel/create-tx` → sign via Connect.
* Fallback: `POST /api/v1/stores/:storeId/invoices/:invoiceId/cancel` → `{ canceled:true }`.

**DoD**:

* Table renders with at least one row and correct actions per status.

---

### C.3 Subscriptions Ledger — `GET /merchant/:storeId/subscriptions`

**View**: `merchant/subscriptions.ejs`

**Data** (via WEBPAY → Bridge):

* List fields: *Subscriber principal*, *Amount (sats)*, *Interval (blocks)*, *Status (Active/Cancelled)*, *Next due*, *Last billed*, *Mode (always `invoice`)*.

**UI**:

* Filters: Status, Next-due window (Overdue / Due soon / Scheduled), Text search.
* Row actions:

  * **Generate invoice now** → `POST /api/v1/stores/:storeId/subscriptions/:id/invoice` `{ ttl_seconds, memo? }`.
  * **Send email** → triggers WEBPAY emailer with the returned **magicLink**.
  * **Cancel subscription** → `POST /api/v1/stores/:storeId/subscriptions/:id/cancel` (may return unsigned cancel to sign via Connect).
  * **Details drawer** → schedule, history, linked invoices (with **Copy Link** and **Open invoice**).
  * **Manage subscription** (merchant-only) → renders `merchant/subscription-manage.ejs`.

**DoD**:

* Row action *Generate invoice now* produces a success sheet with **Amount**, **Expires**, **Copy Link**, **Send Email**.

---

### C.4 Settings (Branding/Profile) — `GET /merchant/:storeId/settings`

**View**: `merchant/settings.ejs`

**Data**:

* `GET /api/v1/stores/:storeId/profile` (server-side fetch) + live **public preview** using `GET /api/v1/stores/:storeId/public-profile`.

**UI**:

* Form: `{ displayName, brandColor, allowedOrigins, webhookUrl }`.
* Live preview panel renders **the same header/footer** components as public pages with the current inputs applied (client-only preview; no save yet).
* Save → `PATCH /api/v1/stores/:storeId/profile`.

**DoD**:

* Editing brand color updates preview instantly; saving persists and page reload shows updated brand.

---

### C.5 API Keys (Rotate) — `GET /merchant/:storeId/keys`

**View**: `merchant/api-keys.ejs`

**Data**:

* Buttons wired to WEBPAY server actions that call Bridge:

  * `POST /api/v1/stores/:storeId/rotate-keys` (or admin variant) → `{ apiKey, hmacSecret }` **one-time reveal**.

**UI**:

* Dangerous-area card with explicit warnings.
* On success: masked fields with **Copy** buttons; persistent note that secrets won’t be shown again.

**DoD**:

* After reveal, leaving the page and returning shows secrets **hidden**.

---

### C.6 POS — `GET /pos/:storeId`

**View:** `merchant/pos.ejs` (under `src/server/views`)
**Purpose:** Merchant-facing POS to create a short-TTL invoice, display **QR = magic-link**, poll status, and allow operator cancel.

**Props (server → view):**

* `branding` (from `GET /api/v1/stores/:storeId/profile`)
* `storeId` (from route param)
* Optional UI defaults: `{ defaultTtlSeconds, defaultAmountSats }`

**Hydration (`window.__PAGE__`):**

```ts
{ storeId: string }
```

*(POS islands never include secrets or Bridge data.)*

**Islands:**

* `pos.ts` — handles create/cancel flows and QR rendering.
* `status-strip.ts` — reused status bar that polls `/status/:invoiceId`.

**UI (SSR skeleton):**

* **New Sale card**

  * Inputs: **Amount (sats)**, Tip (%) or absolute (defaults to 0, should be easily skippable)
  **TTL** (default 2–5 min) and **Memo (text)** should be defaultet (300 seconds, "payment to <merchant name> <date>)
  * **Create** button (disabled while submitting)

* **Payment card** (shown after create)
  * **QR of `magicLink`** (exact string returned by WEBPAY → Bridge)
  * Invoice info: `invoiceId`, amount, memo
  * **Countdown** to `quoteExpiresAt`
  * **Status strip** (polls `/status/:invoiceId`)
  * **Cancel** button (operator)

**Interactions (browser → WEBPAY only):**

1. **Create invoice**
   * `POST /merchant/stores/:storeId/prepare-invoice` with `{ amount_sats, ttl_seconds, memo }`
   * **WEBPAY server** calls Bridge `POST /api/v1/stores/:storeId/prepare-invoice` with `X-API-Key`
   * Response `{ invoice, magicLink }` → render QR (exact `magicLink`), start countdown, start polling
2. **Poll status**
   * Every ~1200ms: `GET /status/:invoiceId`
   * Terminal states:
     * `paid` → stop, show **Paid ✓** with short `txId`, show **New sale**
     * `expired` or `canceled` → stop, show **Not paid**, show **Create new invoice** (prefill)
3. **Cancel unpaid (operator)**
   * Preferred on-chain:
     * Once Cancel is clicked in the UI WEBPAY Calls Bridge's `POST /merchant/stores/:storeId/invoices/:invoiceId/cancel/create-tx`

**Error states (rendered as banners/toasts in POS UI):**
* Validation errors on create (amount ≤ 0, TTL out of range)
* Bridge rejections mapped to friendly copy (e.g., `invalid_state`, `store_inactive`)
* Network errors: show retry on create/poll/cancel
* Countdown reaches zero before payment → auto-flip to **Expired**

**CSP & caching:**
* Page served with standard strict CSP; islands are page-scoped with hashes
* `Cache-Control: no-store` (POS should not be cached by intermediaries)

**DoD (for POS page):**
* Creating an invoice shows **QR = magic-link**, visible `invoiceId`, and a ticking countdown
* Status strip transitions through states and stops on terminal
* **Cancel** works via create-tx (when available) and via DTO fallback
* **Network tab** shows only `https://example.webpay.com/*`; **no** calls to Bridge from the browser

---

## D. Admin Console Templates

**Base path:** `/admin`

**Shell**: `admin/layout-admin.ejs` with admin nav.

### D.1 Admin Home — `GET /admin`

**View**: `admin/admin-home.ejs`

* Cards linking to *Stores*, *Keys*, *sBTC Token*, *Poller*, *Webhooks*.

### D.2 Stores — `GET /admin/stores`

**View**: `admin/stores.ejs`

**UI**:

* Create store form (`principal, name, display_name, logo_url, brand_color, allowed_origins, webhook_url`).
* Table of stores with **Activate/Deactivate** toggle (calls `PATCH /api/admin/stores/:storeId/activate`).

### D.3 Keys — `GET /admin/keys`

**View**: `admin/keys.ejs`

**UI**:

* **Rotate keys** for a store → `POST /api/admin/stores/:storeId/rotate-keys` → one-time reveal `{ apiKey, hmacSecret }`.

### D.4 sBTC Token Config — `GET /admin/token`

**View**: `admin/token-config.ejs`

**UI**:

* Form `{ contractAddress, contractName }` → `POST /api/admin/set-sbtc-token` returns unsigned call → open wallet via Connect (island) → show configured state.

### D.5 Poller & Webhooks — `GET /admin/poller`, `GET /admin/webhooks`

**Views**: `admin/poller.ejs`, `admin/webhooks.ejs`

**UI**:

* Poller status card `{ running, lastRunAt, lastHeight, lastTxId, lagBlocks }` with **Restart** action.
* Webhooks table with filter `status=all|failed&storeId=…`, and **Retry** action (`POST /api/admin/webhooks/retry`).

**DoD**:

* Restart reflects `running:true` and updates last run time.

---

## E. Template Data Contracts (Page Props)

```ts
// Shared
export type Branding = {
  displayName: string;
  logoUrl?: string | null;
  brandColor?: string | null;
  supportEmail?: string | null;
  supportUrl?: string | null;
};

// Public invoice DTO (normalized)
export type InvoiceDTO = {
  invoiceId: string;
  storeId: string;
  status: 'unpaid'|'paid'|'partially_refunded'|'refunded'|'canceled'|'expired';
  amountSats: number;
  usdAtCreate?: string;
  quoteExpiresAt?: string; // ISO
  merchantPrincipal?: string;
  payer?: string | null;
  txId?: string | null;
  memo?: string | null;
  subscriptionId?: string | null;
  createdAt?: string;
  refundAmount?: number | null;
  refundTxId?: string | null;
  store?: Pick<Branding,'displayName'|'logoUrl'|'brandColor'>;
};

export type MagicLinkViewProps = {
  branding: Branding;
  invoice: Pick<InvoiceDTO,'invoiceId'|'amountSats'|'usdAtCreate'|'quoteExpiresAt'|'memo'>;
  magicLink: string; // for QR
  returnUrl?: string | null;
  hydration: { invoiceId: string; magicLink: string; returnUrl?: string | null; connectConfig?: Record<string, unknown> };
};

export type InvoiceViewProps = {
  branding: Branding;
  invoice: InvoiceDTO;
  hydration: { invoiceId: string };
};

export type MerchantShellProps = { branding: Branding; nav: string; user: { name?: string; email?: string } };
```

---

## F. Sample EJS Skeletons

### F.1 Base Layout — `layouts/base.ejs`

```ejs
<!doctype html>
<html lang="en" class="h-full">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title><%= (title || branding.displayName) %></title>
  <link rel="stylesheet" href="/static/css/app.css" />
  <style>:root{ --brand: <%- branding.brandColor || '#111827' %>; }</style>
</head>
<body class="min-h-full bg-gray-50 text-gray-900">
  <%- include('../_partials/header', { branding }) %>
  <main class="mx-auto max-w-3xl px-4 py-6">
    <%- body %>
  </main>
  <%- include('../_partials/footer', { branding }) %>
</body>
</html>
```

### F.2 Magic Link — `public/magic-link.ejs`

```ejs
<% layout('../layouts/base') %>
<section class="space-y-4">
  <header>
    <h1 class="text-2xl font-semibold">Pay invoice <span class="text-gray-500">#<%- invoice.invoiceId %></span></h1>
    <p class="text-gray-600"><%= invoice.memo || '' %></p>
  </header>
  <div class="grid gap-4 md:grid-cols-2">
    <article class="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div class="text-sm text-gray-500">Amount</div>
      <div class="text-3xl font-bold"><%- invoice.amountSats %> sats</div>
      <% if (invoice.usdAtCreate) { %>
        <div class="text-gray-500 mt-1">≈ $<%- invoice.usdAtCreate %> at create</div>
      <% } %>
      <div id="countdown" class="mt-3 text-sm"></div>
      <div id="wallet-cta" class="mt-4">
        <button id="open-wallet" class="bg-[color:var(--brand)] text-white rounded-2xl px-4 py-2">Open wallet</button>
      </div>
    </article>
    <article class="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5 flex items-center justify-center">
      <canvas id="qr" class="h-48 w-48"></canvas>
    </article>
  </div>
  <%- include('../_partials/status-strip') %>
</section>
<script>window.__PAGE__ = <%- JSON.stringify(hydration) %>;</script>
<script src="/static/js/magic-link.js" type="module"></script>
<script src="/static/js/status-strip.js" type="module"></script>
```

### F.3 Error — `error.ejs`

```ejs
<% layout('./layouts/base') %>
<section class="max-w-xl mx-auto">
  <div class="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-red-200">
    <h1 class="text-xl font-semibold text-red-700">We couldn’t process your request</h1>
    <p class="mt-2 text-gray-700"><%- error?.message || 'An unexpected error occurred.' %></p>
    <% if (error?.code) { %>
      <p class="mt-2 text-xs text-gray-500">Code: <%- error.code %></p>
    <% } %>
  </div>
</section>
```

---

## G. Controller Responsibilities (per view)

* **All public pages** fetch `branding` (public‑profile) and pass it to views.
* **Magic‑link** controller performs all server‑side checks (see §5.1) **before** rendering; on failure, render `error.ejs`.
* **Invoice** controller fetches the invoice DTO from Bridge and passes it through; failures render `error.ejs`.
* **Merchant/Admin** controllers fetch **profile** for branding and any per‑page lists (invoices, subscriptions, stores, etc.).

---

## H. Islands Behavior (JS)

* **`magic-link.ts`**

  * On load, attempts to call wallet via Connect using `u`.
  * If automatic open fails, shows the **Open wallet** button.
  * Draws QR of the **current page URL** (the magic‑link).
  * Renders countdown from `invoice.quoteExpiresAt` when provided.

* **`status-strip.ts`**

  * Poll every **1000–1500ms**; set `Accept: application/json`; abort on navigation or when the page is hidden (`document.hidden`).
  * Updates UI: *Awaiting payment* → *Broadcast seen* → *Paid ✓* or *Expired/Canceled*.

* **`pos.ts`**

  * Handles form submit to WEBPAY endpoint that calls Bridge `prepare-invoice`.
  * Shows QR, countdown, and Cancel flow.

---

## I. Acceptance Checks (Definition of Done)

1. **Views exist** for all routes listed in this document.
2. **Branding appears** on every page (logo/name + brand color applied to primary button and accents).
3. **Magic‑link**: with a valid `u`, page auto‑opens wallet and polls status; with invalid/expired `u`, page renders `error.ejs` and **no** wallet button.
4. **Invoice preview**: shows current status and updates live via polling.
5. **Merchant invoices**: ledger table renders with correct actions per status; *Cancel* and *Refund* trigger the defined flows.
6. **POS**: clerk can create an invoice, see QR, and watch status transition to Paid/Expired/Canceled; Cancel works (on‑chain or DTO fallback).
7. **Admin keys**: rotate‑keys page reveals secrets once and never again on reload.
8. **CSRF**: public routes work without CSRF token; merchant/admin forms are protected.
9. **No Bridge calls from browser**; all Bridge access is server‑to‑server from WEBPAY.
   *CI runs `scripts/verify-no-bridge-in-client.mjs` and fails on `/api/v1|/api/admin|/i/|/create-tx` in `/src/client/**`.*

---

## J. Notes & Non‑Goals (POC)

* SSE is not used; polling only.
* No client‑side routing frameworks; SSR first with small islands.
* Styling aims for clean defaults; merchants can change **only** brand color and logo in POC.

---
