const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const livesEl = document.getElementById("lives");

const TILE = 40;
const ROWS = 11;
const COLS = 11;

// Estado do jogo
let score = 0;
let level = 1;
let lives = 3;
let powerMode = false;
let powerTimer = null;
let gameOver = false;
let mouthOpen = 0;
let mouthDir = 0.08;

// 1 = Parede, 0 = Ponto normal, 2 = Vazio, 3 = Super Pastilha
const baseMap = [
  [1,1,1,1,1,1,1,1,1,1,1],
  [1,3,0,0,0,1,0,0,0,3,1],
  [1,0,1,1,0,1,0,1,1,0,1],
  [1,0,0,0,0,0,0,0,0,0,1],
  [1,0,1,0,1,2,1,0,1,0,1],
  [1,0,0,0,1,2,1,0,0,0,1],
  [1,0,1,0,1,1,1,0,1,0,1],
  [1,0,0,0,0,0,0,0,0,0,1],
  [1,0,1,1,0,1,0,1,1,0,1],
  [1,3,0,0,0,1,0,0,0,3,1],
  [1,1,1,1,1,1,1,1,1,1,1]
];

let map = [];

const pacman = {
  x: 5 * TILE,
  y: 7 * TILE,
  dx: 0,
  dy: 0,
  nextDx: 0,
  nextDy: 0,
  speed: 2.5,
  angle: 0
};

let ghosts = [];

// Sintetizador de som
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playBeep(freq, duration, type = "sine") {
  try {
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

function initLevel() {
  map = baseMap.map(row => [...row]);
  resetPositions();
}

function resetPositions() {
  pacman.x = 5 * TILE;
  pacman.y = 7 * TILE;
  pacman.dx = 0;
  pacman.dy = 0;
  pacman.nextDx = 0;
  pacman.nextDy = 0;

  const ghostSpeed = 2 + (level - 1) * 0.2;
  ghosts = [
    { x: 5 * TILE, y: 4 * TILE, dx: 0, dy: -1, color: "#FF0000", speed: ghostSpeed },
    { x: 4 * TILE, y: 5 * TILE, dx: 1, dy: 0,  color: "#FFB8FF", speed: ghostSpeed },
    { x: 6 * TILE, y: 5 * TILE, dx: -1, dy: 0, color: "#00FFFF", speed: ghostSpeed }
  ];
}

function resetGame() {
  score = 0;
  level = 1;
  lives = 3;
  gameOver = false;
  powerMode = false;
  clearTimeout(powerTimer);
  updateHUD();
  initLevel();
  // Remove o foco do botão Reiniciar para o teclado voltar ao jogo
  if (document.activeElement) document.activeElement.blur();
}

function updateHUD() {
  scoreEl.textContent = score;
  levelEl.textContent = level;
  livesEl.textContent = lives;
}

// Controles (bloqueia rolagem das setas e aceita inversão imediata)
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }

  if (key === "arrowup" || key === "w")    { pacman.nextDx = 0;  pacman.nextDy = -1; }
  if (key === "arrowdown" || key === "s")  { pacman.nextDx = 0;  pacman.nextDy = 1; }
  if (key === "arrowleft" || key === "a")  { pacman.nextDx = -1; pacman.nextDy = 0; }
  if (key === "arrowright" || key === "d") { pacman.nextDx = 1;  pacman.nextDy = 0; }
}, { passive: false });

function isWall(gridX, gridY) {
  if (gridY < 0 || gridY >= ROWS || gridX < 0 || gridX >= COLS) return true;
  return map[gridY][gridX] === 1;
}

// Margem ampliada para evitar que o personagem perca o ponto de curva
function isNearCenter(val, tolerance = 6) {
  const offset = val % TILE;
  return offset <= tolerance || offset >= (TILE - tolerance);
}

function moveEntity(entity, isGhost = false) {
  // Permite inverter a direção (180 graus) instantaneamente no meio do corredor
  if (!isGhost && (entity.nextDx !== 0 || entity.nextDy !== 0)) {
    if (entity.nextDx === -entity.dx && entity.nextDy === -entity.dy) {
      entity.dx = entity.nextDx;
      entity.dy = entity.nextDy;
    } else if (isNearCenter(entity.x) && isNearCenter(entity.y)) {
      const gx = Math.round(entity.x / TILE);
      const gy = Math.round(entity.y / TILE);
      if (!isWall(gx + entity.nextDx, gy + entity.nextDy)) {
        entity.x = gx * TILE;
        entity.y = gy * TILE;
        entity.dx = entity.nextDx;
        entity.dy = entity.nextDy;
      }
    }
  }

  // Escolha de caminho dos Fantasmas
  if (isGhost && isNearCenter(entity.x, 4) && isNearCenter(entity.y, 4)) {
    const gx = Math.round(entity.x / TILE);
    const gy = Math.round(entity.y / TILE);
    entity.x = gx * TILE;
    entity.y = gy * TILE;

    const dirs = [
      { dx: 1, dy: 0 }, { dx: -1, dy: 0 },
      { dx: 0, dy: 1 }, { dx: 0, dy: -1 }
    ];

    let validDirs = dirs.filter(d =>
      !isWall(gx + d.dx, gy + d.dy) && !(d.dx === -entity.dx && d.dy === -entity.dy)
    );

    if (validDirs.length === 0) {
      validDirs = dirs.filter(d => !isWall(gx + d.dx, gy + d.dy));
    }

    if (validDirs.length > 0) {
      const choice = validDirs[Math.floor(Math.random() * validDirs.length)];
      entity.dx = choice.dx;
      entity.dy = choice.dy;
    }
  }

  // Colisão à frente
  if (isNearCenter(entity.x, 4) && isNearCenter(entity.y, 4)) {
    const gx = Math.round(entity.x / TILE);
    const gy = Math.round(entity.y / TILE);
    if (isWall(gx + entity.dx, gy + entity.dy)) {
      entity.x = gx * TILE;
      entity.y = gy * TILE;
      if (!isGhost) {
        entity.dx = 0;
        entity.dy = 0;
      }
      return;
    }
  }

  entity.x += entity.dx * entity.speed;
  entity.y += entity.dy * entity.speed;
}

