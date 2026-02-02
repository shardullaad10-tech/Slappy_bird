# Flappy — Modi vs Pipes (Canvas)

A lightweight Flappy Bird-style game built with **HTML5 Canvas + Vanilla JS**.

- Player is labeled **"Modi"**
- Obstacles are labeled **"Rahul Gandhi"** (on the pipes)
- No external images, libraries, or build tools
- Works on localhost (or by opening `index.html` directly)

> Note: Characters are shown as neutral, cartoon-like labels (not realistic likeness).

## Run locally

### Option A: Open directly
Just double-click `index.html`.

### Option B: Localhost (recommended)
If you have Python installed:

```bash
cd flappy-politics
python -m http.server 8080
```

Open: http://localhost:8080

## Controls
- **Space / Click / Tap**: Flap
- **R**: Restart
- **M**: Mute/unmute

## Files
- `index.html` — page + canvas
- `style.css` — UI styles
- `game.js` — game logic

## Customize
Edit these constants in `game.js`:
- `PLAYER_NAME`
- `PIPE_LABEL`
- `GRAVITY`, `FLAP_VELOCITY`, `PIPE_GAP`, etc.
