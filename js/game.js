import { VOCAB } from "./vocab.js";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreLabel = document.getElementById("scoreLabel");
const levelLabel = document.getElementById("levelLabel");
const failsLabel = document.getElementById("failsLabel");
const highScoreLabel = document.getElementById("highScoreLabel");
const langSelect = document.getElementById("langSelect");
const restartBtn = document.getElementById("restartBtn");
const answerInput = document.getElementById("answerInput");
const submitBtn = document.getElementById("submitBtn");
const currentWordDisplay = document.getElementById("currentWordDisplay");
const hintRow = document.getElementById("hintRow");
const overlay = document.getElementById("overlay");
const overlayCard = document.getElementById("overlayCard");
const startGate = document.getElementById("startGate");
const startBtn = document.getElementById("startBtn");
const startNote = document.getElementById("startNote");

const WIDTH = 800;
const HEIGHT = 600;

const keys = {
  left: false,
  right: false
};

class SoundEngine {
  constructor() {
    this.ctx = null;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
  }

  beep(freq, duration, type = "sine", gain = 0.04) {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  good() {
    this.beep(700, 0.08, "triangle", 0.05);
    this.beep(920, 0.12, "triangle", 0.04);
  }

  bad() {
    this.beep(180, 0.14, "sawtooth", 0.055);
  }
}

class Particle {
  constructor(x, y, color, speed = 120) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.5 + Math.random());
    this.x = x;
    this.y = y;
    this.vx = Math.cos(a) * v;
    this.vy = Math.sin(a) * v;
    this.life = 0.45 + Math.random() * 0.25;
    this.maxLife = this.life;
    this.size = 2 + Math.random() * 4;
    this.color = color;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 180 * dt;
    this.life -= dt;
  }

  draw(ctxRef) {
    if (this.life <= 0) return;
    ctxRef.save();
    ctxRef.globalAlpha = this.life / this.maxLife;
    ctxRef.fillStyle = this.color;
    ctxRef.beginPath();
    ctxRef.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctxRef.fill();
    ctxRef.restore();
  }
}

class Player {
  constructor() {
    this.w = 38;
    this.h = 56;
    this.x = WIDTH * 0.5;
    this.y = HEIGHT - 82;
    this.speed = 320;
  }

  update(dt) {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    this.x += dir * this.speed * dt;
    this.x = Math.max(this.w * 0.5, Math.min(WIDTH - this.w * 0.5, this.x));
  }

  draw(ctxRef) {
    const x = this.x;
    const y = this.y;
    ctxRef.save();
    ctxRef.translate(x, y);

    ctxRef.fillStyle = "#ffcf8b";
    ctxRef.beginPath();
    ctxRef.arc(0, -34, 9, 0, Math.PI * 2);
    ctxRef.fill();

    ctxRef.strokeStyle = "#ffd37a";
    ctxRef.lineWidth = 3;
    ctxRef.beginPath();
    ctxRef.moveTo(0, -25);
    ctxRef.lineTo(0, 4);
    ctxRef.moveTo(-13, -10);
    ctxRef.lineTo(13, -6);
    ctxRef.moveTo(0, 4);
    ctxRef.lineTo(-10, 26);
    ctxRef.moveTo(0, 4);
    ctxRef.lineTo(10, 26);
    ctxRef.stroke();

    ctxRef.strokeStyle = "#8ad9ff";
    ctxRef.lineWidth = 2;
    ctxRef.beginPath();
    ctxRef.moveTo(14, -8);
    ctxRef.lineTo(22, 14);
    ctxRef.stroke();

    ctxRef.restore();
  }

  rect() {
    return {
      x: this.x - this.w * 0.5,
      y: this.y - this.h,
      w: this.w,
      h: this.h
    };
  }
}

