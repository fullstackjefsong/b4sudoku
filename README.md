# BBBSudoku

**Beaver Bing Bing Bing Sudoku. Chonky beavers, cozy puzzles.**

A super-kawaii, local-first Sudoku game full of fat beavers, acorns and soft
"bing bing bing" sounds. All art, sound and music are generated in code: no
accounts, ads, telemetry, CDN or internet dependency.

## Download & install (Windows)

**[⬇ Download BBBSudoku-Setup.exe](https://github.com/fullstackjefsong/b4sudoku/releases/latest/download/BBBSudoku-Setup.exe)**
(Windows 10/11, about 250 KB, no admin rights needed)

1. Run `BBBSudoku-Setup.exe` and click **Install**. The exe isn't code-signed,
   so Windows SmartScreen may warn you: choose **More info → Run anyway**.
2. Launch **BBBSudoku** from the Start menu or desktop. It opens in its own
   standalone app window (Microsoft Edge app mode, with Chrome as a fallback;
   no tabs or address bar), using a private profile so saves stay separate
   from your normal browsing. A beaver icon in the system tray lets you
   reopen or quit it.
3. To uninstall, go to **Settings → Apps → Installed apps → BBBSudoku**.

The installer puts one file in `%LOCALAPPDATA%\Programs\BBBSudoku`. That file
holds the whole game and serves it only to your own computer
(`http://127.0.0.1:41740`). Silent install: `BBBSudoku-Setup.exe /S`.

### Build the installer yourself

On Windows, run `.\installer\build.ps1`. It uses the C# compiler that ships
with Windows (.NET Framework 4.x) and writes `dist\BBBSudoku-Setup.exe`.
Tagged pushes (`v*`) build it in GitHub Actions and attach it to a release.

## Play from source

Requires Node.js 20 or newer. No dependencies to install.

```powershell
git clone https://github.com/fullstackjefsong/b4sudoku.git
Set-Location b4sudoku
npm start
```

Open **http://localhost:4173** (or run `.\Start-BBBSudoku.ps1`). Opening
`index.html` directly as a file will not work. Use `$env:PORT = '4174'` to
change the port.

## How to play

Fill every row, column and 3×3 box with 1–9. Wrong numbers turn red with a
little wobble. There are no lives and no game over.

| Action | Keyboard | Mouse |
| --- | --- | --- |
| Move | Arrows or WASD | Hover / click a cell |
| Place a number | 1–9 | Click a number pad button |
| Pencil note | Shift + 1–9, or N/Space to toggle pencil mode | Right-click a pad button; right-click a cell toggles pencil |
| Erase | 0, Delete, Backspace or E | Erase button |
| Undo / redo | Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) | Undo / Redo buttons |
| Hint | H | Hint button (poke the beaver for a giggle) |
| Music on/off | M | ♫ button |
| Pause | Esc or P | ❚❚ button |
| Start / next puzzle | Enter | |

Pressing the same digit again clears it. Hovering a cell highlights its row,
column and box with a soft squish.

### Difficulty levels

Every puzzle is randomly generated, has exactly one solution, and is graded
by the human techniques needed to solve it:

| Level | Givens | Techniques needed |
| --- | --- | --- |
| Baby Beaver | 44–48 | Naked singles only |
| Easy Beaver (default) | 36–40 | Hidden singles |
| Busy Beaver | 30–34 | Locked candidates, pairs |
| Chonky Beaver | 26–30 | Triples, X-Wing |
| Hardcore Beaver | 22–28 | Beyond the logic grader (trial & error) |

After three wins in a row, the beaver offers to level you up. You can change
the level anytime in Settings; it applies to the next puzzle.

### Hints

Each hint costs one acorn: **10 per puzzle** by default, with 5 or Unlimited
in Settings. A hint unfolds in up to three presses of the same acorn:

1. **Nudge:** highlights the row, column or box to look at.
2. **Explain:** points to the cell and names the trick.
3. **Fill:** places the number.

If you placed a wrong number, the hint points to that first.

### Sounds & music

Gentle synthesized effects play for hover, select, place, notes, erase,
mistakes, hints, completed units and wins, plus "bing bing bing" on the title
and the win screen. The lo-fi background loop (70 BPM, soft Rhodes, vinyl
crackle) is on by default at low volume. Music and effects have separate
toggles and volume sliders in Settings.

Progress, settings and stats are saved in the browser; leaving mid-puzzle
lets you continue later.

## Development & verification

```powershell
npm test
npm run check
```

`sudoku.js` is the engine: a bitmask backtracking solver, a technique-based
grader, a symmetric digger that keeps uniqueness, and seeded generation
(`worker.js` runs it off the UI thread). No build step. Edit and reload.
**When releasing, bump `CACHE` in `sw.js`** so installed copies refresh their
offline files. When testing edits, unregister the service worker or clear site
data first.
