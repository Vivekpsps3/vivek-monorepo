# Motion system

Tokens live in `packages/ui/tokens.css` and helpers in `packages/ui/motion.css`. Overlay timing helpers live in `packages/ui/src/overlay-motion.ts` and read those tokens. There is no second token sheet.

## Timing

Begin on input. Text, focus, and hit areas become usable immediately. Never delay a routine workflow for animation. Never wait for animation to commit data.

| Token | Duration | Use |
| --- | --- | --- |
| `--motion-press` | 60ms | Surface down 1px |
| `--motion-hover` | 90ms | Hover tint |
| `--motion-fast` | 110ms | Release |
| `--motion-select` | 140ms | Selection rule |
| `--motion-reveal` | 180ms | Menus, dialogs, expand |
| `--motion-sheet` | 220ms | Bottom sheets |
| `--motion-exit` | 120ms | Overlay exit |
| `--motion-content` | 240ms | Shared-element continuity |
| `--motion-scene` | 540ms | Camera toward a selected part |

Easings: `--ease-settle` `cubic-bezier(.2,.8,.2,1)`, `--ease-exit` `cubic-bezier(.4,0,1,1)`, `--ease-camera` `cubic-bezier(.45,0,.2,1)`.

## Choreography

- Contact: hover 90ms, press 60ms, release 110ms. Focus is instant. Validation appears at once, without shake.
- Reveal: expand from the attached edge in 180ms. Dialog travels 8px in 180ms. Sheet travels 24px in 220ms. Exit 120ms. Labels stay opaque. Back reverses the relationship. Unrelated apps cut.
- Continuity: match one safe object by identity. Numbers update immediately. Do not roll digits or animate charts from zero.
- Manipulation: follow the pointer after 6px intent. Escape cancels.
- Wait: after 180ms show static placeholders. After 2s name the work. No repeating shimmer.
- Scene: select first, then ease the camera 420–650ms. A second pick retargets from the current pose. Direct manipulation stops travel. Pause offscreen.

## Overlay enter and exit

`ui-dialog`, confirm dialogs, phone sheets, and `ui-menu` keep the overlay mounted for the 120ms exit when the user dismisses it. Focus returns immediately. The next keyboard command sees `aria-expanded="false"` and no `role="dialog"` / `role="menu"`. Labels stay at opacity 1. Confirm and save still resolve on the input, not on animation end.

Rapid open/close interrupts from the current transform and finishes in the last requested state. A close during enter, or an open during exit, does not queue.

## Lock and owner change

Lock and owner change are synchronous cuts, including outgoing animated content. `lockFinance` calls `beginOverlayPrivacyCut()` after the key is wiped and before vault snapshots drop, then `endOverlayPrivacyCut()` after lock finishes. Session clear and owner identity change cut the same way. Destroying an open overlay also cuts. Vault clearing is never delayed for animation. Do not snapshot vault content for a transition.

Search is the lock exception. `suite-search-dialog` sets `cutOnLock` false, drops Finance names in the same turn, and keeps Travel and Media results on screen. Owner change and logout still cut search.

User dismiss may animate. Lock, owner change, and destroy may not. A vault dialog that closes because lock ran unmounts immediately even if the host only flipped `open` after the presence marker cleared.

## Reduced motion

`prefers-reduced-motion: reduce` and `html[data-motion="reduce"]` set travel durations to 0ms. Placement is immediate. Exit unmounts in the same turn. A static outline replaces travel, parallax, reorder, and ambient loops. Town already stores an owner motion preference; wire it to `data-motion` when Game settings change.

## Switch

`@vivek/ui` still has no switch. Existing immediate settings use checkboxes or radios. I17 stays open until a real consumer needs a switch.
