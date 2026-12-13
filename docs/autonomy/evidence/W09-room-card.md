# W09 · Current room signs at reception

G2-W09-QR-FE, based on `3cfa4e30d1f0d59063324b7605e5e099ec7b7613`. This is the staff preview/print portion of FR-07, not guest activation, a real hotel launch or a hosted Preview.

## Operator actions

1. Look up the room in **Reception**. Preview the link as plain text or choose **Preview room card**. A sign is a shared room locator, not a pass. It contains no guest, staff, stay, proof, attempt or session information.
2. Each preview asks the hotel for the current sign using the room label, revision and public locator. The browser requires a matching same-origin location, a square binary QR matrix, quiet zone and expected finder marks. It uses the server matrix, not a second encoder. The shape checks are not a decoder; test renders are independently decoded.
3. **Print room card** requests the sign again. A changed room, rotated locator, lost response or withdrawn authorization cannot open the print dialog from the old preview. Refresh the room after changes. The print stylesheet excludes the staff application. Only the rechecked sign is mounted for the dialog, with a bilingual notice and the room label. Printing directly outside this step produces no application content.
4. Confirm the correct property origin and guest landing before distributing any signs. This checkpoint does not serve the guest page. No link changes a person's authorization on its own.

## Reproduction

Use the disposable lab in [the reception guide](W09-reception-office.md), never a working hotel account. Run `npm run test:contracts`, `npm run test:office`, `npm run test:boundaries`, `npm run typecheck` and `npm run lint`. The [card contract tests](../../../tests/contracts/room-code.test.ts) check strict response projection, failure semantics and a single minimal request. The [Chromium test](../../../tests/office/room-card.test.ts) uses a synthetic reception identity, loopback HTTPS and PostgreSQL. It intercepts the OS print dialog only; it reads actual pixels in screen and print modes, then changes the room and staff grant. It verifies no reception business events were introduced.

## Observations

The eight frozen code/test paths (manifest SHA-256 `030d39b2c9964932d0fb5a98ac99355c76ba98e55a9f31eaae162fc944c7b507`) were exercised with the matching 007, QR, 008 and HTTP source on Linux, Node 24.24.0, PostgreSQL 17.12 and Chromium 158.0.8127.0. The previous desk lacked the card action. After implementation, combined contracts 70/70 including three new cases, boundary checks 34/34 with no import errors, and office tests 3/3 passed. The Office build, strict type checks and lint passed. Nine office files; JS +1,558 B and CSS +268 B versus the reception checkpoint (gzip level 6, isolated files).

Additional private checks, not extra counts in the suites:

- Twelve combinations of 320, 390 and 1366 CSS px, English and Arabic, light and dark. Each painted QR decoded to the intended public URL with no horizontal overflow. A 16-character room label and interrupted delivery were checked separately. A double click and sign-out while a valid print reply was delayed produced no print and no retained web storage.
- Two Chromium A4 prints, one per language, with backgrounds disabled and enabled. Poppler rendered one page each at 110 DPI. The sign alone was visible. Both decoded with jsQR to the source location; direct and post-dialog control PDFs were blank. The printouts and mobile/desktop examples were visually reviewed. Private visual receipt SHA-256 `4e0122c7c174d00afa7f88bcaca1743fdf3757b7f7cce47780aa3f6f8758f1f0`.
- No physical printer, phone camera, scan distance or field-device results are claimed. Browser and printer header/footer settings are outside the page. No sign, raw result, provider or private data is shipped with this evidence.
