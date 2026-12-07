/* =========================================================
   5 Distinct Playable Sharks (1 Free + 4 WhatsApp-Unlockable)
   Each shark has bespoke Canvas 2D geometry, trail VFX & perk
   ========================================================= */
(function (global) {
  'use strict';

  const SG = (global.SharkGame = global.SharkGame || {});

  const SHARK_ROSTER = [
    {
      id: 'classic',
      name: 'القرش الأزرق',
      subtitle: 'متوازن وكلاسيكي',
      perkText: 'أداء متوازن للصيادين',
      requiredShares: 0,
      badgeColor: '#38bdf8',
      trailColor: 'rgba(180, 245, 255, 0.72)',
      stats: {
        speedMult: 1.0,
        biteReachMult: 1.0,
        boostRegenMult: 1.0,
        hungerMult: 1.0
      }
    },
    {
      id: 'tiger',
      name: 'القرش النمر',
      subtitle: 'مفترس مخطط وسريع',
      perkText: '+10% سرعة سباحة ومناورة',
      requiredShares: 1,
      badgeColor: '#f59e0b',
      trailColor: 'rgba(253, 211, 77, 0.75)',
      stats: {
        speedMult: 1.1,
        biteReachMult: 1.03,
        boostRegenMult: 1.05,
        hungerMult: 1.0
      }
    },
    {
      id: 'hammerhead',
      name: 'قرش المطرقة',
      subtitle: 'رأس عريض ومدى صيد أكبر',
      perkText: '+16% مدى التهام الأسماك',
      requiredShares: 2,
      badgeColor: '#22d3ee',
      trailColor: 'rgba(103, 232, 249, 0.78)',
      stats: {
        speedMult: 1.04,
        biteReachMult: 1.16,
        boostRegenMult: 1.06,
        hungerMult: 0.96
      }
    },
    {
      id: 'inferno',
      name: 'القرش البركاني',
      subtitle: 'وحش الحمم المشتعلة',
      perkText: '+22% سرعة شحن الاندفاع',
      requiredShares: 3,
      badgeColor: '#fb7185',
      trailColor: 'rgba(255, 115, 65, 0.85)',
      stats: {
        speedMult: 1.08,
        biteReachMult: 1.08,
        boostRegenMult: 1.22,
        hungerMult: 0.94
      }
    },
    {
      id: 'abyssal',
      name: 'ميجالودون الأعماق',
      subtitle: 'القرش النيون الأسطوري',
      perkText: 'مقاومة جوع + سرعة + مدى أعلى',
      requiredShares: 4,
      badgeColor: '#a855f7',
      trailColor: 'rgba(168, 85, 247, 0.85)',
      stats: {
        speedMult: 1.12,
        biteReachMult: 1.14,
        boostRegenMult: 1.18,
        hungerMult: 0.86
      }
    }
  ];

  function getSharkById(id) {
    for (let i = 0; i < SHARK_ROSTER.length; i++) {
      if (SHARK_ROSTER[i].id === id) return SHARK_ROSTER[i];
    }
    return SHARK_ROSTER[0];
  }

  function isSharkUnlocked(sharkId, sharesCount) {
    const def = getSharkById(sharkId);
    return sharesCount >= def.requiredShares;
  }

  function getNextLockedShark(sharesCount) {
    for (let i = 0; i < SHARK_ROSTER.length; i++) {
      if (sharesCount < SHARK_ROSTER[i].requiredShares) {
        return SHARK_ROSTER[i];
      }
    }
    return null;
  }

  function drawTeethAndMouth(ctx, s, jawOpen, jawColor, toothColor) {
    if (jawOpen <= 1.2) return;
    ctx.fillStyle = jawColor || '#9e2a2b';
    ctx.beginPath();
    ctx.moveTo(s * 0.42, s * 0.08);
    ctx.lineTo(s * 1.04, -jawOpen * 0.28);
    ctx.lineTo(s * 0.92, jawOpen + s * 0.16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = toothColor || '#ffffff';
    for (let t = 0; t < 4; t++) {
      const tx = s * 0.56 + t * (s * 0.11);
      ctx.beginPath();
      ctx.moveTo(tx, s * 0.03);
      ctx.lineTo(tx + s * 0.055, s * 0.16);
      ctx.lineTo(tx + s * 0.11, s * 0.03);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawClassicShark(ctx, s, tailSwing, jawOpen) {
    // الزعنفة الظهرية
    ctx.fillStyle = '#2d5a73';
    ctx.beginPath();
    ctx.moveTo(-s * 0.05, -s * 0.4);
    ctx.quadraticCurveTo(-s * 0.32, -s * 1.18, -s * 0.62, -s * 0.35);
    ctx.closePath();
    ctx.fill();

    // الذيل
    ctx.fillStyle = '#38708e';
    ctx.beginPath();
    ctx.moveTo(-s * 0.92, 0);
    ctx.lineTo(-s * 1.78, -s * 0.68 + tailSwing);
    ctx.lineTo(-s * 1.38, tailSwing * 0.38);
    ctx.lineTo(-s * 1.7, s * 0.56 + tailSwing);
    ctx.closePath();
    ctx.fill();

    // الجسم
    const grad = ctx.createLinearGradient(0, -s * 0.62, 0, s * 0.62);
    grad.addColorStop(0, '#2a6f97');
    grad.addColorStop(0.54, '#61a5c2');
    grad.addColorStop(0.65, '#f1faee');
    grad.addColorStop(1, '#cde4ee');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s * 1.18, 0);
    ctx.quadraticCurveTo(s * 0.38, -s * 0.72, -s * 1.05, 0);
    ctx.quadraticCurveTo(s * 0.28, s * 0.68, s * 1.18, 0);
    ctx.fill();

    drawTeethAndMouth(ctx, s, jawOpen, '#9e2a2b', '#ffffff');

    // الزعنفة الجانبية
    ctx.fillStyle = '#2d5a73';
    ctx.beginPath();
    ctx.moveTo(s * 0.12, s * 0.24);
    ctx.quadraticCurveTo(-s * 0.25, s * 0.88, -s * 0.46, s * 0.3);
    ctx.closePath();
    ctx.fill();

    // الخياشيم
    ctx.strokeStyle = 'rgba(15, 35, 50, 0.55)';
    ctx.lineWidth = Math.max(1.5, s * 0.065);
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      ctx.arc(s * 0.16 - g * (s * 0.1), 0, s * 0.17, -0.5, 0.5);
      ctx.stroke();
    }

    // العين
    ctx.fillStyle = '#091521';
    ctx.beginPath();
    ctx.arc(s * 0.65, -s * 0.16, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s * 0.68, -s * 0.19, s * 0.04, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTigerShark(ctx, s, tailSwing, jawOpen) {
    // الزعنفة الظهرية الحادة
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.42);
    ctx.quadraticCurveTo(-s * 0.36, -s * 1.24, -s * 0.66, -s * 0.34);
    ctx.closePath();
    ctx.fill();

    // الذيل الطويل
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, 0);
    ctx.lineTo(-s * 1.88, -s * 0.74 + tailSwing);
    ctx.lineTo(-s * 1.38, tailSwing * 0.35);
    ctx.lineTo(-s * 1.68, s * 0.52 + tailSwing);
    ctx.closePath();
    ctx.fill();

    // الجسم البرونزي الذهبي
    const grad = ctx.createLinearGradient(0, -s * 0.65, 0, s * 0.65);
    grad.addColorStop(0, '#b45309');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(0.66, '#fef3c7');
    grad.addColorStop(1, '#fde68a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s * 1.2, -s * 0.02);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.72, -s * 1.06, 0);
    ctx.quadraticCurveTo(s * 0.28, s * 0.66, s * 1.2, -s * 0.02);
    ctx.fill();

    // خطوط النمر الداكنة على الظهر
    ctx.fillStyle = 'rgba(69, 26, 3, 0.72)';
    const stripes = [0.22, -0.05, -0.32, -0.58];
    for (let i = 0; i < stripes.length; i++) {
      const sx = s * stripes[i];
      ctx.beginPath();
      ctx.moveTo(sx, -s * 0.42 + i * s * 0.04);
      ctx.lineTo(sx - s * 0.14, -s * 0.34 + i * s * 0.04);
      ctx.lineTo(sx - s * 0.07, s * 0.05);
      ctx.closePath();
      ctx.fill();
    }

    drawTeethAndMouth(ctx, s, jawOpen, '#991b1b', '#fffbeb');

    // زعنفة جانبية
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.moveTo(s * 0.14, s * 0.22);
    ctx.quadraticCurveTo(-s * 0.26, s * 0.9, -s * 0.48, s * 0.28);
    ctx.closePath();
    ctx.fill();

    // عين نمرية صفراء متوهجة
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(s * 0.67, -s * 0.16, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(s * 0.68, -s * 0.16, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(s * 0.69, -s * 0.16, s * 0.025, s * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHammerheadShark(ctx, s, tailSwing, jawOpen) {
    // الزعنفة الظهرية الشاهقة
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.moveTo(s * 0.05, -s * 0.4);
    ctx.quadraticCurveTo(-s * 0.22, -s * 1.34, -s * 0.56, -s * 0.36);
    ctx.closePath();
    ctx.fill();

    // الذيل الممشوق
    ctx.fillStyle = '#155e75';
    ctx.beginPath();
    ctx.moveTo(-s * 0.94, 0);
    ctx.lineTo(-s * 1.85, -s * 0.72 + tailSwing);
    ctx.lineTo(-s * 1.4, tailSwing * 0.36);
    ctx.lineTo(-s * 1.66, s * 0.52 + tailSwing);
    ctx.closePath();
    ctx.fill();

    // الجسم الفضي السماوي
    const grad = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.6);
    grad.addColorStop(0, '#0891b2');
    grad.addColorStop(0.5, '#67e8f9');
    grad.addColorStop(0.64, '#ecfeff');
    grad.addColorStop(1, '#cffafe');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s * 1.05, 0);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.68, -s * 1.08, 0);
    ctx.quadraticCurveTo(s * 0.24, s * 0.62, s * 1.05, 0);
    ctx.fill();

    drawTeethAndMouth(ctx, s, jawOpen, '#7f1d1d', '#ffffff');

    // رأس المطرقة المميز
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(s * 0.72, -s * 0.62, s * 0.36, s * 1.24, s * 0.14)
      : ctx.rect(s * 0.72, -s * 0.62, s * 0.36, s * 1.24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(207, 250, 254, 0.75)';
    ctx.lineWidth = Math.max(1.2, s * 0.05);
    ctx.stroke();

    // عينان على طرفي المطرقة
    const eyeYPositions = [-s * 0.54, s * 0.54];
    for (let i = 0; i < eyeYPositions.length; i++) {
      ctx.fillStyle = '#082f49';
      ctx.beginPath();
      ctx.arc(s * 0.94, eyeYPositions[i], s * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a5f3fc';
      ctx.beginPath();
      ctx.arc(s * 0.96, eyeYPositions[i] - s * 0.02, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // الزعنفة الجانبية
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.moveTo(s * 0.1, s * 0.22);
    ctx.quadraticCurveTo(-s * 0.28, s * 0.92, -s * 0.46, s * 0.28);
    ctx.closePath();
    ctx.fill();
  }

  function drawInfernoShark(ctx, s, tailSwing, jawOpen, time) {
    const pulse = 0.75 + Math.sin((time || 0) * 8) * 0.25;

    // الزعنفة الظهرية الشوكية
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.moveTo(s * 0.04, -s * 0.42);
    ctx.lineTo(-s * 0.34, -s * 1.26);
    ctx.lineTo(-s * 0.44, -s * 0.72);
    ctx.lineTo(-s * 0.68, -s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 90, 31, ${pulse})`;
    ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.stroke();

    // الذيل الناري
    const tailGrad = ctx.createLinearGradient(-s * 0.9, 0, -s * 1.85, 0);
    tailGrad.addColorStop(0, '#27272a');
    tailGrad.addColorStop(0.65, '#ea580c');
    tailGrad.addColorStop(1, '#fde047');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, 0);
    ctx.lineTo(-s * 1.84, -s * 0.72 + tailSwing);
    ctx.lineTo(-s * 1.36, tailSwing * 0.38);
    ctx.lineTo(-s * 1.72, s * 0.58 + tailSwing);
    ctx.closePath();
    ctx.fill();

    // الجسم البركاني الداكن مع بطن متوهج
    const grad = ctx.createLinearGradient(0, -s * 0.65, 0, s * 0.65);
    grad.addColorStop(0, '#18181b');
    grad.addColorStop(0.54, '#3f3f46');
    grad.addColorStop(0.7, '#ea580c');
    grad.addColorStop(1, '#fb923c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s * 1.24, 0);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.74, -s * 1.06, 0);
    ctx.quadraticCurveTo(s * 0.28, s * 0.7, s * 1.24, 0);
    ctx.fill();

    // تشققات الحمم المتوهجة
    ctx.strokeStyle = `rgba(253, 186, 116, ${pulse})`;
    ctx.lineWidth = Math.max(1.4, s * 0.055);
    ctx.beginPath();
    ctx.moveTo(s * 0.45, -s * 0.14);
    ctx.lineTo(s * 0.1, -s * 0.28);
    ctx.lineTo(-s * 0.22, -s * 0.06);
    ctx.lineTo(-s * 0.58, -s * 0.2);
    ctx.stroke();

    drawTeethAndMouth(ctx, s, jawOpen, '#7f1d1d', '#fef08a');

    // الزعنفة الجانبية
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.moveTo(s * 0.12, s * 0.25);
    ctx.quadraticCurveTo(-s * 0.28, s * 0.92, -s * 0.48, s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = Math.max(1.2, s * 0.045);
    ctx.stroke();

    // عين جمرية مشتعلة
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(s * 0.68, -s * 0.16, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(s * 0.7, -s * 0.16, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAbyssalMegalodon(ctx, s, tailSwing, jawOpen, time) {
    const pulse = 0.65 + Math.sin((time || 0) * 6) * 0.35;

    // هالة نيون خفيفة
    ctx.strokeStyle = `rgba(168, 85, 247, ${0.32 * pulse})`;
    ctx.lineWidth = Math.max(3, s * 0.14);
    ctx.beginPath();
    ctx.moveTo(s * 1.24, 0);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.78, -s * 1.08, 0);
    ctx.quadraticCurveTo(s * 0.28, s * 0.74, s * 1.24, 0);
    ctx.stroke();

    // الزعنفة الظهرية الميتاليك بحافة نيون
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.moveTo(s * 0.04, -s * 0.44);
    ctx.quadraticCurveTo(-s * 0.32, -s * 1.32, -s * 0.68, -s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = Math.max(1.4, s * 0.055);
    ctx.stroke();

    // الذيل
    const tailGrad = ctx.createLinearGradient(-s * 0.9, 0, -s * 1.9, 0);
    tailGrad.addColorStop(0, '#312e81');
    tailGrad.addColorStop(0.6, '#7c3aed');
    tailGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.92, 0);
    ctx.lineTo(-s * 1.88, -s * 0.76 + tailSwing);
    ctx.lineTo(-s * 1.38, tailSwing * 0.35);
    ctx.lineTo(-s * 1.76, s * 0.62 + tailSwing);
    ctx.closePath();
    ctx.fill();

    // جسم أوبسيديان ميتاليك سيلفر مع إضاءة بنفسجي وسيان
    const grad = ctx.createLinearGradient(0, -s * 0.68, 0, s * 0.68);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.45, '#5b21b6');
    grad.addColorStop(0.62, '#e2e8f0');
    grad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s * 1.24, 0);
    ctx.quadraticCurveTo(s * 0.38, -s * 0.76, -s * 1.08, 0);
    ctx.quadraticCurveTo(s * 0.3, s * 0.72, s * 1.24, 0);
    ctx.fill();

    // خطوط طاقة سيان على الجانب
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.85 * pulse})`;
    ctx.lineWidth = Math.max(1.4, s * 0.055);
    ctx.beginPath();
    ctx.moveTo(s * 0.52, -s * 0.05);
    ctx.quadraticCurveTo(0, -s * 0.24, -s * 0.72, -s * 0.03);
    ctx.stroke();

    drawTeethAndMouth(ctx, s, jawOpen, '#581c87', '#e0f2fe');

    // الزعنفة الجانبية
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.moveTo(s * 0.14, s * 0.25);
    ctx.quadraticCurveTo(-s * 0.28, s * 0.96, -s * 0.5, s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(1.3, s * 0.05);
    ctx.stroke();

    // عين سيان متوهجة
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(s * 0.7, -s * 0.17, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s * 0.73, -s * 0.19, s * 0.048, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSharkModel(ctx, sharkId, s, tailPhase, mouthOpen, time) {
    const tailSwing = Math.sin(tailPhase) * (s * 0.34);
    const jawOpen = mouthOpen * (s * 0.28);

    switch (sharkId) {
      case 'tiger':
        drawTigerShark(ctx, s, tailSwing, jawOpen);
        break;
      case 'hammerhead':
        drawHammerheadShark(ctx, s, tailSwing, jawOpen);
        break;
      case 'inferno':
        drawInfernoShark(ctx, s, tailSwing, jawOpen, time);
        break;
      case 'abyssal':
        drawAbyssalMegalodon(ctx, s, tailSwing, jawOpen, time);
        break;
      case 'classic':
      default:
        drawClassicShark(ctx, s, tailSwing, jawOpen);
        break;
    }
  }

  function renderPreviewCanvas(canvas, sharkId, time) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.56, h * 0.54);
    const s = Math.min(w * 0.2, h * 0.34);
    const t = time || 0;
    const mouth = (Math.sin(t * 2.5) + 1) * 0.22;
    drawSharkModel(ctx, sharkId, s, t * 6.5, mouth, t);
    ctx.restore();
  }

  SG.Sharks = {
    ROSTER: SHARK_ROSTER,
    getById: getSharkById,
    isUnlocked: isSharkUnlocked,
    getNextLocked: getNextLockedShark,
    drawModel: drawSharkModel,
    renderPreview: renderPreviewCanvas
  };
})(window);
