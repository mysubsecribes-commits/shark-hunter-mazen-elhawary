/* =========================================================
   NEVORA Shark Hunter — Global Configuration
   Developed by: MAZEN ELHAWARY
   Official Sponsor: NEVORA (Business Management 360)
   ========================================================= */
(function (global) {
  'use strict';

  const SG = (global.SharkGame = global.SharkGame || {});

  const CONFIG = {
    GAME_TITLE: 'القرش المفترس',
    GAME_VERSION: '2.0.0',
    DEVELOPER_NAME: 'MAZEN ELHAWARY',

    SPONSOR: {
      NAME: 'NEVORA',
      PROGRAM_NAME: 'منحة إدارة الأعمال 360',
      TAGLINE: 'العملي هو اللي بيفرق',
      URL: 'https://sites.google.com/view/nevora-business-management-360/full-page-embed',
      PHONE: '01228828261',
      LOGO_PATH: './assets/nevora-logo.png'
    },

    // لو هترفع اللعبة على دومين ثابت، اللعبة بتقرأ الرابط الحالي تلقائياً.
    // لو حابب تثبت رابط معين للمشاركة على واتساب اكتبه هنا بدل السلسلة الفاضية:
    CUSTOM_GAME_URL: '',

    // قواعد التحقق من مشاركة واتساب لمنع الغش السريع بالضغط المتكرر
    SHARE_VERIFY: {
      MIN_AWAY_MS: 3000,       // أقل مدة يروح فيها لواتساب ويرجع (3 ثواني)
      COOLDOWN_MS: 2000,       // مهلة بين محاولات الفتح
      MAX_SHARES_NEEDED: 4     // 4 قروش مقفولة، كل قرش بمشاركة
    },

    // ثوابت اللعب المعايرة على الثانية (dt) لتكون متساوية على 60Hz و 120Hz و 144Hz
    GAMEPLAY: {
      BASE_HUNGER_PER_SEC: 1.75,
      MAX_EXTRA_HUNGER_PER_SEC: 2.1,
      BOOST_DRAIN_PER_SEC: 34,
      BOOST_REGEN_PER_SEC: 15,
      BASE_SPEED: 295,          // px/sec
      BOOST_SPEED: 520,         // px/sec
      COMBO_WINDOW_SEC: 2.8,    // مهلة استمرار السلسلة
      MAX_PARTICLES: 120,       // سقف الجسيمات لحماية فريمات الموبايل
      MAX_FLOATING_TEXTS: 24,
      DPR_CAP: 2                // سقف دقة العرض لحماية GPU الموبايل
    }
  };

  CONFIG.getGameShareUrl = function () {
    if (CONFIG.CUSTOM_GAME_URL && /^https?:\/\//i.test(CONFIG.CUSTOM_GAME_URL)) {
      return CONFIG.CUSTOM_GAME_URL;
    }
    try {
      const loc = global.location;
      if (loc && (loc.protocol === 'http:' || loc.protocol === 'https:')) {
        return loc.origin + loc.pathname;
      }
    } catch (_) {
      // ignore
    }
    // Fallback في حالة التشغيل المحلي file://
    return CONFIG.SPONSOR.URL;
  };

  CONFIG.buildWhatsAppUrl = function (messageText) {
    return 'https://wa.me/?text=' + encodeURIComponent(messageText);
  };

  SG.CONFIG = CONFIG;
})(window);
