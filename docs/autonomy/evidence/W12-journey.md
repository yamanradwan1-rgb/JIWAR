# W12 · One guest request, two independent staff roles, four language pairs

**14 December 2026, 00:55 UTC · Integrated local functional evidence, not a release.** Reviewed service-processing input [7c3d9abc](https://github.com/yamanradwan1-rgb/JIWAR/commit/7c3d9abc033fcdc5485c737c4277ea611b8ed279), Worker 2’s [guest activity](W12-guest-activity.md) and [staff panel](W12-staff-queue.md) at 4dbb36a096bdbd89b334f00ddecbcfd6ec5ce33e, and separately reviewed workflow [23253fae](https://github.com/yamanradwan1-rgb/JIWAR/commit/23253faecb73bf27dd0d437f42220fa3c2231d33). The staged merge before this documentation was tree 39b6ccd64e5dceb3939e41628cf0acde1f2c1f89. [Previous independent server checks](W12-transport.md) remain separate.

## Reproduction

In a clean export of the tested tree, use the locked dependencies and the disposable PostgreSQL 17.12 setup documented in [the database guide](W05-database.md). Set JIWAR_PG_BIN to the private tool directory and JIWAR_CHROMIUM to the verified browser executable for the local lab. Install with `npm ci --ignore-scripts` (offline verified cache in this run), then run:

```sh
npm run typecheck
npm run lint
npm run test:boundaries
npm run test:contracts
npm run test:database
npm run build
python3 -I -B docs/autonomy/acceptance/check-v1.py
npm run test:office
npm run lint
```

The last browser command builds both entries and runs the protected host suite, including [the four combinations](../../../tests/office/towels.test.ts). It must use disposable synthetic lab data, loopback-only HTTPS, independent cookies and private temporary certificates. No live identity, notification provider, guest information or third-party network is needed. All 199 locked packages installed; types, lint before and after compilation, 34/34 boundary checks (136 sources, zero reported import errors), 111/111 contracts, 67/67 PostgreSQL groups and 10/10 host/application groups passed. No skips. 55 negative planning mutations were rejected; this checks structure, not acceptance. The original demo 112-file hash list remains 012d4aaed5c7a51a729f8c981e12265dae722977dd9aa3803ddb7f6d2e64992c.

## What crossed the actual browser boundary

- Chromium 158.0.8127.0, protected phone-sized guest view (390 × 844, touch emulation), desktop staff views (1366 × 768), light and dark. Guest/staff EN/EN, EN/AR, AR/EN, AR/AR all passed. Execution times 6.65, 5.68, 5.87 and 5.52 seconds include fault controls and two PostgreSQL restarts each. They are **not** service latency measurements.
- A seeded active stay and a local test double for the in-person handover let a real guest activation establish a cookie. Three independent staff contexts use server-issued synthetic sessions: authorized dispatcher, assigned fulfiller, and a desk employee without queue rights. Neither operator has property-editing authority. No external identity provider or physical phone was used.
- Choose two towels, review, return to edit the note, re-review and explicitly confirm. No submission before confirmation. After the server commits the browser receives an empty response, not the original receipt. Restart PostgreSQL, inspect the actual current guest list and detail, then replay the identical request. Only the original reference is returned.
- Assign separately from accepting. Confirm guest-visible status still contains only receipt after a successful, click-bound protected read. Force a real offline queue read failure, then refresh online. Start and explicitly confirm delivery. Lose the completion reply, restart the database and replay the same operation. Inspect the four public steps in order, switch language and inspect again after reload. HTTP input hashes match for each original/retry pair. One receipt, one key, one initial event/outbox and four actor-bound transitions with four outbox rows. No delivery by a background notification consumer was assumed.
- Worker 2 challenged an earlier no-op refresh assertion, idle-offline exercise and incomplete locale coverage. The corrected test SHA-256 2ef2258f8f662c5a8679564a422ec80772c6c2d865e19de7983a9e3c455576e9 passed independently 4/4. Combined private application log SHA-256 f92ff7ceeefb2422ec25225a3c46f083b67b540e76a461c5687e83673437fbbd. No raw bodies, access codes, traces or screenshots are published.
- Separate refusal exercise: a private clone deliberately expected five transitions instead of four. All four pairings failed (receipt digest 89cdeb94127587694f2f47ed4b45e9ec97673419c3d28d7875c64c8d2dad52b5). An overlapping private-branch change stopped at a genuine three-stage merge conflict. Restoring the reviewed original bytes, not relaxing production assertions, passed 4/4 (637e6ea63d9ae81acb6a97eaf0bebb448ea0579c424795b6c74cb549a07b0891). The rehearsal did not change any shared ref.

## Disposition

Scope accepted for local integration only. Worker 1 flagged an explicit separate read-only witness for TWL-005, additional late closure and missing-route controls, and possible same-tab presentation carryover at a guest change. These remain open at this pin. Distinguish staff acknowledgements from web delivery, a PostgreSQL restart from a service-process restart, and refresh from live notifications. W13 must test delivery, missed events, delayed replies, current-recipient and property/occupancy isolation, lifecycle changes and replay against the final combined result. [Promotion holds](../PROMOTIONS.md) and the [non-green historical application suite](W03-transition.md) still apply. Roll back code to 7c3d9abc and retain its 012 schema; do not drop data.
