# Mobile system

Design workflows at 360–390px first, then expand.

## Chrome

Below a short title bar, phone destinations are Hub, Apps, Add, Find, and Sections, labelled at the bottom. Apps shows up to three pins first. Editing replaces navigation with Cancel and the commit verb. Respect safe areas. One sheet at a time: half-height for choices, full-height for writing. Close, Back, and drag dismissal guard drafts alike.

Desktop keeps the 56px masthead: monogram to Hub, app switcher, current section, Search, Add, lock, and account.

## Reach and input

- Touch targets at least 44×44 CSS pixels, without overlap.
- No action available only on hover.
- No mandatory precision gesture.
- Browser zoom stays available. Do not set `user-scalable=no`.
- Focused inputs remain visible above the software keyboard.
- Submit and cancel stay reachable.
- Forms preserve eligible drafts through layout changes.
- Mobile Back preserves context through `ReturnContext`.

## Data on a small screen

Narrow tables show identity, primary figure, and time in the row. All fields appear in labelled detail. Comparison mode keeps a frozen name column and local horizontal scroll. Touch charts use a fixed readout above the plot and previous/next controls. Vertical drag scrolls the page. Maps and models take gestures only after explicit interaction, with zoom, reset, and list alternatives.

Short landscape puts detail beside the scene, collapses chrome to one edge, and keeps page scroll available.

## Current state

Dialogs already become sheets at 768px. Below 760px the private shell shows a labelled phone dock: Hub, Apps, Add, Find, Sections. Apps and Sections open the existing switcher as a sheet. Header Search, Add, and Lock hide on phone; those actions live on the dock, Find, and Settings. `--phone-nav-h` is 56px plus safe-area inset. Focusing a form that has Cancel and a commit verb replaces the dock with those two actions. The form stays mounted so drafts survive the chrome change, rotation, and keyboard inset. The dock and sticky form actions sit above the software keyboard. Search is a Soundings sheet: the field takes initial focus, Close stays visible, each result has a visible Open, and arrows move the keyboard choice.

## Checks

No unintended horizontal page overflow. 320, 390×844, short landscape, tablet, and 1280×800. Normal and 200% text. Both themes.
