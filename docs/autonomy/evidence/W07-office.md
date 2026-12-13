# W07 · Staff hotel settings · G2-W07-OFFICE

Worker 2 candidate on `9cd0937873af065748ffadd155fe3db4da256405`. Independent acceptance belongs to Prime.
This is the property editor portion of FR-09, not its later service, menu or feature-management work.

## Boundary

- Separate `apps/hotel-web/index.html` entry. No route in the fixture app. The hotel shell owns language and theme; the W06 session boundary owns access presentation. The server chooses the property and must authorize each action. The form has **no** organization, actor, property or permission selector.
- Staff use their approved sign-in channel. No provider, test login, token input or seeded account in this app. Drafts remain in the mounted workspace only. Hide, expiry and sign-out remove it. The UI warns about unsaved changes before leaving.
- The two staff endpoints use same-origin JSON POST with no-store and redirect rejection. A confirmed write is followed by a read, never an automatic second write. Confirmed but unreadable, conflict, uncertain write, pending projection, applied revision, validation error and lost access have different outcomes. A prior version is published as a new one only after review and explicit confirmation.
- The bilingual content fields, brand swatch, local opening/closing times, phone extension, guest language and currency are display settings. Closing at midnight is 24:00. No price conversion, payments, legal approval or guest-facing availability is inferred.

## Executed 2026-12-13 UTC

On a clean export: `npm ci --offline --ignore-scripts --no-fund --no-audit` from the pinned cache; `npm run test:contracts` 51/51 including five [office client tests](../../../tests/contracts/property-office.test.ts), `npm run test:boundaries` 34/34 and no graph errors, `npm run typecheck`, `npm run lint`, `npm run build` passed. The default demo is unchanged: sorted SHA-256 manifest of 112 dist files `012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c`; 277 legacy tests **discovered**, not rerun here.

The office entry was separately compiled with Vite 7.3.8, the React plugin, repository root, no copied public directory, input `apps/hotel-web/index.html`. Only the compiled three files, the existing four compact marks and Alexandria font were allowed in the lab. JS 247,463 B (78,246 gzip), CSS 29,271 B (6,911 gzip), HTML 763 B (488 gzip). These are isolated file sizes, not network or performance claims. Prime owns the final dedicated build and host.

### Real loopback HTTPS and PostgreSQL

Node 24.24.0, PostgreSQL 17.12 disposable fixture, Chromium 158.0.8127.0. Compiled UI and exact [API](../../../apps/api/office.ts) from `8ea0edda693cca0c9acc087396479a2a1cdc0d9f` in a separate test composition. Synthetic identities issued only in the private test process; secure HttpOnly browser contexts, temporary loopback TLS, no external requests, no sign-in endpoint. Twenty same-origin POST responses (7 session, 13 property) used HTTP 200; assertions checked business outcomes independently.

1. No session: signed out. Single-factor staff: additional verification before any property request. Wrong organization: no form or property data.
2. Arabic edit and publish from empty: authorized revision 1, not effective until the scoped projector runs. Reload then reports applied 1.
3. A second authenticated editor reads revision 1. First writes 2. A stale edit returns a conflict, not an overwrite. Explicit reload presents 2. Confirmed restoration of 1 creates revision 3 and keeps the previous effective value until refresh.
4. Withdrawing the second editor's grant mid-edit rejects the write, clears the form and leaves the stored revision unchanged. Explicit sign-out clears the first browser's cookie, the server reports signed out, and reload shows no profile. The other organization remained untouched.
5. Twelve desktop/mobile-sized layouts: 320×640, 390×844, 768×1024, 1024×768, 1366×768, 1440×900, each EN/light and AR/dark. No horizontal overflow, missing labels, wrong field directions or visible controls below 44 px in those checks. Captures verified by digest and representative screens reviewed visually. Not physical devices or a full accessibility audit.

### Isolated fault controls

A separate private browser interception called the actual session, property and projection functions against disposable PostgreSQL, not the HTTPS host. Two additional runs covered invalid bilingual inputs, Arabic numerals, overnight hours, stale editors, dropped acknowledgement *after commit* with no automatic repeat, invalid/cancelled/confirmed restore, delayed read after sign-out, and access changes. A first run lost a confirmed save notice when the subsequent read failed, left stale status on conflict, and did not move focus to resolution controls. Corrected and retested: the notice survives only until a successful reread, the local draft is selectable but read-only on conflict, focus goes to reconciliation, and Cancel is the safe initial restore choice. A rapid additional submit while saving wrote once.

Private receipt digests: HTTPS observations `d1bbf045a248c967053f36d95ff5fbfe6d72c1e82458f1df37adec68bcd1c63e`; layout manifest `d66d53b3a590365d36a81b7c3824177e6aef760926fca76b7549eb7e16dcdeb5`. No private database, raw evidence, credentials or reference hotel imagery added. No deployment, external identity provider, guest-facing page proof or owner Preview claimed.
