# JIWAR | جِوار — Phase 01.3 brand implementation

## Authority and scope

The owner-supplied 14-page `JIWAR_Brand_Identity_Guidelines_Source.pdf` is the visual authority for this phase. Native source SHA-256 `91d3bfe9ce595cd48f4daaa58fe059d23c145758e47d829e7626f4657da3af54`, 2,180,843 bytes. The pages have 960 × 540 pt geometry and 3840 × 2160 embedded raster artwork. The text layer is extractable; original editable vector artwork was not supplied. All fourteen pages were inspected visually, not inferred only from extraction. Product behavior remains governed by the original product and simulation specifications; Phase 02 and actual operations are out of scope.

Preserve Serein Dead Sea Resort and Maison Noura as fictional illustrative profiles, all existing service/dining/merchant contexts and financial meanings, and the independent prospective-client disclosure. No affiliation, live data, live redemption, credentials, orders, requests, payment, deployment or business-state changes are represented by the brand migration.

## Master identity

Threshold, not the rejected Shared Space or Proximity directions, is the selected architectural mark. `public/brand/manifest.json` records the source/font hashes, normalized geometry, shaped wordmark parameters, viewBox artwork dimensions, minimum widths, external clearance units and individual SHA-256 digests. All 33 artwork files were independently hash-checked before publication. `public/jiwar-mark.svg` is a byte-identical copy of the approved monochrome Sand favicon.

The page 03 mark was measured at native raster size. Its normalized bounding box is 652 × 748 units. The arch has two vertical legs, radius 269, constant stroke 114, squared ends and an open bottom. The circular guest dot is centered at (326,498), diameter 172. Exact path: `M57 748V326A269 269 0 0 1 595 326V748`. A raster foreground mask against the supplied page, using RGB-distance threshold 55, yielded intersection-over-union 0.9904425. This is a reconstruction fidelity metric, not proof of possession of the original vector master. The independent worker measurements of pages 03, 05 and 14 support the same proportions.

The bilingual lettering is real SVG outline geometry. The Latin wordmark uses Alexandria 600, tracking 0.16em (+160/1000), following the reference. Arabic uses shaping-aware HarfBuzz/FontTools outlines, the complete جِوار including kasra, uniform scale, no tracking and optical weight 500 selected by visual comparison of 450/500/550/600 against pp04/14. The Arabic optical adjustment is documented because source specifies weight balance rather than a separate numeric Arabic weight. Do not use live text as the formal identity or mirror, skew, distort, trace screenshots into bitmap containers, or apply effects to the mark. All 25 SVG files contain no embedded raster or live text. Source comparisons: `docs/reviews/phase01-3/lead-master/wordmark-comparison.png`, `arabic-optical-comparison.png`, `master-specimen.png`, plus measured geometry in `worker-01/brand-raster-measurements.json`.

### Asset family and placement

