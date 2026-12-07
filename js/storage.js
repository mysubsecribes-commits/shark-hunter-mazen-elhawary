/* =========================================================
   Safe Persistent Storage + Tamper Guard
   Prevents crashes in iOS/WebView/Incognito & basic tampering
   ========================================================= */
(function (global) {
  'use strict';

  const SG = (global.SharkGame = global.SharkGame || {});
  const STORAGE_KEY = 'nv_shark_state_v2';
  const LEGACY_HIGHSCORE_KEY = 'shark_highscore';
  const INTEGRITY_SALT = 'NVR_SHK_ME_2026_#91A';

  const memoryFallback = Object.create(null);

  function computeChecksum(payload) {
    const raw =
      INTEGRITY_SALT +
      '|' +
      payload.highScore +
      '|' +
      payload.sharesCount +
      '|' +
      payload.selectedShark +
      '|' +
      payload.totalFishEaten +
      '|' +
      payload.gamesPlayed;
    let hash = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      hash ^= raw.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function safeGetItem(key) {
    try {
      if (global.localStorage) {
        return global.localStorage.getItem(key);
      }
    } catch (_) {
      // Blocked in strict WebView / Safari iframe / Private mode
    }
    return Object.prototype.hasOwnProperty.call(memoryFallback, key)
      ? memoryFallback[key]
      : null;
  }

  function safeSetItem(key, value) {
    memoryFallback[key] = String(value);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, String(value));
        return true;
      }
    } catch (_) {
      // QuotaExceeded or SecurityError — fallback stays alive in memory
    }
    return false;
  }

  function sanitizeInt(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(num)));
  }

  function createDefaultState() {
    let legacyHigh = 0;
    const rawLegacy = safeGetItem(LEGACY_HIGHSCORE_KEY);
    if (rawLegacy) {
      legacyHigh = sanitizeInt(parseInt(rawLegacy, 10), 0, 999999, 0);
    }
    return {
      highScore: legacyHigh,
      sharesCount: 0,
      selectedShark: 'classic',
      isMuted: false,
      controlMode: 'follow', // 'follow' (Smart Touch) or 'joystick'
      totalFishEaten: 0,
      gamesPlayed: 0
    };
  }

  function loadState() {
    const defaults = createDefaultState();
    const raw = safeGetItem(STORAGE_KEY);
    if (!raw) return defaults;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;

      const candidate = {
        highScore: sanitizeInt(parsed.highScore, 0, 999999, 0),
        sharesCount: sanitizeInt(parsed.sharesCount, 0, 20, 0),
        selectedShark: typeof parsed.selectedShark === 'string' ? parsed.selectedShark : 'classic',
        isMuted: Boolean(parsed.isMuted),
        controlMode: parsed.controlMode === 'joystick' ? 'joystick' : 'follow',
        totalFishEaten: sanitizeInt(parsed.totalFishEaten, 0, 9999999, 0),
        gamesPlayed: sanitizeInt(parsed.gamesPlayed, 0, 999999, 0)
      };

      // تحقق من سلامة البيانات ضد التلاعب المباشر العشوائي بـ localStorage
      if (parsed._sig && parsed._sig === computeChecksum(candidate)) {
        return candidate;
      }

      // لو تم التلاعب بالقيم الحساسة يدوياً نرجع للقيم الآمنة مع حفظ التفضيلات فقط
      return {
        highScore: defaults.highScore,
        sharesCount: 0,
        selectedShark: 'classic',
        isMuted: candidate.isMuted,
        controlMode: candidate.controlMode,
        totalFishEaten: 0,
        gamesPlayed: 0
      };
    } catch (_) {
      return defaults;
    }
  }

  let state = loadState();

  function saveState() {
    const toSave = {
      highScore: state.highScore,
      sharesCount: state.sharesCount,
      selectedShark: state.selectedShark,
      isMuted: state.isMuted,
      controlMode: state.controlMode,
      totalFishEaten: state.totalFishEaten,
      gamesPlayed: state.gamesPlayed
    };
    toSave._sig = computeChecksum(toSave);
    safeSetItem(STORAGE_KEY, JSON.stringify(toSave));
  }

  SG.Storage = {
    getState: function () {
      return state;
    },
    updateHighScore: function (newScore) {
      const clean = sanitizeInt(newScore, 0, 999999, 0);
      if (clean > state.highScore) {
        state.highScore = clean;
        saveState();
        return true;
      }
      return false;
    },
    recordGameEnd: function (finalScore, fishEaten) {
      const cleanScore = sanitizeInt(finalScore, 0, 999999, 0);
      const cleanFish = sanitizeInt(fishEaten, 0, 99999, 0);
      const isNewRecord = cleanScore > state.highScore;
      if (isNewRecord) {
        state.highScore = cleanScore;
      }
      state.totalFishEaten = sanitizeInt(state.totalFishEaten + cleanFish, 0, 9999999, state.totalFishEaten);
      state.gamesPlayed = sanitizeInt(state.gamesPlayed + 1, 0, 999999, state.gamesPlayed);
      saveState();
      return isNewRecord;
    },
    incrementShares: function () {
      state.sharesCount = sanitizeInt(state.sharesCount + 1, 0, 20, state.sharesCount);
      saveState();
      return state.sharesCount;
    },
    setSelectedShark: function (sharkId) {
      if (typeof sharkId === 'string') {
        state.selectedShark = sharkId;
        saveState();
      }
    },
    setMuted: function (muted) {
      state.isMuted = Boolean(muted);
      saveState();
    },
    setControlMode: function (mode) {
      state.controlMode = mode === 'joystick' ? 'joystick' : 'follow';
      saveState();
    }
  };
})(window);
