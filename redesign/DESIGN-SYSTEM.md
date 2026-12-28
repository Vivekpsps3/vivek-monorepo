# Soundings design system

Authoritative values live in `packages/ui/tokens.css`. This file explains how to use them.

## Colour

| Role | Token | Day | Night |
| --- | --- | --- | --- |
| Ground | `--ground` / `--bg` | `#F6F5EE` | `#10191F` |
| Work surface | `--work` / `--card-bg` | `#FFFEF8` | `#19262D` |
| Selection | `--selection` | `#E2EBEE` | `#203746` |
| Ink | `--ink` / `--text` | `#182935` | `#EEF2E9` |
| Secondary ink | `--ink-secondary` | `#50616A` | `#AFC0C5` |
| Fine rule | `--rule` / `--border` | `#D3D9D7` | `#34454D` |
| Control edge | `--edge` / `--border-control` | `#737F85` | `#84979F` |
| Action and focus | `--action` / `--accent` | `#174BB3` | `#9BC1FF` |
| Cut mark | `--mark` | `#A34221` | `#FF9B71` |
| Confirmed | `--confirmed` / `--success` | `#006957` | `#73DCC0` |
| Caution | `--caution` / `--warning` | `#85510B` | `#F6C46F` |
| Error | `--error` / `--danger` | `#B33127` | `#FF968E` |
| Hypothesis | `--hypothesis` | `#755192` | `#D2ACFF` |

Write on the work surface. Use ground-coloured text on action fills. Fine rules separate groups. Stronger edges bound controls. Vermilion is the cut, not a second accent. Night shadows stay coloured. Do not invert photos, charts, or maps. Town hour is independent of UI theme.

## Type

| Role | Token | Size / leading | Use |
| --- | --- | --- | --- |
| Caption | `--text-caption` | 13 / 18 | Axis, provenance |
| Index | `--text-index` | 14 / 20 | Labels, dense data |
| Working | `--text-working` | 16 / 24 | Body, actions at 600 |
| Section | `--text-section` | 19 / 24 | Sentence case |
| Page | `--text-page` | 26 / 32 | One sans heading per view |
| Quantity | `--text-quantity` | 32 / 36 | Principal figures |
| Date or title | `--text-title` | 40 / 44 | Serif |
| Public name | `--text-public` | 56 / 56 | Serif |

`--font-sans` is Source Sans 3. `--font-serif` is Source Serif 4. Tabular lining digits for comparisons. System monospace for IDs, code, and ciphertext. Display tracking is `-0.02em`. Prose measure is 58–70 characters.

## Space and layout

Labels sit 4px above fields. Controls sit 8px apart. Rows group at 16px. Topics group at 32px.

| Viewport | Columns | Margin | Gutter |
| --- | --- | --- | --- |
| ≥1100 | 12 | 40 | 24 |
| 760–1099 | 8 | 24 | 16 |
| <760 | 4 | 16 | 12 |
| 320 | 4 | 12 | 12 |

Max content 1440px. Forms cap at 560px. Stack when a container cannot fit a 320px list, gutter, and 336px inspector.

Primitives: `.soundings-page`, `.soundings-grid`, `.soundings-index`, `.soundings-form`, `.soundings-prose`, `.soundings-cut`.

## Construction

Square artwork. 3px field and button corners. 6px overlays. 12px top corners on sheets. Circles mean a point, a person, or a single choice. No shadow on resting content. Menus and dialogs: 1px edge, 2px contact shadow at 10% ink, diffuse `0 12px 32px` at 14% black. Modal scrim 38% near-black, no blur.

## Icons and illustration

Icons are 20px optical drawings on a 1.75px stroke, flat ends, softened joins. Destinations must read at 16px by silhouette. Unfamiliar icons pair with words. The cut is a 10×5 V with a 2px vermilion square. Use it once per view. The shoreline drawing is reserved for Hub, Town, and the public Signal House.

## Controls

One filled verb per decision. Secondary outlined, tertiary text. Hover tints. Press darkens by day and lightens at night. Pending keeps width and verb. Focus is a 2px action outline with a 2px ground gap. Selection uses fill, check, and accessible state. Permanent labels. Validate on blur or submit. Native select for short stable choices.

## Data

Solid ink for observations, separated dashes for schedules, violet bands for simulated ranges. Missing observations interrupt a line. Show zero. Label ends directly. Nearby numerical table. Bars begin at zero.

## Themes

`data-theme="light"` and `data-theme="dark"` share token names. Forced colours map to system colours. Contrast-more strengthens rules and secondary text.
