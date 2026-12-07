#!/usr/bin/env python3
"""Check WCAG contrast for semantic color pairs in design/tokens.json.

Usage: python3 contrast-check.py [path/to/tokens.json]
Copy to scripts/ in the project. Edit PAIRS to match the project's tokens.
"""
import json
import re
import sys

ACTIVITY_TOKENS = ["strength", "endurance", "power-endurance", "cond-strength", "cond-endurance", "climb-outdoor", "climb-indoor", "boulder-indoor", "boulder-outdoor", "assess-strength", "assess-endurance", "assess-cond-strength"]

PAIRS = [
    # (foreground, background, minimum ratio, label)
    ("text", "bg", 4.5, "body text"),
    ("text", "surface", 4.5, "text on drawer"),
    ("text", "control", 4.5, "button label"),
    ("text", "control-pressed", 4.5, "button label, pressed"),
    ("text-muted", "bg", 4.5, "muted text"),
    ("text-muted", "surface", 4.5, "muted text on drawer"),
    ("text-muted", "cell", 4.5, "day number on empty day"),
    ("text", "month-card", 4.5, "month name on month card"),
    ("text", "cell-hover", 4.5, "day number on hovered day"),
    ("on-primary", "primary", 4.5, "primary button label"),
    ("on-primary", "primary-hover", 4.5, "primary button label, hover"),
    ("on-primary", "primary-pressed", 4.5, "primary button label, pressed"),
] + [
    pair
    for a in ACTIVITY_TOKENS
    for pair in (
        (a, "cell", 3.0, f"{a} plan bar on day"),
        ("on-activity", a, 4.5, f"day number on {a} day"),
        (a, "bg", 3.0, f"{a} day on page"),
        (a, "surface", 3.0, f"{a} marker on panel"),
    )
] + [
    # Session cards are titled ("Training", "Climbing", "Assessment") in the activity colour.
    pair
    for a in ACTIVITY_TOKENS
    for pair in (
        (a, "surface-raised", 4.5, f"card title in {a}"),
        (a, "surface", 4.5, f"draft title in {a} in the add box"),
        # Activity buttons in the add box keep the surface on hover and press (border states).
    )
] + [
    ("danger", "surface", 4.5, "remove button text"),
    ("success", "surface", 4.5, "weight step on plan"),
    ("success", "surface-raised", 4.5, "weight step on raised card"),
    ("success", "bg", 4.5, "weight step in add box"),
    ("border-strong", "surface", 3.0, "input border on drawer"),
    ("border-strong", "bg", 3.0, "control border on page"),
    ("focus-ring", "bg", 3.0, "focus ring on page"),
    ("focus-ring", "surface", 3.0, "focus ring on drawer"),
]


def resolve(value, tokens):
    match = re.fullmatch(r"\{(.+)\}", value)
    if not match:
        return value
    node = tokens
    for part in match.group(1).split("."):
        node = node[part]
    return resolve(node, tokens)


def luminance(hex_color):
    h = hex_color.lstrip("#")
    channels = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    channels = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]


def ratio(a, b):
    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "design/tokens.json"
    tokens = json.load(open(path))
    failures = 0
    for mode in ("light", "dark"):
        colors = tokens.get("semantic", {}).get(mode, {}).get("color")
        if not colors:
            continue
        print(f"\n{mode.upper()}")
        for fg, bg, minimum, label in PAIRS:
            if fg not in colors or bg not in colors:
                print(f"  skip  {label}: token missing")
                continue
            value = ratio(resolve(colors[fg], tokens), resolve(colors[bg], tokens))
            ok = value >= minimum
            failures += not ok
            print(f"  {'pass' if ok else 'FAIL'}  {value:5.2f}:1 (min {minimum})  {label}  [{fg} on {bg}]")
    print(f"\n{failures} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