| Asset family | Rule |
|---|---|
| `threshold-{primary,reversed,mono-light,mono-slate}.svg` | Mark only. Visible minimum 16 CSS pixels; below 32 use monochrome. |
| `horizontal-{variant}.svg` | Formal bilingual signature, fixed orientation. Visible minimum 120px; prefer larger in editorial spaces. |
| `stacked-{variant}.svg` | Formal bilingual stacked lockup, visible minimum 80px. |
| `compact-{en,ar}-{variant}.svg` | Language-specific optically balanced outline signature for constrained space. |
| `wordmark-{en,ar}.svg` | Outlined standalone artwork for approved compositions. |
| `app-icon-master.svg`, `app-icon-1024.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Brand asset exports only; no native app or PWA is introduced. |
| `favicon.svg`, `favicon-dark.svg`, 16/32px PNG counterparts | Square browser icon canvases, monochrome; tiny viewport is a constrained optical exception to the full external clearance rule. |

Primary: black arch/Bronze dot on exact Sand. Reversed: Sand arch/Bronze dot on exact Near Black. Monochrome light: black; monochrome Slate: Sand. Use monochrome on derived light surfaces rather than inventing colors. Never place the logo over busy photography. Provide meaningful localized accessible naming for the linked brand and avoid duplicate announcements of decorative instances. External clear space is twice the dot diameter on all sides of tight artwork. Calculate it from manifest `clearSpaceUnits / artworkWidth * visibleWidth`; e.g. 160px Threshold has 84.42px clearance, 340px horizontal artwork has at least 28.2px clearance. The corrected real-size specimen uses 29px for the latter. The mark's fixed orientation applies in RTL and LTR. The minimum size rules apply to each signature variant's visible artwork, not its padded wrapper.

## Central palette contract

| Primitive | Exact value | Role |
|---|---|---|
| `--color-near-black` | `#161616` | Main ink, leading dark surfaces and action |
| `--color-sand` | `#D3C3B9` | Official warm ground and light text on dark surfaces |
| `--color-slate` | `#3D4D55` | Secondary ink, secondary dark surface, meaningful light control boundaries |
| `--color-greige` | `#A79E9C` | Decorative separators or restrained tonal treatment, not sole essential boundary |
| `--color-bronze` | `#B58863` | Restrained focal dot/accent; never ordinary low-contrast light-surface text |
| `--color-navy` | `#102A36` | Secondary/semantic emphasis and light-surface focus |

The approved working semantic direction is a Sand-derived warm workspace (`#E2D8D1`) and lighter Sand surface (`#F1EBE7`), exact Near Black primary action and Sand on action, Slate secondary text, Greige separators and stronger Slate control boundaries. These are derived neutral tones, not additions to the official palette. Preserve existing public semantic names where needed for component compatibility, but migrate old decorative color literals and aliases to actual roles. The status system must retain explicit status labels and recognizable shapes/icons, including warning and danger distinctions; do not add an unapproved green/red/blue family. Distinguish informational, successful, warning and danger states without depending on hue. Bronze should remain a single focal emphasis, not repeated decorative decoration.

Measured source-color ratios: Near Black/Sand 10.58:1, Near Black/Bronze 5.74:1, Slate/Sand 5.13:1, Navy/Sand 8.73:1, Bronze/Sand 1.84:1, Greige/Sand 1.53:1. Apply WCAG 2.2 ordinary-text 4.5:1, large text 3:1 and essential control boundaries 3:1 where applicable, and visible focus on light and dark surfaces. These pair checks are not a claim of whole-application conformance.

## Type and visual language

Alexandria is the unified Arabic and Latin type family, locally served with a variable WOFF2 face and SIL Open Font License. Verified upstream font reference: Google Fonts `ofl/alexandria/Alexandria[wght].ttf`, SHA-256 `DB8AE03B62D55A65AA4E04307878DF8C00D6E5388E4800635CBE0E22B6411B64`. Use 600 for headings, 500 for UI, 400 for body/tables and 300 for captions where readability permits. Source display rhythm 64/44/32/28/24; responsive and dense UI adaptations are allowed to maintain readable text and working layouts. Avoid decorative tracking on Arabic or mixed references. Use logical layout properties, `bdi` and directional arrow handling. Font licensing source: https://github.com/google/fonts/tree/main/ofl/alexandria . Contrast and non-color semantics: https://www.w3.org/TR/WCAG22/ .

Use existing Lucide functional icons with approximately 2px rounded strokes. Keep functional pictograms when they convey the service; do not reintroduce the old house as a brand mark. Use selective tonal arch motifs only, no glass, ornamental gradients or decorative animation. Preserve local licensed illustrative hospitality photography and natural product colors; avoid misleading claims that the images depict Hilton. Do not add a logo over busy imagery.

## Integration and verification

Historical measurement reports were archived. For current validation use [the preview checklist](../autonomy/11-preview.md) and attach new evidence for the tested revision. This document records brand references only.

Minor remaining typography deviations found in independent review: negative tracking on a few existing heading/stat styles and 550 control weight instead of the reference 500. These have not been presented as exact typography compliance.
