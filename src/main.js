import "./styles.css";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
const W = 28;
const H = 28;
const tileW = 82;
const tileH = 41;
const sprites = {};
const spriteNames = [
  "tile_grass","tile_flower","tile_dirt","tile_water","tile_paver","path_straight","path_t","path_cross","path_round",
  "tree_round","tree_pine","tree_pink","tree_tall","shrub","flower_bush","plant","hedge","flower_round","flower_box","flower_oval","topiary",
  "bench","bin_green","bin_blue","lamp","balloons","banner","fountain","gate","kiosk","food","drink","restroom","maintenance",
  "carousel","ferris","teacups","coaster_station","track","queue_blue","queue_red","queue_gold","fence",
  "icon_coin","icon_happy","icon_broom","icon_heart","icon_ride","icon_food","icon_guests","icon_tree"
];

const tools = {
  path: { cost: 12, name: "Paved Path" },
  remove: { cost: 0, name: "Remove" },
  carousel: { cost: 320, size: [2, 2], sprite: "carousel", name: "Carousel", kind: "ride", capacity: 5, duration: 10, ticket: 24, drawScale: 1.08 },
  ferris: { cost: 480, size: [2, 2], sprite: "ferris", name: "Ferris Wheel", kind: "ride", capacity: 6, duration: 14, ticket: 32, drawScale: 1.06 },
  teacups: { cost: 380, size: [2, 2], sprite: "teacups", name: "Teacups", kind: "ride", capacity: 5, duration: 9, ticket: 26, drawScale: 1.06 },
  coaster: { cost: 680, size: [3, 2], sprite: "coaster_station", name: "Mini Coaster", kind: "ride", capacity: 7, duration: 12, ticket: 42, drawScale: 1.05 },
  food: { cost: 180, size: [1, 1], sprite: "food", name: "Star Burger", kind: "shop", capacity: 2, duration: 5, ticket: 15, drawScale: 0.8 },
  drink: { cost: 150, size: [1, 1], sprite: "drink", name: "Fizz Stand", kind: "shop", capacity: 2, duration: 4, ticket: 12, drawScale: 0.8 },
  restroom: { cost: 220, size: [1, 1], sprite: "restroom", name: "Restroom", kind: "service", capacity: 3, duration: 5, ticket: 5, drawScale: 0.86 },
  tree: { cost: 35, size: [1, 1], sprite: "tree_round", name: "Shade Trees", kind: "scenery", drawScale: 0.7 },
  flowers: { cost: 28, size: [1, 1], sprite: "flower_box", name: "Flower Bed", kind: "scenery", drawScale: 0.72 },
  decor: { cost: 45, size: [1, 1], sprite: "balloons", name: "Balloons", kind: "scenery", drawScale: 0.64 }
};

const state = {
  time: 0,
  last: 0,
  paused: false,
  money: 2400,
  selectedTool: "path",
  selectedObject: null,
  hover: null,
  camera: { x: innerWidth / 2, y: 170, zoom: 0.92 },
  tiles: [],
  objects: [],
  guests: [],
  stats: { happiness: 82, cleanliness: 100, rating: 1, growth: 0, buzz: 0, flow: 0 },
  toastUntil: 0
};

const els = {
  money: document.querySelector("#money"),
  guests: document.querySelector("#guests"),
  happy: document.querySelector("#happy"),
  clean: document.querySelector("#clean"),
  rating: document.querySelector("#rating"),
  growth: document.querySelector("#growth"),
  buzz: document.querySelector("#buzzBar"),
  flow: document.querySelector("#flowBar"),
  buzzText: document.querySelector("#buzzText"),
  flowText: document.querySelector("#flowText"),
  toast: document.querySelector("#toast"),
  inspectIcon: document.querySelector("#inspectIcon"),
  inspectName: document.querySelector("#inspectName"),
  inspectType: document.querySelector("#inspectType"),
  inspectBody: document.querySelector("#inspectBody"),
  pauseButton: document.querySelector("#pauseButton"),
  cleanButton: document.querySelector("#cleanButton")
};

