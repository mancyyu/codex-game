# Park Atelier

An interactive isometric theme park simulation game built for the browser.

Build paths, place attractions and scenery, remove objects, pan and zoom around the park, and monitor guest activity, queues, money, cleanliness, happiness, and park growth.

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL shown by Vite, usually:

```text
http://127.0.0.1:5173/
```

## Build

```bash
npm run build
```

## Art Direction

The game uses an image-generated isometric theme park asset sheet as its visual source:

- `public/assets/theme-park-asset-sheet.png`
- extracted sprites in `public/assets/sprites/`

## Controls

- Click a build tool in the bottom toolbar.
- Click the park canvas to place paths, rides, shops, services, and scenery.
- Select Remove to clear paths or objects.
- Drag the canvas to pan.
- Use the mouse wheel to zoom.
- Use the Sweep action to improve cleanliness.
