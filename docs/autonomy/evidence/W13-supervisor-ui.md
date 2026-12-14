# W13 · Service follow-up for appointed supervisors

**G2-W13-SUPERVISOR-UI · Worker 2 · Prime review requested · 2026-12-14 UTC**

[Appointment](W13-service-supervisors.md) · [Follow-up decisions](W13-follow-up.md) · [Client checks](../../../tests/contracts/follow-up-office.test.ts) · [Browser journey](../../../tests/office/supervisor.test.ts)

## What the supervisor sees

- **Service follow-up / متابعة الخدمات** appears only when the host includes the explicit lab marker. The marker enables a manual panel, not permission. No automatic read before opening, no subscription or implied right from the service queue. A dispatcher without a matching appointment cannot see alerts. Disabled policy, empty list, lost access, stale data and uncertain acknowledgment have separate messages.
- The panel shows the earliest 20 outstanding alerts for one authorized department and indicates when more exist. Each shows the due time in UTC, request reference and one reason: acceptance overdue, follow-up overdue or intervention due. No room number, note, employee identifier or internal operation key is displayed. An alert is not a task. **Acknowledge alert / تأكيد الاطّلاع** records that this recipient saw it; it does not accept, reassign or complete the guest request.
- Time starts at dispatch of the list read. Reject an elapsed reply, malformed list or window beyond 30 seconds. On observed loss, clear the list and guard both rendering and dispatch. The session boundary removes private contents on page hide. A withdrawal while the page is visible is checked by the server on the next action; no instantaneous live revocation is claimed.
- For an uncertain write only, **Check acknowledgment / التحقّق من تسجيل الاطّلاع** looks up the original alert and operation. There is no automatic retry or replacement operation. A missing receipt requires a fresh list, not a second assumed right to act. The pair is transient: leaving the panel does not persist a recovery credential.

## Failure, correction and checks

The journey failed without the tab, then passed with the same test. Earlier scoped browser timing probes found stale display at 8 of 10 scheduled loss points and one dispatch after a same-turn loss. With an epoch check at paint and dispatch, the same probes observed 0 of 10 stale displays and no such dispatch. These are controlled interleavings, not field reliability statistics.

1. The checked-in [journey](../../../tests/office/supervisor.test.ts) drives actual local HTTPS, Chromium and disposable PostgreSQL with synthetic sessions. The absent marker hides the entry. Enabling it still denies an ordinary dispatcher. With a test policy, one supervisor's acknowledgment commits; the response body is deliberately withheld. That screen stays unconfirmed until an explicit receipt read matches the pair. A second, Arabic-language recipient still sees the item; after appointment withdrawal the server rejects the action and the view clears. One acknowledgment, zero service task events or task outbox rows, and the one original notice job remain.
2. Private presentation checks used intercepted responses for 28 combinations of widths, languages and themes, including 320 px Arabic and 1366 px English. Earlier headless freeze instrumentation produced no reliable hide signal. A navigation check instead observed removal on page hide and hidden visibility changes, also while the list response was pending. Separate protected lifecycle trials covered all three reasons, independent recipients, and a 1,500 ms duty limit: one list received a 1,233 ms window and was visible for about 1,026 ms; another held 1,850 ms never mounted. An initial header check confused an empty browser header value with an actual request header. Verification at the HTTPS listener found no Referer on 14 calls.
3. No real hotel policy, production MFA, guest data, device accessibility certification, automated intervention, outbound delivery or hosted Preview is implied. These checks do not accept the full recovery gate.

## Reproduce the role check

Parent `daebaa0012ea6eac4c1525ebe1e5b3a76c2e4987`. SHA-256 of the eight ordered `sha256sum` lines: `74d4267fa18a13b1a450497d34c834805f45a3420bfb112561d990201b6f9254`. Order: `apps/hotel-web/src/` main.tsx, office.tsx, office-api.ts, follow-up-api.ts, follow-up.tsx, follow-up.css, then the linked contract and browser tests above.

Use an isolated export with Node 24.24.0, the locked offline cache, local PostgreSQL 17.12 and Chromium 158 in the existing test environment. No production service. After `npm ci --offline --ignore-scripts --no-audit --no-fund`, run typecheck, lint, contract and boundary scripts, then `npm run build`, `npm run build:office`, lint again and `node --test --test-reporter=tap --test-concurrency=1 tests/office/*.test.ts`.

This role's first clean run: 199 locked packages, typecheck and both lints passed. 133/133 contracts, 34/34 boundary tests and 151 scanned sources (566 pairs, no boundary errors). 17/17 browser cases passed once in 122.3 seconds, with no failures, cancellations, skips or todos. Browser TAP SHA-256: `665442dd2153e09c8816addf54de2e30c9bceb47881023ad36a9997278c08c29`.

The 112-file demo output matched the prior chronology build byte for byte. The guest and hotel bundles each matched the 9-file reviewed private build. SHA-256 of the sorted relative file manifest (path order, file SHA-256, two spaces, relative POSIX path, LF):

| Output | Files | Total bytes | Manifest SHA-256 |
|---|---:|---:|---|
| Demo | 112 | 4,563,389 | `c49225e574a2fdfc1355064e0f0ea94c747a7090ae0e53d3a6c27e7c07895daf` |
| Guest | 9 | 461,479 | `fac94cf5a607e0b676f138ade222e3629f69b452889039ebf3621aba9274d8c4` |
| Hotel | 9 | 505,792 | `085bd99835f0b292a636a34b76b571053d68e2ec842fa7a00946e2fb66c96483` |

The browser cases use disposable databases; the separate full database suite and the legacy demo browser suite were not rerun by this role.

For rollback, leave the lab feature disabled on the host or retain the reviewed parent. No schema, permission, server or deployment change belongs to this UI checkpoint.
