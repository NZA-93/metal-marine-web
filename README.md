# Metal Marine HTML5

Origin is the source of truth for the Godot project. This repository contains the web export and its browser-specific presentation and controls.

Run `python3 -m http.server 8090 --bind 127.0.0.1` here, then open http://127.0.0.1:8090/ in a WebGL 2 browser. The loader needs HTTP; opening `index.html` from disk won't work.

## Playing

Select a chapter with Left/Right or tap its portrait. Press Enter or select **Deploy**. The Controls panel is also available during play with Esc, P or the pause button. Switching tabs pauses the game.

- Move with A/D or Left/Right. Aim up with W/Up; crouch or aim downward in the air with S/Down.
- Jump with Space/Z, hold X to fire, use C for a grenade and V for melee.
- On a touchscreen, slide the stick to move and aim while using the action buttons. Toggle the pad or sound in Controls.
- Defeat the final boss to clear the stage. Death automatically returns you to the last checkpoint.

## Updating the export

Keep the custom `index.html`, `game.css`, `game.js`, `web.gd` and art when updating the generated Godot files. Update the pack and WASM sizes in `game.js` for download progress. No changes to the generated engine or pack are needed.

The loader mounts `web.gd` as an autoload via Godot's in-memory `override.cfg`. It relies on the 4.7.2 export's `Game` singleton, `ChapterSelect` and `StageDhulgath` scene APIs and the 640 × 448 viewport. Check those integration points after re-exporting.

With the local server running, run the browser smoke test using Node and Playwright:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/play.cjs
```

The test exercises keyboard and touch deployment, firing, pause/resume, focus loss, and returning to chapter select. Also check simultaneous movement and firing on a touch device and the boss health bar in a playthrough.

Oxanium Bold is distributed under the [SIL Open Font License](OFL.txt).