function activatePowerMode() {
  powerMode = true;
  playBeep(600, 0.3, "square");
  clearTimeout(powerTimer);
  powerTimer = setTimeout(() => {
    powerMode = false;
  }, 7000);
}

function checkLevelComplete() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (map[r][c] === 0 || map[r][c] === 3) return false;
    }
  }
  return true;
}

function update() {
  if (gameOver) return;

  moveEntity(pacman, false);

  if (pacman.dx === 1) pacman.angle = 0;
  if (pacman.dx === -1) pacman.angle = Math.PI;
  if (pacman.dy === -1) pacman.angle = -Math.PI / 2;
  if (pacman.dy === 1) pacman.angle = Math.PI / 2;

  mouthOpen += mouthDir;
  if (mouthOpen > 0.25 || mouthOpen < 0) mouthDir = -mouthDir;

  const gx = Math.round(pacman.x / TILE);
  const gy = Math.round(pacman.y / TILE);

  if (map[gy] && map[gy][gx] === 0) {
    map[gy][gx] = 2;
    score += 10;
    playBeep(300, 0.05);
    updateHUD();
  } else if (map[gy] && map[gy][gx] === 3) {
    map[gy][gx] = 2;
    score += 50;
    activatePowerMode();
    updateHUD();
  }

  if (checkLevelComplete()) {
    level++;
    playBeep(800, 0.4, "triangle");
    updateHUD();
    initLevel();
    return;
  }

  ghosts.forEach(ghost => {
    moveEntity(ghost, true);

    const dist = Math.hypot(pacman.x - ghost.x, pacman.y - ghost.y);
    if (dist < TILE * 0.65) {
      if (powerMode) {
        score += 200;
        playBeep(900, 0.2, "sawtooth");
        updateHUD();
        ghost.x = 5 * TILE;
        ghost.y = 5 * TILE;
      } else {
        lives--;
        playBeep(150, 0.5, "sawtooth");
        updateHUD();
        if (lives <= 0) {
          gameOver = true;
        } else {
          resetPositions();
        }
      }
    }
  });
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const tile = map[r][c];
      if (tile === 1) {
        ctx.fillStyle = "#1919A6";
        ctx.fillRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4);
      } else if (tile === 0) {
        ctx.fillStyle = "#FFB8AE";
        ctx.beginPath();
        ctx.arc(c * TILE + TILE / 2, r * TILE + TILE / 2, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile === 3) {
        ctx.fillStyle = "#FFB8AE";
        ctx.beginPath();
        ctx.arc(c * TILE + TILE / 2, r * TILE + TILE / 2, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.save();
  ctx.translate(pacman.x + TILE / 2, pacman.y + TILE / 2);
  ctx.rotate(pacman.angle);
  ctx.fillStyle = "#FFFF00";
  ctx.beginPath();
  ctx.arc(0, 0, TILE / 2 - 4, mouthOpen * Math.PI, (2 - mouthOpen) * Math.PI);
  ctx.lineTo(0, 0);
  ctx.fill();
  ctx.restore();

  ghosts.forEach(ghost => {
    ctx.fillStyle = powerMode ? "#2121FF" : ghost.color;
    const x = ghost.x + TILE / 2;
    const y = ghost.y + TILE / 2;
    const r = TILE / 2 - 4;

    ctx.beginPath();
    ctx.arc(x, y - 2, r, Math.PI, 0);
    ctx.lineTo(x + r, y + r);
    ctx.lineTo(x - r, y + r);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#FFF";
    ctx.beginPath();
    ctx.arc(x - 5, y - 4, 3.5, 0, Math.PI * 2);
    ctx.arc(x + 5, y - 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  if (gameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#FF0000";
    ctx.font = "bold 36px Courier New";
    ctx.textAlign = "center";
    ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = "#FFF";
    ctx.font = "18px Courier New";
    ctx.fillText("Clique em Reiniciar", canvas.width / 2, canvas.height / 2 + 35);
  }
}

// Trava o passo lógico em 60 FPS independente da taxa do monitor
let lastTime = 0;
const step = 1000 / 60;

function gameLoop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const delta = timestamp - lastTime;

  if (delta >= step) {
    update();
    lastTime = timestamp - (delta % step);
  }

  draw();
  requestAnimationFrame(gameLoop);
}

initLevel();
requestAnimationFrame(gameLoop);
