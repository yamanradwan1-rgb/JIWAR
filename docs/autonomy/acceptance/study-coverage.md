# W01 · Lookup from a study to its acceptance cases

Prime / architecture · 2026-12-13 UTC · acceptance-v1. [Study directory](../plans/README.md)
and [contract](README.md). These are direct reverse edges from the functional
and quality cards. They are not the full dependency graph. Actor, wave and
scope restrictions still apply. Each identifier expands to four separate
expectations (allow, deny, concurrent and recover), not four passing tests.

| Study | Direct acceptance IDs | Count |
|---|---|---:|
| [S01](../plans/README.md) | NFR-09 | 1 |
| [S02](../plans/README.md) | NFR-09, NFR-10 | 2 |
| [S03](../plans/README.md) | FR-09, FR-27 | 2 |
| [S04](../plans/README.md) | FR-21, NFR-01, NFR-09, NFR-10 | 4 |
| [S05](../plans/README.md) | NFR-04, NFR-08 | 2 |
| [S06](../plans/README.md) | FR-01, FR-02, FR-04, FR-05, FR-08, FR-09, FR-13, FR-17, FR-19, FR-20, FR-24, FR-26, FR-28, NFR-05, NFR-06, NFR-07, NFR-08 | 17 |
| [S07](../plans/README.md) | FR-01, FR-05, FR-07, FR-08, FR-20, FR-24, FR-28, NFR-06 | 8 |
| [S08](../plans/README.md) | FR-02, FR-10, FR-22, FR-23, FR-24, FR-25, FR-26, FR-28, NFR-02, NFR-05, NFR-06, NFR-10 | 12 |
| [S09](../plans/README.md) | FR-01, FR-02, FR-03, FR-04, FR-07, FR-11, FR-14, FR-15 | 8 |
| [S10](../plans/README.md) | FR-03, FR-04, FR-05, FR-06, FR-08, FR-09, FR-15, FR-18, FR-21, FR-22, NFR-01 | 11 |
| [S11](../plans/README.md) | FR-06, FR-18, FR-20, NFR-07 | 4 |
| [S12](../plans/README.md) | FR-06, FR-17, FR-18, FR-19, FR-20, NFR-07, NFR-08 | 7 |
| [S13](../plans/README.md) | FR-11, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17, FR-18 | 8 |
| [S14](../plans/README.md) | FR-10, FR-11, FR-12, FR-19 | 4 |
| [S15](../plans/README.md) | FR-03, FR-10, FR-13, FR-14, FR-21, FR-22, FR-23, NFR-01, NFR-02, NFR-03, NFR-04, NFR-12 | 12 |
| [S16](../plans/README.md) | FR-01, FR-07, NFR-11 | 3 |
| [S17](../plans/README.md) | FR-16, FR-17, FR-18, NFR-11 | 4 |
| [S18](../plans/README.md) | FR-16, FR-19, NFR-11 | 3 |
| [S19](../plans/README.md) | FR-23, FR-24, FR-25, FR-26, FR-27 | 5 |
| [S20](../plans/README.md) | FR-09, FR-23, FR-25, FR-27, FR-28, NFR-11 | 6 |
| [S21](../plans/README.md) | NFR-04, NFR-08, NFR-12 | 3 |
| [S22](../plans/README.md) | FR-20, NFR-07, NFR-08, NFR-12 | 4 |
| [S23](../plans/README.md) | FR-21, FR-28, NFR-03, NFR-05, NFR-06, NFR-10, NFR-12 | 7 |
| [S24](../plans/README.md) | FR-04, FR-13, FR-27, NFR-02, NFR-10 | 5 |

142 study-to-card associations for 40 unique cards. Multiple studies
can contribute to one assertion. See the study directory for the applicable
author snapshot rather than treating a historical file in another branch
as the latest version.

## The two studies with an earlier narrative structure

The other authors number their W01 fields individually. This lookup retains
the [accepted inventory decision](../plans/S02.md) and the
[migration conflict study](../plans/S24.md) without rewriting either as an
unperformed experiment. The labels below locate all eighteen review areas.
Only S02 closes an observed **inventory** question.

| Review area | S02 · baseline | S24 · demonstration boundary |
|---|---|---|
| 01. Question | Can a pinned public source be restored and measured? | How to retain the no-write oracle while proving a stored journey? |
| 02. Project evidence | Scope and measurement sections, 258 source inputs, 112 build files | Conflict section, old journey and six independent-context samples |
| 03. Missing evidence | Private durability and stronger isolation | Exact entry cut and dynamic coverage |
| 04. Alternatives | File copy, shared worktrees with recovery bundle or isolated clones | Duplicated UI, runtime fallback or explicit composition |
| 05. Official sources | Git, npm, Playwright and GitHub references | AWS migration guidance and Playwright configurations |
| 06. Engineering case | GitLab restore postmortem | Meta delivery boundaries |
| 07. Tradeoffs | Recovery and object reuse versus isolation | Reuse versus accidental fixture inclusion |
| 08. Risks | Lost history, restricted media or stale evidence | False receipts and cross-stay state |
| 09. Complexity | Comparative setup and reconciliation cost | Moderate incremental composition change |
| 10. Maintenance | Track references, prerequisites, manifests and restores | Per-slice adapters and both test compositions |
| 11. Scaling | Bound incremental chains and verify recovery time | Keep conditional states bounded rather than cloning by property |
| 12. Test strategy | Independent restore, build and outcome ledger | Entry graph controls, separate projects, stale and duplicate tests |
| 13. Acceptance | File agreement and honest first-outcome accounting | Legacy behavior preserved and real persisted effect independently observed |
| 14. Recovery | Restore in a fresh location and reconcile refs | Revert only compatible code; retain receipts and offsets |
| 15. Recommendation | Worktrees plus recovery bundle for inventory only | Shared components with explicit composition |
| 16. Dependencies | S01 reliability, S08 rights, S22 data recovery | S03–06, S09–11 and S22, followed by applicable service gates |
| 17. Owner decisions | No new commercial decision for inventory | No commercial decision for a reversible boundary |
| 18. Deferred decisions | Permissions, licensed media, production and field use | Final entry points, demo future and enabled operating scope |

NFR-09 and NFR-10 connect S02 to engineering recovery and privacy of the
development view. Its baseline evidence describes limitations, not a
demonstration of either future gate. Any acceptance change requires a new
review, updated lookup and explicit version decision.