class Word {
  constructor(entry, level, x) {
    this.entry = entry;
    this.word = entry.word;
    this.trans = entry.trans;
    this.pron = entry.pron;
    this.x = x;
    this.y = -30;
    this.rotation = (Math.random() - 0.5) * 0.5;
    this.rotationSpeed = (Math.random() - 0.5) * 1.3;
    this.age = 0;

    const lifetime = Math.max(1.4, 5 - (5 * level / 10));
    this.lifeTime = lifetime + Math.random() * 0.8;
    this.speed = (HEIGHT + 100) / this.lifeTime;

    const chars = Array.from(this.word);
    const letterCount = chars.filter(ch => ch !== " ").length;
    let hideByLength = 1;
    if (letterCount >= 6 && letterCount <= 9) hideByLength = 2;
    if (letterCount >= 10) hideByLength = 3;

    const levelBonus = Math.floor(level / 4);
    this.hiddenCount = Math.min(Math.max(1, hideByLength + levelBonus), Math.max(1, letterCount - 1));

    this.hiddenIndexes = this.pickIndexes(chars, this.hiddenCount);
    this.missing = this.hiddenIndexes.map(i => chars[i]).join("");
    this.display = chars.map((ch, idx) => (this.hiddenIndexes.includes(idx) ? "_" : ch)).join("");
  }

  pickIndexes(chars, n) {
    const candidates = [];
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] !== " ") candidates.push(i);
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    return candidates.slice(0, n).sort((a, b) => a - b);
  }

  update(dt) {
    this.age += dt;
    this.y += this.speed * dt;
    this.rotation += this.rotationSpeed * dt;
  }

  draw(ctxRef, isTarget = false) {
    ctxRef.save();
    ctxRef.translate(this.x, this.y);
    ctxRef.rotate(this.rotation);
    const alpha = Math.max(0.25, 1 - this.age / this.lifeTime);

    ctxRef.globalAlpha = alpha;
    ctxRef.font = "bold 28px Trebuchet MS";
    ctxRef.textAlign = "center";
    ctxRef.textBaseline = "middle";

    const pad = 14;
    const textW = ctxRef.measureText(this.display).width;
    const w = textW + pad * 2;
    const h = 42;

    const grad = ctxRef.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    if (isTarget) {
      grad.addColorStop(0, "rgba(255, 230, 130, 0.95)");
      grad.addColorStop(1, "rgba(241, 143, 1, 0.95)");
    } else {
      grad.addColorStop(0, "rgba(220, 238, 255, 0.88)");
      grad.addColorStop(1, "rgba(157, 208, 255, 0.88)");
    }

    ctxRef.fillStyle = grad;
    ctxRef.strokeStyle = "rgba(255,255,255,0.6)";
    ctxRef.lineWidth = 1.5;
    ctxRef.beginPath();
    ctxRef.roundRect(-w / 2, -h / 2, w, h, 10);
    ctxRef.fill();
    ctxRef.stroke();

    ctxRef.fillStyle = "#113457";
    ctxRef.fillText(this.display, 0, 1);
    ctxRef.restore();
  }

  getRect(ctxRef) {
    ctxRef.save();
    ctxRef.font = "bold 28px Trebuchet MS";
    const w = ctxRef.measureText(this.display).width + 28;
    ctxRef.restore();
    return { x: this.x - w / 2, y: this.y - 21, w, h: 42 };
  }

  isExpired() {
    return this.age >= this.lifeTime;
  }
}

class LevelManager {
  constructor(game) {
    this.game = game;
    this.pointsToPass = 10;
    this.spawnInterval = 3;
    this.spawnTimer = 0;
    this.solved = 0;
    this.reviewWords = [];
    this.queue = [];
  }

  prepareLevel() {
    this.solved = 0;
    this.spawnTimer = 0;
    this.reviewWords = [];
    this.refillQueue();
  }

  update(dt) {
    if (this.game.state !== "playing") return;

    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this.spawnWord();
    }
  }

  refillQueue() {
    const base = VOCAB[this.game.language].slice();
    for (let i = base.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [base[i], base[j]] = [base[j], base[i]];
    }
    this.queue = base;
  }

  spawnWord() {
    if (!this.queue.length) this.refillQueue();
    const entry = this.queue.shift();
    const x = 70 + Math.random() * (WIDTH - 140);
    const w = new Word(entry, this.game.level, x);
    this.game.words.push(w);
    this.game.refreshTargetWord();
  }

  registerSolved(wordObj) {
    this.solved += 1;
    this.reviewWords.push(wordObj.entry);
    this.game.learnedSet.add(this.game.language + "::" + wordObj.word);
    this.game.saveProgress();
  }

  isLevelClear() {
    return this.game.score >= this.pointsToPass;
  }
}

