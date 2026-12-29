# Rampart Rush
Static Three.js freebuild game. No build step.

**Deploy:** push the contents of this folder (index.html at the repo root) to GitHub, then in Vercel choose Add New > Project, import the repo, preset "Other", leave build settings empty, Deploy.

**Local:** `python3 -m http.server` then open http://localhost:8000

**Mouse:** left = build / swing / cut tile, right = rotate stair / reset edit, Esc = free the cursor.

**Your own pull-out sounds:** put files in `sounds/` and list them in `sounds/manifest.json`, e.g. `["a.mp3", "b.mp3", "c.mp3"]`.
