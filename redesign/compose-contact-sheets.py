#!/usr/bin/env python3
"""Compose labeled contact sheets from synthetic audit screenshots."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT / "screenshots"
OUT = SHOTS

IVORY = (247, 241, 229)
NAVY = (26, 39, 68)
TEAL = (18, 105, 99)
CARD = (255, 249, 237)
MUTED = (90, 98, 112)
RULE = (214, 204, 186)
WHITE = (255, 255, 255)

FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def fit(im: Image.Image, max_w: int, max_h: int) -> Image.Image:
    scale = min(max_w / im.width, max_h / im.height)
    size = (max(1, int(im.width * scale)), max(1, int(im.height * scale)))
    return im.resize(size, Image.Resampling.LANCZOS)


def wrap_label(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        trial = word if not current else f"{current} {word}"
        if draw.textlength(trial, font=fnt) <= max_w:
            current = trial
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines or [text]


def compose(
    filename: str,
    title: str,
    subtitle: str,
    tiles: list[tuple[str, str]],
    cols: int,
    tile_w: int = 620,
    tile_h: int = 400,
) -> Path:
    label_h = 52
    pad = 28
    gap = 18
    header_h = 108
    rows = (len(tiles) + cols - 1) // cols
    width = pad * 2 + cols * tile_w + (cols - 1) * gap
    height = header_h + pad + rows * (tile_h + label_h) + (rows - 1) * gap + pad
    canvas = Image.new("RGB", (width, height), IVORY)
    draw = ImageDraw.Draw(canvas)
    title_font = font(FONT_BOLD, 32)
    sub_font = font(FONT_REG, 16)
    label_font = font(FONT_BOLD, 15)
    missing_font = font(FONT_REG, 16)

    draw.text((pad, 22), title, font=title_font, fill=NAVY)
    draw.text((pad, 64), subtitle, font=sub_font, fill=MUTED)
    draw.line((pad, 96, width - pad, 96), fill=RULE, width=2)

    for i, (src_name, label) in enumerate(tiles):
        r, c = divmod(i, cols)
        x = pad + c * (tile_w + gap)
        y = header_h + r * (tile_h + label_h + gap)
        draw.rounded_rectangle((x, y, x + tile_w, y + tile_h), radius=10, fill=CARD, outline=RULE, width=1)
        src = SHOTS / src_name
        if src.exists():
            im = Image.open(src).convert("RGB")
            fitted = fit(im, tile_w - 12, tile_h - 12)
            ox = x + (tile_w - fitted.width) // 2
            oy = y + (tile_h - fitted.height) // 2
            canvas.paste(fitted, (ox, oy))
        else:
            msg = f"Missing: {src_name}"
            tw = draw.textlength(msg, font=missing_font)
            draw.text((x + (tile_w - tw) / 2, y + tile_h / 2 - 10), msg, font=missing_font, fill=TEAL)
        lines = wrap_label(draw, label, label_font, tile_w - 8)
        ly = y + tile_h + 8
        for line in lines[:2]:
            draw.text((x + 4, ly), line, font=label_font, fill=NAVY)
            ly += 20

    out = OUT / filename
    canvas.save(out, "PNG", optimize=True)
    return out


def main() -> None:
    sheets = []
    sheets.append(
        compose(
            "contact-sheet-01-public-auth.png",
            "01  Public site and auth",
            "Synthetic local captures · visual-*.png · 1280×800 desktop, 390×844 mobile · 25 Dec 2026",
            [
                ("visual-public-home-desktop.png", "Public Home — editorial serif, paper ground"),
                ("visual-public-home-dark-desktop.png", "Public Home dark — ivory type on navy"),
                ("visual-public-home-mobile.png", "Public Home mobile — stacked, theme stays"),
                ("visual-public-work-desktop.png", "Public Work — three-column case layout"),
                ("visual-public-about-desktop.png", "Public About — long résumé, clear hierarchy"),
                ("visual-public-secrets-desktop.png", "Secrets — browser-only encryption demo"),
                ("visual-auth-login-desktop.png", "Sign in — username + vault passphrase"),
                ("visual-auth-signup-desktop.png", "Create account — same card language"),
                ("visual-public-404-desktop.png", "Unknown URL — raw JSON, no site chrome"),
            ],
            cols=3,
        )
    )
    sheets.append(
        compose(
            "contact-sheet-02-hub-shell.png",
            "02  Hub, search, and shell",
            "Private workspace · Hub is default arrival · Finance locked in visual Hub shots",
            [
                ("visual-hub-desktop.png", "Hub desktop — glance cards, Quick add, pins"),
                ("visual-hub-dark-desktop.png", "Hub dark — navy cards, mint chips"),
                ("visual-hub-mobile.png", "Hub mobile — Hub ▾ switcher, stacked cards"),
                ("usability-hub-populated.png", "Hub populated (usability) — trip, net worth"),
                ("visual-hub-agenda-desktop.png", "Agenda — sparse month, Plan a trip"),
                ("visual-search-results-desktop.png", "Search results — Travel group, dates right"),
                ("visual-search-dialog-desktop.png", "Search dialog — Ctrl/Cmd-K, teal focus"),
                ("visual-app-switcher-mobile.png", "Mobile app switcher — pills + Sections in"),
                ("visual-settings-desktop.png", "Settings index — working tree shows API keys"),
            ],
            cols=3,
        )
    )
    sheets.append(
        compose(
            "contact-sheet-03-finance.png",
            "03  Finance vault",
            "Browser-decrypted after unlock · synthetic balances · empty chart well on Home",
            [
                ("visual-finance-vault-unlock-desktop.png", "Vault unlock — browser-only decryption copy"),
                ("visual-finance-home-empty-desktop.png", "Empty Home — First steps 2×2 actions"),
                ("visual-finance-home-desktop.png", "Seeded Home — net worth; empty chart well"),
                ("visual-finance-home-dark-desktop.png", "Home dark — same empty well, night palette"),
                ("visual-finance-home-mobile.png", "Home mobile — Refresh prices compact"),
                ("visual-finance-hall-desktop.png", "Accounts hall — hidden amounts until open"),
                ("visual-finance-holdings-desktop.png", "Holdings — Price column collides with badges"),
                ("visual-finance-bills-desktop.png", "Bills — metrics and table, strong layout"),
                ("visual-finance-activity-desktop.png", "Activity — December empty despite October seed"),
                ("visual-finance-planning-desktop.png", "Planning index — tool cards, generic dashboard"),
                ("visual-finance-imports-desktop.png", "Imports — empty receipt well"),
                ("visual-finance-pay-desktop.png", "Pay — employer column wraps awkwardly"),
            ],
            cols=4,
            tile_w=560,
            tile_h=360,
        )
    )
    sheets.append(
        compose(
            "contact-sheet-04-travel-media.png",
            "04  Travel and Media",
            "Owner-scoped SQL · provider keys stripped in e2e · Media Now cards crush labels",
            [
                ("visual-travel-trips-desktop.png", "Trips — one harbor drawing on every card"),
                ("visual-travel-trips-mobile.png", "Trips mobile — full-width cards"),
                ("visual-travel-trip-detail-desktop.png", "Trip detail — sparse itinerary chips"),
                ("visual-travel-terminal-desktop.png", "Terminal — Town-like room chips"),
                ("visual-travel-new-trip-desktop.png", "Plan a trip — form hidden until mode"),
                ("visual-travel-pto-desktop.png", "PTO — long policy form on first visit"),
                ("visual-media-now-desktop.png", "Media Now — “In progress” wraps per word"),
                ("visual-media-now-mobile.png", "Media Now mobile — wrap worse on phone"),
                ("visual-media-library-desktop.png", "Library — catalog grid, initials covers"),
                ("visual-media-item-detail-desktop.png", "Item detail — broken-looking cover fallback"),
                ("visual-media-search-desktop.png", "Media Search — providers disabled in harness"),
                ("visual-media-calendar-desktop.png", "Media Calendar — today vs month mismatch"),
            ],
            cols=4,
            tile_w=560,
            tile_h=360,
        )
    )
    sheets.append(
        compose(
            "contact-sheet-05-town-pixels-settings.png",
            "05  Town, Pixels, and Settings",
            "Town illustration is the strongest craft · Pixels Year is the memory artifact · connectors locked/disconnected",
            [
                ("visual-town-desktop.png", "Town map — isometric harbor, Today habits"),
                ("visual-town-dark-desktop.png", "Town dark — illustration kept, navy chrome"),
                ("visual-town-mobile.png", "Town mobile — Today in a disclosure"),
                ("visual-town-home-living-desktop.png", "Living room — cutaway + object list"),
                ("visual-town-library-desktop.png", "Reading Hall — illustrated room split"),
                ("visual-town-quests-desktop.png", "Quests — illustration dropped, plain list"),
                ("visual-town-clinic-desktop.png", "Clinic — vault-gated, washed illustration"),
                ("visual-pixels-year-desktop.png", "Pixels Year — teal day grid, lock on budget"),
                ("visual-pixels-year-mobile.png", "Pixels Year mobile — day-of-month matrix"),
                ("visual-pixels-day-desktop.png", "Pixels Day — stacked source cards"),
                ("visual-pixels-life-desktop.png", "Pixels Life — birthday gate in this capture"),
                ("visual-pixels-photos-desktop.png", "Pixels Photos — unlock to read Immich"),
                ("visual-settings-appearance-desktop.png", "Settings Appearance — theme + Town season"),
                ("visual-settings-photos-desktop.png", "Settings Photos — empty Immich connect"),
                ("visual-settings-mobile.png", "Settings mobile — header says Apps"),
                ("visual-town-residents-desktop.png", "Residents — no portraits, long text list"),
            ],
            cols=4,
            tile_w=560,
            tile_h=360,
        )
    )
    for path in sheets:
        im = Image.open(path)
        print(f"{path.name} {im.size[0]}x{im.size[1]} {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
