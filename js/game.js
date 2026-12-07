/* =========================================================
   Mobile-First Delta-Time Game Engine
   - Frame-rate independent physics (60Hz / 90Hz / 120Hz / 144Hz)
   - Multi-touch isolated steering (Smart Follow + Floating Joystick)
   - HiDPI canvas scaling (capped for mobile GPU efficiency)
   - Auto-pause on tab/app switch + Safe hazard spawning
   ========================================================= */
(function (global) {
  'use strict';

  const SG = (global.SharkGame = global.SharkGame || {});
  const CFG = SG.CONFIG.GAMEPLAY;

  let canvas = null;
  let ctx = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let arenaScale = 1;
  let bgGradient = null;

  // حالة اللعبة: MENU | PLAYING | PAUSED | GAMEOVER
  let gameState = 'MENU';
  let time = 0;
  let score = 0;
  let fishEaten = 0;
  let combo = 0;
  let comboTimer = 0;
  let shakeTime = 0;
  let shakeIntensity = 0;
  let lastTime = 0;
  let rafId = null;

  // كائن القرش
  const shark = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    baseSize: 22,
    size: 22,
    hp: 100,
    boost: 100,
    tailPhase: 0,
    mouthOpen: 0,
    invuln: 0,
    sharkId: 'classic'
  };

  // الكيانات
  let fishes = [];
  let hazards = [];
  let particles = [];
  let bubbles = [];
  let floatingTexts = [];
  let seaweeds = [];

  // نظام المدخلات متعدد اللمس
  const input = {
    mode: 'follow', // 'follow' | 'joystick'
    activePointerId: null,
    isTouchSteering: false,
    pointerX: 0,
    pointerY: 0,
    useMouse: false,
    keys: Object.create(null),
    boosting: false,
    boostTouchIds: new Set(),
    // بيانات عصا التحكم العائمة
    joyOriginX: 0,
    joyOriginY: 0,
    joyCurrX: 0,
    joyCurrY: 0,
    joyActive: false
  };

  // ذاكرة آخر قيم مرسلة للـ HUD لتجنب تعديل DOM كل فريم
  const lastHud = {
    score: -1,
    highScore: -1,
    level: -1,
    hp: -1,
    boost: -1,
    combo: -1
  };

  let callbacks = {
    onHudUpdate: null,
    onGameOver: null,
    onStateChange: null
  };

  function getActiveSharkDef() {
    return SG.Sharks.getById(shark.sharkId);
  }

  let envWidth = 0;
  let envHeight = 0;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const newW = Math.max(300, Math.floor(rect.width || global.innerWidth));
    const newH = Math.max(300, Math.floor(rect.height || global.innerHeight));
    width = newW;
    height = newH;
    dpr = Math.min(global.devicePixelRatio || 1, CFG.DPR_CAP);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // مقياس متجاوب للشاشات الصغيرة (موبايل عمودي)
    const minDim = Math.min(width, height);
    arenaScale = Math.max(0.76, Math.min(1.08, minDim / 520));
    shark.baseSize = 23 * arenaScale;
    shark.size = Math.min(48 * arenaScale, shark.baseSize + (score / 115) * arenaScale);

    // تدرج المحيط العميق بلمسة أوبسيديان/بنفسجي خفيفة جداً في القاع
    bgGradient = ctx.createLinearGradient(0, 0, 0, height);
    bgGradient.addColorStop(0, '#053a5e');
    bgGradient.addColorStop(0.48, '#04223d');
    bgGradient.addColorStop(0.84, '#041226');
    bgGradient.addColorStop(1, '#09091c');

    // إبقاء القرش داخل الشاشة بعد التدوير
    if (shark.x === 0 && shark.y === 0) {
      shark.x = width * 0.5;
      shark.y = height * 0.5;
    } else {
      shark.x = Math.max(shark.size, Math.min(width - shark.size, shark.x));
      shark.y = Math.max(shark.size, Math.min(height - shark.size, shark.y));
    }

    if (
      seaweeds.length === 0 ||
      Math.abs(width - envWidth) > 24 ||
      Math.abs(height - envHeight) > 90
    ) {
      envWidth = width;
      envHeight = height;
      initEnvironment();
    }
  }

  function initEnvironment() {
    seaweeds = [];
    const count = Math.max(6, Math.floor(width / 54));
    for (let i = 0; i < count; i++) {
      seaweeds.push({
        x: (i + 0.5) * (width / count) + (Math.random() - 0.5) * 26,
        h: (55 + Math.random() * 80) * arenaScale,
        segments: 5,
        phase: Math.random() * Math.PI * 2,
        color: `hsl(${165 + Math.random() * 28}, 55%, ${14 + Math.random() * 11}%)`
      });
    }

    const bubbleTarget = Math.min(34, Math.max(18, Math.floor((width * height) / 22000)));
    bubbles = [];
    for (let i = 0; i < bubbleTarget; i++) {
      bubbles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (1.4 + Math.random() * 3.4) * arenaScale,
        speed: 24 + Math.random() * 68, // px/sec
        wobble: Math.random() * Math.PI * 2
      });
    }
  }

  function clearInputs() {
    input.activePointerId = null;
    input.isTouchSteering = false;
    input.joyActive = false;
    input.boosting = false;
    input.boostTouchIds.clear();
    for (const k in input.keys) {
      input.keys[k] = false;
    }
  }

  function resetHudCache() {
    lastHud.score = -1;
    lastHud.highScore = -1;
    lastHud.level = -1;
    lastHud.hp = -1;
    lastHud.boost = -1;
    lastHud.combo = -1;
  }

  function emitHudIfChanged(force) {
    if (!callbacks.onHudUpdate) return;
    const savedHigh = SG.Storage.getState().highScore;
    const displayHigh = Math.max(savedHigh, score);
    const level = Math.max(1, Math.floor(score / 120) + 1);
    const hpPct = Math.round(Math.max(0, Math.min(100, shark.hp)));
    const boostPct = Math.round(Math.max(0, Math.min(100, shark.boost)));

    if (
      force ||
      score !== lastHud.score ||
      displayHigh !== lastHud.highScore ||
      level !== lastHud.level ||
      hpPct !== lastHud.hp ||
      boostPct !== lastHud.boost ||
      combo !== lastHud.combo
    ) {
      lastHud.score = score;
      lastHud.highScore = displayHigh;
      lastHud.level = level;
      lastHud.hp = hpPct;
      lastHud.boost = boostPct;
      lastHud.combo = combo;

      callbacks.onHudUpdate({
        score: score,
        highScore: displayHigh,
        level: level,
        hp: hpPct,
        boost: boostPct,
        combo: combo
      });
    }
  }

  function spawnFish() {
    const rand = Math.random();
    let type = 'small';
    if (rand > 0.89) type = 'gold';
    else if (rand > 0.6) type = 'medium';

    const fromLeft = Math.random() < 0.5;
    const sizeMap = {
      small: 10.5 * arenaScale,
      medium: 16 * arenaScale,
      gold: 13.5 * arenaScale
    };
    const speedMap = {
      small: (100 + Math.random() * 68) * arenaScale,
      medium: (132 + Math.random() * 82) * arenaScale,
      gold: (195 + Math.random() * 75) * arenaScale
    };
    const colors = {
      small: ['#ff9f1c', '#ffbf69', '#2ec4b6', '#ff6b6b', '#38bdf8'],
      medium: ['#3a86ff', '#a855f7', '#fb5607', '#06d6a0'],
      gold: ['#ffd700']
    };
    const list = colors[type];
    const safeTop = Math.min(95, height * 0.16);
    const safeBottom = Math.max(safeTop + 40, height - 65);

    fishes.push({
      type: type,
      x: fromLeft ? -36 : width + 36,
      y: safeTop + Math.random() * (safeBottom - safeTop),
      vx: (fromLeft ? 1 : -1) * speedMap[type],
      vy: 0,
      size: sizeMap[type],
      color: list[Math.floor(Math.random() * list.length)],
      phase: Math.random() * Math.PI * 2,
      points: type === 'gold' ? 50 : type === 'medium' ? 20 : 10,
      heal: type === 'gold' ? 19 : type === 'medium' ? 9 : 5.5
    });
  }

  function spawnHazard() {
    const isMine = Math.random() < 0.48;
    const fromLeft = Math.random() < 0.5;
    const minDistFromShark = Math.max(150, 190 * arenaScale);

    let hx, hy, vx, vy;
    let attempts = 0;

    do {
      if (isMine) {
        hx = fromLeft ? -36 : width + 36;
        hy = 80 + Math.random() * Math.max(80, height - 150);
        vx = (fromLeft ? 1 : -1) * (38 + Math.random() * 48) * arenaScale;
        vy = (Math.random() - 0.5) * 24 * arenaScale;
      } else {
        hx = 48 + Math.random() * Math.max(80, width - 96);
        hy = height + 36;
        vx = (Math.random() - 0.5) * 42 * arenaScale;
        vy = -(48 + Math.random() * 58) * arenaScale;
      }
      attempts++;
    } while (Math.hypot(hx - shark.x, hy - shark.y) < minDistFromShark && attempts < 6);

    hazards.push({
      type: isMine ? 'mine' : 'jelly',
      x: hx,
      y: hy,
      vx: vx,
      vy: vy,
      size: (isMine ? 18.5 : 17) * arenaScale,
      damage: isMine ? 26 : 17,
      phase: Math.random() * Math.PI * 2
    });
  }

  function addParticles(x, y, color, count, speedPxPerSec) {
    const room = CFG.MAX_PARTICLES - particles.length;
    if (room <= 0) return;
    const actual = Math.min(count, room);
    for (let i = 0; i < actual; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.75) * speedPxPerSec;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: (2 + Math.random() * 3.2) * arenaScale,
        color: color,
        life: 1,
        decay: 1.3 + Math.random() * 1.4 // per second
      });
    }
  }

  function addFloatingText(x, y, text, color, scale) {
    if (floatingTexts.length >= CFG.MAX_FLOATING_TEXTS) {
      floatingTexts.shift();
    }
    floatingTexts.push({
      x: Math.max(55, Math.min(width - 55, x)),
      y: Math.max(60, y),
      text: text,
      color: color,
      scale: scale || 1,
      life: 1
    });
  }

  function triggerShake(duration, intensity) {
    shakeTime = Math.max(shakeTime, duration);
    shakeIntensity = Math.max(shakeIntensity, intensity);
  }

  function triggerGameOver(reason) {
    gameState = 'GAMEOVER';
    clearInputs();
    SG.Audio.play('gameover');

    const isNewRecord = SG.Storage.recordGameEnd(score, fishEaten);
    const level = Math.max(1, Math.floor(score / 120) + 1);
    emitHudIfChanged(true);

    if (callbacks.onStateChange) callbacks.onStateChange(gameState);
    if (callbacks.onGameOver) {
      callbacks.onGameOver({
        score: score,
        highScore: SG.Storage.getState().highScore,
        isNewRecord: isNewRecord,
        fishEaten: fishEaten,
        level: level,
        reason: reason,
        sharkName: getActiveSharkDef().name
      });
    }
  }

  function resetMatch(sharkId) {
    score = 0;
    fishEaten = 0;
    combo = 0;
    comboTimer = 0;
    shakeTime = 0;
    shakeIntensity = 0;

    const state = SG.Storage.getState();
    const requestedId = sharkId || state.selectedShark || 'classic';
    shark.sharkId = SG.Sharks.isUnlocked(requestedId, state.sharesCount) ? requestedId : 'classic';
    shark.x = width * 0.5;
    shark.y = height * 0.52;
    shark.vx = 0;
    shark.vy = 0;
    shark.angle = 0;
    shark.size = shark.baseSize;
    shark.hp = 100;
    shark.boost = 100;
    shark.invuln = 0.8; // حماية ثانية واحدة عند البداية
    shark.mouthOpen = 0;
    shark.tailPhase = 0;

    fishes = [];
    hazards = [];
    particles = [];
    floatingTexts = [];
    clearInputs();
    resetHudCache();

    const initialFish = Math.min(18, Math.max(11, Math.floor((width * height) / 42000)));
    for (let i = 0; i < initialFish; i++) spawnFish();
    for (let i = 0; i < 3; i++) spawnHazard();

    emitHudIfChanged(true);
  }

  function update(dt) {
    time += dt;

    // فقاعات الخلفية تتحرك دائماً
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      b.y -= b.speed * dt;
      b.x += Math.sin(time * 2 + b.wobble) * 18 * dt;
      if (b.y < -12) {
        b.y = height + 12;
        b.x = Math.random() * width;
      }
    }

    if (gameState !== 'PLAYING') {
      // تحريك أسماك الخلفية الهادئة في شاشة البداية
      if (gameState === 'MENU') {
        for (let i = fishes.length - 1; i >= 0; i--) {
          const f = fishes[i];
          f.x += f.vx * 0.55 * dt;
          f.y += Math.sin(time * 3 + f.phase) * 20 * dt;
          if (f.x < -80 || f.x > width + 80) {
            fishes.splice(i, 1);
            spawnFish();
          }
        }
      }
      return;
    }

    const sharkDef = getActiveSharkDef();
    const stats = sharkDef.stats;

    // الجوع التدريجي
    const hungerRate =
      (CFG.BASE_HUNGER_PER_SEC + Math.min(CFG.MAX_EXTRA_HUNGER_PER_SEC, score / 850)) *
      stats.hungerMult;
    shark.hp -= hungerRate * dt;
    if (shark.hp <= 0) {
      shark.hp = 0;
      triggerGameOver('تضوّر القرش جوعاً في الأعماق! التهم الأسماك باستمرار للبقاء حياً.');
      return;
    }

    // تحديث الكومبو
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
      }
    }

    // تحديث اهتزاز الشاشة
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
    }

    // السرعة الخارقة (Boost)
    const isBoosting = input.boosting && shark.boost > 2;
    if (isBoosting) {
      shark.boost = Math.max(0, shark.boost - CFG.BOOST_DRAIN_PER_SEC * dt);
    } else {
      shark.boost = Math.min(100, shark.boost + CFG.BOOST_REGEN_PER_SEC * stats.boostRegenMult * dt);
    }

    const maxSpeed = (isBoosting ? CFG.BOOST_SPEED : CFG.BASE_SPEED) * arenaScale * stats.speedMult;

    // حساب اتجاه الحركة
    let targetVx = 0;
    let targetVy = 0;

    if (input.joyActive) {
      const jdx = input.joyCurrX - input.joyOriginX;
      const jdy = input.joyCurrY - input.joyOriginY;
      const jDist = Math.hypot(jdx, jdy);
      const maxRadius = 56;
      if (jDist > 6) {
        const mag = Math.min(1, jDist / maxRadius);
        targetVx = (jdx / jDist) * maxSpeed * mag;
        targetVy = (jdy / jDist) * maxSpeed * mag;
      }
    } else if (input.isTouchSteering || input.useMouse) {
      // إزاحة بسيطة لأعلى أثناء اللمس حتى لا يغطي إصبع اللاعب القرش
      const offsetY = input.isTouchSteering ? -28 * arenaScale : 0;
      const dx = input.pointerX - shark.x;
      const dy = input.pointerY + offsetY - shark.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) {
        const speedRatio = Math.min(1, dist / (115 * arenaScale));
        const spd = maxSpeed * Math.max(0.22, speedRatio);
        targetVx = (dx / dist) * spd;
        targetVy = (dy / dist) * spd;
      }
    } else {
      let kx = 0;
      let ky = 0;
      if (input.keys['ArrowLeft'] || input.keys['KeyA']) kx -= 1;
      if (input.keys['ArrowRight'] || input.keys['KeyD']) kx += 1;
      if (input.keys['ArrowUp'] || input.keys['KeyW']) ky -= 1;
      if (input.keys['ArrowDown'] || input.keys['KeyS']) ky += 1;
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky);
        targetVx = (kx / len) * maxSpeed;
        targetVy = (ky / len) * maxSpeed;
      }
    }

    // تنعيم حركة مستقل عن عدد الفريمات
    const velLerp = 1 - Math.exp(-8.5 * dt);
    shark.vx += (targetVx - shark.vx) * velLerp;
    shark.vy += (targetVy - shark.vy) * velLerp;
    shark.x += shark.vx * dt;
    shark.y += shark.vy * dt;

    // حدود الشاشة
    const padX = shark.size;
    const padY = shark.size;
    shark.x = Math.max(padX, Math.min(width - padX, shark.x));
    shark.y = Math.max(padY, Math.min(height - padY, shark.y));

    const speedMag = Math.hypot(shark.vx, shark.vy);
    if (speedMag > 18) {
      const targetAngle = Math.atan2(shark.vy, shark.vx);
      let diff = targetAngle - shark.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const rotLerp = 1 - Math.exp(-12 * dt);
      shark.angle += diff * rotLerp;
    }

    shark.tailPhase += (7 + speedMag * 0.032) * dt;

    // فقاعات/شرر الاندفاع حسب نوع القرش
    if (isBoosting && speedMag > 110 && Math.random() < Math.min(1, 32 * dt)) {
      addParticles(
        shark.x - Math.cos(shark.angle) * shark.size * 1.15,
        shark.y - Math.sin(shark.angle) * shark.size * 1.15,
        sharkDef.trailColor,
        1,
        75
      );
    }

    if (shark.invuln > 0) shark.invuln = Math.max(0, shark.invuln - dt);
    if (shark.mouthOpen > 0) shark.mouthOpen = Math.max(0, shark.mouthOpen - 3.2 * dt);

    // تحديث الأسماك
    let preyNear = false;
    const fleeRadius = 148 * arenaScale;
    const biteRadiusBase = shark.size * 0.92 * stats.biteReachMult;

    for (let i = fishes.length - 1; i >= 0; i--) {
      const f = fishes[i];
      const dx = f.x - shark.x;
      const dy = f.y - shark.y;
      const dist = Math.hypot(dx, dy);

      if (dist < shark.size * 3.4) preyNear = true;

      // هروب السمكة عند اقتراب القرش
      if (dist < fleeRadius && dist > 1) {
        const fleeAccel = (f.type === 'gold' ? 480 : 250) * arenaScale;
        f.vx += (dx / dist) * fleeAccel * dt;
        f.vy += (dy / dist) * fleeAccel * dt;
        const fSpeed = Math.hypot(f.vx, f.vy);
        const maxFSpeed = (f.type === 'gold' ? 285 : 205) * arenaScale;
        if (fSpeed > maxFSpeed) {
          f.vx = (f.vx / fSpeed) * maxFSpeed;
          f.vy = (f.vy / fSpeed) * maxFSpeed;
        }
      }

      f.x += f.vx * dt;
      f.y += (f.vy + Math.sin(time * 4.2 + f.phase) * 36 * arenaScale) * dt;

      if (f.y < 36) f.y = 36;
      if (f.y > height - 36) f.y = height - 36;

      // أكل السمكة
      if (dist < biteRadiusBase + f.size) {
        fishEaten += 1;
        combo = comboTimer > 0 ? Math.min(5, combo + 1) : 1;
        comboTimer = CFG.COMBO_WINDOW_SEC;

        const earned = f.points * (combo >= 2 ? combo : 1);
        score += earned;
        shark.hp = Math.min(100, shark.hp + f.heal);
        shark.size = Math.min(48 * arenaScale, shark.baseSize + (score / 115) * arenaScale);
        shark.mouthOpen = 1;

        if (f.type === 'gold') {
          SG.Audio.play('gold');
          triggerShake(0.12, 3.5);
        } else if (combo >= 3) {
          SG.Audio.play('combo');
        } else {
          SG.Audio.play('eat');
        }

        addParticles(f.x, f.y, f.color, f.type === 'gold' ? 14 : 9, 230 * arenaScale);
        const label =
          f.type === 'gold'
            ? `+${earned} ذهبي!`
            : combo >= 2
              ? `+${earned} x${combo}`
              : `+${earned}`;
        addFloatingText(
          f.x,
          f.y - 12,
          label,
          f.type === 'gold' ? '#ffd700' : combo >= 3 ? '#c084fc' : '#4deeea',
          f.type === 'gold' ? 1.18 : 1
        );

        fishes.splice(i, 1);
        continue;
      }

      if (f.x < -90 || f.x > width + 90) {
        fishes.splice(i, 1);
      }
    }

    if (preyNear) {
      shark.mouthOpen = Math.max(shark.mouthOpen, 0.72);
    }

    const areaBonus = Math.min(6, Math.floor((width * height) / 140000));
    const targetFishCount = Math.min(24, 12 + areaBonus + Math.floor(score / 220));
    while (fishes.length < targetFishCount) {
      spawnFish();
    }

    // تحديث المخاطر (الألغام والقناديل)
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;

      if (h.type === 'jelly') {
        h.x += Math.sin(time * 2.2 + h.phase) * 32 * arenaScale * dt;
      } else {
        h.y += Math.sin(time * 1.6 + h.phase) * 20 * arenaScale * dt;
      }

      const dist = Math.hypot(h.x - shark.x, h.y - shark.y);
      if (dist < shark.size * 0.76 + h.size * 0.78 && shark.invuln <= 0) {
        shark.hp -= h.damage;
        shark.invuln = 1.15;
        combo = 0;
        comboTimer = 0;

        SG.Audio.play('hurt');
        triggerShake(0.24, 9);
        addParticles(h.x, h.y, h.type === 'mine' ? '#ff4b5c' : '#c084fc', 16, 310 * arenaScale);
        addFloatingText(shark.x, shark.y - 26, `-${h.damage} 💥`, '#ff4b5c', 1.15);

        const ang = Math.atan2(shark.y - h.y, shark.x - h.x);
        shark.vx = Math.cos(ang) * 360 * arenaScale;
        shark.vy = Math.sin(ang) * 360 * arenaScale;

        if (h.type === 'mine') {
          hazards.splice(i, 1);
        }

        if (shark.hp <= 0) {
          shark.hp = 0;
          triggerGameOver(
            h.type === 'mine'
              ? 'انفجر لغم بحري بالقرش!'
              : 'لسعة قنديل البحر أوقفت رحلة القرش!'
          );
          return;
        }
        continue;
      }

      if (h.x < -80 || h.x > width + 80 || h.y < -80 || h.y > height + 80) {
        hazards.splice(i, 1);
      }
    }

    const targetHazardCount = Math.min(8, 3 + Math.floor(score / 260));
    while (hazards.length < targetHazardCount) {
      spawnHazard();
    }

    // تحديث الجسيمات
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // تحديث النصوص الطافية
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 62 * dt;
      ft.life -= 1.25 * dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    emitHudIfChanged(false);
  }

  function drawBackground() {
    ctx.fillStyle = bgGradient || '#04223d';
    ctx.fillRect(0, 0, width, height);

    // أشعة الشمس من الأعلى
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rx = width * (0.14 + i * 0.24) + Math.sin(time * 0.4 + i) * 36;
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + 65, height * 0.78);
      rayGrad.addColorStop(0, 'rgba(120, 232, 255, 0.085)');
      rayGrad.addColorStop(1, 'rgba(120, 232, 255, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx - 28, 0);
      ctx.lineTo(rx + 42, 0);
      ctx.lineTo(rx + 150, height * 0.8);
      ctx.lineTo(rx - 80, height * 0.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // الأعشاب البحرية
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(4, 5.5 * arenaScale);
    for (let i = 0; i < seaweeds.length; i++) {
      const sw = seaweeds[i];
      ctx.strokeStyle = sw.color;
      ctx.beginPath();
      ctx.moveTo(sw.x, height);
      const segH = sw.h / sw.segments;
      for (let s = 1; s <= sw.segments; s++) {
        const sway = Math.sin(time * 1.8 + sw.phase + s * 0.6) * (s * 3.5);
        ctx.lineTo(sw.x + sway, height - s * segH);
      }
      ctx.stroke();
    }

    // الفقاعات
    ctx.fillStyle = 'rgba(200, 245, 255, 0.22)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawFish(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    const facing = Math.atan2(f.vy, f.vx);
    if (f.vx < 0) {
      ctx.scale(-1, 1);
      ctx.rotate(-facing + Math.PI);
    } else {
      ctx.rotate(facing);
    }

    const s = f.size;
    const tailWag = Math.sin(time * 12 + f.phase) * (s * 0.28);

    // هالة السمكة الذهبية
    if (f.type === 'gold') {
      ctx.fillStyle = 'rgba(255, 215, 0, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, s * 1.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // الذيل
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(-s * 0.7, 0);
    ctx.lineTo(-s * 1.4, -s * 0.55 + tailWag);
    ctx.lineTo(-s * 1.4, s * 0.55 + tailWag);
    ctx.closePath();
    ctx.fill();

    // الجسم
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    if (f.type === 'gold') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // زعنفة علوية
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.5);
    ctx.lineTo(-s * 0.5, -s * 0.9);
    ctx.lineTo(s * 0.1, -s * 0.52);
    ctx.closePath();
    ctx.fill();

    // العين
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s * 0.45, -s * 0.15, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(s * 0.5, -s * 0.15, s * 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawHazard(h) {
    ctx.save();
    ctx.translate(h.x, h.y);

    if (h.type === 'mine') {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + time * 0.35;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * (h.size + 6), Math.sin(ang) * (h.size + 6));
        ctx.stroke();
      }
      const mGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, h.size);
      mGrad.addColorStop(0, '#64748b');
      mGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(0, 0, h.size, 0, Math.PI * 2);
      ctx.fill();

      const pulse = (Math.sin(time * 7 + h.phase) + 1) / 2;
      ctx.fillStyle = `rgba(255, 55, 75, ${0.42 + pulse * 0.58})`;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 + pulse * 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const pulse = Math.sin(time * 5 + h.phase);
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
      ctx.lineWidth = 2.2;
      for (let t = -2; t <= 2; t++) {
        ctx.beginPath();
        ctx.moveTo(t * 4.5, 4);
        ctx.quadraticCurveTo(
          t * 6.5 + Math.sin(time * 6 + t) * 5.5,
          17,
          t * 5.5 + Math.cos(time * 5 + t) * 4.5,
          30 * arenaScale
        );
        ctx.stroke();
      }

      const jGrad = ctx.createRadialGradient(0, -4, 2, 0, 0, h.size);
      jGrad.addColorStop(0, 'rgba(245, 208, 254, 0.95)');
      jGrad.addColorStop(1, 'rgba(147, 51, 234, 0.72)');
      ctx.fillStyle = jGrad;
      ctx.beginPath();
      ctx.arc(0, 0, h.size + pulse * 1.8, Math.PI, 0);
      ctx.quadraticCurveTo(0, 7, -(h.size + pulse * 1.8), 0);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawShark() {
    ctx.save();
    ctx.translate(shark.x, shark.y);

    if (shark.invuln > 0 && Math.floor(time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    ctx.rotate(shark.angle);
    if (Math.abs(shark.angle) > Math.PI / 2) {
      ctx.scale(1, -1);
    }

    SG.Sharks.drawModel(ctx, shark.sharkId, shark.size, shark.tailPhase, shark.mouthOpen, time);
    ctx.restore();
  }

  function drawTouchGuides() {
    if (gameState !== 'PLAYING') return;

    // رسم عصا التحكم العائمة
    if (input.joyActive) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(input.joyOriginX, input.joyOriginY, 54, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(77, 238, 234, 0.45)';
      ctx.stroke();

      const dx = input.joyCurrX - input.joyOriginX;
      const dy = input.joyCurrY - input.joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, 54);
      const ang = Math.atan2(dy, dx);
      const knobX = input.joyOriginX + Math.cos(ang) * clamped;
      const knobY = input.joyOriginY + Math.sin(ang) * clamped;

      ctx.beginPath();
      ctx.arc(knobX, knobY, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(77, 238, 234, 0.55)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else if (input.isTouchSteering) {
      // حلقة توجيه لطيفة عند إصبع اللاعب
      ctx.save();
      ctx.beginPath();
      ctx.arc(input.pointerX, input.pointerY, 18, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(77, 238, 234, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // تنبيه أحمر خفيف على الحواف عند انخفاض الصحة
    if (shark.hp < 28) {
      const warnAlpha = (1 - shark.hp / 28) * (0.22 + Math.sin(time * 9) * 0.1);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 59, 92, ${Math.max(0.05, warnAlpha)})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, width, height);
      ctx.restore();
    }
  }

  function draw() {
    ctx.save();

    if (shakeTime > 0 && gameState === 'PLAYING') {
      const mag = shakeIntensity * (shakeTime / 0.25);
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawBackground();

    for (let i = 0; i < fishes.length; i++) drawFish(fishes[i]);
    for (let i = 0; i < hazards.length; i++) drawHazard(hazards[i]);

    if (gameState === 'PLAYING' || gameState === 'PAUSED' || gameState === 'GAMEOVER') {
      drawShark();
    }

    // الجسيمات
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // النصوص الطافية
    ctx.textAlign = 'center';
    for (let i = 0; i < floatingTexts.length; i++) {
      const ft = floatingTexts[i];
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = `700 ${Math.round(17 * ft.scale * arenaScale)}px Cairo, Tahoma, sans-serif`;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    drawTouchGuides();

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    update(dt);
    draw();
    rafId = global.requestAnimationFrame(loop);
  }

  function isUiTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(target.closest('button, a, .overlay, .modal-card, #hud, #mobile-boost'));
  }

  function bindEvents() {
    global.addEventListener('resize', resizeCanvas);
    global.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 120);
    });

    // Pointer Events موحدة للماوس واللمس متعدد الأصابع
    canvas.addEventListener('pointerdown', function (e) {
      if (gameState !== 'PLAYING' || isUiTarget(e.target)) return;
      SG.Audio.init();

      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          input.boosting = true;
          input.pointerX = e.clientX;
          input.pointerY = e.clientY;
          input.useMouse = true;
        }
        return;
      }

      // اللمس على الموبايل
      if (input.activePointerId === null) {
        input.activePointerId = e.pointerId;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) {}

        if (input.mode === 'joystick') {
          input.joyActive = true;
          input.joyOriginX = e.clientX;
          input.joyOriginY = e.clientY;
          input.joyCurrX = e.clientX;
          input.joyCurrY = e.clientY;
        } else {
          input.isTouchSteering = true;
          input.pointerX = e.clientX;
          input.pointerY = e.clientY;
        }
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse') {
        input.pointerX = e.clientX;
        input.pointerY = e.clientY;
        input.useMouse = true;
        return;
      }

      if (e.pointerId !== input.activePointerId) return;
      if (input.mode === 'joystick' && input.joyActive) {
        input.joyCurrX = e.clientX;
        input.joyCurrY = e.clientY;
      } else if (input.isTouchSteering) {
        input.pointerX = e.clientX;
        input.pointerY = e.clientY;
      }
    });

    function releasePointer(e) {
      if (e.pointerType === 'mouse') {
        input.boosting = false;
        return;
      }
      if (e.pointerId === input.activePointerId) {
        input.activePointerId = null;
        input.isTouchSteering = false;
        input.joyActive = false;
      }
    }

    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);

    global.addEventListener('mouseup', function () {
      if (input.boostTouchIds.size === 0) {
        input.boosting = false;
      }
    });

    // لوحة المفاتيح مع منع السكرول
    global.addEventListener('keydown', function (e) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (gameState === 'PLAYING') e.preventDefault();
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (gameState === 'PLAYING') pause();
        else if (gameState === 'PAUSED') resume();
        return;
      }
      input.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        input.useMouse = false;
      }
      if (e.code === 'Space' && gameState === 'PLAYING') {
        input.boosting = true;
      }
    });

    global.addEventListener('keyup', function (e) {
      input.keys[e.code] = false;
      if (e.code === 'Space' && input.boostTouchIds.size === 0) {
        input.boosting = false;
      }
    });

    // إيقاف تلقائي آمن عند مغادرة التبويب أو وصول مكالمة
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && gameState === 'PLAYING') {
        pause();
      }
    });

    global.addEventListener('blur', function () {
      clearInputs();
    });
  }

  function bindBoostButton(btnEl) {
    if (!btnEl) return;

    btnEl.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (gameState !== 'PLAYING') return;
      input.boostTouchIds.add(e.pointerId);
      input.boosting = true;
      btnEl.classList.add('active');
      try {
        btnEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    function endBoost(e) {
      e.preventDefault();
      e.stopPropagation();
      input.boostTouchIds.delete(e.pointerId);
      if (input.boostTouchIds.size === 0) {
        input.boosting = false;
        btnEl.classList.remove('active');
      }
    }

    btnEl.addEventListener('pointerup', endBoost);
    btnEl.addEventListener('pointercancel', endBoost);
    btnEl.addEventListener('lostpointercapture', endBoost);
  }

  function init(canvasEl, boostBtnEl, cbs) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d', { alpha: false });
    callbacks = cbs || {};
    input.mode = SG.Storage.getState().controlMode || 'follow';

    resizeCanvas();
    bindEvents();
    bindBoostButton(boostBtnEl);

    // أسماك حية في خلفية شاشة البداية
    for (let i = 0; i < 8; i++) {
      spawnFish();
      fishes[i].x = Math.random() * width;
    }

    lastTime = performance.now();
    if (!rafId) {
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function start(sharkId) {
    SG.Audio.init();
    resetMatch(sharkId);
    gameState = 'PLAYING';
    if (callbacks.onStateChange) callbacks.onStateChange(gameState);
  }

  function pause() {
    if (gameState !== 'PLAYING') return;
    gameState = 'PAUSED';
    clearInputs();
    if (callbacks.onStateChange) callbacks.onStateChange(gameState);
  }

  function resume() {
    if (gameState !== 'PAUSED') return;
    lastTime = performance.now();
    gameState = 'PLAYING';
    if (callbacks.onStateChange) callbacks.onStateChange(gameState);
  }

  function goToMenu() {
    gameState = 'MENU';
    clearInputs();
    if (callbacks.onStateChange) callbacks.onStateChange(gameState);
  }

  function setControlMode(mode) {
    input.mode = mode === 'joystick' ? 'joystick' : 'follow';
    SG.Storage.setControlMode(input.mode);
  }

  SG.Engine = {
    init: init,
    start: start,
    pause: pause,
    resume: resume,
    goToMenu: goToMenu,
    setControlMode: setControlMode,
    getState: function () {
      return gameState;
    }
  };
})(window);
