#!/usr/bin/env python3
"""Build-time diagnostics for Nice Ludo source and generated APK."""
from pathlib import Path
import sys
import zipfile

def require(condition, message):
    if not condition:
        print(f"DIAGNOSIS: FAIL — {message}")
        raise SystemExit(1)
    print(f"DIAGNOSIS: PASS — {message}")

root = Path(__file__).resolve().parents[1]
app = (root / "www/app.js").read_text(encoding="utf-8")
html = (root / "www/index.html").read_text(encoding="utf-8")
css = (root / "www/style.css").read_text(encoding="utf-8")

if len(sys.argv) == 1 or sys.argv[1] == "source":
    for mode in ("classic", "supreme", "turbo", "ninja"):
        require(f'data-mode="{mode}"' in html, f"{mode} mode selector exists")
        require(f"{mode}:" in app, f"{mode} mode metadata exists")
    require("selectedMode!=='classic'&&selectedMode!=='supreme'" in app,
            "unimplemented modes remain gated instead of entering another ruleset")
    require("state.mode==='supreme'?1+Math.floor(Math.random()*6):chooseDiceValue()" in app,
            "Supreme uses its own fair dice path; Classic keeps its weighted dice function")
    require("function chooseDiceValue()" in app and "function weightedDice(weights)" in app,
            "Classic weighted dice functions are present")
    require("state.tokenPoints[tag]+=points.length" in app and "state.tokenPoints[tag]+=56" in app,
            "Supreme step points and home bonus are present")
    require("state.tokens[otherTag]=state.mode==='supreme'?0:-1" in app,
            "capture return position is mode-specific")
    require("function startSupremeTimer()" in app and "function finishSupremeGame()" in app,
            "Supreme timer and match-end handlers are present")
    for element_id in ("modeHud", "modeTimer", "modeScores", "startGame", "board"):
        require(f'id="{element_id}"' in html, f"HTML element #{element_id} exists")
    require(".mode-hud" in css and ".score-chip" in css,
            "Supreme HUD styles are present")
    print("DIAGNOSIS: Source checks completed. These are structural checks, not simulated gameplay.")
    if len(sys.argv) == 1:
        raise SystemExit(0)

apk = Path(sys.argv[2] if len(sys.argv) > 2 else
           root / "android/app/build/outputs/apk/debug/app-debug.apk")
require(apk.is_file(), f"APK exists at {apk}")
require(apk.stat().st_size > 100_000, f"APK size is plausible ({apk.stat().st_size} bytes)")
with zipfile.ZipFile(apk) as archive:
    require(archive.testzip() is None, "APK ZIP archive integrity is valid")
    names = set(archive.namelist())
    def find_asset(name):
        return next((n for n in names if n.endswith("/assets/public/" + name)
                     or n == "assets/public/" + name), None)
    for asset in ("index.html", "app.js", "style.css"):
        entry = find_asset(asset)
        require(entry is not None, f"APK contains bundled {asset}")
        bundled = archive.read(entry).decode("utf-8")
        if asset == "app.js":
            require("function startSupremeTimer()" in bundled and
                    "function chooseDiceValue()" in bundled,
                    "APK JavaScript contains Supreme and Classic rule handlers")
        elif asset == "index.html":
            require('data-mode="supreme"' in bundled and 'id="modeHud"' in bundled,
                    "APK HTML contains Supreme selector and HUD")
print("DIAGNOSIS: APK verification completed successfully.")
