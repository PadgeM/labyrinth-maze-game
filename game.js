// =========================
// Levels (harder = bigger grid)
// =========================
const LEVELS = [
  { cols: 15, rows: 11 },
  { cols: 21, rows: 15 },
  { cols: 27, rows: 19 },
  { cols: 33, rows: 23 },
  { cols: 39, rows: 27 },
];

// =========================
// DOM QUERIES
// =========================

// Canvas + HUD
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const hudLevel = document.getElementById("hudLevel");
const hudTime = document.getElementById("hudTime");

// Screens
const screenMenu = document.getElementById("screenMenu");
const screenGame = document.getElementById("screenGame");

// Menu UI
const btnStart = document.getElementById("btnStart");
const btnHow = document.getElementById("btnHow");
const howBox = document.getElementById("howBox");
const scoreList = document.getElementById("scoreList");
const btnResetScores = document.getElementById("btnResetScores");

// Game UI
const btnRestart = document.getElementById("btnRestart");
const btnMenu = document.getElementById("btnMenu");
const levelGrid = document.getElementById("levelGrid");

// =========================
// GAME STATE
// =========================
let mode = "menu"; // menu | playing
let currentLevelIndex = 0;
let unlockedLevel = 1;

let startTimeMs = 0;
let lastFrameMs = performance.now();
let sessionScores = [];

const keys = new Set();

let maze = null;
let player = null;
let exitRect = null;

// =========================
// SCREEN CONTROL
// =========================
function showMenuScreen() {
  screenMenu.style.display = "grid";
  screenGame.style.display = "none";
  mode = "menu";
  renderScores();
  updateHUD();
}

function showGameScreen() {
  screenMenu.style.display = "none";
  screenGame.style.display = "block";
}

// =========================
// SCOREBOARD
// =========================
function addScore(seconds) {
  sessionScores.push(seconds);
  sessionScores.sort((a, b) => a - b);
  sessionScores = sessionScores.slice(0, 3);
}

function renderScores() {
  scoreList.innerHTML = "";
  if (sessionScores.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No runs yet.";
    scoreList.appendChild(li);
    return;
  }
  sessionScores.forEach((t, i) => {
    const li = document.createElement("li");
    li.textContent = `#${i + 1}: ${t.toFixed(1)}s`;
    scoreList.appendChild(li);
  });
}

// =========================
// HUD
// =========================
function updateHUD() {
  if (mode === "playing") {
    hudLevel.textContent = currentLevelIndex + 1;
    const t = (performance.now() - startTimeMs) / 1000;
    hudTime.textContent = `${t.toFixed(1)}s`;
  } else {
    hudLevel.textContent = "-";
    hudTime.textContent = "0.0s";
  }
}

// =========================
// MAZE (Prim’s Algorithm)
// =========================
function makeMaze(cols, rows) {
  const pad = 18;
  const cellSize = Math.floor(
    Math.min((canvas.width - pad * 2) / cols, (canvas.height - pad * 2) / rows),
  );

  const offsetX = Math.floor((canvas.width - cols * cellSize) / 2);
  const offsetY = Math.floor((canvas.height - rows * cellSize) / 2);

  const grid = [];
  for (let y = 0; y < rows; y++) {
    const r = [];
    for (let x = 0; x < cols; x++) {
      r.push({
        x,
        y,
        inMaze: false,
        walls: { top: true, right: true, bottom: true, left: true },
      });
    }
    grid.push(r);
  }

  const frontier = [];

  function cell(x, y) {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
    return grid[y][x];
  }

  function addFrontier(c) {
    const dirs = [
      { dx: 0, dy: -1, a: "top", b: "bottom" },
      { dx: 1, dy: 0, a: "right", b: "left" },
      { dx: 0, dy: 1, a: "bottom", b: "top" },
      { dx: -1, dy: 0, a: "left", b: "right" },
    ];
    dirs.forEach((d) => {
      const n = cell(c.x + d.dx, c.y + d.dy);
      if (n && !n.inMaze) frontier.push({ c, n, d });
    });
  }

  const start = grid[0][0];
  start.inMaze = true;
  addFrontier(start);

  while (frontier.length) {
    const i = Math.floor(Math.random() * frontier.length);
    const { c, n, d } = frontier.splice(i, 1)[0];
    if (n.inMaze) continue;
    c.walls[d.a] = false;
    n.walls[d.b] = false;
    n.inMaze = true;
    addFrontier(n);
  }

  const t = Math.max(3, Math.floor(cellSize * 0.16));
  const walls = [];

  grid.forEach((row) =>
    row.forEach((c) => {
      const px = offsetX + c.x * cellSize;
      const py = offsetY + c.y * cellSize;
      if (c.walls.top) walls.push({ x: px, y: py - t / 2, w: cellSize, h: t });
      if (c.walls.left) walls.push({ x: px - t / 2, y: py, w: t, h: cellSize });
      if (c.walls.bottom)
        walls.push({ x: px, y: py + cellSize - t / 2, w: cellSize, h: t });
      if (c.walls.right)
        walls.push({ x: px + cellSize - t / 2, y: py, w: t, h: cellSize });
    }),
  );

  return { cols, rows, grid, walls, cellSize, offsetX, offsetY };
}