class Game {
  constructor() {
    this.player = new Player();
    this.level = 1;
    this.score = 0;
    this.highScore = Number(localStorage.getItem("cmv_high_score") || 0);
    this.fails = 0;
    this.totalCorrect = 0;
    this.state = "ready";
    this.language = localStorage.getItem("cmv_language") || "EN";
    this.words = [];
    this.particles = [];
    this.levelManager = new LevelManager(this);
    this.targetWord = null;
    this.shakeTime = 0;
    this.scrollY = 0;
    this.sound = new SoundEngine();
    this.lastTs = 0;
    this.hasStartedOnce = false;
    this.learnedSet = new Set(JSON.parse(localStorage.getItem("cmv_learned") || "[]"));

    langSelect.value = this.language;
    highScoreLabel.textContent = "High Score: " + this.highScore;

    this.bindUI();
    this.resetLevel(true);
    this.updateHUD();
  }

  bindUI() {
    window.addEventListener("keydown", e => {
      const key = e.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") {
        keys.left = true;
      }
      if (key === "ArrowRight" || key === "d" || key === "D") {
        keys.right = true;
      }

      if (key === "Enter") {
        if (overlay.classList.contains("show")) return;
        this.submitAnswer();
      }
    });

    window.addEventListener("keyup", e => {
      const key = e.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
    });

    submitBtn.addEventListener("click", () => this.submitAnswer());
    startBtn.addEventListener("click", () => this.startLevel());

    restartBtn.addEventListener("click", () => {
      this.restartAll();
    });

    langSelect.addEventListener("change", () => {
      this.language = langSelect.value;
      localStorage.setItem("cmv_language", this.language);
      this.restartAll();
    });

    answerInput.addEventListener("input", () => {
      if (!this.targetWord) return;
      const maxLen = this.targetWord.missing.length;
      if (answerInput.value.length > maxLen) {
        answerInput.value = answerInput.value.slice(0, maxLen);
      }
    });

    answerInput.addEventListener("focus", () => this.sound.ensure());