function initTiles() {
  state.tiles = Array.from({ length: W }, (_, x) => Array.from({ length: H }, (_, y) => ({
    x, y,
    terrain: (x > 19 && y < 8) || (x > 22 && y < 12) ? "water" : Math.random() < 0.08 ? "flower" : "grass",
    path: false,
    litter: 0
  })));
  for (let x = 2; x < 9; x++) state.tiles[x][13].path = true;
  for (let y = 9; y < 14; y++) state.tiles[8][y].path = true;
  addObject("gate", 1, 12, { sprite: "gate", name: "Grand Gate", kind: "entrance", size: [1, 2], drawScale: 0.74, permanent: true });
  addObject("carousel", 10, 10, tools.carousel, true);
  addObject("food", 7, 8, tools.food, true);
  addObject("tree", 5, 15, tools.tree, true);
  addObject("flowers", 10, 13, tools.flowers, true);
}

function loadSprites() {
  return Promise.all(spriteNames.map((name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = resolve;
    img.src = `/assets/sprites/${name}.png`;
    sprites[name] = img;
  })));
}

function resize() {
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function gridToScreen(x, y, z = 0) {
  const cx = (x - y) * tileW / 2;
  const cy = (x + y) * tileH / 2 - z;
  return {
    x: state.camera.x + cx * state.camera.zoom,
    y: state.camera.y + cy * state.camera.zoom
  };
}

function screenToGrid(px, py) {
  const x = (px - state.camera.x) / state.camera.zoom;
  const y = (py - state.camera.y) / state.camera.zoom;
  const gx = Math.floor((y / (tileH / 2) + x / (tileW / 2)) / 2);
  const gy = Math.floor((y / (tileH / 2) - x / (tileW / 2)) / 2);
  if (gx < 0 || gy < 0 || gx >= W || gy >= H) return null;
  return { x: gx, y: gy };
}

function tileAt(x, y) {
  return state.tiles[x]?.[y];
}

function objectAt(x, y) {
  return state.objects.find((o) => x >= o.x && y >= o.y && x < o.x + o.w && y < o.y + o.h);
}

function addObject(type, x, y, def, free = false) {
  const w = def.size?.[0] || 1;
  const h = def.size?.[1] || 1;
  const obj = {
    id: crypto.randomUUID(),
    type,
    name: def.name,
    kind: def.kind,
    sprite: def.sprite,
    x, y, w, h,
    cost: def.cost || 0,
    capacity: def.capacity || 0,
    duration: def.duration || 0,
    ticket: def.ticket || 0,
    drawScale: def.drawScale || 0.72,
    queue: [],
    riders: [],
    run: 0,
    cooldown: 0,
    served: 0,
    cleanliness: 100,
    status: def.kind === "scenery" ? "Placed" : "Idle",
    permanent: def.permanent || false
  };
  if (!free && state.money < obj.cost) return false;
  if (!canPlace(x, y, w, h, type)) return false;
  if (!free) state.money -= obj.cost;
  for (let gx = x; gx < x + w; gx++) {
    for (let gy = y; gy < y + h; gy++) {
      if (tileAt(gx, gy)) tileAt(gx, gy).path = false;
    }
  }
  state.objects.push(obj);
  if (!free && ["ride", "shop", "service"].includes(obj.kind)) ensureQueuePath(obj);
  state.selectedObject = obj;
  showToast(`${obj.name} placed`);
  return true;
}

function canPlace(x, y, w, h, type) {
  if (x < 0 || y < 0 || x + w > W || y + h > H) return false;
  for (let gx = x; gx < x + w; gx++) {
    for (let gy = y; gy < y + h; gy++) {
      const t = tileAt(gx, gy);
      if (!t || t.terrain === "water" || objectAt(gx, gy)) return false;
      if (type === "path" && t.path) return false;
    }
  }
  return true;
}

function ensureQueuePath(obj) {
  if (hasAdjacentPath(obj.x, obj.y, obj.w, obj.h)) return;
  const candidates = [];
  for (let x = obj.x - 1; x <= obj.x + obj.w; x++) {
    for (let y = obj.y - 1; y <= obj.y + obj.h; y++) {
      if (x >= obj.x && x < obj.x + obj.w && y >= obj.y && y < obj.y + obj.h) continue;
      const t = tileAt(x, y);
      if (t && !t.path && t.terrain !== "water" && !objectAt(x, y)) candidates.push(t);
    }
  }
  candidates.sort((a, b) => distanceToPath(a.x, a.y) - distanceToPath(b.x, b.y));
  if (candidates[0]) {
    candidates[0].path = true;
    state.money = Math.max(0, state.money - tools.path.cost);
  }
}

function distanceToPath(x, y) {
  let best = 999;
  for (const col of state.tiles) {
    for (const t of col) {
      if (t.path) best = Math.min(best, Math.abs(t.x - x) + Math.abs(t.y - y));
    }
  }
  return best;
}

function hasAdjacentPath(x, y, w = 1, h = 1) {
  for (let gx = x - 1; gx <= x + w; gx++) {
    for (let gy = y - 1; gy <= y + h; gy++) {
      if ((gx >= x && gx < x + w && gy >= y && gy < y + h) || !tileAt(gx, gy)) continue;
      if (tileAt(gx, gy).path) return true;
    }
  }
  return false;
}

function placeAt(cell) {
  if (!cell) return;
  const tool = state.selectedTool;
  const t = tileAt(cell.x, cell.y);
  const existing = objectAt(cell.x, cell.y);
  if (tool === "remove") {
    if (existing && !existing.permanent) {
      state.objects = state.objects.filter((o) => o.id !== existing.id);
      state.money += Math.floor(existing.cost * 0.45);
      state.selectedObject = null;
      showToast(`${existing.name} removed`);
    } else if (t.path && !isEntrancePath(cell.x, cell.y)) {
      t.path = false;
      showToast("Path removed");
    }
    return;
  }
  if (tool === "path") {
    if (t.terrain === "water" || existing || t.path) return showToast("Paths need clear dry ground");
    if (state.money < tools.path.cost) return showToast("Not enough money");
    t.path = true;
    state.money -= tools.path.cost;
    return;
  }
  if (!addObject(tool, cell.x, cell.y, tools[tool])) showToast("Needs clear dry ground");
}

function isEntrancePath(x, y) {
  return x >= 2 && x < 4 && y === 13;
}

function neighbors(x, y) {
  return [[1,0],[-1,0],[0,1],[0,-1]]
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter((p) => tileAt(p.x, p.y)?.path);
}

function findPath(start, goals) {
  const goalKey = new Set(goals.map((p) => `${p.x},${p.y}`));
  const q = [start];
  const prev = new Map([[`${start.x},${start.y}`, null]]);
  for (let qi = 0; qi < q.length; qi++) {
    const p = q[qi];
    const key = `${p.x},${p.y}`;
    if (goalKey.has(key)) {
      const path = [];
      let walk = key;
      while (walk) {
        const [x, y] = walk.split(",").map(Number);
        path.push({ x, y });
        walk = prev.get(walk);
      }
      return path.reverse();
    }
    for (const n of neighbors(p.x, p.y)) {
      const nk = `${n.x},${n.y}`;
      if (!prev.has(nk)) {
        prev.set(nk, key);
        q.push(n);
      }
    }
  }
  return null;
}

function adjacentPathCells(obj) {
  const cells = [];
  for (let x = obj.x - 1; x <= obj.x + obj.w; x++) {
    for (let y = obj.y - 1; y <= obj.y + obj.h; y++) {
      if (x >= obj.x && x < obj.x + obj.w && y >= obj.y && y < obj.y + obj.h) continue;
      if (tileAt(x, y)?.path) cells.push({ x, y });
    }
  }
  return cells;
}

function spawnGuest() {
  const gatePath = { x: 2 + Math.floor(Math.random() * 3), y: 13 };
  const guest = {
    id: crypto.randomUUID(),
    x: gatePath.x,
    y: gatePath.y,
    px: gatePath.x,
    py: gatePath.y,
    speed: 1.65 + Math.random() * 0.35,
    path: [],
    target: null,
    state: "walking",
    happiness: 74 + Math.random() * 18,
    color: ["#ef735d", "#4ca8dc", "#62ba71", "#f1bb3f", "#b86ae4"][Math.floor(Math.random() * 5)],
    spend: 0
  };
  chooseDestination(guest);
  state.guests.push(guest);
}

function chooseDestination(guest) {
  const options = state.objects.filter((o) => ["ride", "shop", "service"].includes(o.kind) && adjacentPathCells(o).length);
  const goalObj = options.length ? options[Math.floor(Math.random() * options.length)] : null;
  if (!goalObj) {
    guest.path = randomWanderPath({ x: Math.round(guest.x), y: Math.round(guest.y) });
    guest.target = null;
    return;
  }
  const path = findPath({ x: Math.round(guest.x), y: Math.round(guest.y) }, adjacentPathCells(goalObj));
  if (path) {
    guest.path = path.slice(1);
    guest.target = goalObj.id;
    guest.state = "walking";
  } else {
    guest.happiness -= 10;
    guest.path = randomWanderPath({ x: Math.round(guest.x), y: Math.round(guest.y) });
    guest.target = null;
  }
}

function randomWanderPath(start) {
  let current = start;
  const path = [];
  for (let i = 0; i < 7; i++) {
    const next = neighbors(current.x, current.y);
    if (!next.length) break;
    current = next[Math.floor(Math.random() * next.length)];
    path.push(current);
  }
  return path;
}

function updateGuests(dt) {
  const maxGuests = Math.min(46, 7 + state.objects.filter((o) => o.kind === "ride").length * 7 + Math.floor(state.stats.rating * 4));
  const spawnRate = Math.max(1.4, 5.1 - state.stats.rating * 0.55);
  if (state.guests.length < maxGuests && Math.random() < dt / spawnRate) spawnGuest();

  for (const g of state.guests) {
    if (g.state !== "walking") continue;
    if (!g.path.length) {
      const obj = state.objects.find((o) => o.id === g.target);
      if (obj) {
        g.state = "queue";
        obj.queue.push(g);
        obj.status = obj.queue.length > 3 ? "Queueing" : "Boarding";
      } else {
        chooseDestination(g);
      }
      continue;
    }
    const next = g.path[0];
    const dx = next.x - g.x;
    const dy = next.y - g.y;
    const dist = Math.hypot(dx, dy);
    const step = g.speed * dt;
    if (dist <= step) {
      g.x = next.x;
      g.y = next.y;
      g.path.shift();
      const t = tileAt(Math.round(g.x), Math.round(g.y));
      if (t) t.litter = Math.min(100, t.litter + dt * (Math.random() < 0.025 ? 12 : 0.25));
    } else {
      g.x += dx / dist * step;
      g.y += dy / dist * step;
    }
  }
}

function updateObjects(dt) {
  for (const obj of state.objects) {
    if (!["ride", "shop", "service"].includes(obj.kind)) continue;
    obj.cleanliness = Math.max(42, obj.cleanliness - dt * (obj.queue.length * 0.025 + obj.riders.length * 0.04));
    if (obj.run > 0) {
      obj.run -= dt;
      obj.status = obj.kind === "ride" ? "Running" : "Serving";
      if (obj.run <= 0) {
        for (const g of obj.riders) {
          g.state = "walking";
          g.happiness = Math.min(100, g.happiness + (obj.kind === "ride" ? 11 : 6) - Math.max(0, 82 - obj.cleanliness) * 0.07);
          chooseDestination(g);
        }
        obj.riders = [];
        obj.cooldown = obj.kind === "ride" ? 1.4 : 0.4;
        obj.status = "Resetting";
      }
      continue;
    }
    obj.cooldown = Math.max(0, obj.cooldown - dt);
    if (obj.cooldown <= 0 && obj.queue.length) {
      const count = Math.min(obj.capacity, obj.queue.length);
      obj.riders = obj.queue.splice(0, count);
      for (const g of obj.riders) {
        g.state = "riding";
        g.spend += obj.ticket;
        state.money += obj.ticket;
      }
      obj.run = obj.duration;
      obj.served += count;
    } else {
      obj.status = obj.queue.length ? "Waiting" : "Idle";
    }
  }
}

function updateStats(dt) {
  const attractions = state.objects.filter((o) => ["ride", "shop", "service"].includes(o.kind));
  const scenery = state.objects.filter((o) => o.kind === "scenery").length;
  const avgGuestHappy = state.guests.length ? state.guests.reduce((s, g) => s + g.happiness, 0) / state.guests.length : 82;
  const avgObjClean = attractions.length ? attractions.reduce((s, o) => s + o.cleanliness, 0) / attractions.length : 100;
  const tileClean = 100 - state.tiles.flat().reduce((s, t) => s + t.litter, 0) / (W * H);
  state.stats.cleanliness = clamp(avgObjClean * 0.62 + tileClean * 0.38, 0, 100);
  state.stats.happiness = clamp(avgGuestHappy + Math.min(8, scenery * 0.4) - Math.max(0, 72 - state.stats.cleanliness) * 0.22, 0, 100);
  state.stats.rating = clamp(1 + attractions.length * 0.28 + (state.stats.happiness - 58) / 35 + state.stats.cleanliness / 95 + scenery * 0.025, 1, 5);
  state.stats.growth = clamp((state.guests.length / 46 * 42 + attractions.length * 8 + state.money / 95) % 100, 0, 100);
  state.stats.buzz = clamp(attractions.reduce((s, o) => s + o.queue.length + o.riders.length * 1.3, 0) / 34 * 100, 0, 100);
  state.stats.flow = clamp(state.guests.filter((g) => g.state !== "riding").length / 35 * 100, 0, 100);
  for (const col of state.tiles) for (const t of col) t.litter = Math.max(0, t.litter - dt * 0.04);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function drawTile(x, y, tile, hover = false) {
  const p = gridToScreen(x, y);
  const z = state.camera.zoom;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(z, z);
  ctx.beginPath();
  ctx.moveTo(0, -tileH / 2);
  ctx.lineTo(tileW / 2, 0);
  ctx.lineTo(0, tileH / 2);
  ctx.lineTo(-tileW / 2, 0);
  ctx.closePath();
  const shade = ((x * 19 + y * 31) % 9) - 4;
  const baseFill = tile.path ? "#d8b990" : tile.terrain === "water" ? "#63b8dc" : tile.terrain === "flower" ? "#8fcc63" : `rgb(${145 + shade}, ${200 + shade}, ${93 + shade})`;
  ctx.fillStyle = baseFill;
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 80, 58, 0.07)";
  ctx.lineWidth = 1;
  ctx.stroke();
  const imgName = tile.path ? pathSprite(x, y) : tile.terrain === "water" ? "tile_water" : tile.terrain === "flower" ? "tile_flower" : "tile_grass";
  const img = sprites[imgName] || sprites.tile_grass;
  ctx.globalAlpha = tile.path || tile.terrain === "water" ? 0.84 : tile.terrain === "flower" ? 0.34 : 0.18;
  ctx.drawImage(img, -tileW * 0.98, -tileH * 1.22, tileW * 1.96, tileH * 2.35);
  ctx.globalAlpha = 1;
  if (tile.litter > 18) {
    ctx.fillStyle = `rgba(103, 94, 71, ${Math.min(0.38, tile.litter / 180)})`;
    for (let i = 0; i < 3; i++) ctx.fillRect(-11 + i * 9, -3 + i % 2 * 4, 5, 2);
  }
  if (hover) {
    ctx.beginPath();
    ctx.moveTo(0, -tileH / 2);
    ctx.lineTo(tileW / 2, 0);
    ctx.lineTo(0, tileH / 2);
    ctx.lineTo(-tileW / 2, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 232, 129, 0.34)";
    ctx.strokeStyle = "rgba(239, 115, 93, 0.9)";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function pathSprite(x, y) {
  const n = neighbors(x, y).map((p) => `${p.x - x},${p.y - y}`);
  if (n.length >= 4) return "path_cross";
  if (n.length === 3) return "path_t";
  if (n.length === 2 && n[0].split(",")[0] !== String(-Number(n[1].split(",")[0]))) return "path_round";
  return "path_straight";
}

function drawSprite(name, x, y, scale = 0.75, lift = 0) {
  const img = sprites[name];
  if (!img) return;
  const p = gridToScreen(x, y, lift);
  const z = state.camera.zoom * scale;
  const w = img.width * z;
  const h = img.height * z;
  ctx.drawImage(img, p.x - w / 2, p.y - h + tileH * state.camera.zoom * 0.72, w, h);
}

function drawObject(obj) {
  const centerX = obj.x + obj.w / 2 - 0.5;
  const centerY = obj.y + obj.h / 2 - 0.5;
  drawSprite(obj.sprite, centerX, centerY, obj.drawScale);
  if (obj.queue.length) {
    const p = gridToScreen(obj.x + obj.w - 0.15, obj.y + obj.h - 0.1, 28);
    ctx.fillStyle = "rgba(34, 51, 66, 0.86)";
    ctx.beginPath();
    ctx.roundRect(p.x - 12, p.y - 12, 24, 20, 8);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 12px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(obj.queue.length, p.x, p.y + 2);
  }
}

function drawGuest(g, index) {
  if (g.state === "riding") return;
  const p = gridToScreen(g.x, g.y, 11 + (index % 3) * 2);
  const z = state.camera.zoom;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(z, z);
  ctx.fillStyle = "rgba(34, 44, 48, 0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 8, 7, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = g.color;
  ctx.beginPath();
  ctx.arc(0, -2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe7b7";
  ctx.beginPath();
  ctx.arc(0, -10, 4, 0, Math.PI * 2);
  ctx.fill();
  if (g.state === "queue") {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(8, -16, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlacementPreview() {
  if (!state.hover) return;
  const def = tools[state.selectedTool];
  const valid = state.selectedTool === "path"
    ? !tileAt(state.hover.x, state.hover.y)?.path && !objectAt(state.hover.x, state.hover.y) && tileAt(state.hover.x, state.hover.y)?.terrain !== "water"
    : state.selectedTool === "remove" || canPlace(state.hover.x, state.hover.y, def?.size?.[0] || 1, def?.size?.[1] || 1, state.selectedTool);
  const w = def?.size?.[0] || 1;
  const h = def?.size?.[1] || 1;
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = valid ? "rgba(98, 186, 113, 0.35)" : "rgba(239, 98, 84, 0.35)";
  ctx.strokeStyle = valid ? "rgba(66, 151, 90, 0.92)" : "rgba(210, 74, 62, 0.92)";
  for (let x = state.hover.x; x < state.hover.x + w; x++) {
    for (let y = state.hover.y; y < state.hover.y + h; y++) {
      const p = gridToScreen(x, y);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - tileH * state.camera.zoom / 2);
      ctx.lineTo(p.x + tileW * state.camera.zoom / 2, p.y);
      ctx.lineTo(p.x, p.y + tileH * state.camera.zoom / 2);
      ctx.lineTo(p.x - tileW * state.camera.zoom / 2, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  if (def?.sprite && state.selectedTool !== "remove") drawSprite(def.sprite, state.hover.x + w / 2 - 0.5, state.hover.y + h / 2 - 0.5, def.drawScale);
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const grad = ctx.createLinearGradient(0, 0, innerWidth, innerHeight);
  grad.addColorStop(0, "#f9f1dd");
  grad.addColorStop(0.5, "#e5f4df");
  grad.addColorStop(1, "#ddf3fa");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, innerWidth, innerHeight);

  const drawables = [];
  for (let sum = 0; sum < W + H; sum++) {
    for (let x = 0; x < W; x++) {
      const y = sum - x;
      if (y < 0 || y >= H) continue;
      drawTile(x, y, state.tiles[x][y], state.hover?.x === x && state.hover?.y === y);
    }
  }
  for (const obj of state.objects) drawables.push({ sort: obj.x + obj.y + obj.w + obj.h, draw: () => drawObject(obj) });
  state.guests.forEach((g, i) => drawables.push({ sort: g.x + g.y + 0.4, draw: () => drawGuest(g, i) }));
  drawables.sort((a, b) => a.sort - b.sort).forEach((d) => d.draw());
  drawPlacementPreview();
}

function tick(now) {
  const dt = Math.min(0.05, (now - state.last) / 1000 || 0);
  state.last = now;
  if (!state.paused) {
    state.time += dt;
    updateGuests(dt);
    updateObjects(dt);
    updateStats(dt);
  }
  render();
  updateUI();
  requestAnimationFrame(tick);
}

function money(v) {
  return `$${Math.floor(v).toLocaleString()}`;
}

function updateUI() {
  els.money.textContent = money(state.money);
  els.guests.textContent = String(state.guests.length);
  els.happy.textContent = `${Math.round(state.stats.happiness)}%`;
  els.clean.textContent = `${Math.round(state.stats.cleanliness)}%`;
  els.rating.textContent = state.stats.rating.toFixed(1);
  els.growth.textContent = `${Math.round(state.stats.growth)}%`;
  els.buzz.style.width = `${state.stats.buzz}%`;
  els.flow.style.width = `${state.stats.flow}%`;
  els.buzzText.textContent = state.stats.buzz > 70 ? "electric" : state.stats.buzz > 35 ? "busy" : "quiet";
  els.flowText.textContent = state.stats.flow > 70 ? "crowded" : state.stats.flow > 35 ? "steady" : "warming up";
  if (performance.now() > state.toastUntil) els.toast.classList.remove("show");
  updateInspector();
}

function updateInspector() {
  const obj = state.selectedObject || (state.hover && objectAt(state.hover.x, state.hover.y));
  if (!obj) {
    els.inspectIcon.src = `/assets/sprites/${tools[state.selectedTool]?.sprite || (state.selectedTool === "path" ? "tile_paver" : "icon_gear")}.png`;
    els.inspectName.textContent = tools[state.selectedTool]?.name || "Build Tool";
    els.inspectType.textContent = state.selectedTool === "remove" ? "Clear paths and objects" : "Selected build tool";
    els.inspectBody.innerHTML = `<div class="row"><span>Cost</span><b>${money(tools[state.selectedTool]?.cost || 0)}</b></div><div class="row"><span>Tip</span><b>${state.selectedTool === "path" ? "connect rides" : "place beside paths"}</b></div><div class="row"><span>Navigate</span><b>drag, wheel, WASD</b></div>`;
    return;
  }
  els.inspectIcon.src = `/assets/sprites/${obj.sprite}.png`;
  els.inspectName.textContent = obj.name;
  els.inspectType.textContent = obj.kind === "ride" ? "Attraction" : obj.kind === "shop" ? "Shop" : obj.kind === "service" ? "Service" : obj.kind === "entrance" ? "Entrance" : "Scenery";
  const rows = [
    ["Status", obj.status],
    ["Queue", obj.queue ? `${obj.queue.length} guest${obj.queue.length === 1 ? "" : "s"}` : "none"],
    ["Served", obj.served ?? 0],
    ["Cleanliness", `${Math.round(obj.cleanliness || 100)}%`],
    ["Ticket", obj.ticket ? money(obj.ticket) : "free"]
  ];
  els.inspectBody.innerHTML = rows.map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join("");
}

function showToast(text) {
  els.toast.textContent = text;
  els.toast.classList.add("show");
  state.toastUntil = performance.now() + 2400;
}

document.querySelectorAll(".tool").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool").forEach((b) => b.classList.remove("active"));
    button.classList.add("active");
    state.selectedTool = button.dataset.tool;
    canvas.classList.toggle("placing", state.selectedTool !== "remove");
  });
});

els.cleanButton.addEventListener("click", () => {
  if (state.money < 40) return showToast("Sweeping costs $40");
  state.money -= 40;
  for (const col of state.tiles) for (const t of col) t.litter *= 0.25;
  for (const obj of state.objects) obj.cleanliness = Math.min(100, (obj.cleanliness || 100) + 18);
  for (const g of state.guests) g.happiness = Math.min(100, g.happiness + 2);
  showToast("Paths sparkle again");
});

els.pauseButton.addEventListener("click", () => {
  state.paused = !state.paused;
  els.pauseButton.lastChild.textContent = state.paused ? "Resume" : "Pause";
  showToast(state.paused ? "Park paused" : "Park resumed");
});

let dragging = false;
let pointerStart = null;
let cameraStart = null;

canvas.addEventListener("pointerdown", (e) => {
  dragging = true;
  pointerStart = { x: e.clientX, y: e.clientY };
  cameraStart = { ...state.camera };
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", (e) => {
  state.hover = screenToGrid(e.clientX, e.clientY);
  if (dragging && pointerStart) {
    const dx = e.clientX - pointerStart.x;
    const dy = e.clientY - pointerStart.y;
    if (Math.hypot(dx, dy) > 5 && e.buttons === 1) {
      state.camera.x = cameraStart.x + dx;
      state.camera.y = cameraStart.y + dy;
    }
  }
});

canvas.addEventListener("pointerup", (e) => {
  const dx = e.clientX - pointerStart.x;
  const dy = e.clientY - pointerStart.y;
  const moved = Math.hypot(dx, dy) > 5;
  dragging = false;
  if (!moved) {
    const cell = screenToGrid(e.clientX, e.clientY);
    state.selectedObject = cell ? objectAt(cell.x, cell.y) || state.selectedObject : state.selectedObject;
    placeAt(cell);
  }
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const old = state.camera.zoom;
  state.camera.zoom = clamp(state.camera.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.55, 1.45);
  const ratio = state.camera.zoom / old;
  state.camera.x = e.clientX - (e.clientX - state.camera.x) * ratio;
  state.camera.y = e.clientY - (e.clientY - state.camera.y) * ratio;
}, { passive: false });

window.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 48 : 24;
  if (e.key === "a" || e.key === "ArrowLeft") state.camera.x += step;
  if (e.key === "d" || e.key === "ArrowRight") state.camera.x -= step;
  if (e.key === "w" || e.key === "ArrowUp") state.camera.y += step;
  if (e.key === "s" || e.key === "ArrowDown") state.camera.y -= step;
  if (e.key === " ") state.paused = !state.paused;
});

window.addEventListener("resize", resize);

resize();
initTiles();
loadSprites().then(() => {
  showToast("Build paths from the gate, then add rides beside them.");
  requestAnimationFrame(tick);
});
