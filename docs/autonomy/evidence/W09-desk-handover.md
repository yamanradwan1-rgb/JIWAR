# W09 · Reception handover controls

**G2-W09-HANDOVER-UI · 2026-12-14 UTC · scoped local evidence.** Parent `85bba55c59dd7b0774bc661916b865cd262538ee`. This adds bilingual controls to an active stay in the authenticated staff workspace. It does not enable a real-world verifier, guest page, real hotel enrollment or a hosted Preview.

## Decisions and failure handling

- Review prepares a non-secret reference before issuance. Staff must retain it separately to check an uncertain outcome; the browser does not persist it. A valid room link, a control click or a locally selected stay **cannot** establish identity. Only an independent server-side verifier can approve an exact attempt.
- The reviewed action submits one request. A successful code appears once in a transient DOM node, not in the address, persistent storage, printed page or React view state. Hiding the code, leaving that display, page suspension and display timeout clear the presentation. Only the server can authorize consumption. Hiding a code does not revoke it.
- A missing reply is not success. Use the existing stay and reference to check the status; do not send a second issue. Check the reference again after uncertain withdrawal. The status reader cannot retrieve a code. Withdrawal requires separate confirmation. A rejected or expired session cannot retain the active workspace.

## Reproduction and bounds

Use the repository's locked dependencies, temporary PostgreSQL lab and isolated Chromium. Run `npm run test:contracts`, `npm run test:boundaries`, `npm run lint` and `npm run test:office`. The last command builds the office and uses disposable TLS/PG test fixtures. No production grants or human identity provider should be attached. Do not record screen, trace, requests, secret values or references during an actual handover.

- Node 24.24.0 · Chromium 158.0.8127.0 headless · PostgreSQL 17.12 · loopback only. Four new contract cases in `tests/contracts/handover-office.test.ts`; 74/74 total contracts, 34/34 architecture guards, lint and build passed in the isolated candidate.
- The new Arabic 390×844 touch case in `tests/office/handover.test.ts` exercised the real HTTPS interface against two synthetic attempts. A repeated click issued once. The second committed acknowledgement was deliberately withheld; checking by reference recovered the pending action without replay. Six calls (two issue, two status, two withdraw), exactly two recorded and two withdrawn. No browser storage, error or off-origin request. All four office browser cases passed, including pre-existing property, transfer and card regressions.
- Additional private checks: disabled verification, malformed reference, unapproved attempt, print suppression, page hide/return, lost withdrawal reply recovered by state read, browser display timeout under an advanced clock, and delayed issue after confirmed sign-out. Five groups passed. This is not a proof of server expiry by time travel, mobile hardware behavior or a guest-side session.

The eight source/test file SHA-256 list in handoff order hashes to `8efe33e5d4c2b7f19b45e8a8c398968dae00c37d43e01728599f6929a1574529`. Prime reviews and publishes separately. Retain the parent as the rollback point. Independent two-browser verification, operational deployment controls and the guest experience remain separate.
