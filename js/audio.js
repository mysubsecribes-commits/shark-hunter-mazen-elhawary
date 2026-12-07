/* =========================================================
   Zero-Dependency Offline Web Audio Engine + Mobile Haptics
   ========================================================= */
(function (global) {
  'use strict';

  const SG = (global.SharkGame = global.SharkGame || {});

  let audioCtx = null;
  let isMuted = SG.Storage ? SG.Storage.getState().isMuted : false;

  function init() {
    try {
      if (!audioCtx) {
        const AudioCtor = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtor) return;
        audioCtx = new AudioCtor();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
    } catch (_) {
      // Ignore restricted audio context errors
    }
  }

  function vibrate(pattern) {
    if (isMuted) return;
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(pattern);
      }
    } catch (_) {
      // Not supported on iOS Safari or desktop
    }
  }

  function playTone(type, freqStart, freqEnd, duration, volume, delay) {
    if (isMuted || !audioCtx) return;
    try {
      const now = audioCtx.currentTime + (delay || 0);
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch (_) {
      // Safe guard
    }
  }

  function play(name) {
    if (isMuted) return;
    init();
    if (!audioCtx) return;

    switch (name) {
      case 'eat':
        playTone('triangle', 230, 540, 0.085, 0.16, 0);
        vibrate(14);
        break;
      case 'combo':
        playTone('triangle', 360, 740, 0.1, 0.17, 0);
        playTone('sine', 620, 880, 0.09, 0.1, 0.05);
        vibrate(20);
        break;
      case 'gold':
        playTone('sine', 523, 523, 0.09, 0.18, 0);
        playTone('sine', 659, 659, 0.09, 0.18, 0.06);
        playTone('sine', 784, 1046, 0.18, 0.2, 0.12);
        vibrate([20, 30, 35]);
        break;
      case 'hurt':
        playTone('sawtooth', 165, 42, 0.26, 0.24, 0);
        playTone('square', 95, 36, 0.18, 0.12, 0.02);
        vibrate([60, 40, 80]);
        break;
      case 'unlock':
        playTone('triangle', 440, 440, 0.12, 0.18, 0);
        playTone('triangle', 554, 554, 0.12, 0.18, 0.09);
        playTone('triangle', 659, 659, 0.12, 0.18, 0.18);
        playTone('sine', 880, 1175, 0.28, 0.22, 0.27);
        vibrate([30, 40, 30, 40, 70]);
        break;
      case 'gameover':
        playTone('sawtooth', 260, 180, 0.18, 0.15, 0);
        playTone('sawtooth', 180, 95, 0.34, 0.16, 0.16);
        vibrate([90, 50, 120]);
        break;
      case 'click':
        playTone('sine', 520, 680, 0.045, 0.09, 0);
        break;
      default:
        break;
    }
  }

  function setMuted(muted) {
    isMuted = Boolean(muted);
    if (SG.Storage) {
      SG.Storage.setMuted(isMuted);
    }
    return isMuted;
  }

  function toggleMute() {
    return setMuted(!isMuted);
  }

  function getMuted() {
    return isMuted;
  }

  SG.Audio = {
    init: init,
    play: play,
    vibrate: vibrate,
    setMuted: setMuted,
    toggleMute: toggleMute,
    getMuted: getMuted
  };
})(window);
