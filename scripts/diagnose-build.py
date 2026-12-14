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
    require("selectedMode!=='classic'&&selectedMode!=='supreme'&&selectedMode!=='turbo'&&selectedMode!=='ninja'" in app,
            "Classic, Supreme, Turbo and the separate Ninja engine are active")
    require("function shuffledNinjaDeck()" in app and "Array.from({length:30}" in app and
            "function drawNinjaMove(player)" in app,
            "Ninja has a separate 30-move deck with five occurrences of each value 1–6")
    require("ninjaDone:new Set()" in app and "function finishNinjaGame()" in app,
            "Ninja has its own per-player move completion and score-based results")
    require("function ninjaMissedMove(player)" in app and
            "No elimination penalty." in app and "state.eliminated.add(player)" not in app[app.index("function ninjaMissedMove(player)"):app.index("function renderNinjaHud()")],
            "Ninja missed moves do not eliminate players")
    require("function startNinjaTimer()" in app and "function renderNinjaHud()" in app,
            "Ninja has its own timer, time bank and upcoming-move preview")
    require("state.dice=(state.mode==='supreme')?1+Math.floor(Math.random()*6):chooseDiceValue()" in app,
            "Supreme keeps fair dice and Classic keeps its weighted dice path")
    require("function chooseDiceValue()" in app and "function weightedDice(weights)" in app,
            "Classic weighted dice functions are present")
    require("if(state.mode==='turbo')return drawTurboDice(currentPlayer())" in app and
            "function drawTurboDice(player)" in app,
            "Turbo uses its own balanced dice sequence")
    require("state.mode!=='turbo'&&state.sixStreak>=3" in app,
            "Turbo does not apply the three-consecutive-sixes skip rule")
    require("state.tokenPoints[tag]+=points.length" in app and "state.tokenPoints[tag]+=56" in app,
            "Supreme and Turbo step points and home bonus are present")
    require("(state.mode==='supreme'||state.mode==='turbo'||state.mode==='ninja')?0:-1" in app,
            "Supreme, Turbo and Ninja capture return positions are mode-specific")
    require("function startSupremeTimer()" in app and "function finishSupremeGame()" in app,
            "Supreme timer and match-end handlers are present")
    require("function startTurboTimer()" in app and "function turboMissedMove(player)" in app and
            "function finishTurboGame()" in app,
            "Turbo move timer, missed-move elimination and results handlers are present")
    require("30000" in app and "10000" in app,
            "Turbo has a 30-second time bank and 10-second move clock")
    require("turboMaxMoves:count===2?30:count===4?18:24" in app and
            "function finishTurboGame()" in app,
            "Turbo uses fixed per-player move limits and score-based match results")
    for element_id in ("modeHud", "modeTimer", "modeScores", "startGame", "board"):
        require(f'id="{element_id}"' in html, f"HTML element #{element_id} exists")
    require(".mode-hud" in css and ".score-chip" in css,
            "Supreme HUD styles are present")
    print("DIAGNOSIS: Source checks completed. These are structural checks, not simulated gameplay.")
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
                    "function startTurboTimer()" in bundled and
                    "function startNinjaTimer()" in bundled and
                    "function chooseDiceValue()" in bundled,
                    "APK JavaScript contains Supreme, Turbo, Ninja and Classic rule handlers")
        elif asset == "index.html":
            require('data-mode="supreme"' in bundled and 'data-mode="ninja"' in bundled and 'id="modeHud"' in bundled,
                    "APK HTML contains Supreme selector and HUD")
print("DIAGNOSIS: APK verification completed successfully.")
