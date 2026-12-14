# W10 · Guest landing and authorized stay

**G2-W10-GUEST-UI · 14 December 2026 UTC.** Frontend checkpoint on `3322349d26204cc72ee2cf00a24d70ce5e5b8255`. The server and dual-entry build/host are separate, Prime-owned changes. This branch alone does not install a guest-facing host.

## Scope

- `/guest` checks the current session. `/guest/room/<locator>` is a public room hint, not a grant. A signed-out guest needs an independently authorized code and a deliberate confirmation. The code is not a room number and never belongs in a link, browser storage, printed card or log.
- The client checks the current session again before the single activation. It clears the field at submission. A missing answer does **not** replay the code or open the home. Only a new server session check followed by a permitted home read can do that. A different room returns a notice, not another room or an implicit account switch.
- Display the effective hotel title, current room, property-local time of the check, contact hours and extension, help and policy. The contact window does not establish service availability. Use **Refresh stay** for a new check. Page suspension clears the active view and restoration rechecks. No continuous update claim.
- A pending or unconfirmed sign-out keeps both private content and the activation form sealed. After confirmation, **Open another stay** begins a fresh session check. The shared boundary's new public copy affects only the guest audience; no staff or authentication logic changed.

## Reproduction and evidence

The six new `tests/contracts/guest-client.test.ts` cases cover routing, exact transport, interrupted preflight, a lost response, strict display validation and room scoping. Use `npm run test:contracts`, `npm run test:boundaries`, `npm run typecheck` and `npm run lint` on this branch. The private lab additionally overlaid the five independently reviewed host changes (SHA-256 list `b9aacca015810654c77df5ad78ee29e51282c984fa8a21891ff8dbc712fec49e`); there `npm run build:office` emits both clients. Use the integrated build before running browser acceptance. Do not substitute demo pages or record credentials.

Synthetic loopback HTTPS, PostgreSQL 17.12, Node 24.24.0, Chromium 158.0.8127.0 headless; touch emulation, not physical devices. No public site, production enrollment, third-party identity or private photographs.

1. The first responsive pass showed only 159 of 280 available pixels used at 320px: the mobile workspace inherited the first grid column. An explicit span corrected it. The final flow measured the available width within 1px at 320/390/768/1366px with Arabic and English and both themes. Seventeen synthetic views captured with no code or reference present; representative frames inspected.
2. An additional account-change trial found the confirmed old session host retaining a subsequent entry slot on page hide. The new explicit post-sign-out restart cleared the form (one field → zero during suspension) and a delayed preflight could not consume the next code.
3. Final guest trial: 131 assertions and 37 browser POSTs. Tested manual confirmation and duplicate click, pending vs projected settings, reload and language switching, invalid reads, mismatched card, failed sign-out and recovery, lost activation response and manual reconciliation after withdrawal. A separate 48-assertion trial covered another active room between review and confirmation, interrupted preflight, locator rotation and stay closure. No unexpected browser errors or missing routes in either controlled flow.
4. Host review: 275 predicates over 26 GET/HEAD responses, exact compiled resources, cache and response headers. A generated-script lint error was reported to Prime and retested after a targeted build-output exclusion. The guest/authentication source remained linted.

Guest frontend manifest: `4fd227085dae5e556adab3efee7c783e2610c10dcfeb3d903505b96c8351a4db` (seven source/test paths). Prime reviews and publishes separately. Keep the parent for rollback. The service catalog, request flow, ongoing status and real deployments are not claims of this checkpoint.