// =========================
// EXIT + PLAYER
// =========================
function buildExit(m) {
  const inset = Math.floor(m.cellSize * 0.25);
  const x = m.offsetX + (m.cols - 1) * m.cellSize + inset;
  const y = m.offsetY + (m.rows - 1) * m.cellSize + inset;
  const s = m.cellSize - inset * 2;
  return { x, y, w: s, h: s };
}

function spawnPlayer(m) {
  return {
    x: m.offsetX + m.cellSize / 2,
    y: m.offsetY + m.cellSize / 2,
    r: Math.max(6, m.cellSize * 0.25),
    speed: m.cellSize * 4,
  };
}

// =========================
// GAME FLOW
// =========================
function startLevel(i) {
  currentLevelIndex = i;
  const L = LEVELS[i];
  maze = makeMaze(L.cols, L.rows);
  player = spawnPlayer(maze);
  exitRect = buildExit(maze);

  startTimeMs = performance.now();
  lastFrameMs = performance.now();
  mode = "playing";

  showGameScreen();
  updateLevelButtons();
}

function winLevel() {
  const time = (performance.now() - startTimeMs) / 1000;
  if (currentLevelIndex === LEVELS.length - 1) {
    addScore(time);
    showMenuScreen();
  } else {
    unlockedLevel = Math.max(unlockedLevel, currentLevelIndex + 2);
    startLevel(currentLevelIndex + 1);
  }
}

// =========================
// UPDATE + DRAW
// =========================

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function circleIntersectsRect(cx, cy, r, rect) {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

function resolveCircleRect(cx, cy, r, rect) {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);

  let dx = cx - closestX;
  let dy = cy - closestY;

  const dist2 = dx * dx + dy * dy;

  // Not colliding
  if (dist2 > r * r) return { x: cx, y: cy };

  // If the circle center is inside the rect (rare), push it out
  if (dist2 === 0) {
    const rcx = rect.x + rect.w / 2;
    const rcy = rect.y + rect.h / 2;
    dx = cx - rcx;
    dy = cy - rcy;

    if (Math.abs(dx) > Math.abs(dy)) {
      dx = Math.sign(dx || 1);
      dy = 0;
    } else {
      dy = Math.sign(dy || 1);
      dx = 0;
    }
  }

  const dist = Math.sqrt(dx * dx + dy * dy);
  const overlap = r - dist;

  const nx = dx / dist;
  const ny = dy / dist;

  return { x: cx + nx * overlap, y: cy + ny * overlap };
}

function update(dt) {
  if (mode !== "playing") return;

  let dx = 0,
    dy = 0;
  if (keys.has("ArrowUp") || keys.has("w") || keys.has("W")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("s") || keys.has("S")) dy += 1;
  if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) dx += 1;

  // normalize diagonal movement
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.sqrt(2);
    dx *= inv;
    dy *= inv;
  }

  const step = player.speed * dt;

  // Desired new position
  let nx = player.x + dx * step;
  let ny = player.y + dy * step;

  // Collide against walls (2 passes = less "sticking")
  for (let pass = 0; pass < 2; pass++) {
    for (const w of maze.walls) {
      if (circleIntersectsRect(nx, ny, player.r, w)) {
        const resolved = resolveCircleRect(nx, ny, player.r, w);
        nx = resolved.x;
        ny = resolved.y;
      }
    }
  }

  player.x = nx;
  player.y = ny;

  // Win check (circle touches exit)
  if (circleIntersectsRect(player.x, player.y, player.r, exitRect)) {
    winLevel();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!maze) return;

  ctx.fillStyle = "#0b0f18";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(233,238,252,0.15)";
  maze.walls.forEach((w) => ctx.fillRect(w.x, w.y, w.w, w.h));

  ctx.fillStyle = "rgba(107,255,179,0.35)";
  ctx.fillRect(exitRect.x, exitRect.y, exitRect.w, exitRect.h);

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(110,231,255,0.6)";
  ctx.fill();
}

function loop(now) {
  const dt = (now - lastFrameMs) / 1000;
  lastFrameMs = now;
  update(dt);
  draw();
  updateHUD();
  requestAnimationFrame(loop);
}

// =========================
// UI EVENTS (ONCE)
// =========================
btnStart.addEventListener("click", () => startLevel(0));
btnMenu.addEventListener("click", () => showMenuScreen());
btnRestart.addEventListener("click", () => startLevel(currentLevelIndex));

btnHow.addEventListener("click", () => {
  howBox.style.display = howBox.style.display === "none" ? "block" : "none";
});

btnResetScores.addEventListener("click", () => {
  sessionScores = [];
  renderScores();
});

// Keyboard
window.addEventListener("keydown", (e) => keys.add(e.key));
window.addEventListener("keyup", (e) => keys.delete(e.key));

// =========================
// LEVEL BUTTONS
// =========================
function updateLevelButtons() {
  levelGrid.innerHTML = "";
  LEVELS.forEach((_, i) => {
    const b = document.createElement("button");
    b.textContent = i + 1;
    b.className = "levelBtn";
    if (i + 1 > unlockedLevel) b.classList.add("locked");
    b.onclick = () => i + 1 <= unlockedLevel && startLevel(i);
    levelGrid.appendChild(b);
  });
}

// =========================
// INIT
// =========================
updateLevelButtons();
showMenuScreen();
requestAnimationFrame(loop);