    document.body.addEventListener("pointerdown", () => this.sound.ensure(), { once: true });
  }

  restartAll() {
    this.level = 1;
    this.score = 0;
    this.fails = 0;
    this.totalCorrect = 0;
    this.state = "ready";
    this.words = [];
    this.particles = [];
    this.scrollY = 0;
    this.levelManager.prepareLevel();
    this.refreshTargetWord();
    this.updateHUD();
    this.hideOverlay();
    answerInput.value = "";
    if (!this.hasStartedOnce) {
      this.showStartGate("Press Start when you are ready.");
    } else {
      this.startLevel();
    }
  }

  resetLevel(isFresh = false) {
    this.words = [];
    this.particles = [];
    this.levelManager.prepareLevel();
    this.state = "ready";
    this.shakeTime = 0;
    this.score = 0;
    this.refreshTargetWord();
    this.updateHUD();
    this.hideOverlay();
    answerInput.value = "";
    if (!this.hasStartedOnce) {
      const message = isFresh ? "Press Start when you are ready." : "Press Start to begin this level.";
      this.showStartGate(message);
    } else {
      this.startLevel();
    }
  }

  showStartGate(message) {
    startNote.textContent = message;
    startGate.classList.add("show");
    currentWordDisplay.textContent = "Press Start when you are ready";
    hintRow.innerHTML = "";
    startBtn.focus();
  }

  startLevel() {
    if (overlay.classList.contains("show")) return;
    this.hasStartedOnce = true;
    this.state = "playing";
    startGate.classList.remove("show");
    answerInput.focus();
    this.sound.ensure();
    this.refreshTargetWord();
  }

  levelFail() {
    this.fails += 1;
    if (this.fails >= 3) {
      this.gameOver(false);
      return;
    }

    this.showOverlay(
      "Level Failed",
      "Score dropped below 0. Press Start to retry this level or Stop to end the run.",
      [
        { label: "Retry", className: "muted-btn", action: () => this.resetLevel() },
        { label: "Stop", className: "danger-btn", action: () => this.stopRun() }
      ],
      []
    );
    this.state = "paused";
    this.updateHUD();
  }

  completeLevel() {
    this.state = "paused";
    startGate.classList.remove("show");
    this.words = [];
    this.targetWord = null;
    const next = this.level + 1;
    const won = this.level >= 10;

    const reviewData = this.levelManager.reviewWords.slice();
    const stats = [
      "Completed words: " + this.levelManager.solved,
      "Level score: " + this.score + "/" + this.levelManager.pointsToPass,
      "Language: " + this.language
    ];

    const buttons = [];
    if (!won) {
      buttons.push({
        label: "Next Level",
        className: "muted-btn",
        action: () => {
          this.level = next;
          this.resetLevel();
        }
      });
      buttons.push({
        label: "Stop Here",
        className: "danger-btn",
        action: () => {
          this.stopRun();
        }
      });
    } else {
      buttons.push({
        label: "Play Again",
        className: "muted-btn",
        action: () => {
          this.restartAll();
        }
      });
    }

    this.showOverlay(won ? "Mountain Summit Reached" : "Level " + this.level + " Complete", won ? "You beat all 10 levels!" : "Words are now faster and harder.", buttons, stats, reviewData);
  }

  stopRun() {
    this.state = "gameover";
    startGate.classList.remove("show");
    this.words = [];
    this.targetWord = null;

    const learned = this.learnedSet.size;
    const stats = [
      "Levels reached: " + this.level,
      "Words learned: " + learned,
      "Language: " + this.language
    ];

    this.showOverlay(
      "Climb Stopped",
      "You chose to end the run after this level.",
      [
        { label: "Restart", className: "muted-btn", action: () => this.restartAll() },
        { label: "Cancel", className: "danger-btn", action: () => this.returnToInitialStart() }
      ],
      stats
    );
  }

  returnToInitialStart() {
    this.hasStartedOnce = false;
    this.restartAll();
  }

  gameOver(won) {
    this.state = "gameover";
    startGate.classList.remove("show");
    this.words = [];
    this.targetWord = null;

    const learned = this.learnedSet.size;
    const stats = [
      "Final score: " + this.score,
      "Levels reached: " + this.level,
      "Words learned: " + learned,
      "Language: " + this.language
    ];

    this.showOverlay(
      won ? "Victory" : "Game Over",
      won ? "Legendary climb completed." : "Three failures reached. Time for another climb!",
      [
        { label: "Restart", className: "muted-btn", action: () => this.restartAll() }
      ],
      stats
    );
  }

  showOverlay(title, message, buttons = [], stats = [], reviewWords = []) {
    const statsHtml = stats.map(s => "<div class=\"stat\">" + this.escapeHtml(s) + "</div>").join("");

    let reviewHtml = "";
    if (reviewWords.length) {
      reviewHtml += "<div class=\"review-list\">";
      for (const item of reviewWords) {
        reviewHtml +=
          "<div class=\"review-item\">" +
            "<div>" +
              "<div class=\"review-word\">" + this.escapeHtml(item.word) + "</div>" +
              "<div class=\"review-meta\">" + this.escapeHtml(item.trans) + " | " + this.escapeHtml(item.pron) + "</div>" +
            "</div>" +
            "<button class=\"speak-btn\" data-word=\"" + this.escapeAttr(item.word) + "\">Speak</button>" +
          "</div>";
      }
      reviewHtml += "</div>";
    }

    overlayCard.innerHTML =
      "<h2>" + this.escapeHtml(title) + "</h2>" +
      "<p>" + this.escapeHtml(message) + "</p>" +
      (stats.length ? "<div class=\"stats\">" + statsHtml + "</div>" : "") +
      reviewHtml +
      "<div style=\"display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;\" id=\"overlayBtns\"></div>";

    const btnWrap = document.getElementById("overlayBtns");
    for (const b of buttons) {
      const el = document.createElement("button");
      el.textContent = b.label;
      el.className = b.className || "muted-btn";
      el.addEventListener("click", () => {
        this.hideOverlay();
        b.action();
      });
      btnWrap.appendChild(el);
    }

    overlayCard.querySelectorAll(".speak-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const text = btn.getAttribute("data-word") || "";
        this.speak(text);
      });
    });

    overlay.classList.add("show");
  }

  hideOverlay() {
    overlay.classList.remove("show");
  }

  speak(text) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    const map = { EN: "en-US", VI: "vi-VN", ZH: "zh-CN", JA: "ja-JP", KO: "ko-KR" };
    u.lang = map[this.language] || "en-US";
    u.rate = 0.95;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  updateHUD() {
    scoreLabel.textContent = "Score: " + this.score;
    levelLabel.textContent = "Level: " + this.level;
    failsLabel.textContent = "Fails: " + this.fails + "/3";
    highScoreLabel.textContent = "High Score: " + this.highScore;
  }

  refreshTargetWord() {
    if (!this.words.length) {
      this.targetWord = null;
      currentWordDisplay.textContent = this.state === "ready"
        ? "Press Start when you are ready"
        : "Watch the slope and type missing characters";
      hintRow.innerHTML = "";
      return;
    }

    this.targetWord = this.words.reduce((closest, w) => {
      if (!closest) return w;
      return w.y > closest.y ? w : closest;
    }, null);

    currentWordDisplay.textContent = this.targetWord.display;
    this.renderHints();
  }

  renderHints() {
    hintRow.innerHTML = "";
    if (!this.targetWord) return;

    const expected = Array.from(new Set(Array.from(this.targetWord.missing)));
    const poolChars = Array.from(new Set(Array.from(this.targetWord.word.replace(/\s+/g, ""))));
    const distract = poolChars.filter(c => !expected.includes(c));

    while (distract.length > 6) distract.pop();

    const keysToShow = expected.concat(distract.slice(0, Math.max(2, 6 - expected.length)));
    for (let i = keysToShow.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [keysToShow[i], keysToShow[j]] = [keysToShow[j], keysToShow[i]];
    }

    keysToShow.forEach(ch => {
      const k = document.createElement("div");
      k.className = "hint-key";
      k.textContent = ch;
      k.addEventListener("click", () => {
        answerInput.value += ch;
        answerInput.focus();
      });
      hintRow.appendChild(k);
    });

    const back = document.createElement("div");
    back.className = "hint-key";
    back.textContent = "<-";
    back.addEventListener("click", () => {
      answerInput.value = answerInput.value.slice(0, -1);
      answerInput.focus();
    });

    hintRow.appendChild(back);
  }

  submitAnswer() {
    if (this.state !== "playing") return;
    if (!this.targetWord) return;

    const raw = answerInput.value;
    const input = raw.trim();
    if (!input) return;

    const expected = this.targetWord.missing;

    if (input === expected) {
      this.handleCorrect(this.targetWord);
    } else {
      this.handleMiss(this.targetWord, "wrong");
    }

    answerInput.value = "";
  }

  handleCorrect(wordObj) {
    this.score += 1;
    this.totalCorrect += 1;
    this.scrollY += 24;
    this.sound.good();
    this.spawnParticles(wordObj.x, wordObj.y, "#ffe082", 18);
    this.removeWord(wordObj);
    this.levelManager.registerSolved(wordObj);
    this.afterScoreChange();
  }

  handleMiss(wordObj, reason) {
    this.score -= 1;
    this.shakeTime = 0.3;
    this.sound.bad();
    this.spawnParticles(wordObj.x, wordObj.y, "#ff8f8f", 12);
    this.removeWord(wordObj);

    if (reason === "timeout" || reason === "hit" || reason === "wrong") {
      // Missed words are not added to review list to keep post-level review focused on learned words.
    }

    this.afterScoreChange();
  }

  afterScoreChange() {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem("cmv_high_score", String(this.highScore));
    }

    this.updateHUD();
    this.refreshTargetWord();

    if (this.score < 0) {
      this.levelFail();
    } else if (this.levelManager.isLevelClear()) {
      this.completeLevel();
    }
  }

  removeWord(w) {
    const idx = this.words.indexOf(w);
    if (idx >= 0) this.words.splice(idx, 1);
  }

  spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      this.particles.push(new Particle(x, y, color));
    }
  }

  update(dt) {
    if (this.state !== "playing") {
      this.updateParticles(dt);
      return;
    }

    this.player.update(dt);
    this.levelManager.update(dt);

    const playerRect = this.player.rect();

    for (let i = this.words.length - 1; i >= 0; i--) {
      const w = this.words[i];
      w.update(dt);

      const wr = w.getRect(ctx);
      const hitPlayer =
        wr.x < playerRect.x + playerRect.w &&
        wr.x + wr.w > playerRect.x &&
        wr.y < playerRect.y + playerRect.h &&
        wr.y + wr.h > playerRect.y;

      if (hitPlayer) {
        this.handleMiss(w, "hit");
        continue;
      }

      if (w.isExpired() || w.y > HEIGHT + 50) {
        this.handleMiss(w, "timeout");
      }
    }

    this.updateParticles(dt);
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update(dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    if (this.shakeTime > 0) this.shakeTime -= dt;
  }

  drawBackground() {
    const t = performance.now() * 0.0001;

    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#0d1a2e");
    sky.addColorStop(1, "#1f456f");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    for (let i = 0; i < 50; i++) {
      const sx = (i * 177 + Math.sin(i * 42.3 + t * 50) * 20) % WIDTH;
      const sy = (i * 97) % 260;
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(sx, sy, 2, 2);
    }

    const offsetFar = (this.scrollY * 0.2) % HEIGHT;
    const offsetNear = (this.scrollY * 0.5) % HEIGHT;

    this.drawMountainLayer("rgba(60, 95, 130, 0.8)", 280, 90, offsetFar, 0.45);
    this.drawMountainLayer("rgba(90, 130, 170, 0.92)", 350, 120, offsetNear, 0.85);

    ctx.fillStyle = "rgba(235,245,255,0.95)";
    for (let i = 0; i < 26; i++) {
      const x = (i * 77 + t * 300) % WIDTH;
      const y = (i * 61 + t * 110) % HEIGHT;
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawMountainLayer(color, baseY, amp, offsetY, roughness) {
    ctx.save();
    ctx.translate(0, offsetY);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= WIDTH; x += 12) {
      const y = baseY + Math.sin((x * 0.009 * roughness) + offsetY * 0.02) * amp + Math.sin(x * 0.03) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  draw() {
    ctx.save();

    if (this.shakeTime > 0) {
      const mag = this.shakeTime * 9;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this.drawBackground();

    for (const w of this.words) {
      w.draw(ctx, this.targetWord === w);
    }

    this.player.draw(ctx);

    for (const p of this.particles) {
      p.draw(ctx);
    }

    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = "14px Trebuchet MS";
    ctx.textAlign = "left";
    const spd = (5 - (5 * this.level / 10)).toFixed(2);
    const goal = this.levelManager.pointsToPass;
    ctx.fillText("Word lifetime: " + spd + "s", 12, 22);
    ctx.fillText("Level score: " + this.score + "/" + goal, 12, 42);

    ctx.restore();
  }

  loop = ts => {
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min(0.035, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    this.update(dt);
    this.draw();

    requestAnimationFrame(this.loop);
  };

  saveProgress() {
    localStorage.setItem("cmv_learned", JSON.stringify(Array.from(this.learnedSet)));
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  escapeAttr(str) {
    return this.escapeHtml(str).replace(/\"/g, "&quot;");
  }
}

function setupResponsiveCanvas() {
  const wrap = document.querySelector(".canvas-wrap");
  const availableW = wrap.clientWidth - 12;
  const maxH = window.innerHeight - 260;
  const scale = Math.max(0.45, Math.min(availableW / WIDTH, maxH / HEIGHT, 1));
  canvas.style.width = Math.floor(WIDTH * scale) + "px";
  canvas.style.height = Math.floor(HEIGHT * scale) + "px";
}

if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + width, y, x + width, y + height, r);
    this.arcTo(x + width, y + height, x, y + height, r);
    this.arcTo(x, y + height, x, y, r);
    this.arcTo(x, y, x + width, y, r);
    this.closePath();
    return this;
  };
}

const game = new Game();
requestAnimationFrame(game.loop);
setupResponsiveCanvas();

window.addEventListener("resize", setupResponsiveCanvas);
