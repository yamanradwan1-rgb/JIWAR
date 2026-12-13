# W00-P · Baseline, scope and recovery

**2026-12-13 UTC · Prime · checkpoint/w00-prime · W00 evidence, not product acceptance.**
Scope: [FR-01–28](../05-requirements.md), [wave gates](../06-roadmap.md),
[S02](../plans/S02.md). The only source of truth for this measurement is the
clean, unmodified public baseline. Previous Windows counts are historical.

## Admission and rollback

| Check | Observed |
|---|---|
| Origin | `https://github.com/yamanradwan1-rgb/JIWAR.git`, public; the connected account matches the repository owner and reports pull/push/admin. Connector capabilities are narrower than account permissions. |
| Git | One initial commit `f3ab5182dfe1de64e681cf0b9f6ae8843041031f`, tree `831d523a7bedcbccfb5744bbf66c946ec3cb8d09`. Clean main and live main + integration matched. Tag `public-baseline-20261213` object `43d51fba5e808430b87b5e4163443536699174af` peeled to the same commit. |
| Publication risk | Neither branch protected; no rulesets, Pages site, deployments, environments, workflows, baseline push runs, statuses or check runs reported. Owner confirmed no automatic deployment on integration or checkpoint, feature, fix and experiment branches. This is not permission to publish, change settings or write to main. Recheck before synchronizing. |
| Execution | Isolated working directories and output roots, shared Git object store. Linux x86_64; 9 visible CPUs, 9.7 GiB visible RAM, around 60 GiB free at intake; not a hosting or throughput commitment. Git 2.56.1, Node 24.24.0, npm 11.21.3. No Docker, Podman or PostgreSQL executable on PATH. |
| Limits | Shared sandbox identity is **not** a per-worker security boundary. No production credentials requested or needed. No verified off-host persistence for private runtime artifacts. No installed server-side authorization, private preview or CI protection inferred from repository files. |

Kept the source checkout untouched. Verified public history with `git fsck --full --strict`,
`git ls-remote origin 'refs/heads/*' 'refs/tags/*'` and independent GitHub reads.
Created one private recovery bundle (`git bundle create "$BUNDLE" main refs/tags/public-baseline-20261213`),
ran `git bundle verify "$BUNDLE"`, restored it with `git clone -b main "$BUNDLE" "$NEW"`
to a new directory, checked `git fsck --strict`, `git status -sb` and `git rev-parse HEAD^{tree}`.
From the restored root, `git ls-files -z | xargs -0 sha256sum` formed a private manifest.
Verification against the source succeeded for **258/258 files**. No database existed to restore.
For a future recovery, restore into an empty location, inspect newer remote and local refs,
reconcile outstanding ownership and work, then revalidate. Never reset newer work to this baseline.

| Private artifact or repository input | SHA-256 |
|---|---|
| Recovery bundle for this run | `29e2a5e51a39c4a98fd5bbb5929ba8fed71165cb390efe89bd144b8c3597bbd8` |
| Sorted-by-Git file hash manifest | `5aa652e8974319b799e96c341866cd5aea5937edc15a32a498ba891e3954dc1e` |
| package-lock.json | `0e921a1cc0b67984f50c8a57f456da5cc3d4ea9a0b84388077ea5ab36a959d63` |
| Arabic DOCX | `d74070658bbd5829b7e04f09b86556c1ae6e3f2e8f57198e3f12932845b1ddb6` |
| English DOCX | `9bc84603efa7f0692c4ed9ace34dbf17121b8d5c12877dbe2134289552843624` |
| Brand source | `91d3bfe9ce595cd48f4daaa58fe059d23c145758e47d829e7626f4657da3af54` |

## Data, media and source boundaries

- Git inventory: 14 root files, 2 edge files, 69 documentation inputs, 68 public assets,
  1 local import script, 83 source files and 21 test-related files. Exclude build output,
  caches, private photos, per-machine settings, bundles, raw recordings, logs, credentials,
  databases and traces from all public changes. Select files by path, not a blanket add.
