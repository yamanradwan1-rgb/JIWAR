# W09 · Staff reception desk · G2-W09-RECEPTION

Worker 2 candidate on `d39672fed4b629103dc9e9877c269315202850d2` for the authorized, manual reception part of FR-07. Prime owns integration. This is not acceptance of guest activation, FR-01/02, real hotel operations, a provider or the full stay workflow.

## What staff can do

1. From the staff workspace choose **Reception**. Opening the section makes no room request. Enter the room label manually. Arabic and Persian digits are normalized; leading zeros are preserved. A missing room can be registered after confirmation. Missing, denied, additional verification and unavailable are distinct.
2. Check the room state and the time of the server read. All entries and review times use UTC, not the device clock. An empty room can take an immediate stay or a scheduled arrival; staff must check in a scheduled guest within the server interval. Elapsed or scheduled stays must be closed before reuse. The server remains authoritative even if a displayed snapshot goes stale.
3. Extend, move, end or rotate only after reviewing the intended operation. Moving requires a fresh empty destination and both room revisions. Normal reads and reconciliation name the room whose actions are shown. A preview of a room locator is not access to the stay. No card-generation service or guest handover belongs to this checkpoint.
4. A matching acknowledgement means a change was saved, not that a later read succeeded. Recheck after a conflict or missing reply. A transfer checks both rooms. After an uncertain write, a deliberate retry is offered only after the relevant revision(s) and eligibility still match. It uses the identical command, including operation ID. No automatic replay. A newer or unreadable snapshot cannot authorize a stale retry. After an interrupted session, use a new authorized read; no command or guest details are stored in the browser for recovery.

## Repeatable checks

Use the project's locked dependencies and existing isolated office environment. Set `JIWAR_CHROMIUM` to an approved Chromium executable and `JIWAR_PG_BIN` to the approved PostgreSQL tools, with any required runtime libraries on the loader path. Use only the disposable, isolated loopback lab. [Transport context](W07-transport.md). Never point the lab at an operating property.

- `npm run test:contracts`: [desk cases](../../../tests/contracts/reception-office.test.ts) exercise bilingual input, UTC calendar validity, timing windows, room shape, receipt version and one-shot request semantics.
- `npm run test:office`: [reception case](../../../tests/office/reception.test.ts) uses actual loopback TLS, a disposable database, two staff contexts and a namesake room in another organization. Only a committed transfer response is withheld. The operator requests both current snapshots, cannot blindly replay the transfer, and sees the action group for the right room. Independently read rows show three intended events, one active stay in the destination and one open visit. The earlier property editor regression remains separate.
- `npm run test:boundaries`, `npm run typecheck`, `npm run lint`. This adds no demo route or third-party package.

## Recorded observations, UTC

The private trial on the reviewed 007 server and these seven code/test files used Node 24.24.0, PostgreSQL 17.12 and Chromium 158.0.8127.0 on Linux. Results: 64/64 contracts, 34/34 boundary tests with no import errors on 102 files, 2/2 office cases, type check, office build and lint passed. The 12 original reception/office API and database cases had also passed separately before the UI overlay. Counts overlap; do not add them as distinct scenarios.

A separate extended TLS run with synthetic server-issued sessions passed 59 assertions. Of the 47 client POSTs, 35 touched reception, 8 session and 4 property. Ten intended journal entries were confirmed independently. Checked wrong hotel, insufficient role or assurance, interrupted transfer acknowledgement, stale destination review, rotation followed by a lost read, continuous visit intervals, separate identity after reoccupancy, explicit check-in, future cancellation, live withdrawal of authorization, logout and refresh. No external request, page or console error observed. Browser traces, credentials, recordings of private data and runtime databases are not in this repository.

Separate synthetic browser checks used an intercepted transport. Five states in 12 combinations of 320, 390 and 1440 CSS px, English/Arabic and light/dark passed overflow, direction and control-size checks. A delayed reply after double confirmation and logout did not restore the workspace. Review found two problems: the room to which controls applied was ambiguous after reconciling a transfer, and a second failed read could leave an earlier retry option. Both were reproduced, corrected and rechecked. Representative captures were reviewed; not a physical-device or formal accessibility certification.

Using the same office build config as the preceding checkpoint, nine files remained. JS changed from 247,463 to 268,019 B (+5,938 B gzip level 6); CSS from 29,271 to 30,982 B (+342 B gzip level 6). File sizes, not network timings. Private receipt SHA-256: TLS results `646ffbdaaa0d5535eee0873ac9649b6c9119648f4818ceab3c13d247aa4471f0`, capture manifest `9226ea1d936d8586ea690cda934894ae127254e747330ffd263aa5b41ae55de7`.
