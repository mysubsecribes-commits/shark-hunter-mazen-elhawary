/* =========================================================
   UI Controller, Live Shark Garage, Sponsor Modal
   & Verified WhatsApp Share-to-Unlock / Score Challenge
   ========================================================= */
(function (global) {
  'use strict';

  const SG = (global.SharkGame = global.SharkGame || {});
  const CFG = SG.CONFIG;

  const els = {};
  let previewRaf = null;
  let previewTime = 0;
  let toastTimer = null;
  let lastShareRewardAt = 0;

  // تتبع محاولة المشاركة على واتساب لمنع الغش السريع بدون مغادرة الصفحة
  let pendingShare = null;

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, variant, durationMs) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.className = 'show' + (variant ? ' ' + variant : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.className = '';
    }, durationMs || 3200);
  }

  function syncMuteIcon() {
    const muted = SG.Audio.getMuted();
    if (els.muteBtn) els.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  function syncControlToggle() {
    const mode = SG.Storage.getState().controlMode || 'follow';
    document.querySelectorAll('[data-control-mode]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-control-mode') === mode);
    });
  }

  function updateHeroSharkBox() {
    const state = SG.Storage.getState();
    const activeId = SG.Sharks.isUnlocked(state.selectedShark, state.sharesCount)
      ? state.selectedShark
      : 'classic';
    const def = SG.Sharks.getById(activeId);

    if (els.heroSharkName) els.heroSharkName.textContent = def.name;
    if (els.heroSharkPerk) els.heroSharkPerk.textContent = def.perkText;
    if (els.menuHighScore) els.menuHighScore.textContent = state.highScore;

    const unlockedCount = SG.Sharks.ROSTER.filter(function (s) {
      return SG.Sharks.isUnlocked(s.id, state.sharesCount);
    }).length;
    if (els.menuSharksCount) {
      els.menuSharksCount.textContent = unlockedCount + '/' + SG.Sharks.ROSTER.length;
    }
  }

  function buildUnlockShareMessage(sharkDef) {
    const url = CFG.getGameShareUrl();
    return (
      '🦈 جرب لعبة «' +
      CFG.GAME_TITLE +
      '» دلوقتي مباشرة من المتصفح وبدون تحميل (وكمان بتشتغل أوفلاين!) 🔥\n' +
      'بلعب عشان أفتح «' +
      sharkDef.name +
      '».. وريني هتجيب كام نقطة! 👇\n' +
      url
    );
  }

  function buildChallengeShareMessage(score) {
    const url = CFG.getGameShareUrl();
    return (
      '🦈 عملت ' +
      score +
      ' نقطة في لعبة «' +
      CFG.GAME_TITLE +
      '»! 🔥\n' +
      'أتحدّاك تكسر رقمي دلوقتي (بتشتغل على المتصفح فوراً وبدون تحميل) 👇\n' +
      url
    );
  }

  function openWhatsAppShare(messageText, intentType, targetSharkId) {
    if (global.navigator && global.navigator.onLine === false) {
      showToast('أنت أوفلاين حالياً — اتصل بالإنترنت لمشاركة الرابط على واتساب 📶', 'warn', 3600);
      return;
    }

    const now = Date.now();
    const waUrl = CFG.buildWhatsAppUrl(messageText);

    pendingShare = {
      type: intentType,
      targetSharkId: targetSharkId || null,
      startedAt: now,
      leftPage: false,
      leftAt: 0
    };

    // استخدام رابط <a> مباشر داخل تفاعل المستخدم لتفادي فتح واتساب مرتين أو حظر الـ Popup
    const a = document.createElement('a');
    a.href = waUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    showToast('أرسل اللعبة لصديقك على واتساب ثم ارجع هنا تلقائياً 📲', '', 3500);
  }

  function verifyPendingShareReturn() {
    if (!pendingShare) return;
    const now = Date.now();
    const awayFrom = pendingShare.leftAt || pendingShare.startedAt;
    const elapsed = now - awayFrom;

    if (!pendingShare.leftPage && now - pendingShare.startedAt < CFG.SHARE_VERIFY.MIN_AWAY_MS) {
      return;
    }

    const currentIntent = pendingShare;
    pendingShare = null;

    if (elapsed < CFG.SHARE_VERIFY.MIN_AWAY_MS) {
      showToast('أكمل إرسال الدعوة لصديقك على واتساب ثم ارجع لفتح القرش!', 'warn', 3800);
      return;
    }

    if (now - lastShareRewardAt < CFG.SHARE_VERIFY.COOLDOWN_MS) {
      return;
    }

    const state = SG.Storage.getState();
    const nextLockedBefore = SG.Sharks.getNextLocked(state.sharesCount);

    if (!nextLockedBefore) {
      showToast('تمت مشاركة التحدي بنجاح! كل القروش مفتوحة لديك بالفعل 🦈', 'success', 3200);
      return;
    }

    lastShareRewardAt = now;
    const newShares = SG.Storage.incrementShares();
    const unlockedNow = SG.Sharks.ROSTER.find(function (s) {
      return s.requiredShares === newShares;
    });

    if (unlockedNow) {
      SG.Storage.setSelectedShark(unlockedNow.id);
      SG.Audio.play('unlock');
      showToast('مبروك! تم فتح «' + unlockedNow.name + '» واختياره لك 🎉🦈', 'success', 4500);
    } else {
      SG.Audio.play('gold');
      showToast('تم احتساب مشاركتك! (' + newShares + '/' + CFG.SHARE_VERIFY.MAX_SHARES_NEEDED + ')', 'success', 3400);
    }

    updateHeroSharkBox();
    renderSharkGarage();
    updateGameOverChallengeHint();
  }

  function bindShareReturnListeners() {
    document.addEventListener('visibilitychange', function () {
      if (!pendingShare) return;
      if (document.hidden) {
        pendingShare.leftPage = true;
        pendingShare.leftAt = Date.now();
      } else if (pendingShare.leftPage) {
        verifyPendingShareReturn();
      }
    });

    global.addEventListener('blur', function () {
      if (pendingShare && !pendingShare.leftPage) {
        pendingShare.leftPage = true;
        pendingShare.leftAt = Date.now();
      }
    });

    global.addEventListener('focus', function () {
      if (pendingShare && pendingShare.leftPage) {
        setTimeout(verifyPendingShareReturn, 250);
      }
    });
  }

  function renderSharkGarage() {
    if (!els.sharkList) return;
    const state = SG.Storage.getState();
    const shares = state.sharesCount;
    const selectedId = SG.Sharks.isUnlocked(state.selectedShark, shares)
      ? state.selectedShark
      : 'classic';

    els.sharkList.innerHTML = '';

    SG.Sharks.ROSTER.forEach(function (sharkDef) {
      const unlocked = SG.Sharks.isUnlocked(sharkDef.id, shares);
      const isSelected = unlocked && selectedId === sharkDef.id;

      const card = document.createElement('div');
      card.className = 'shark-card' + (isSelected ? ' selected' : '') + (!unlocked ? ' locked' : '');

      const previewWrap = document.createElement('div');
      previewWrap.className = 'shark-preview-wrap';

      const prevCanvas = document.createElement('canvas');
      prevCanvas.width = 160;
      prevCanvas.height = 96;
      prevCanvas.style.width = '96px';
      prevCanvas.style.height = '58px';
      prevCanvas.setAttribute('data-preview-shark', sharkDef.id);
      previewWrap.appendChild(prevCanvas);

      if (!unlocked) {
        const lockIcon = document.createElement('span');
        lockIcon.className = 'lock-overlay-icon';
        lockIcon.textContent = '🔒';
        previewWrap.appendChild(lockIcon);
      }

      const body = document.createElement('div');
      body.className = 'shark-card-body';

      const nameEl = document.createElement('div');
      nameEl.className = 'shark-card-name';
      nameEl.textContent = sharkDef.name;

      const perkEl = document.createElement('div');
      perkEl.className = 'shark-card-perk';
      perkEl.textContent = sharkDef.perkText;

      const actions = document.createElement('div');
      actions.className = 'shark-card-action';

      if (unlocked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'shark-action-btn ' + (isSelected ? 'active' : 'select');
        btn.textContent = isSelected ? 'مُختار حالياً ✓' : 'اختيار القرش';
        btn.addEventListener('click', function () {
          SG.Audio.play('click');
          SG.Storage.setSelectedShark(sharkDef.id);
          updateHeroSharkBox();
          renderSharkGarage();
        });
        actions.appendChild(btn);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'shark-action-btn unlock-wa';
        btn.textContent = 'شارك على واتساب للفتح 📲';
        btn.addEventListener('click', function () {
          SG.Audio.play('click');
          openWhatsAppShare(buildUnlockShareMessage(sharkDef), 'unlock', sharkDef.id);
        });
        actions.appendChild(btn);

        const prog = document.createElement('span');
        prog.className = 'share-progress-tag';
        const remaining = Math.max(0, sharkDef.requiredShares - shares);
        prog.textContent =
          remaining === 1 ? 'باقي مشاركة واحدة' : 'باقي ' + remaining + ' مشاركات';
        actions.appendChild(prog);
      }

      body.appendChild(nameEl);
      body.appendChild(perkEl);
      body.appendChild(actions);

      card.appendChild(previewWrap);
      card.appendChild(body);
      els.sharkList.appendChild(card);
    });
  }

  function startPreviewAnimationLoop() {
    if (previewRaf) return;
    let last = performance.now();

    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      previewTime += dt;

      const state = SG.Storage.getState();
      const activeId = SG.Sharks.isUnlocked(state.selectedShark, state.sharesCount)
        ? state.selectedShark
        : 'classic';

      // معاينة القرش في شاشة البداية
      if (els.startScreen && !els.startScreen.classList.contains('hidden') && els.heroPreviewCanvas) {
        SG.Sharks.renderPreview(els.heroPreviewCanvas, activeId, previewTime);
      }

      // معاينة الـ 5 قروش في جراج القروش
      if (els.garageModal && !els.garageModal.classList.contains('hidden')) {
        const canvases = els.sharkList.querySelectorAll('canvas[data-preview-shark]');
        canvases.forEach(function (c) {
          SG.Sharks.renderPreview(c, c.getAttribute('data-preview-shark'), previewTime);
        });
      }

      previewRaf = global.requestAnimationFrame(tick);
    }

    previewRaf = global.requestAnimationFrame(tick);
  }

  function updateGameOverChallengeHint() {
    if (!els.challengeUnlockHint) return;
    const nextLocked = SG.Sharks.getNextLocked(SG.Storage.getState().sharesCount);
    if (nextLocked) {
      els.challengeUnlockHint.textContent =
        'ابعت التحدي لصاحبك على واتساب (+1 مشاركة نحو فتح «' + nextLocked.name + '» 🦈)';
    } else {
      els.challengeUnlockHint.textContent =
        'ابعت رابط اللعبة لصاحبك على واتساب وشوف هيقدر يكسر رقمك ولا لأ!';
    }
  }

  function handleHudUpdate(data) {
    if (els.hudScore) els.hudScore.textContent = data.score;
    if (els.hudHigh) els.hudHigh.textContent = data.highScore;
    if (els.hudLevel) els.hudLevel.textContent = data.level;
    if (els.hpFill) els.hpFill.style.width = data.hp + '%';
    if (els.boostFill) els.boostFill.style.width = data.boost + '%';

    if (els.comboPill) {
      if (data.combo >= 2) {
        els.comboPill.textContent = '🔥 سلسلة افتراس x' + data.combo;
        els.comboPill.classList.remove('hidden');
      } else {
        els.comboPill.classList.add('hidden');
      }
    }
  }

  function handleStateChange(newState) {
    const isPlaying = newState === 'PLAYING';
    const isPaused = newState === 'PAUSED';
    const isMenu = newState === 'MENU';
    const isGameOver = newState === 'GAMEOVER';

    els.hud.classList.toggle('hidden', !isPlaying && !isPaused);
    els.hudSponsorTag.classList.toggle('hidden', !isPlaying);
    els.mobileBoost.classList.toggle('hidden', !isPlaying);
    els.startScreen.classList.toggle('hidden', !isMenu);
    els.pauseScreen.classList.toggle('hidden', !isPaused);
    els.gameoverScreen.classList.toggle('hidden', !isGameOver);

    if (isMenu) {
      updateHeroSharkBox();
    }
  }

  function handleGameOver(summary) {
    if (els.finalScore) els.finalScore.textContent = summary.score;
    if (els.finalHigh) els.finalHigh.textContent = summary.highScore;
    if (els.finalFish) els.finalFish.textContent = summary.fishEaten;
    if (els.finalLevel) els.finalLevel.textContent = summary.level;
    if (els.deathReason) els.deathReason.textContent = summary.reason;
    if (els.newRecordBadge) {
      els.newRecordBadge.classList.toggle('hidden', !summary.isNewRecord);
    }

    if (els.challengeHeadline) {
      els.challengeHeadline.textContent =
        'عملت ' + summary.score + ' نقطة! تتحدّى أصحابك يكسروا رقمك؟';
    }
    updateGameOverChallengeHint();

    // ربط زر التحدي بالسكور الفعلي للجولة
    if (els.challengeWaBtn) {
      els.challengeWaBtn.onclick = function () {
        SG.Audio.play('click');
        openWhatsAppShare(buildChallengeShareMessage(summary.score), 'challenge', null);
      };
    }
  }

  function openModal(modalEl) {
    if (!modalEl) return;
    SG.Audio.play('click');
    modalEl.classList.remove('hidden');
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    SG.Audio.play('click');
    modalEl.classList.add('hidden');
  }

  function registerOfflineServiceWorker() {
    if (!('serviceWorker' in global.navigator)) return;
    if (global.location.protocol !== 'https:' && global.location.hostname !== 'localhost' && global.location.hostname !== '127.0.0.1') {
      return;
    }

    global.navigator.serviceWorker
      .register('./sw.js')
      .then(function () {
        if (els.offlineStatus) {
          els.offlineStatus.textContent = 'جاهزة للعب أوفلاين من المتصفح بدون تحميل ✓';
          els.offlineStatus.classList.remove('hidden');
        }
      })
      .catch(function () {
        // Silent fallback if blocked by browser policy
      });
  }

  function bindSponsorExternalLinks() {
    document.querySelectorAll('[data-sponsor-link]').forEach(function (link) {
      link.setAttribute('href', CFG.SPONSOR.URL);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.addEventListener('click', function (e) {
        if (global.navigator && global.navigator.onLine === false) {
          e.preventDefault();
          showToast('أنت أوفلاين حالياً — اتصل بالإنترنت لفتح صفحة منحة NEVORA 📶', 'warn', 3600);
        }
      });
    });
  }

  function init() {
    els.canvas = $('game');
    els.hud = $('hud');
    els.hudSponsorTag = $('hud-sponsor-tag');
    els.hudScore = $('score');
    els.hudHigh = $('highscore');
    els.hudLevel = $('size-lvl');
    els.hpFill = $('hp-fill');
    els.boostFill = $('boost-fill');
    els.comboPill = $('combo-pill');
    els.muteBtn = $('mute-btn');
    els.pauseBtn = $('pause-btn');
    els.mobileBoost = $('mobile-boost');

    els.startScreen = $('start-screen');
    els.pauseScreen = $('pause-screen');
    els.gameoverScreen = $('gameover-screen');
    els.garageModal = $('garage-modal');
    els.sponsorModal = $('sponsor-modal');
    els.toast = $('toast');

    els.heroPreviewCanvas = $('hero-preview-canvas');
    els.heroSharkName = $('hero-shark-name');
    els.heroSharkPerk = $('hero-shark-perk');
    els.menuHighScore = $('menu-highscore');
    els.menuSharksCount = $('menu-sharks-count');
    els.offlineStatus = $('offline-status');
    els.sharkList = $('shark-list');

    els.finalScore = $('final-score');
    els.finalHigh = $('final-high');
    els.finalFish = $('final-fish');
    els.finalLevel = $('final-level');
    els.deathReason = $('death-reason');
    els.newRecordBadge = $('new-record-badge');
    els.challengeHeadline = $('challenge-headline');
    els.challengeUnlockHint = $('challenge-unlock-hint');
    els.challengeWaBtn = $('challenge-wa-btn');

    // تحديث اسم المطور في جميع الأماكن
    document.querySelectorAll('[data-dev-name]').forEach(function (el) {
      el.textContent = CFG.DEVELOPER_NAME;
    });

    bindSponsorExternalLinks();
    bindShareReturnListeners();
    syncMuteIcon();
    syncControlToggle();
    updateHeroSharkBox();
    renderSharkGarage();

    // أزرار الشاشة الرئيسية
    $('start-btn').addEventListener('click', function () {
      SG.Audio.play('click');
      SG.Engine.start(SG.Storage.getState().selectedShark);
    });

    $('open-garage-btn').addEventListener('click', function () {
      renderSharkGarage();
      openModal(els.garageModal);
    });

    $('open-garage-gameover-btn').addEventListener('click', function () {
      renderSharkGarage();
      openModal(els.garageModal);
    });

    $('close-garage-btn').addEventListener('click', function () {
      closeModal(els.garageModal);
    });

    $('open-sponsor-btn').addEventListener('click', function () {
      openModal(els.sponsorModal);
    });

    $('close-sponsor-btn').addEventListener('click', function () {
      closeModal(els.sponsorModal);
    });

    $('sponsor-back-btn').addEventListener('click', function () {
      closeModal(els.sponsorModal);
    });

    // إغلاق النوافذ بالضغط على الخلفية
    [els.garageModal, els.sponsorModal].forEach(function (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal(modal);
      });
    });

    // أزرار التحكم أثناء اللعب والإيقاف المؤقت
    els.muteBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      SG.Audio.toggleMute();
      syncMuteIcon();
    });

    els.pauseBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      SG.Audio.play('click');
      SG.Engine.pause();
    });

    $('resume-btn').addEventListener('click', function () {
      SG.Audio.play('click');
      SG.Engine.resume();
    });

    $('pause-restart-btn').addEventListener('click', function () {
      SG.Audio.play('click');
      SG.Engine.start(SG.Storage.getState().selectedShark);
    });

    $('pause-menu-btn').addEventListener('click', function () {
      SG.Audio.play('click');
      SG.Engine.goToMenu();
    });

    $('restart-btn').addEventListener('click', function () {
      SG.Audio.play('click');
      SG.Engine.start(SG.Storage.getState().selectedShark);
    });

    $('gameover-menu-btn').addEventListener('click', function () {
      SG.Audio.play('click');
      SG.Engine.goToMenu();
    });

    // تبديل وضع التحكم للموبايل (لمس مباشر / عصا تحكم)
    document.querySelectorAll('[data-control-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mode = btn.getAttribute('data-control-mode');
        SG.Audio.play('click');
        SG.Engine.setControlMode(mode);
        syncControlToggle();
      });
    });

    // تشغيل محرك اللعبة ومعاينات القروش
    SG.Engine.init(els.canvas, els.mobileBoost, {
      onHudUpdate: handleHudUpdate,
      onStateChange: handleStateChange,
      onGameOver: handleGameOver
    });

    startPreviewAnimationLoop();
    registerOfflineServiceWorker();
  }

  document.addEventListener('DOMContentLoaded', init);

  SG.UI = {
    showToast: showToast
  };
})(window);