- No flagged credential filenames or matches in a limited high-signal scan of 258 tracked
  files (including DOCX XML and extracted PDF text) for private keys, provider markers,
  literal secrets and credentialed URLs. This is not security certification, a complete
  secrets audit or evidence that downstream deployment variables are safe.
- The image approval manifest is empty. All 21 local references (16 originals plus 5
  responsive derivatives) under the excluded property presentation folder are absent.
  Do not copy, rename or mock a generic image as a verified property photo. Preserve the
  original assertions and classify the dependency separately. A public-safe fallback
  should use rights-cleared original or licensed editorial images, distinct descriptive
  EN/AR captions and source/scope/hash records. Property-specific claims need actual
  approval; show honest regional or illustrative labels otherwise. See
  [approvals](../../reviews/phase01-4-premium/hilton-final/APPROVALS.md) and
  [existing mapping](../../../src/features/legal/asset-credits.tsx).
- All 33 hashes in the brand manifest match the files. Source PDF inspected (14 pages).
  Hash agreement is not design sign-off: the live Threshold uses stroke 116 and radius 257
  inside its retained slot; the older implementation note describes stroke 114 and radius
  269. Its actual primary inks also differ from the guide. Preserve the existing artwork
  while S15 reconciles the visual variants; do not silently switch them.
- `cloudflare/_worker.js` is a static asset handler. No-index headers are not access
  control. Guest, staff, commercial and partner surfaces are fixtures or local state,
  not independent authenticated sessions.

## Scope reconciliation

Both original PRD 1.0 documents contain 10 tables and 109 table rows each.
Extracting DOCX body paragraphs and table cells in order produced the same 28 unique
FR identifiers. All 28 Arabic requirement labels and criteria match the engineering
matrix exactly. Both languages agree on 24 core requirements, two gift extensions
and two optional restaurant/voucher requirements. HQ remains internal, not a guest route.
Hotel services and hotel dining do not depend on external partners. The PRD describes
settlement choices, but the later owner decision defers all money movement and room
charges. Preserve server-side price calculations; do not simulate collection.
Defer live PMS/POS, partner activation and commercial terms. No real data or deployment.
A real-time protocol remains undecided until S11. Capacity is a test target, not a claim.

## Execution evidence · 03:08 UTC

Ran from the recovered baseline with a clean working tree. Artifacts and logs are
retained separately from public Git. TypeScript 5.9.3, Vite 7.3.8, Playwright 1.65.1.

| Command | Result |
|---|---|
| `npm ci --no-audit --no-fund` | First failed before install (default home cache unavailable). Retried with `npm_config_cache` in private writable storage: 182 packages added. ESLint 9.39.5 deprecation and esbuild lifecycle warning recorded. This is not a dependency advisory audit. |
| `npm run typecheck` | Exit 0. |
| `npm run lint` | Exit 0 on the current public tree. Prior presentation-folder errors are not current failures; docs and generated reports are excluded by the existing configuration. |
| `npm run build` | Exit 0. 112 output files rechecked. The largest JS chunk was 323.69 kB raw, 104.00 kB gzip (not a full route budget). |
| `npm run test:e2e -- --list` | 270 cases, 16 specs. Five additional standalone .mjs helpers; no separate unit/integration runner configured. This is discovery, **not** 270 passes. |
| `CI=1 npm run test:e2e` | Assigned to Worker 2 in a separately verified snapshot. System browser launcher lacks its payload. A documented launch-only override for isolated Chromium 158 rather than Playwright's pinned 159 is in progress. Keep all 270 first outcomes, including missing-media and environment failures. |

The build list (`find dist -type f -print0 | sort -z | xargs -0 sha256sum`) hashed to
`94ee6c8880b4607bf5666f248b5c30f531ffec17b0ae32c283cc9738d88a2f59`.
The original 258 files still matched and the restored checkout remained clean.
No main/integration merge, public site, deployed preview or production action.
