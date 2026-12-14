# W10 · guest home read, Generation 2

**Verdict: scoped server and HTTPS read only.** 2026-12-13 UTC, on
`3cfa4e30d1f0d59063324b7605e5e099ec7b7613`. Roll back code and database to
that matching pre-009 point together. The earlier [008 candidate](W09-handover.md)
also passed [hosted CI](https://github.com/yamanradwan1-rgb/JIWAR/actions/runs/49181573239):
53 PostgreSQL 17.12 groups, not a hosted guest application.

## Boundary and observations

The initial local probes had no guest-home module and received HTTP 404.
After 009, a protected POST to `/api/v1/guest/home` accepts `{kind:"read"}`
and an optional canonical room locator. The locator can warn of a mismatch.
It cannot select a stay, switch users, grant access, extend the session or
attach a new room. A stale or absent stay receives no hotel content.
A live stay without an effective office publication gets `not_configured`.
Read only the current approved guest projection, never the latest pending
edit or a private author's history. Recheck session, stay and occupancy
after waiting on the projection. Response: bilingual title/help/policy,
presentation settings, contact extension, current label and authoritative
local schedule with server time and expiry. Desk hours do not promise
that a service can be fulfilled.

- Run `node --test tests/contracts/guest-home.test.ts tests/integration/handover-api.test.ts`
  with isolated PostgreSQL as in the [guest tests](W09-guest-access.md).
  First five scoped checks passed. In the clean combined export the ten-path
  implementation had Git tree `494e08bdbfd3c2ae1c4aedb97c343841c8114108`
  before this receipt. Offline lock install (199), typecheck, lint, build,
  69/69 contracts, 34/34 boundary checks, 113 sources / 431 pairs / no
  import errors, 54/54 PostgreSQL groups (100.12 s), 2/2 Chromium office
  journeys. No retries or skipped database/browser controls in these runs.
  The 277 legacy cases were discovered, not executed. The 112 demo files
  retained the prior sorted SHA256-list digest `012d4aae…4992c`.
- Independent Worker 1 read-only review on the exact module overlay:
  5 supplied and 2 expanded groups with 739 checks including 32 HTTPS
  requests. Pending, coalesced and restored content across restart, same
  property name at a second organization, separate guests, checkout and
  reoccupation. Local-minute results agreed with PostgreSQL in 540
  comparisons including DST and fractional offsets.
- Prime's separate disposable prior-008 rehearsal: injected 22012 rolled
  back; two migration runners appended once, previous runner refused the
  future version, restart replayed none. Nine table digests unchanged.
  Two organizations sharing a room label, ten read cycles each and three
  views per cycle. Runtime direct private rows were not visible. Blocked
  publication read outlived guest expiry: no payload released; peer
  unaffected. Private receipt SHA256 `3725db3546951640f7b8c7d22f39cb23156fd1c07242a5b389ce3f046b3b80b4`.

This does not prove a mobile guest interface, live identity handover,
hospitality policy approval, service submission, notification delivery,
operational load or a deployed Preview. Continue the bilingual client,
then the current staffed catalog and staff round trip. No provider calls,
hotel data, payment, room charge or deployment.
