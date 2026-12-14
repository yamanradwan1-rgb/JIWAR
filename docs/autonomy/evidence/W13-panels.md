# W13 · Keeping service requests current

**G2-W13-PANELS · 2026-12-14 01:52 UTC.** Local development only, source and rollback parent `db18f8be06a7b6649f92755faaa56328ae35cfa9`. See [S11](../plans/S11.md), [the protected reads](W13-delivery.md) and [the original order flow](W12-journey.md).

## What a guest and staff member can rely on

- A host with the service relay explicitly enabled adds a document marker. Only then do the two operational clients watch an open request view. The marker grants no access. Without the relay the W12 manual controls still work; the legacy demo does not participate.
- Watch frames do not supply a record, determine a status, acknowledge a delivery or grant authority. Each role asks its same-origin notice endpoint for a position. A snapshot replaces the old view. A change requires a fresh protected read of that guest's activity or that staff member's current queue, including the review and assignee checks when applicable. Only after a synchronous update, two animation frames and an non-empty heading layout check may the client use a new position. This is a rendering opportunity, not evidence that someone read it. Changing view, hiding the page or losing the session cancels delivery to the old screen. Nothing stores the cursor in browser storage.
- A failed stream gets an immediate protected probe. With a current cursor and the stream unavailable, check at roughly 1 s intervals before trying the stream again after 4–6 s of jitter. Failed notice reads wait 1, 2, then 4 seconds. If notices remain unavailable, seal the prior content, attempt one direct protected read and show a paused indicator with manual refresh only on success. Denied or malformed authority, expiry or a failed replacement read cannot become a successful status.
- A current cursor does not renew access to the underlying data. Revalidate the record near 20 seconds, with a separate 30-second expiry measured from protected read start while the browser is running. Reject late results. The timer is not a substitute for a server authorization check. No reconnect, wake or fallback sends an order, repeats a staff action or infers success from an uncertain command.

## Local checks and failure evidence

- Chromium 158, isolated contexts, synthetic PostgreSQL 17.12 and loopback TLS. An Arabic dark 320px touch guest, English light dispatcher and carrier, and an unrelated employee did not share browser storage. One two-towel request reached the permitted queue. Assignment did not add a guest step. Acceptance, start and completion appeared in order without manual refresh. A held response did not advance the position before the detail changed. Hiding the view before the next probe completed cleared the old content. Closing an authenticated stream without a change frame forced a protected read. The database held one request and four staff transitions.
- Negative controls: no client wiring initially yielded zero subscriptions. On the earlier trial, four unavailable notices stopped even the healthy manual read (log SHA-256 `396222b5…`); after correction the guest and staff saw the paused state only after a protected replacement read. A valid but withheld staff result did not reopen the queue after 30 seconds on the controlled page clock. A separate form retained its text but lost keyboard focus during recovery (`8e3e6772…`, then `dec0a05c…` with the same check). The corrected panel checks existing focus before moving it. Explicit progression, refresh and closing still direct focus to the appropriate controls.

## Reproduction

Use Node 24 and the usual isolated test setup with approved Chromium and PostgreSQL executables (no shared database). The clean candidate used Node 24.24.0 and 199 lockfile packages from an offline cache. Run `npm ci --offline --ignore-scripts --no-audit --no-fund` with a populated cache, then `npm run typecheck`, `npm run test:boundaries`, `npm run test:contracts`, `npm run build`, `npm run lint` and `npm run test:office`. To isolate the new path after the office build, run `node --test tests/office/live-notices.test.ts`.

On the exact parent plus the nine application/test paths, the clean run passed typechecking, lint, 34 boundary checks, 121 contracts and 12 office tests with zero skips. This includes the original four language pairs and the real opt-in interaction in [live-notices.test.ts](../../../tests/office/live-notices.test.ts). The legacy build produced 112 files; the two operational entries built with nine files each. The unrelated 277-case legacy browser suite was **not** rerun; this gate says nothing about missing licensed photographs.

| Local proof | SHA-256 |
| --- | --- |
| New interaction test | `d7ecaa2e93e354b22bcc254f45daee9a8c48ec6ca77560278714921dd4f607f6` |
| Protected panel test log, four contexts plus focus regression | `66134a8e603f644ad482b364a23b6089c9bc5b791ea5353486597bb741fe5c40` |
| Clean office suite log, same parent and candidate paths | `44cd90f0642ee1f27320a3c1243775aa87859f9610d1ae7278de4f1c03a429b5` |

These are local evidence identifiers, not reproducible hashes of runtime-dependent logs. No raw user data, credentials, or test recordings are part of this change. For a compatibility check disable the optional relay in the local composition; roll back this UI change to its server parent without altering the database.

## Boundaries

The browser assertion is not a device delivery receipt. Simulated page lifecycle events and controlled timer jumps do not prove real mobile suspension behavior or worst-case network delay. This is not a 5,000-user capacity test, an external notification service, hosted Preview, real hotel stay or release approval. No production, customer-domain or external connector changes.
