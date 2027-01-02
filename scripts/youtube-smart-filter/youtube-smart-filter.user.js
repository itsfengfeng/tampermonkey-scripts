// ==UserScript==
// @name         YouTube Smart Filter
// @namespace    https://github.com/itsfengfeng/tampermonkey-scripts
// @version      27.0102.1
// @description  YouTube 多语言识别与信息流强力过滤排序脚本：语言过滤与去噪/硬指标/双轨无损排序彻底解耦，遵循 Trusted Types 零富文本注入规范
// @author       itsfengfeng
// @match        https://www.youtube.com/*
// @icon         https://www.youtube.com/favicon.ico
// @noframes
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @updateURL    https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/youtube-smart-filter/youtube-smart-filter.user.js
// @downloadURL  https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/youtube-smart-filter/youtube-smart-filter.user.js
// @homepageURL  https://github.com/itsfengfeng/tampermonkey-scripts
// @supportURL   https://github.com/itsfengfeng/tampermonkey-scripts/issues
// ==/UserScript==

(() => {
  'use strict';

  const VERSION = '27.0102.1';
  const STORAGE_KEY = 'ysf_config_v1';
  const VIDEO_CACHE_LIMIT = 5000;
  const CONTINUATION_ORDER = '100000';
  const AUTO_LOAD_COOLDOWN_MS = 1500;
  const AUTO_LOAD_MAX_ZERO_STREAK = 4;
  const AUTO_LOAD_MIN_VISIBLE = 6;

  const LANG_LABELS = {
    ja: '日语',
    'zh-Hans': '简中',
    'zh-Hant': '繁中',
    en: '英语',
    ko: '韩语',
    ru: '俄语',
    fr: '法语',
    de: '德语',
    es: '西语',
    other: '其他',
  };

  const PAGE_LABELS = {
    search: '搜索页',
    home: '首页',
    watch: '播放页侧栏',
    subscriptions: '订阅页',
    channel: '频道页',
  };

  const SORT_LABELS = {
    none: '默认原序',
    newest: '发布：新 → 旧',
    oldest: '发布：旧 → 新',
    views_desc: '播放：高 → 低',
    views_asc: '播放：低 → 高',
    duration_desc: '时长：长 → 短',
    duration_asc: '时长：短 → 长',
    velocity_desc: '热度：日均播放',
  };

  const SERVER_SORT_LABELS = {
    relevance: '相关性',
    date: '最新发布',
    views: '最多播放',
    rating: '评分最高',
  };

  const UPLOAD_DATE_LABELS = {
    '': '不限时间',
    hour: '过去 1 小时',
    today: '今天',
    week: '本周',
    month: '本月',
    year: '今年',
  };

  const SERVER_DURATION_LABELS = {
    '': '不限时长',
    short: '短视频 (<3m)',
    medium: '中等 (3-20m)',
    long: '长视频 (>20m)',
  };

  function createDefaultRules() {
    return {
      actionMode: 'hide', // 'hide' | 'dim' | 'tag'
      showLangBadge: true,
      clientSort: 'none',
      serverFilter: {
        sort: 'relevance',
        uploadDate: '',
        duration: '',
        fourK: false,
        cc: false,
      },
      language: {
        enabled: false, // 独立总开关：默认关闭，与其他增强彻底解耦
        mode: 'whitelist', // 'whitelist' | 'blacklist'
        selected: ['zh-Hans', 'zh-Hant', 'en'],
        autoTranslate: 'tag', // 'ignore' | 'tag' | 'hide'
      },
      noise: {
        hideShorts: true,
        hideAds: true,
        hideLive: false,
        hidePremiere: false,
        hideMix: true,
        hidePlaylists: false,
        hideChannels: false,
        hideShelves: true,
        hideWatched: false,
        watchedThreshold: 80,
      },
      metrics: {
        minViews: null,
        maxViews: null,
        minAgeHours: null,
        maxAgeHours: null,
        minDurationSec: null,
        maxDurationSec: null,
      },
      keywords: {
        block: [],
        highlight: [],
      },
      channels: {
        vip: [],
        blacklist: [],
      },
    };
  }

  const DEFAULT_CONFIG = {
    schemaVersion: 1,
    activePresetId: 'minimal_clean',
    toolbarCollapsed: false,
    autoContinue: true,
    pages: {
      search: { enabled: true },
      home: { enabled: true },
      watch: { enabled: true },
      subscriptions: { enabled: true },
      channel: { enabled: false },
    },
    rules: createDefaultRules(),
    customPresets: [],
  };

  const PRESETS = [
    {
      id: 'minimal_clean',
      name: '极简去噪（不筛语言）',
      patch: {
        rules: {
          actionMode: 'hide',
          clientSort: 'none',
          language: {
            enabled: false,
            mode: 'whitelist',
            selected: ['zh-Hans', 'zh-Hant', 'en'],
            autoTranslate: 'ignore',
          },
          noise: {
            hideShorts: true,
            hideAds: true,
            hideLive: false,
            hidePremiere: false,
            hideMix: true,
            hidePlaylists: false,
            hideChannels: false,
            hideShelves: true,
            hideWatched: false,
            watchedThreshold: 80,
          },
          metrics: {
            minViews: null,
            maxViews: null,
            minAgeHours: null,
            maxAgeHours: null,
            minDurationSec: null,
            maxDurationSec: null,
          },
        },
      },
    },
    {
      id: 'fresh_high_views',
      name: '最新高播深看',
      patch: {
        rules: {
          actionMode: 'hide',
          clientSort: 'velocity_desc',
          language: {
            enabled: false,
            mode: 'whitelist',
            selected: ['zh-Hans', 'zh-Hant', 'en'],
            autoTranslate: 'ignore',
          },
          noise: {
            hideShorts: true,
            hideAds: true,
            hideLive: true,
            hidePremiere: false,
            hideMix: true,
            hidePlaylists: false,
            hideChannels: false,
            hideShelves: true,
            hideWatched: false,
            watchedThreshold: 80,
          },
          metrics: {
            minViews: 10000,
            maxViews: null,
            minAgeHours: null,
            maxAgeHours: 720,
            minDurationSec: 300,
            maxDurationSec: null,
          },
        },
      },
    },
    {
      id: 'japanese_immersion',
      name: '日语沉浸',
      patch: {
        rules: {
          actionMode: 'hide',
          clientSort: 'none',
          showLangBadge: true,
          language: {
            enabled: true,
            mode: 'whitelist',
            selected: ['ja'],
            autoTranslate: 'hide',
          },
          noise: {
            hideShorts: true,
            hideAds: true,
            hideLive: false,
            hidePremiere: false,
            hideMix: true,
            hidePlaylists: false,
            hideChannels: false,
            hideShelves: true,
            hideWatched: false,
            watchedThreshold: 80,
          },
          metrics: {
            minViews: null,
            maxViews: null,
            minAgeHours: null,
            maxAgeHours: null,
            minDurationSec: null,
            maxDurationSec: null,
          },
        },
      },
    },
    {
      id: 'chinese_deep_watch',
      name: '纯中文深看',
      patch: {
        rules: {
          actionMode: 'hide',
          clientSort: 'none',
          showLangBadge: true,
          language: {
            enabled: true,
            mode: 'whitelist',
            selected: ['zh-Hans', 'zh-Hant'],
            autoTranslate: 'hide',
          },
          noise: {
            hideShorts: true,
            hideAds: true,
            hideLive: false,
            hidePremiere: false,
            hideMix: true,
            hidePlaylists: false,
            hideChannels: false,
            hideShelves: true,
            hideWatched: false,
            watchedThreshold: 80,
          },
          metrics: {
            minViews: null,
            maxViews: null,
            minAgeHours: null,
            maxAgeHours: null,
            minDurationSec: 300,
            maxDurationSec: null,
          },
        },
      },
    },
  ];

  // =========================================================================
  // Generic pure helpers
  // =========================================================================

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function deepClone(obj) {
    if (Array.isArray(obj)) return obj.map(deepClone);
    if (isPlainObject(obj)) {
      const out = {};
      for (const k of Object.keys(obj)) {
        out[k] = deepClone(obj[k]);
      }
      return out;
    }
    return obj;
  }

  function deepMerge(base, patch) {
    const out = deepClone(base);
    if (!isPlainObject(patch)) return out;
    for (const k of Object.keys(patch)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const pv = patch[k];
      if (Array.isArray(pv)) {
        out[k] = deepClone(pv);
      } else if (isPlainObject(pv) && isPlainObject(out[k])) {
        out[k] = deepMerge(out[k], pv);
      } else if (pv !== undefined) {
        out[k] = pv;
      }
    }
    return out;
  }

  function toNumOrNull(raw) {
    if (raw === '' || raw === null || raw === undefined) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function normalizeText(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function formatCompactNumber(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '—';
    if (n >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
    if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
    return String(Math.round(n));
  }

  // =========================================================================
  // Module 2: Parser (zero DOM dependency pure functions)
  // =========================================================================

  const Parser = (() => {
    const LIVE_WATCHING_RE =
      /(\bwatching(\s+now)?\b|正在观看|正在觀看|人が視聴中|視聴中|시청\s*중|Zuschauer|spectateurs|regardent|viendo|espectadores|смотрят|зрител[яей]*|izliyor)/i;

    const NO_VIEWS_RE =
      /(\bno\s+views\b|无观看次数|無觀看次數|沒有觀看次數|視聴回数\s*0\b|0\s*回視聴|조회수\s*없음|keine\s+aufrufe|aucune\s+vue|sin\s+vistas|sin\s+visualizaciones|нет\s+просмотров|görüntüleme\s+yok)/i;

    const VIEW_UNIT_PATTERNS = [
      // Multi-char East Asian / European units first
      { re: /([0-9][0-9.,\s\u00A0\u202F]*)\s*(?:亿|億|억)/i, mult: 1e8 },
      { re: /([0-9][0-9.,\s\u00A0\u202F]*)\s*(?:万|萬|만)/i, mult: 1e4 },
      { re: /([0-9][0-9.,\s\u00A0\u202F]*)\s*(?:천)/i, mult: 1e3 },
      { re: /([0-9][0-9.,\s\u00A0\u202F]*)\s*(?:Mrd\.?|млрд\.?|milliards?|mil\s+millones|Mr\.?)(?![a-zа-яё])/i, mult: 1e9 },
      { re: /([0-9][0-9.,\s\u00A0\u202F]*)\s*(?:Mio\.?|Mln\.?|Mn\.?|millions?|millones|млн\.?)(?![a-zа-яё])/i, mult: 1e6 },
      { re: /([0-9][0-9.,\s\u00A0\u202F]*)\s*(?:Tsd\.?|тыс\.?|\bmil\b)(?![a-zа-яё])/i, mult: 1e3 },
    ];

    const SINGLE_LETTER_UNIT_RE = /([0-9][0-9.,\s\u00A0\u202F]*)\s*([KMB])(?![a-zA-Zа-яА-ЯёЁ])/i;

    function parseLocalizedNumber(raw, hasMultiplier) {
      let s = String(raw || '').replace(/[\s\u00A0\u202F\u2009']/g, '');
      if (!s) return null;

      const hasComma = s.includes(',');
      const hasDot = s.includes('.');

      if (hasComma && hasDot) {
        const lastComma = s.lastIndexOf(',');
        const lastDot = s.lastIndexOf('.');
        if (lastComma > lastDot) {
          // 1.234,56 -> 1234.56
          s = s.replace(/\./g, '').replace(',', '.');
        } else {
          // 1,234.56 -> 1234.56
          s = s.replace(/,/g, '');
        }
      } else if (hasComma) {
        const parts = s.split(',');
        if (parts.length === 2 && (hasMultiplier || parts[1].length !== 3)) {
          // 1,2 Mio. / 3,5万 / 1,4M
          s = `${parts[0]}.${parts[1]}`;
        } else if (parts.slice(1).every((p) => p.length === 3)) {
          // 1,234 or 12,345,678
          s = s.replace(/,/g, '');
        } else {
          s = s.replace(',', '.');
        }
      } else if (hasDot) {
        const parts = s.split('.');
        if (!hasMultiplier && parts.length > 1 && parts.slice(1).every((p) => p.length === 3)) {
          // 1.234.567 (DE/ES/TR thousands dot without multiplier)
          s = s.replace(/\./g, '');
        }
      }

      const num = parseFloat(s);
      return Number.isFinite(num) ? num : null;
    }

    function parseViews(text, lang = '') {
      const s = normalizeText(text);
      if (!s) return null;
      if (LIVE_WATCHING_RE.test(s)) return null;
      if (NO_VIEWS_RE.test(s)) return 0;

      // Reject segments that look purely like relative time strings without a view keyword
      const isTurkish =
        String(lang || '').toLowerCase().startsWith('tr') ||
        /(görüntüleme|izlenme|b\s*görüntüleme)/i.test(s);

      // Clean trailing punctuation or localized view words only to isolate numeric token
      const clean = s.replace(/\u00A0|\u202F/g, ' ');

      for (const pat of VIEW_UNIT_PATTERNS) {
        const m = clean.match(pat.re);
        if (m) {
          const val = parseLocalizedNumber(m[1], true);
          if (val !== null) return Math.round(val * pat.mult);
        }
      }

      const sm = clean.match(SINGLE_LETTER_UNIT_RE);
      if (sm) {
        const val = parseLocalizedNumber(sm[1], true);
        if (val !== null) {
          const unit = sm[2].toUpperCase();
          let mult = 1;
          if (unit === 'K') mult = 1e3;
          else if (unit === 'M') mult = 1e6;
          else if (unit === 'B') mult = isTurkish ? 1e3 : 1e9;
          return Math.round(val * mult);
        }
      }

      const plain = clean.match(/([0-9][0-9.,\s\u00A0\u202F]*)/);
      if (plain) {
        const val = parseLocalizedNumber(plain[1], false);
        if (val !== null) return Math.round(val);
      }

      return null;
    }

    const AGE_SEGMENT_PREFIX_RE =
      /^(?:streamed(?:\s+live)?|premiered|published|uploaded|scheduled\s+for|直播时间[：:]?|直播時間[：:]?|首播时间[：:]?|首播時間[：:]?|上次直播时间[：:]?|配信済み[：:]?|公開[：:]?|실시간\s*스트리밍[：:]?|최초\s*공개[：:]?|gestreamt|diffusé|transmitido|трансляция|yayınlandı)\s*/i;

    const AGE_UNIT_RULES = [
      // English (full & compact)
      { re: /(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)(?=\s|$|[^a-z])/i, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)(?!o|onth)(?=\s|$|[^a-z])/i, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?=\s|$|[^a-z])/i, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*(?:days?|d)(?=\s|$|[^a-z])/i, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*(?:weeks?|wks?|w)(?=\s|$|[^a-z])/i, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*(?:months?|mos?|mo)(?=\s|$|[^a-z])/i, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*(?:years?|yrs?|y)(?=\s|$|[^a-z])/i, hours: 8760 },
      // Chinese (Simplified & Traditional) / Japanese
      { re: /(\d+(?:\.\d+)?)\s*秒/, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*(?:分钟|分鐘|分)/, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*(?:小时|小時|時間|時)/, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*(?:天|日)(?!間)/, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*日間/, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*(?:周|週|週間)/, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*(?:个月|個月|か月|ヶ月|カ月|ヵ月|月)/, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*年/, hours: 8760 },
      // Korean
      { re: /(\d+(?:\.\d+)?)\s*초/, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*분/, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*시간/, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*일/, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*주/, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*개월/, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*년/, hours: 8760 },
      // German
      { re: /(\d+(?:\.\d+)?)\s*sekunden?/i, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*minuten?/i, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*stunden?/i, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*tag(?:en|e)?/i, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*wochen?/i, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*monat(?:en|e)?/i, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*jahr(?:en|e)?/i, hours: 8760 },
      // French
      { re: /(\d+(?:\.\d+)?)\s*secondes?/i, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*heures?/i, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*jours?/i, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*semaines?/i, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*mois/i, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*ans?/i, hours: 8760 },
      // Spanish
      { re: /(\d+(?:\.\d+)?)\s*segundos?/i, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*minutos?/i, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*horas?/i, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*d[ií]as?/i, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*semanas?/i, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*mes(?:es)?/i, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*a[nñ]os?/i, hours: 8760 },
      // Russian
      { re: /(\d+(?:\.\d+)?)\s*секунд[уы]?/i, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*минут[уы]?/i, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*час(?:а|ов)?/i, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*(?:день|дня|дней)/i, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*недел[юьи]/i, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*месяц(?:а|ев)?/i, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*(?:год|года|лет)/i, hours: 8760 },
      // Turkish
      { re: /(\d+(?:\.\d+)?)\s*saniye/i, hours: 1 / 3600 },
      { re: /(\d+(?:\.\d+)?)\s*dakika/i, hours: 1 / 60 },
      { re: /(\d+(?:\.\d+)?)\s*saat/i, hours: 1 },
      { re: /(\d+(?:\.\d+)?)\s*g[uü]n/i, hours: 24 },
      { re: /(\d+(?:\.\d+)?)\s*hafta/i, hours: 168 },
      { re: /(\d+(?:\.\d+)?)\s*ay/i, hours: 720 },
      { re: /(\d+(?:\.\d+)?)\s*y[iı]l/i, hours: 8760 },
    ];

    const RELATIVE_TIME_MARKER_RE =
      /(\bago\b|前|전|\bvor\b|\bil y a\b|\bhace\b|назад|(?:^|[\s,.;:])[öo]nce(?=$|[\s,.;:]))/i;

    const JUST_NOW_RE =
      /(\bjust\s+now\b|刚刚|剛剛|たった今|방금|\bgerade\s+eben\b|à\s+l'instant|ahora\s+mismo|только\s+что|şimdi)/i;

    const YESTERDAY_RE =
      /(\byesterday\b|昨天|昨日|어제|\bgestern\b|\bhier\b|\bayer\b|вчера|\bdün\b)/i;

    function parseAgeHours(text, _lang = '') {
      const raw = String(text || '');
      if (!raw.trim()) return null;

      // Split strictly by metadata delimiters so channel names like "2 Days Studio • 50K views • 5 hours ago" are isolated
      const segments = raw.split(/[•·|\n\r]+/).map((p) => p.trim()).filter(Boolean);

      for (const seg of segments) {
        if (JUST_NOW_RE.test(seg)) return 0.05;
        if (YESTERDAY_RE.test(seg)) return 24;

        const cleaned = seg.replace(AGE_SEGMENT_PREFIX_RE, '').trim();
        if (!cleaned) continue;

        const hasPrefix = cleaned !== seg;
        const hasMarker = RELATIVE_TIME_MARKER_RE.test(cleaned);
        if (!hasMarker && !hasPrefix) continue;

        // Avoid matching view counts that happen to include a word
        if (/(?:\bviews?\b|观看|觀看|視聴|조회|aufrufe|vues|vistas|просмотр|görüntüleme)/i.test(cleaned) && !hasMarker) {
          continue;
        }

        // Order check: CJK/JA/KO unit specificity matters ("3か月前", "2週間前", "19小时前")
        for (const rule of AGE_UNIT_RULES) {
          const m = cleaned.match(rule.re);
          if (m) {
            const val = parseFloat(m[1]);
            if (Number.isFinite(val)) return val * rule.hours;
          }
        }
      }
      return null;
    }

    const LIVE_BADGE_RE =
      /(\bLIVE\b|\bLIVE\s+NOW\b|直播中|正在直播|直播|ライブ|실시간|\bEN\s+DIRECT\b|\bEN\s+VIVO\b|В\s+ЭФИРЕ|\bCANLI\b)/i;
    const PREMIERE_BADGE_RE =
      /(\bPREMIERE\b|\bPREMIERING\b|\bUPCOMING\b|首播|即将开始|即將開始|プレミア公開|公開予定|최초\s*공개|예정|\bPRÉMIÈRE\b|\bESTRENO\b|ПРЕМЬЕРА|\bPRÖMİYER\b)/i;
    const SHORTS_BADGE_RE = /(\bSHORTS?\b|短视频|短影音|ショート)/i;

    function parseDurationSec(text) {
      const s = normalizeText(text);
      const result = {
        seconds: null,
        isLive: false,
        isPremiere: false,
        isShort: false,
      };
      if (!s) return result;

      if (LIVE_BADGE_RE.test(s)) result.isLive = true;
      if (PREMIERE_BADGE_RE.test(s)) result.isPremiere = true;
      if (SHORTS_BADGE_RE.test(s)) result.isShort = true;

      const timeMatch = s.match(/\b(?:(\d{1,3}):)?(\d{1,2}):(\d{2})\b/);
      if (timeMatch) {
        const hh = timeMatch[1] ? parseInt(timeMatch[1], 10) : 0;
        const mm = parseInt(timeMatch[2], 10);
        const ss = parseInt(timeMatch[3], 10);
        if (Number.isFinite(hh) && Number.isFinite(mm) && Number.isFinite(ss)) {
          result.seconds = hh * 3600 + mm * 60 + ss;
        }
      }
      return result;
    }

    // =========================================================================
    // Language Detection — 4 strictly pairwise-disjoint CJK character sets
    // =========================================================================
    // 1. Japanese-only Shinjitai / Kokuji (neither SC nor TC)
    const JP_DISTINCT_SET = new Set(Array.from(
      '込働畑咲峠枠凪雫辻笹匂凧畠喰栃届訳択沢渋涙浜渇湾滝焼煙猟狭猫獣畳痩発県図駅騒験駆髪鶏黒黙齢斎歯処庁殻奨専挿捜操担弾遅昼鎮逓鉄転伝盗闘徳読脳拝廃売梅麦抜払販範繁晩蛮仏辺弁舗歩宝豊録'
    ));

    // 2. Simplified-only characters (distinct TC form AND not identical to Japanese Joyo Shinjitai)
    const SC_ONLY_CHARS = new Set(Array.from(
      '这为说时里发个们对过经还现进种动开无业产门问题长关书电见视听给话认记让请设该词详识计议训访证评吗么俩亿专丝严丰临举义乐习乡买亏云亚亲仅从仑仓仪价优伙伪伟传伤伦侦侧侨俭债倾偿储儿兑兰兴养兽军农冻凑凝几凭凯击凿刘创删剂刮办务华协卖卫厂厅厉厌厕叙变叹呕员呜圆图园圣坏块坚坛坝坞坟坠垄垒垦垫处备复头夸夹夺奋奖妇妈孙宁实宠审宪宫宽宾寝导寻层岁岂岗岛岭峡师帅帐帮帧幕币并广庄庆库应废张弥弯弹归录径忆忧态总悦惊惩愿慎缓织戏户扑执扫扬扰抢护报拟拢拣拥拨挂挡挣挤挥挪换掀摆摇摘撑撤显杨极枪枫标栋栏树样档桥桨梦槽欢杀杂汇汉汤沟泪泽洁测济浑浓涂渔渗湿滚满滤滥滨滩灵灾灿炼烂烃烦热爱爷牵牺犹狱猎'
    ));

    // 3. Strictly Traditional-Chinese-only characters (zero SC, zero Japanese Joyo Shinjitai)
    const TC_STRICT_ONLY_CHARS = new Set(Array.from(
      '點這說寫讀賣關龍麼讓從對來會裡經產實學應體檔畫閱發國圖氣樂觀廣轉輕鐵錄險雜戰變傳歸專壓壞總續繪綠緣萬兩價嚴贊讚譯澤滿濟獸驅雞齒齡廳廢圓鹽處劍劑兒單號覺營當稱條顯縣腦臟聲醫藥證寶豐雙臺灣們嗎沒與將帶彈數斷舊晝榮權歡淺獨獻盡眾礦禮穩聽舉藝蟲覽觸賬賴賺贏輛辭辦邊邏鄉鄰釋錢閒隨隱靈靜顏餘髮鬧麥麵黃黨齊齋龜區歷參圍團壯屬歲峽莊彌徑懷戀惡惱慘戲擴擔擇據攝曉樞樓樣檢歐殘淨滯濱瀧燈燒爐爭犧狹獵疊礙禪禱竊縱繩繼纖聰肅膽匯簽繞繳臘艙蘋虧蠟襯譽豈貓貳貶趕趙趨躊辯遲遞鄧醬釀釐鑄鑽闡騙騷驗髒鬆鬍鬥龐'
    ));

    // 4. Traditional Chinese + Japanese Joyo shared characters (NEVER Simplified Chinese)
    const TC_JP_SHARED_NON_SC = new Set(Array.from(
      '為請買電開長門間題頭風飛馬魚鳥給過還進個時後義領導網資設質訂頻評論推薦記話見視認該詞詳識計議訓訪車書無業種動現師漢類簡統線練編職購較載輪輸通連運達違遠適選銀錯鍵鎖鏡鐘閉陳陸陽隊階際離難頁頂項順預領額願顧飯飲養館駐駕驚鮮鳴麗衛'
    ));

    // Guarantee absolute pairwise disjointness at module init (defense-in-depth)
    const CJK_SETS = [JP_DISTINCT_SET, SC_ONLY_CHARS, TC_STRICT_ONLY_CHARS, TC_JP_SHARED_NON_SC];
    for (let i = 0; i < CJK_SETS.length; i++) {
      for (let j = i + 1; j < CJK_SETS.length; j++) {
        for (const ch of Array.from(CJK_SETS[i])) {
          if (CJK_SETS[j].has(ch)) {
            CJK_SETS[i].delete(ch);
            CJK_SETS[j].delete(ch);
          }
        }
      }
    }

    const DE_STOP_RE = /\b(der|die|das|und|ist|nicht|mit|für|auf|eine|einem|einen|einer|wie|von|zum|zur|über|auch|nach|bei|kann|sind|werden)\b/gi;
    const FR_STOP_RE = /\b(le|la|les|des|une|un|est|dans|pour|avec|sur|pas|plus|qui|que|nous|vous|sont|tout|cette|aux|très|mais|comment)\b/gi;
    const ES_STOP_RE = /\b(el|la|los|las|una|un|del|por|para|con|que|como|más|pero|sobre|todo|esta|este|muy|está|están|también|desde|cuando|mejores)\b/gi;

    function stripNoiseForLang(text) {
      let s = String(text || '');
      // Strip URLs, @mentions, #hashtags symbol
      s = s.replace(/https?:\/\/\S+/gi, ' ');
      s = s.replace(/@[A-Za-z0-9_.-]+/g, ' ');
      // Strip common emoji ranges
      s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ');
      // Strip kaomoji containing katakana ツ ッ シ ソ (e.g., ¯\_(ツ)_/¯, (シ), _ツ_)
      s = s.replace(/[¯\\_\(\)\[\]\/\\^°*·•\-+=<>~`]{1,4}\s*[ツッシンソ]\s*[¯\\_\(\)\[\]\/\\^°*·•\-+=<>~`]{1,4}/g, ' ');
      // Strip isolated katakana ツ/ッ/シ/ソ surrounded by non-Japanese characters or boundaries
      s = s.replace(/(^|[^\u3040-\u30FF\u4E00-\u9FFF])[ツッソシ](?=$|[^\u3040-\u30FF\u4E00-\u9FFF])/g, '$1 ');
      return s.trim();
    }

    function countScript(text) {
      let hiragana = 0;
      let katakana = 0;
      let noCount = 0;
      let hangul = 0;
      let cyrillic = 0;
      let han = 0;
      let jpKanji = 0;
      let scOnly = 0;
      let tcOnly = 0;
      let tcJpShared = 0;
      let latin = 0;
      let frChars = 0;
      let deChars = 0;
      let esChars = 0;

      for (const ch of text) {
        const cp = ch.codePointAt(0);
        if (cp === 0x306e) { // の
          noCount++;
          hiragana++;
        } else if (cp >= 0x3040 && cp <= 0x309f) {
          hiragana++;
        } else if ((cp >= 0x30a0 && cp <= 0x30ff) || (cp >= 0xff66 && cp <= 0xff9f)) {
          katakana++;
        } else if ((cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0x3130 && cp <= 0x318f)) {
          hangul++;
        } else if (cp >= 0x0400 && cp <= 0x04ff) {
          cyrillic++;
        } else if ((cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf)) {
          han++;
          if (JP_DISTINCT_SET.has(ch)) jpKanji++;
          else if (SC_ONLY_CHARS.has(ch)) scOnly++;
          else if (TC_STRICT_ONLY_CHARS.has(ch)) tcOnly++;
          else if (TC_JP_SHARED_NON_SC.has(ch)) tcJpShared++;
        } else if ((cp >= 0x0041 && cp <= 0x005a) || (cp >= 0x0061 && cp <= 0x007a)) {
          latin++;
        } else if (cp >= 0x00c0 && cp <= 0x017f) {
          latin++;
          if ('äöüßÄÖÜ'.includes(ch)) deChars++;
          if ('éèêëàâçîïôùûœæÉÈÊËÀÂÇÎÏÔÙÛŒÆ'.includes(ch)) frChars++;
          if ('ñáéíóúü¿¡ÑÁÉÍÓÚÜ'.includes(ch)) esChars++;
        }
      }

      return {
        hiragana,
        katakana,
        noCount,
        hangul,
        cyrillic,
        han,
        jpKanji,
        scOnly,
        tcOnly,
        tcJpShared,
        latin,
        frChars,
        deChars,
        esChars,
      };
    }

    function classifyLatinLanguage(text, stats) {
      const deStops = (text.match(DE_STOP_RE) || []).length;
      const frStops = (text.match(FR_STOP_RE) || []).length;
      const esStops = (text.match(ES_STOP_RE) || []).length;

      const deScore = deStops * 2 + (stats.deChars > 0 ? 2 : 0);
      const frScore = frStops * 2 + (stats.frChars > 0 ? 2 : 0);
      const esScore = esStops * 2 + (stats.esChars > 0 ? 2 : 0);

      // Prefer specific European language only with clear evidence
      const maxScore = Math.max(deScore, frScore, esScore);
      if (maxScore >= 4 || (maxScore >= 2 && (stats.deChars || stats.frChars || stats.esChars))) {
        if (deScore === maxScore && deScore > frScore && deScore > esScore) return 'de';
        if (esScore === maxScore && esScore > frScore && esScore > deScore) return 'es';
        if (frScore === maxScore) return 'fr';
        if (deScore === maxScore) return 'de';
        if (esScore === maxScore) return 'es';
      }
      return 'en';
    }

    function classifyText(raw) {
      const cleaned = stripNoiseForLang(raw);
      if (!cleaned) {
        return { lang: 'other', confidence: 0, ambiguousHan: false, stats: countScript('') };
      }
      const stats = countScript(cleaned);
      const total = stats.hiragana + stats.katakana + stats.hangul + stats.cyrillic + stats.han + stats.latin;
      if (total === 0) {
        return { lang: 'other', confidence: 0, ambiguousHan: false, stats };
      }

      // 1. Korean (Hangul dominates)
      if (stats.hangul >= 2 && stats.hangul >= (stats.hiragana + stats.katakana)) {
        return { lang: 'ko', confidence: Math.min(1, stats.hangul / Math.max(total * 0.5, 1)), ambiguousHan: false, stats };
      }

      // 2. Russian / Cyrillic
      if (stats.cyrillic >= 2 && stats.cyrillic >= stats.latin * 0.5) {
        return { lang: 'ru', confidence: Math.min(1, stats.cyrillic / Math.max(total * 0.5, 1)), ambiguousHan: false, stats };
      }

      // 3. Japanese kana analysis — ignore single decorative 'の' in Chinese titles
      const realKana = stats.hiragana + stats.katakana - (stats.noCount === 1 && stats.hiragana === 1 && stats.katakana === 0 ? 1 : 0);
      const hasOnlySingleNo = stats.noCount === 1 && stats.hiragana === 1 && stats.katakana === 0;

      if (realKana >= 2) {
        return { lang: 'ja', confidence: 0.95, ambiguousHan: false, stats };
      }
      if (realKana === 1 && stats.scOnly === 0) {
        return { lang: 'ja', confidence: 0.85, ambiguousHan: false, stats };
      }
      if (stats.jpKanji >= 1 && stats.scOnly === 0 && stats.tcOnly === 0) {
        return { lang: 'ja', confidence: 0.8, ambiguousHan: false, stats };
      }

      // 4. Chinese (Han characters)
      if (stats.han >= 1 && stats.han >= stats.latin * 0.2) {
        if (stats.scOnly > 0 && stats.scOnly >= stats.tcOnly) {
          return {
            lang: 'zh-Hans',
            confidence: hasOnlySingleNo ? 0.82 : 0.9,
            ambiguousHan: false,
            stats,
          };
        }
        if (stats.tcOnly > 0 && stats.tcOnly > stats.scOnly) {
          return {
            lang: 'zh-Hant',
            confidence: hasOnlySingleNo ? 0.82 : 0.9,
            ambiguousHan: false,
            stats,
          };
        }
        if (stats.tcJpShared > 0) {
          // Resolves TC titles containing TC+JP shared non-SC chars to zh-Hant,
          // while staying ambiguousHan so pure-Kanji Japanese rescue still triggers on JA context.
          return {
            lang: 'zh-Hant',
            confidence: hasOnlySingleNo ? 0.72 : 0.78,
            ambiguousHan: true,
            stats,
          };
        }
        // Ambiguous shared-Hanzi (could be pure-Kanji Japanese OR Chinese)
        return {
          lang: 'zh-Hans',
          confidence: 0.55,
          ambiguousHan: true,
          stats,
        };
      }

      // 5. Latin-script languages
      if (stats.latin >= 2) {
        const latinLang = classifyLatinLanguage(cleaned, stats);
        return { lang: latinLang, confidence: latinLang === 'en' ? 0.78 : 0.82, ambiguousHan: false, stats };
      }

      return { lang: 'other', confidence: 0.2, ambiguousHan: false, stats };
    }

    function macroFamily(lang) {
      if (lang === 'zh-Hans' || lang === 'zh-Hant') return 'zh';
      if (lang === 'other') return 'other';
      return lang;
    }

    function detectLanguage(meta) {
      const m = meta || {};
      const title = String(m.title || '');
      const channelName = String(m.channelName || '');
      const description = String(m.description || '');

      const titleRes = classifyText(title);
      const descCleanLen = stripNoiseForLang(description).replace(/[^A-Za-z0-9\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/g, '').length;
      const descRes = descCleanLen >= 8 ? classifyText(description) : null;
      const chanRes = channelName.trim() ? classifyText(channelName) : null;

      let lang = titleRes.lang;
      let confidence = titleRes.confidence;
      let contextLang = null;

      if (descRes && descRes.lang !== 'other') {
        contextLang = descRes.lang;
      } else if (chanRes && chanRes.lang !== 'other') {
        contextLang = chanRes.lang;
      }

      // Pure-Kanji Japanese rescue:
      // If title is Han-script (shared Kanji or Kyujitai overlapping with TC, or Hanzi + single 'の')
      // with NO Simplified-only chars and NO real Japanese kana, and channel or description is Japanese,
      // resolve as Japanese (NOT auto-translated).
      let rescuedAsJa = false;
      const isPureHanTitle =
        titleRes.stats.han >= 1 &&
        titleRes.stats.scOnly === 0 &&
        titleRes.stats.hangul === 0 &&
        titleRes.stats.cyrillic === 0;
      if (
        (titleRes.ambiguousHan || (isPureHanTitle && titleRes.lang === 'zh-Hant')) &&
        ((descRes && descRes.lang === 'ja') || (chanRes && chanRes.lang === 'ja'))
      ) {
        lang = 'ja';
        confidence = 0.86;
        rescuedAsJa = true;
      }

      // Auto-translation conflict detection
      let isAutoTranslated = false;
      if (!rescuedAsJa && titleRes.lang !== 'other') {
        const titleFamily = macroFamily(titleRes.lang);

        if (descRes && descRes.lang !== 'other' && descRes.confidence >= 0.7) {
          const descFamily = macroFamily(descRes.lang);
          // Compare description vs title macro-family (zh-Hans and zh-Hant count as same 'zh')
          // Avoid flagging pure English technical description on Latin-script languages with low confidence
          if (descFamily !== titleFamily) {
            // Ambiguous Hanzi + Chinese description is NOT auto-translated
            if (!(titleRes.ambiguousHan && descFamily === 'zh')) {
              isAutoTranslated = true;
            }
          }
        } else if (chanRes && chanRes.lang !== 'other') {
          // Without sufficient description, ONLY flag conflict when channel name is strongly non-Latin
          // (ja / ko / ru / zh), NEVER false-flag CJK/KO/RU titles for ASCII creator names like "HIKAKIN" or "LKs"
          const stronglyNonLatinChannel =
            chanRes.lang === 'ja' ||
            chanRes.lang === 'ko' ||
            chanRes.lang === 'ru' ||
            chanRes.lang === 'zh-Hans' ||
            chanRes.lang === 'zh-Hant';
          if (stronglyNonLatinChannel && chanRes.confidence >= 0.7) {
            const chanFamily = macroFamily(chanRes.lang);
            if (chanFamily !== titleFamily && !(titleRes.ambiguousHan && chanFamily === 'zh')) {
              isAutoTranslated = true;
            }
          }
        }
      }

      return {
        lang,
        titleLang: titleRes.lang,
        contextLang,
        isAutoTranslated,
        confidence,
      };
    }

    // =========================================================================
    // Zero-dependency minimal Protobuf encoder for YouTube search `sp` parameter
    // =========================================================================
    function encodeVarint(value) {
      const bytes = [];
      let v = value >>> 0;
      while (v >= 0x80) {
        bytes.push((v & 0x7f) | 0x80);
        v >>>= 7;
      }
      bytes.push(v);
      return bytes;
    }

    function encodeVarintField(fieldNum, value) {
      return [...encodeVarint((fieldNum << 3) | 0), ...encodeVarint(value)];
    }

    function encodeLengthDelimitedField(fieldNum, innerBytes) {
      return [...encodeVarint((fieldNum << 3) | 2), ...encodeVarint(innerBytes.length), ...innerBytes];
    }

    function bytesToBase64(bytes) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      let out = '';
      for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i];
        const has1 = i + 1 < bytes.length;
        const has2 = i + 2 < bytes.length;
        const b1 = has1 ? bytes[i + 1] : 0;
        const b2 = has2 ? bytes[i + 2] : 0;
        const triple = (b0 << 16) | (b1 << 8) | b2;
        out += alphabet[(triple >>> 18) & 0x3f];
        out += alphabet[(triple >>> 12) & 0x3f];
        out += has1 ? alphabet[(triple >>> 6) & 0x3f] : '=';
        out += has2 ? alphabet[triple & 0x3f] : '=';
      }
      return out;
    }

    const SORT_ENUM = { rating: 1, date: 2, views: 3 };
    const UPLOAD_DATE_ENUM = { hour: 1, today: 2, week: 3, month: 4, year: 5 };
    const TYPE_ENUM = { video: 1, channel: 2, playlist: 3, movie: 4 };
    const DURATION_ENUM = { short: 4, long: 2, medium: 5 };

    function buildSpParam(options = {}) {
      const root = [];
      const sortVal = SORT_ENUM[options.sort];
      if (sortVal) {
        root.push(...encodeVarintField(1, sortVal));
      }

      const filters = [];
      const dateVal = UPLOAD_DATE_ENUM[options.uploadDate];
      if (dateVal) filters.push(...encodeVarintField(1, dateVal));

      const typeVal = TYPE_ENUM[options.type];
      if (typeVal) filters.push(...encodeVarintField(2, typeVal));

      const durVal = DURATION_ENUM[options.duration];
      if (durVal) filters.push(...encodeVarintField(3, durVal));

      if (options.hd) filters.push(...encodeVarintField(4, 1));
      if (options.cc) filters.push(...encodeVarintField(5, 1));
      if (options.live) filters.push(...encodeVarintField(8, 1));
      if (options.fourK) filters.push(...encodeVarintField(14, 1));

      if (filters.length > 0) {
        root.push(...encodeLengthDelimitedField(2, filters));
      }

      return root.length > 0 ? bytesToBase64(root) : '';
    }

    function buildSearchUrl(currentHref, options = {}) {
      const url = new URL(currentHref);
      const sp = buildSpParam(options);
      if (sp) {
        url.searchParams.set('sp', sp); // guaranteed single percent-encoding
      } else {
        url.searchParams.delete('sp');
      }
      return url.toString();
    }

    return {
      parseViews,
      parseAgeHours,
      parseDurationSec,
      detectLanguage,
      buildSpParam,
      buildSearchUrl,
      _internals: {
        JP_DISTINCT_SET,
        SC_ONLY_CHARS,
        TC_STRICT_ONLY_CHARS,
        TC_JP_SHARED_NON_SC,
      },
    };
  })();

  // =========================================================================
  // Module 3: RuleEngine (zero DOM dependency pure functions)
  // =========================================================================

  const RuleEngine = (() => {
    function normalizeList(arr) {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((s) => String(s || '').trim())
        .filter(Boolean);
    }

    function matchesChannelList(meta, list) {
      if (!list.length) return false;
      const nameLower = String(meta.channelName || '').trim().toLowerCase();
      const idLower = String(meta.channelId || '').trim().toLowerCase();
      for (const entry of list) {
        const e = entry.toLowerCase();
        if (nameLower && nameLower === e) return true;
        if (idLower && idLower === e) return true;
      }
      return false;
    }

    function matchKeywordEntry(haystack, entry) {
      if (!entry) return false;
      // Regex literal syntax: /pattern/flags
      if (entry.startsWith('/') && entry.lastIndexOf('/') > 0) {
        const lastSlash = entry.lastIndexOf('/');
        const pattern = entry.slice(1, lastSlash);
        const flags = entry.slice(lastSlash + 1);
        try {
          const safeFlags = flags.replace(/[^gimsuy]/g, '');
          const re = new RegExp(pattern, safeFlags);
          return re.test(haystack);
        } catch (_err) {
          return false;
        }
      }
      return haystack.toLowerCase().includes(entry.toLowerCase());
    }

    function evaluateCard(meta, pageConfig, rules, sessionAllowIds = null) {
      const m = meta || {};
      const r = rules || createDefaultRules();
      const langInfo = Parser.detectLanguage({
        title: m.title,
        channelName: m.channelName,
        description: m.description,
      });

      if (pageConfig && pageConfig.enabled === false) {
        return { action: 'show', reasons: [], matchedHighlight: false, langInfo, isVip: false };
      }

      if (m.videoId && sessionAllowIds && sessionAllowIds.has(m.videoId)) {
        return { action: 'show', reasons: [], matchedHighlight: false, langInfo, isVip: false };
      }

      const reasons = [];
      let forceTagOnly = false;
      const noise = r.noise || {};
      const kind = m.kind || 'video';

      // 1. Structural / Noise cards
      if (kind === 'ad') {
        if (noise.hideAds) reasons.push('广告');
        return buildResult(reasons, r.actionMode, false, langInfo, false, false);
      }
      if (kind === 'short') {
        if (noise.hideShorts) reasons.push('Shorts');
        return buildResult(reasons, r.actionMode, false, langInfo, false, false);
      }
      if (kind === 'mix') {
        if (noise.hideMix) reasons.push('Mix合辑');
        return buildResult(reasons, r.actionMode, false, langInfo, false, false);
      }
      if (kind === 'playlist') {
        if (noise.hidePlaylists) reasons.push('播放列表');
        return buildResult(reasons, r.actionMode, false, langInfo, false, false);
      }
      if (kind === 'channel') {
        if (noise.hideChannels) reasons.push('频道卡');
        return buildResult(reasons, r.actionMode, false, langInfo, false, false);
      }
      if (kind === 'shelf') {
        if (noise.hideShelves) reasons.push('混杂货架');
        return buildResult(reasons, r.actionMode, false, langInfo, false, false);
      }

      // 2. Highlight keywords (always evaluated, decoupled from language)
      const haystack = `${m.title || ''}\n${m.channelName || ''}\n${m.description || ''}`;
      const highlightList = normalizeList(r.keywords && r.keywords.highlight);
      const matchedHighlight = highlightList.some((kw) => matchKeywordEntry(haystack, kw));

      // 3. VIP whitelist & blacklist channels
      const vipList = normalizeList(r.channels && r.channels.vip);
      const blackList = normalizeList(r.channels && r.channels.blacklist);
      const isVip = matchesChannelList(m, vipList);

      if (isVip) {
        // VIP whitelist bypasses language, views, age, duration limits
        return {
          action: 'show',
          reasons: [],
          matchedHighlight,
          langInfo,
          isVip: true,
        };
      }

      if (matchesChannelList(m, blackList)) {
        reasons.push(`黑名单频道: ${m.channelName || m.channelId}`);
      }

      // 4. General video flags & watched progress (completely decoupled from language)
      if (m.isShort && noise.hideShorts) reasons.push('Shorts');
      if (m.isLive && noise.hideLive) reasons.push('直播');
      if (m.isPremiere && noise.hidePremiere) reasons.push('首播/预告');

      const watchedThreshold = Number.isFinite(noise.watchedThreshold) ? noise.watchedThreshold : 80;
      if (
        noise.hideWatched &&
        typeof m.percentWatched === 'number' &&
        Number.isFinite(m.percentWatched) &&
        m.percentWatched >= watchedThreshold
      ) {
        reasons.push(`已看 ${Math.round(m.percentWatched)}%`);
      }

      // 5. Block keywords / regex
      const blockList = normalizeList(r.keywords && r.keywords.block);
      for (const kw of blockList) {
        if (matchKeywordEntry(haystack, kw)) {
          reasons.push(`关键词: ${kw}`);
          break;
        }
      }

      // 6. Hard metrics (completely decoupled from language)
      const metrics = r.metrics || {};
      const views = typeof m.views === 'number' && Number.isFinite(m.views) ? m.views : null;
      const ageHours = typeof m.ageHours === 'number' && Number.isFinite(m.ageHours) ? m.ageHours : null;
      const durationSec = typeof m.durationSec === 'number' && Number.isFinite(m.durationSec) ? m.durationSec : null;

      if (metrics.minViews !== null && metrics.minViews !== undefined && views !== null && views < metrics.minViews) {
        reasons.push(`播放 < ${formatCompactNumber(metrics.minViews)}`);
      }
      if (metrics.maxViews !== null && metrics.maxViews !== undefined && views !== null && views > metrics.maxViews) {
        reasons.push(`播放 > ${formatCompactNumber(metrics.maxViews)}`);
      }
      if (metrics.minAgeHours !== null && metrics.minAgeHours !== undefined && ageHours !== null && ageHours < metrics.minAgeHours) {
        reasons.push(`发布不足 ${metrics.minAgeHours}h`);
      }
      if (metrics.maxAgeHours !== null && metrics.maxAgeHours !== undefined && ageHours !== null && ageHours > metrics.maxAgeHours) {
        reasons.push(`发布超过 ${metrics.maxAgeHours}h`);
      }
      if (metrics.minDurationSec !== null && metrics.minDurationSec !== undefined && durationSec !== null && durationSec < metrics.minDurationSec) {
        reasons.push(`时长 < ${metrics.minDurationSec}s`);
      }
      if (metrics.maxDurationSec !== null && metrics.maxDurationSec !== undefined && durationSec !== null && durationSec > metrics.maxDurationSec) {
        reasons.push(`时长 > ${metrics.maxDurationSec}s`);
      }

      // 7. Language module (STRICTLY gated by independent master switch)
      const langCfg = r.language || {};
      if (langCfg.enabled) {
        const autoPolicy = langCfg.autoTranslate || 'tag';
        if (langInfo.isAutoTranslated) {
          if (autoPolicy === 'hide') {
            reasons.push('疑似自动机翻');
          } else if (autoPolicy === 'tag') {
            forceTagOnly = true;
          }
        }

        const selected = Array.isArray(langCfg.selected) ? langCfg.selected : [];
        if (langCfg.mode === 'blacklist') {
          if (selected.includes(langInfo.lang)) {
            reasons.push(`排除语种: ${LANG_LABELS[langInfo.lang] || langInfo.lang}`);
          }
        } else {
          // Default whitelist mode: keep only selected languages
          if (!selected.includes(langInfo.lang)) {
            reasons.push(`非目标语种: ${LANG_LABELS[langInfo.lang] || langInfo.lang}`);
          }
        }
      }

      return buildResult(reasons, r.actionMode, matchedHighlight, langInfo, false, forceTagOnly);
    }

    function buildResult(reasons, actionMode, matchedHighlight, langInfo, isVip, forceTagOnly) {
      if (reasons.length > 0) {
        const mode = actionMode === 'dim' || actionMode === 'tag' ? actionMode : 'hide';
        return {
          action: mode,
          reasons,
          matchedHighlight,
          langInfo,
          isVip,
        };
      }
      if (forceTagOnly) {
        return {
          action: 'tag',
          reasons: ['疑似自动机翻'],
          matchedHighlight,
          langInfo,
          isVip,
        };
      }
      return {
        action: 'show',
        reasons: [],
        matchedHighlight,
        langInfo,
        isVip,
      };
    }

    return {
      evaluateCard,
    };
  })();

  // =========================================================================
  // Module 4: Sorter (dual-track lossless CSS order sorting)
  // =========================================================================

  const Sorter = (() => {
    function dailyVelocity(meta) {
      if (!meta || typeof meta.views !== 'number' || !Number.isFinite(meta.views)) return null;
      if (typeof meta.ageHours !== 'number' || !Number.isFinite(meta.ageHours)) return null;
      const days = Math.max(meta.ageHours / 24, 0.25);
      return meta.views / days;
    }

    function metricValue(meta, mode) {
      if (!meta) return null;
      switch (mode) {
        case 'newest':
        case 'oldest':
          return typeof meta.ageHours === 'number' && Number.isFinite(meta.ageHours) ? meta.ageHours : null;
        case 'views_desc':
        case 'views_asc':
          return typeof meta.views === 'number' && Number.isFinite(meta.views) ? meta.views : null;
        case 'duration_desc':
        case 'duration_asc':
          return typeof meta.durationSec === 'number' && Number.isFinite(meta.durationSec) ? meta.durationSec : null;
        case 'velocity_desc':
          return dailyVelocity(meta);
        default:
          return null;
      }
    }

    function computeSortOrder(items, mode) {
      if (!Array.isArray(items) || items.length === 0) return [];
      if (!mode || mode === 'none') {
        return items.map((item, idx) => ({ item, order: idx }));
      }

      const asc = mode === 'newest' || mode === 'views_asc' || mode === 'duration_asc';
      // Note: 'newest' means smaller ageHours comes first (ascending ageHours)
      const indexed = items.map((item, idx) => ({
        item,
        idx,
        val: metricValue(item.meta || item, mode),
      }));

      indexed.sort((a, b) => {
        const aMissing = a.val === null;
        const bMissing = b.val === null;
        if (aMissing && bMissing) return a.idx - b.idx;
        if (aMissing) return 1; // missing values always sink to bottom
        if (bMissing) return -1;
        if (a.val === b.val) return a.idx - b.idx;
        return asc ? a.val - b.val : b.val - a.val;
      });

      return indexed.map((entry, rank) => ({
        item: entry.item,
        order: rank + 1,
        value: entry.val,
      }));
    }

    const activeFlexParents = new Set();

    function clearSort(root) {
      for (const parent of activeFlexParents) {
        if (parent && parent.classList) {
          parent.classList.remove('ysf-sort-flex-col');
        }
      }
      activeFlexParents.clear();

      if (!root) return;
      const orderedEls = root.querySelectorAll('[data-ysf-sorted], ytd-continuation-item-renderer');
      for (const el of orderedEls) {
        el.style.removeProperty('order');
        el.removeAttribute('data-ysf-sorted');
      }
    }

    // Strictly uses CSS `style.order`; never moves DOM nodes.
    function applySort(cardsWithMeta, mode, root) {
      if (!mode || mode === 'none') {
        clearSort(root);
        return;
      }

      // Group cards by their direct parentElement so sibling orders stay coherent
      const groups = new Map();
      for (const entry of cardsWithMeta) {
        if (!entry.el || !entry.el.parentElement) continue;
        const parent = entry.el.parentElement;
        if (!groups.has(parent)) groups.set(parent, []);
        groups.get(parent).push(entry);
      }

      // Reset previously toggled parents no longer in use
      for (const parent of Array.from(activeFlexParents)) {
        if (!groups.has(parent)) {
          parent.classList.remove('ysf-sort-flex-col');
          activeFlexParents.delete(parent);
        }
      }

      for (const [parent, entries] of groups.entries()) {
        const computedDisplay = typeof window !== 'undefined' && window.getComputedStyle
          ? window.getComputedStyle(parent).display
          : '';
        if (computedDisplay === 'block' || computedDisplay === 'flow-root') {
          parent.classList.add('ysf-sort-flex-col');
          activeFlexParents.add(parent);
        }

        const ranked = computeSortOrder(entries, mode);
        for (const r of ranked) {
          r.item.el.style.order = String(r.order);
          r.item.el.setAttribute('data-ysf-sorted', '1');
        }

        // Pin continuation sentinel at the very bottom
        const children = parent.children;
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (child.tagName && child.tagName.toLowerCase() === 'ytd-continuation-item-renderer') {
            child.style.order = CONTINUATION_ORDER;
          }
        }
      }
    }

    return {
      dailyVelocity,
      computeSortOrder,
      applySort,
      clearSort,
    };
  })();

  // =========================================================================
  // Module 5: Store (GM persistence, 400ms debounce, pagehide flush, presets)
  // =========================================================================

  const Store = (() => {
    let config = deepClone(DEFAULT_CONFIG);
    let saveTimer = null;
    let dirty = false;
    let initialized = false;

    function sanitizeConfig(raw) {
      const merged = deepMerge(DEFAULT_CONFIG, isPlainObject(raw) ? raw : {});
      if (!Array.isArray(merged.customPresets)) merged.customPresets = [];
      if (!Array.isArray(merged.rules.language.selected)) {
        merged.rules.language.selected = ['zh-Hans', 'zh-Hant', 'en'];
      }
      if (!Array.isArray(merged.rules.keywords.block)) merged.rules.keywords.block = [];
      if (!Array.isArray(merged.rules.keywords.highlight)) merged.rules.keywords.highlight = [];
      if (!Array.isArray(merged.rules.channels.vip)) merged.rules.channels.vip = [];
      if (!Array.isArray(merged.rules.channels.blacklist)) merged.rules.channels.blacklist = [];
      merged.rules.metrics.minViews = toNumOrNull(merged.rules.metrics.minViews);
      merged.rules.metrics.maxViews = toNumOrNull(merged.rules.metrics.maxViews);
      merged.rules.metrics.minAgeHours = toNumOrNull(merged.rules.metrics.minAgeHours);
      merged.rules.metrics.maxAgeHours = toNumOrNull(merged.rules.metrics.maxAgeHours);
      merged.rules.metrics.minDurationSec = toNumOrNull(merged.rules.metrics.minDurationSec);
      merged.rules.metrics.maxDurationSec = toNumOrNull(merged.rules.metrics.maxDurationSec);
      return merged;
    }

    function readRaw() {
      try {
        if (typeof GM_getValue === 'function') {
          const v = GM_getValue(STORAGE_KEY, null);
          if (v && typeof v === 'string') return JSON.parse(v);
          if (isPlainObject(v)) return v;
        }
      } catch (_err) {
        // ignore
      }
      return null;
    }

    function writeRawNow() {
      if (!dirty) return;
      dirty = false;
      try {
        if (typeof GM_setValue === 'function') {
          GM_setValue(STORAGE_KEY, JSON.stringify(config));
        }
      } catch (_err) {
        // ignore
      }
    }

    function scheduleSave() {
      dirty = true;
      if (saveTimer !== null) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        writeRawNow();
      }, 400);
    }

    function flush() {
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      writeRawNow();
    }

    function load() {
      if (!initialized) {
        initialized = true;
        config = sanitizeConfig(readRaw());
        if (typeof window !== 'undefined') {
          window.addEventListener('pagehide', flush, { capture: true });
        }
      }
      return config;
    }

    function get() {
      return initialized ? config : load();
    }

    function update(mutator) {
      const cfg = get();
      if (typeof mutator === 'function') {
        mutator(cfg);
      } else if (isPlainObject(mutator)) {
        config = sanitizeConfig(deepMerge(cfg, mutator));
      }
      scheduleSave();
      return config;
    }

    function reset() {
      config = deepClone(DEFAULT_CONFIG);
      scheduleSave();
      return config;
    }

    function getAllPresets() {
      const cfg = get();
      return [
        ...PRESETS.map((p) => ({ ...p, builtIn: true })),
        ...cfg.customPresets.map((p) => ({ ...p, builtIn: false })),
      ];
    }

    function applyPreset(presetId) {
      const found = getAllPresets().find((p) => p.id === presetId);
      if (!found) return false;
      const cfg = get();
      const nextRules = deepMerge(cfg.rules, (found.patch && found.patch.rules) || found.rules || {});
      cfg.rules = sanitizeConfig({ rules: nextRules }).rules;
      cfg.activePresetId = presetId;
      scheduleSave();
      return true;
    }

    function saveCustomPreset(name) {
      const trimmed = String(name || '').trim();
      if (!trimmed) return null;
      const cfg = get();
      const preset = {
        id: `custom_${Date.now()}`,
        name: trimmed,
        patch: { rules: deepClone(cfg.rules) },
      };
      cfg.customPresets.push(preset);
      cfg.activePresetId = preset.id;
      scheduleSave();
      return preset;
    }

    function deleteCustomPreset(id) {
      const cfg = get();
      const before = cfg.customPresets.length;
      cfg.customPresets = cfg.customPresets.filter((p) => p.id !== id);
      if (cfg.activePresetId === id) cfg.activePresetId = 'minimal_clean';
      if (cfg.customPresets.length !== before) scheduleSave();
    }

    function exportJson() {
      return JSON.stringify(get(), null, 2);
    }

    function importJson(jsonStr) {
      const parsed = JSON.parse(String(jsonStr || ''));
      if (!isPlainObject(parsed)) {
        throw new Error('JSON 根结构必须是对象');
      }
      config = sanitizeConfig(parsed);
      scheduleSave();
      return config;
    }

    return {
      load,
      get,
      update,
      reset,
      flush,
      getAllPresets,
      applyPreset,
      saveCustomPreset,
      deleteCustomPreset,
      exportJson,
      importJson,
      sanitizeConfig,
    };
  })();

  // =========================================================================
  // Module 1: Adapter (read-only fetch intercept + ytInitialData + DOM fallback)
  // =========================================================================

  const Adapter = (() => {
    const videoCache = new Map();
    const FETCH_HOOK_FLAG = '__ysfFetchHooked__';
    let onDataIngested = null;

    function getPageWindow() {
      return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    }

    function setCacheEntry(videoId, patch) {
      if (!videoId || typeof videoId !== 'string') return;
      if (videoCache.size >= VIDEO_CACHE_LIMIT && !videoCache.has(videoId)) {
        const firstKey = videoCache.keys().next().value;
        if (firstKey !== undefined) videoCache.delete(firstKey);
      }
      const prev = videoCache.get(videoId) || { videoId };
      const next = { ...prev };
      for (const k of Object.keys(patch)) {
        const val = patch[k];
        if (val !== null && val !== undefined && val !== '') {
          next[k] = val;
        }
      }
      videoCache.set(videoId, next);
    }

    function textFromRunObj(obj) {
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      if (typeof obj.simpleText === 'string') return obj.simpleText;
      if (typeof obj.content === 'string') return obj.content;
      if (Array.isArray(obj.runs)) {
        return obj.runs.map((r) => (r && typeof r.text === 'string' ? r.text : '')).join('');
      }
      return '';
    }

    function extractSnippetFromRenderer(node) {
      if (node.descriptionSnippet) {
        const t = textFromRunObj(node.descriptionSnippet);
        if (t) return t;
      }
      if (Array.isArray(node.detailedMetadataSnippets)) {
        const parts = node.detailedMetadataSnippets
          .map((s) => textFromRunObj(s && s.snippetText))
          .filter(Boolean);
        if (parts.length) return parts.join(' ');
      }
      return '';
    }

    function extractWatchedPercent(node) {
      const overlays = node.thumbnailOverlays;
      if (Array.isArray(overlays)) {
        for (const ov of overlays) {
          const resume = ov && ov.thumbnailOverlayResumePlaybackRenderer;
          if (resume && typeof resume.percentDurationWatched === 'number') {
            return resume.percentDurationWatched;
          }
        }
      }
      // Newer lockupViewModel progress bar path
      const contentOverlays = node.contentImage && node.contentImage.thumbnailViewModel && node.contentImage.thumbnailViewModel.overlays;
      if (Array.isArray(contentOverlays)) {
        for (const ov of contentOverlays) {
          const pb = ov && ov.thumbnailOverlayProgressBarViewModel;
          if (pb && typeof pb.startPercent === 'number') {
            return pb.startPercent;
          }
        }
      }
      return null;
    }

    function extractBadgesText(node) {
      const parts = [];
      if (Array.isArray(node.badges)) {
        for (const b of node.badges) {
          const label = b && b.metadataBadgeRenderer && (b.metadataBadgeRenderer.label || b.metadataBadgeRenderer.style);
          if (label) parts.push(label);
        }
      }
      if (Array.isArray(node.thumbnailOverlays)) {
        for (const ov of node.thumbnailOverlays) {
          const ts = ov && ov.thumbnailOverlayTimeStatusRenderer;
          if (ts) {
            if (ts.style) parts.push(ts.style);
            const t = textFromRunObj(ts.text);
            if (t) parts.push(t);
          }
        }
      }
      return parts.join(' ');
    }

    function extractVideoRenderer(node) {
      const videoId = node.videoId;
      if (!videoId || typeof videoId !== 'string') return;
      const title = textFromRunObj(node.title);
      const ownerRun = (node.ownerText && node.ownerText.runs && node.ownerText.runs[0])
        || (node.shortBylineText && node.shortBylineText.runs && node.shortBylineText.runs[0])
        || (node.longBylineText && node.longBylineText.runs && node.longBylineText.runs[0]);
      const channelName = ownerRun ? ownerRun.text || '' : textFromRunObj(node.ownerText || node.shortBylineText);
      const channelId = (ownerRun && ownerRun.navigationEndpoint && ownerRun.navigationEndpoint.browseEndpoint && ownerRun.navigationEndpoint.browseEndpoint.browseId) || '';
      const description = extractSnippetFromRenderer(node);
      const viewText = textFromRunObj(node.viewCountText) || textFromRunObj(node.shortViewCountText);
      const ageText = textFromRunObj(node.publishedTimeText);
      const lengthText = textFromRunObj(node.lengthText);
      const badgeText = extractBadgesText(node);
      const durInfo = Parser.parseDurationSec(`${lengthText} ${badgeText}`);

      const views = Parser.parseViews(viewText);
      const ageHours = Parser.parseAgeHours(ageText);
      const percentWatched = extractWatchedPercent(node);

      setCacheEntry(videoId, {
        title,
        channelName,
        channelId,
        description,
        views,
        viewText,
        ageHours,
        ageText,
        durationSec: durInfo.seconds,
        isLive: durInfo.isLive,
        isPremiere: durInfo.isPremiere,
        isShort: durInfo.isShort,
        percentWatched,
      });
    }

    function extractReelOrShorts(node) {
      const videoId = node.videoId || node.entityId;
      if (!videoId || typeof videoId !== 'string') return;
      const title = textFromRunObj(node.headline) || (node.overlayMetadata && textFromRunObj(node.overlayMetadata.primaryText)) || '';
      const viewText = textFromRunObj(node.viewCountText) || (node.overlayMetadata && textFromRunObj(node.overlayMetadata.secondaryText)) || '';
      setCacheEntry(videoId, {
        title,
        views: Parser.parseViews(viewText),
        viewText,
        isShort: true,
      });
    }

    function extractLockupViewModel(node) {
      const contentId = node.contentId;
      if (!contentId || typeof contentId !== 'string' || node.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST') return;
      const metaVM = node.metadata && node.metadata.lockupMetadataViewModel;
      const title = (metaVM && metaVM.title && metaVM.title.content) || '';
      let channelName = '';
      let viewText = '';
      let ageText = '';
      const rows = metaVM && metaVM.metadata && metaVM.metadata.contentMetadataViewModel && metaVM.metadata.contentMetadataViewModel.metadataRows;
      if (Array.isArray(rows)) {
        const metaParts = [];
        for (let i = 0; i < rows.length; i++) {
          const parts = Array.isArray(rows[i].metadataParts) ? rows[i].metadataParts : [];
          for (const p of parts) {
            const c = p && p.text && p.text.content;
            if (!c) continue;
            if (i === 0 && !channelName) channelName = c;
            else metaParts.push(c);
          }
        }
        const joined = metaParts.join(' • ');
        viewText = joined;
        ageText = joined;
      }

      let durationText = '';
      const overlays = node.contentImage && node.contentImage.thumbnailViewModel && node.contentImage.thumbnailViewModel.overlays;
      if (Array.isArray(overlays)) {
        for (const ov of overlays) {
          const badges = ov && ov.thumbnailOverlayBadgeViewModel && ov.thumbnailOverlayBadgeViewModel.thumbnailBadges;
          if (Array.isArray(badges)) {
            for (const b of badges) {
              const t = b && b.thumbnailBadgeViewModel && b.thumbnailBadgeViewModel.text;
              if (t) durationText += ` ${t}`;
            }
          }
        }
      }

      const durInfo = Parser.parseDurationSec(durationText);
      const percentWatched = extractWatchedPercent(node);

      setCacheEntry(contentId, {
        title,
        channelName,
        views: Parser.parseViews(viewText),
        viewText,
        ageHours: Parser.parseAgeHours(ageText),
        ageText,
        durationSec: durInfo.seconds,
        isLive: durInfo.isLive,
        isPremiere: durInfo.isPremiere,
        isShort: durInfo.isShort,
        percentWatched,
      });
    }

    function ingestApiData(root) {
      if (!root || typeof root !== 'object') return;
      const beforeSize = videoCache.size;
      const stack = [{ node: root, depth: 0 }];
      const MAX_DEPTH = 40;
      let visited = 0;
      const MAX_NODES = 25000;

      while (stack.length > 0 && visited < MAX_NODES) {
        const { node, depth } = stack.pop();
        if (!node || typeof node !== 'object' || depth > MAX_DEPTH) continue;
        visited++;

        if (Array.isArray(node)) {
          for (let i = node.length - 1; i >= 0; i--) {
            if (node[i] && typeof node[i] === 'object') {
              stack.push({ node: node[i], depth: depth + 1 });
            }
          }
          continue;
        }

        if (node.videoRenderer) extractVideoRenderer(node.videoRenderer);
        if (node.compactVideoRenderer) extractVideoRenderer(node.compactVideoRenderer);
        if (node.gridVideoRenderer) extractVideoRenderer(node.gridVideoRenderer);
        if (node.playlistVideoRenderer) extractVideoRenderer(node.playlistVideoRenderer);
        if (node.reelItemRenderer) extractReelOrShorts(node.reelItemRenderer);
        if (node.shortsLockupViewModel) extractReelOrShorts(node.shortsLockupViewModel);
        if (node.lockupViewModel) extractLockupViewModel(node.lockupViewModel);

        const keys = Object.keys(node);
        for (let i = keys.length - 1; i >= 0; i--) {
          const val = node[keys[i]];
          if (val && typeof val === 'object') {
            stack.push({ node: val, depth: depth + 1 });
          }
        }
      }

      if (videoCache.size !== beforeSize && typeof onDataIngested === 'function') {
        onDataIngested();
      }
    }

    function installInterceptors(callback) {
      onDataIngested = callback;
      const pw = getPageWindow();

      // 1. Parse ytInitialData if already present
      try {
        if (pw.ytInitialData) ingestApiData(pw.ytInitialData);
      } catch (_err) {
        // ignore
      }

      // 2. Read-only fetch clone intercept (never mutates response JSON)
      try {
        if (typeof pw.fetch === 'function' && !pw.fetch[FETCH_HOOK_FLAG]) {
          const origFetch = pw.fetch.bind(pw);
          const wrapped = function (...args) {
            const urlStr = typeof args[0] === 'string'
              ? args[0]
              : (args[0] && typeof args[0].url === 'string' ? args[0].url : '');
            const promise = origFetch(...args);
            if (/\/youtubei\/v1\/(search|browse|next)(\?|$)/.test(urlStr)) {
              promise
                .then((res) => {
                  try {
                    if (res && res.ok && typeof res.clone === 'function') {
                      res.clone().json().then((json) => {
                        ingestApiData(json);
                      }).catch(() => {});
                    }
                  } catch (_e) {
                    // ignore
                  }
                })
                .catch(() => {});
            }
            return promise;
          };
          wrapped[FETCH_HOOK_FLAG] = true;
          pw.fetch = wrapped;
        }
      } catch (_err) {
        // ignore
      }

      // 3. YouTube SPA page data event
      window.addEventListener('yt-page-data-updated', (e) => {
        try {
          const resp = e && e.detail && e.detail.pageData && e.detail.pageData.response;
          if (resp) ingestApiData(resp);
          else if (pw.ytInitialData) ingestApiData(pw.ytInitialData);
        } catch (_err) {
          // ignore
        }
      });

      document.addEventListener('DOMContentLoaded', () => {
        try {
          if (pw.ytInitialData) ingestApiData(pw.ytInitialData);
        } catch (_err) {
          // ignore
        }
      }, { once: true });
    }

    function getPageType(href = location.href) {
      let path = '/';
      try {
        path = new URL(href).pathname;
      } catch (_err) {
        path = location.pathname;
      }
      if (path === '/results') return 'search';
      if (path === '/' || path === '') return 'home';
      if (path === '/watch') return 'watch';
      if (path.startsWith('/feed/subscriptions')) return 'subscriptions';
      if (
        path.startsWith('/@') ||
        path.startsWith('/channel/') ||
        path.startsWith('/c/') ||
        path.startsWith('/user/')
      ) {
        return 'channel';
      }
      return 'other';
    }

    function getActivePageRoot(pageType = getPageType()) {
      const pm = document.querySelector('ytd-page-manager');
      if (!pm) return null;

      const wantedTag = pageType === 'search'
        ? 'ytd-search'
        : pageType === 'watch'
          ? 'ytd-watch-flexy'
          : 'ytd-browse';

      let fallbackVisible = null;
      const children = pm.children;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child.hasAttribute('hidden')) continue;
        const tag = child.tagName.toLowerCase();
        if (tag === wantedTag) return child;
        if (!fallbackVisible) fallbackVisible = child;
      }
      return fallbackVisible;
    }

    function getScanScope(pageType = getPageType()) {
      const activeRoot = getActivePageRoot(pageType);
      if (!activeRoot) return null;
      if (pageType === 'watch') {
        return (
          activeRoot.querySelector('ytd-watch-next-secondary-results-renderer') ||
          activeRoot.querySelector('#related') ||
          null
        );
      }
      return activeRoot;
    }

    function extractVideoIdFromHref(href) {
      if (!href) return '';
      const wm = href.match(/[?&]v=([A-Za-z0-9_-]{11})/);
      if (wm) return wm[1];
      const sm = href.match(/\/shorts\/([A-Za-z0-9_-]{11})/);
      if (sm) return sm[1];
      return '';
    }

    function isAdSlot(el) {
      const tag = el.tagName.toLowerCase();
      if (
        tag === 'ytd-ad-slot-renderer' ||
        tag === 'ytd-in-feed-ad-layout-renderer' ||
        tag === 'ytd-promoted-sparkles-web-renderer' ||
        tag === 'ytd-promoted-video-renderer' ||
        tag === 'ytd-display-ad-renderer' ||
        tag === 'ytd-banner-promo-renderer' ||
        tag === 'ytd-statement-banner-renderer' ||
        tag === 'ytd-search-pyv-renderer'
      ) {
        return true;
      }
      if (tag === 'ytd-rich-item-renderer') {
        if (
          el.querySelector(
            'ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-promoted-sparkles-web-renderer, ytd-display-ad-renderer'
          )
        ) {
          return true;
        }
      }
      return false;
    }

    function isShortsShelf(el) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'ytd-reel-shelf-renderer') return true;
      if (tag === 'ytd-rich-shelf-renderer') {
        if (el.hasAttribute('is-shorts')) return true;
        const titleEl = el.querySelector('#title-text, #title');
        if (titleEl && /\bshorts\b/i.test(titleEl.textContent || '')) return true;
      }
      if (tag === 'grid-shelf-view-model') {
        if (el.querySelector('ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, a[href*="/shorts/"]')) {
          return true;
        }
      }
      return false;
    }

    const CARD_SELECTOR = [
      'ytd-video-renderer',
      'ytd-rich-item-renderer',
      'ytd-compact-video-renderer',
      'ytd-grid-video-renderer',
      'yt-lockup-view-model',
      'ytd-radio-renderer',
      'ytd-compact-radio-renderer',
      'ytd-playlist-renderer',
      'ytd-compact-playlist-renderer',
      'ytd-channel-renderer',
      'ytd-reel-shelf-renderer',
      'ytd-rich-shelf-renderer',
      'grid-shelf-view-model',
      'ytd-shelf-renderer',
      'ytd-horizontal-card-list-renderer',
      'ytd-exploratory-results-renderer',
      'ytd-ad-slot-renderer',
      'ytd-in-feed-ad-layout-renderer',
      'ytd-promoted-sparkles-web-renderer',
      'ytd-promoted-video-renderer',
      'ytd-display-ad-renderer',
      'ytd-banner-promo-renderer',
      'ytd-statement-banner-renderer',
      'ytd-search-pyv-renderer',
    ].join(',');

    function normalizeCardSlot(el) {
      // Never wrap shelf-level items into unrelated parents; prefer outermost ytd-rich-item-renderer for nested lockups
      const richParent = el.parentElement && el.parentElement.closest('ytd-rich-item-renderer');
      if (richParent) return richParent;
      return el;
    }

    function collectCards(scope) {
      if (!scope) return [];
      const rawNodes = scope.querySelectorAll(CARD_SELECTOR);
      const seen = new Set();
      const result = [];

      for (let i = 0; i < rawNodes.length; i++) {
        const el = normalizeCardSlot(rawNodes[i]);
        if (seen.has(el)) continue;
        // Skip nodes that sit inside another already-collected video/chapter/shelf/ad/rich-item container
        if (
          el.parentElement &&
          el.parentElement.closest(
            'ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-expandable-metadata-renderer, yt-lockup-view-model, ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], grid-shelf-view-model, ytd-shelf-renderer, ytd-horizontal-card-list-renderer, ytd-ad-slot-renderer, ytd-rich-item-renderer'
          )
        ) {
          continue;
        }
        seen.add(el);
        result.push(el);
      }
      return result;
    }

    function extractCardKind(el) {
      const tag = el.tagName.toLowerCase();
      if (isAdSlot(el)) return 'ad';
      if (isShortsShelf(el)) return 'short';
      if (tag === 'ytd-radio-renderer' || tag === 'ytd-compact-radio-renderer') return 'mix';
      if (tag === 'ytd-playlist-renderer' || tag === 'ytd-compact-playlist-renderer') return 'playlist';
      if (tag === 'ytd-channel-renderer') return 'channel';
      if (
        tag === 'ytd-shelf-renderer' ||
        tag === 'ytd-horizontal-card-list-renderer' ||
        tag === 'ytd-exploratory-results-renderer' ||
        tag === 'ytd-rich-shelf-renderer'
      ) {
        return 'shelf';
      }

      const mainLink = el.querySelector('a#thumbnail, a#video-title, a.ytLockupMetadataViewModelTitle, a.yt-lockup-metadata-view-model__title, a[href*="/watch?"], a[href*="/shorts/"], a[href*="/playlist?"]');
      const href = (mainLink && mainLink.getAttribute('href')) || '';
      if (href.includes('/shorts/') || el.querySelector('ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2')) {
        return 'short';
      }
      if (href.includes('start_radio=1') || /[?&]list=RD/.test(href)) {
        return 'mix';
      }
      if (href.includes('/playlist?list=') && !href.includes('/watch?')) {
        return 'playlist';
      }
      return 'video';
    }

    function extractCardMeta(el) {
      const kind = extractCardKind(el);
      const linkEl = el.querySelector('a#video-title, a.ytLockupMetadataViewModelTitle, a.yt-lockup-metadata-view-model__title, a#thumbnail, a[href*="/watch?"], a[href*="/shorts/"]');
      const href = (linkEl && linkEl.getAttribute('href')) || '';
      const fullUrl = href ? (href.startsWith('http') ? href : `https://www.youtube.com${href}`) : '';
      const videoId = extractVideoIdFromHref(href);

      const cached = videoId ? videoCache.get(videoId) : null;

      // DOM fallback: title
      const titleEl = el.querySelector(
        '#video-title, h3.ytLockupMetadataViewModelHeadingReset a, h3.yt-lockup-metadata-view-model__heading-reset a, h3 a, .ytLockupMetadataViewModelTitle, .yt-lockup-metadata-view-model__title'
      );
      const domTitle = normalizeText(
        (titleEl && (titleEl.textContent || titleEl.getAttribute('title') || titleEl.getAttribute('aria-label'))) || ''
      );

      // DOM fallback: channel name & id
      const chanEl = el.querySelector(
        'ytd-channel-name a, #channel-name a, ytd-channel-name #text, .ytContentMetadataViewModelMetadataRow:first-child a, .ytContentMetadataViewModelMetadataRow:first-child span, .yt-content-metadata-view-model__metadata-row:first-child a, .yt-content-metadata-view-model__metadata-row:first-child span'
      );
      const domChannelName = normalizeText((chanEl && chanEl.textContent) || '');
      const chanHref = (chanEl && chanEl.getAttribute && chanEl.getAttribute('href')) || '';
      const domChannelId = chanHref
        ? (chanHref.match(/\/channel\/([A-Za-z0-9_-]+)/)?.[1] || chanHref.match(/\/(@[^/?#]+)/)?.[1] || '')
        : '';

      // DOM fallback: description snippet
      const descEl = el.querySelector('.metadata-snippet-text, .metadata-snippet-text-navigation, #description-text');
      const domDesc = normalizeText((descEl && descEl.textContent) || '');

      // DOM fallback: metadata line (views & relative age)
      const metaNodes = el.querySelectorAll(
        '#metadata-line span, .ytContentMetadataViewModelMetadataText, .ytContentMetadataViewModelMetadataRow:not(:first-child) span, .yt-content-metadata-view-model__metadata-text, .yt-content-metadata-view-model-wiz__metadata-text'
      );
      const metaParts = [];
      for (let i = 0; i < metaNodes.length; i++) {
        const t = normalizeText(metaNodes[i].textContent);
        if (t && t !== '•' && t !== '·') metaParts.push(t);
      }
      const metaJoined = metaParts.join(' • ');

      let domViews = null;
      let domAge = null;
      for (const part of metaParts) {
        if (domAge === null) {
          const parsedAge = Parser.parseAgeHours(part);
          if (parsedAge !== null) {
            domAge = parsedAge;
            continue;
          }
        }
        if (domViews === null) {
          const parsedViews = Parser.parseViews(part);
          if (parsedViews !== null) {
            domViews = parsedViews;
          }
        }
      }
      if (domAge === null && metaJoined) {
        domAge = Parser.parseAgeHours(metaJoined);
      }

      // DOM fallback: duration / live / premiere badge
      const badgeEl = el.querySelector(
        'ytd-thumbnail-overlay-time-status-renderer #text, ytd-thumbnail-overlay-time-status-renderer, badge-shape .badge-shape-wiz__text, .ytBadgeShapeText, .yt-badge-shape__text, .badge-style-type-live-now-alternate'
      );
      const badgeText = normalizeText((badgeEl && badgeEl.textContent) || '');
      const durInfo = Parser.parseDurationSec(badgeText);

      // DOM fallback: watched progress bar
      const progEl = el.querySelector(
        'ytd-thumbnail-overlay-resume-playback-renderer #progress, .ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment'
      );
      let domWatched = null;
      if (progEl && progEl.style && progEl.style.width) {
        const wm = progEl.style.width.match(/([0-9.]+)\s*%/);
        if (wm) domWatched = parseFloat(wm[1]);
      }

      return {
        kind,
        videoId,
        url: fullUrl,
        title: (cached && cached.title) || domTitle,
        channelName: (cached && cached.channelName) || domChannelName,
        channelId: (cached && cached.channelId) || domChannelId,
        description: (cached && cached.description) || domDesc,
        views: cached && typeof cached.views === 'number' ? cached.views : domViews,
        ageHours: cached && typeof cached.ageHours === 'number' ? cached.ageHours : domAge,
        durationSec: cached && typeof cached.durationSec === 'number' ? cached.durationSec : durInfo.seconds,
        isLive: Boolean((cached && cached.isLive) || durInfo.isLive),
        isPremiere: Boolean((cached && cached.isPremiere) || durInfo.isPremiere),
        isShort: Boolean(kind === 'short' || (cached && cached.isShort) || durInfo.isShort),
        percentWatched: cached && typeof cached.percentWatched === 'number' ? cached.percentWatched : domWatched,
      };
    }

    function resolveBadgeHost(el) {
      if (!el || typeof el.querySelector !== 'function') return el;
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      let selectors = [];
      if (tag === 'ytd-rich-item-renderer') {
        selectors = [
          '.ytLockupMetadataViewModelTextContainer',
          '.yt-lockup-metadata-view-model__text-container',
          '.yt-lockup-metadata-view-model-wiz__text-container',
          '.ytLockupViewModelMetadata',
          '.yt-lockup-view-model__metadata',
          '.yt-lockup-view-model-wiz__metadata',
          '#details #meta',
          '#details',
          '#content',
          'yt-lockup-view-model',
        ];
      } else if (tag === 'ytd-video-renderer') {
        selectors = ['#meta', '.text-wrapper'];
      } else if (tag === 'yt-lockup-view-model' || tag === 'ytd-compact-video-renderer') {
        selectors = [
          '.ytLockupMetadataViewModelTextContainer',
          '.yt-lockup-metadata-view-model__text-container',
          '.yt-lockup-metadata-view-model-wiz__text-container',
          '.ytLockupViewModelMetadata',
          '.yt-lockup-view-model__metadata',
          '.yt-lockup-view-model-wiz__metadata',
          '.details',
          '#metadata',
        ];
      } else {
        selectors = ['#meta', '#details', '.details', '#metadata'];
      }
      for (let i = 0; i < selectors.length; i++) {
        const hit = el.querySelector(selectors[i]);
        if (hit) return hit;
      }
      return el;
    }

    function getCacheSize() {
      return videoCache.size;
    }

    return {
      installInterceptors,
      ingestApiData,
      getPageType,
      getActivePageRoot,
      getScanScope,
      collectCards,
      extractCardMeta,
      resolveBadgeHost,
      getCacheSize,
    };
  })();

  // =========================================================================
  // Module 6: UI (strict Trusted Types, ZERO unsafe HTML string injection)
  // =========================================================================

  function createEl(tag, props, children) {
    const el = document.createElement(tag);
    if (props) {
      for (const k of Object.keys(props)) {
        const v = props[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'className') {
          el.className = v;
        } else if (k === 'text') {
          el.textContent = String(v);
        } else if (k === 'dataset' && isPlainObject(v)) {
          for (const dk of Object.keys(v)) {
            el.dataset[dk] = String(v[dk]);
          }
        } else if (k.startsWith('on') && typeof v === 'function') {
          el.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (k === 'checked' || k === 'disabled' || k === 'selected') {
          el[k] = Boolean(v);
        } else if (k === 'value') {
          el.value = String(v);
        } else {
          el.setAttribute(k, v === true ? '' : String(v));
        }
      }
    }
    if (Array.isArray(children)) {
      for (const child of children) {
        if (child === null || child === undefined || child === false) continue;
        if (typeof child === 'string' || typeof child === 'number') {
          el.appendChild(document.createTextNode(String(child)));
        } else {
          el.appendChild(child);
        }
      }
    }
    return el;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  const STYLES_CSS = `
:root {
  --ysf-bg: #f8f9fa;
  --ysf-bg-elev: #ffffff;
  --ysf-border: rgba(15, 23, 42, 0.14);
  --ysf-text: #0f172a;
  --ysf-muted: #475569;
  --ysf-accent: #065fd4;
  --ysf-accent-soft: rgba(6, 95, 212, 0.12);
  --ysf-danger: #c62828;
  --ysf-warn: #b45309;
  --ysf-ok: #15803d;
  --ysf-chip-bg: rgba(15, 23, 42, 0.06);
  --ysf-shadow: 0 8px 28px rgba(15, 23, 42, 0.16);
}
html[dark] {
  --ysf-bg: #181818;
  --ysf-bg-elev: #212121;
  --ysf-border: rgba(255, 255, 255, 0.14);
  --ysf-text: #f1f1f1;
  --ysf-muted: #aaaaaa;
  --ysf-accent: #3ea6ff;
  --ysf-accent-soft: rgba(62, 166, 255, 0.16);
  --ysf-danger: #ff6b6b;
  --ysf-warn: #fbbf24;
  --ysf-ok: #4ade80;
  --ysf-chip-bg: rgba(255, 255, 255, 0.08);
  --ysf-shadow: 0 10px 32px rgba(0, 0, 0, 0.55);
}

.ysf-sort-flex-col {
  display: flex !important;
  flex-direction: column !important;
}

.ysf-card-hidden {
  display: none !important;
}

.ysf-card-dim {
  opacity: 0.24 !important;
  filter: grayscale(0.6);
  transition: opacity 0.16s ease, filter 0.16s ease;
}
.ysf-card-dim:hover {
  opacity: 1 !important;
  filter: none;
}

.ysf-card-highlight {
  outline: 2px solid var(--ysf-accent) !important;
  outline-offset: 2px;
  border-radius: 10px;
}

.ysf-preview-match {
  outline: 2px dashed var(--ysf-warn) !important;
  outline-offset: 2px;
  background-color: rgba(251, 191, 36, 0.08) !important;
  border-radius: 10px;
}

.ysf-badge-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  margin-top: 4px;
  margin-bottom: 2px;
  font-size: 11px;
  line-height: 1.3;
  z-index: 2;
  position: relative;
}

.ysf-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--ysf-chip-bg);
  color: var(--ysf-muted);
  border: 1px solid var(--ysf-border);
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}
.ysf-badge-warn {
  color: var(--ysf-warn);
  border-color: rgba(251, 191, 36, 0.45);
  background: rgba(251, 191, 36, 0.12);
}
.ysf-badge-vip {
  color: var(--ysf-ok);
  border-color: rgba(74, 222, 128, 0.45);
  background: rgba(74, 222, 128, 0.12);
}

.ysf-card-actions {
  position: relative;
  display: inline-flex;
  gap: 4px;
  margin-left: auto;
  opacity: 0;
  transition: opacity 0.12s ease;
}
ytd-video-renderer:hover .ysf-card-actions,
ytd-rich-item-renderer:hover .ysf-card-actions,
ytd-compact-video-renderer:hover .ysf-card-actions,
ytd-grid-video-renderer:hover .ysf-card-actions,
yt-lockup-view-model:hover .ysf-card-actions,
.ysf-badge-wrap:hover .ysf-card-actions {
  opacity: 1;
}

.ysf-mini-btn {
  font: inherit;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  border: 1px solid var(--ysf-border);
  background: var(--ysf-bg-elev);
  color: var(--ysf-text);
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.ysf-mini-btn:hover {
  background: var(--ysf-accent-soft);
  border-color: var(--ysf-accent);
}
.ysf-mini-btn-danger:hover {
  color: var(--ysf-danger);
  border-color: var(--ysf-danger);
}

#ysf-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  margin: 8px 12px 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--ysf-border);
  background: var(--ysf-bg);
  color: var(--ysf-text);
  font-family: "YouTube Sans", "Roboto", system-ui, -apple-system, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  z-index: 20;
  position: relative;
  box-sizing: border-box;
}
#ysf-toolbar.ysf-collapsed .ysf-tb-body {
  display: none;
}
.ysf-tb-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
}
.ysf-brand {
  font-weight: 700;
  color: var(--ysf-text);
  margin-right: 4px;
  white-space: nowrap;
}
.ysf-select,
.ysf-btn,
.ysf-chip,
.ysf-input,
.ysf-textarea {
  font: inherit;
  font-size: 12px;
  color: var(--ysf-text);
  background: var(--ysf-bg-elev);
  border: 1px solid var(--ysf-border);
  border-radius: 6px;
  padding: 4px 8px;
  box-sizing: border-box;
}
.ysf-btn, .ysf-chip {
  cursor: pointer;
  white-space: nowrap;
}
.ysf-btn:hover, .ysf-chip:hover {
  border-color: var(--ysf-accent);
}
.ysf-chip {
  border-radius: 999px;
  padding: 3px 9px;
  background: var(--ysf-chip-bg);
}
.ysf-chip-active {
  background: var(--ysf-accent-soft);
  border-color: var(--ysf-accent);
  color: var(--ysf-accent);
  font-weight: 600;
}
.ysf-counter {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--ysf-bg-elev);
  border: 1px solid var(--ysf-border);
  color: var(--ysf-text);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  white-space: nowrap;
}
.ysf-counter:hover {
  border-color: var(--ysf-accent);
}
.ysf-banner {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(251, 191, 36, 0.45);
  background: rgba(251, 191, 36, 0.12);
  color: var(--ysf-text);
}

#ysf-drawer {
  position: fixed;
  top: 56px;
  right: 0;
  bottom: 0;
  width: 390px;
  max-width: 96vw;
  display: flex;
  flex-direction: column;
  background: var(--ysf-bg-elev);
  color: var(--ysf-text);
  border-left: 1px solid var(--ysf-border);
  box-shadow: var(--ysf-shadow);
  z-index: 9999;
  font-family: "YouTube Sans", "Roboto", system-ui, -apple-system, sans-serif;
  font-size: 13px;
  transform: translateX(102%);
  transition: transform 0.18s ease;
}
#ysf-drawer.ysf-open {
  transform: translateX(0);
}
.ysf-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--ysf-border);
}
.ysf-drawer-title {
  font-size: 14px;
  font-weight: 700;
}
.ysf-tabs {
  display: flex;
  border-bottom: 1px solid var(--ysf-border);
  background: var(--ysf-bg);
}
.ysf-tab {
  flex: 1 1 0;
  padding: 8px 6px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--ysf-muted);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
}
.ysf-tab-active {
  color: var(--ysf-accent);
  border-bottom-color: var(--ysf-accent);
}
.ysf-drawer-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 12px 14px 24px 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ysf-section {
  border: 1px solid var(--ysf-border);
  border-radius: 8px;
  padding: 10px 12px;
  background: var(--ysf-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ysf-section-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ysf-text);
}
.ysf-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ysf-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.ysf-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--ysf-muted);
}
.ysf-textarea {
  width: 100%;
  min-height: 70px;
  resize: vertical;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
.ysf-chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ysf-hidden-item {
  border: 1px solid var(--ysf-border);
  border-radius: 6px;
  padding: 8px;
  background: var(--ysf-bg-elev);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ysf-hidden-link {
  color: var(--ysf-text);
  text-decoration: none;
  font-weight: 600;
  font-size: 12px;
  line-height: 1.35;
}
.ysf-hidden-link:hover {
  color: var(--ysf-accent);
  text-decoration: underline;
}
.ysf-note {
  font-size: 11px;
  color: var(--ysf-muted);
  line-height: 1.4;
}
.ysf-toast {
  position: fixed;
  bottom: 20px;
  right: 20px;
  padding: 8px 14px;
  border-radius: 8px;
  background: var(--ysf-bg-elev);
  color: var(--ysf-text);
  border: 1px solid var(--ysf-accent);
  box-shadow: var(--ysf-shadow);
  font-size: 12px;
  z-index: 10000;
}

@media (prefers-reduced-motion: reduce) {
  #ysf-drawer,
  .ysf-card-dim,
  .ysf-card-actions {
    transition: none !important;
  }
}
`;

  function bootstrap() {
    const config = Store.load();

    const state = {
      pageType: Adapter.getPageType(),
      lastHref: location.href,
      drawerOpen: false,
      activeTab: 'general', // 'general' | 'language' | 'channels' | 'hidden'
      configEpoch: 1,
      cardEvalCache: new WeakMap(), // el -> { epoch, metaSig, result }
      hiddenItems: [],
      keptCount: 0,
      hiddenCount: 0,
      rafPending: false,
      sessionAllowIds: new Set(),
      zeroMatchStreak: 0,
      lastAutoLoadAt: 0,
      autoLoadPausedReason: '',
      toastTimer: null,
      toolbarEl: null,
      drawerEl: null,
      drawerBodyEl: null,
      observer: null,
    };

    function bumpEpoch() {
      state.configEpoch++;
      state.zeroMatchStreak = 0;
      state.autoLoadPausedReason = '';
    }

    function ensureStyle() {
      if (document.getElementById('ysf-styles')) return;
      const parent = document.head || document.documentElement;
      if (!parent) return;
      const style = document.createElement('style');
      style.id = 'ysf-styles';
      style.textContent = STYLES_CSS;
      parent.appendChild(style);
    }

    function showToast(msg) {
      const prev = document.getElementById('ysf-toast');
      if (prev) prev.remove();
      const toast = createEl('div', { id: 'ysf-toast', className: 'ysf-toast', text: msg });
      (document.body || document.documentElement).appendChild(toast);
      if (state.toastTimer) clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 2200);
    }

    function getCurrentPageConfig() {
      const key = state.pageType;
      if (config.pages && config.pages[key]) return config.pages[key];
      return { enabled: false };
    }

    function metaSignature(m) {
      return `${m.kind}|${m.videoId}|${m.title}|${m.channelName}|${m.views}|${m.ageHours}|${m.durationSec}|${m.percentWatched}|${m.isLive ? 1 : 0}`;
    }

    function applyPreviewHighlight(predicateFn) {
      clearPreviewHighlight();
      const scope = Adapter.getScanScope(state.pageType);
      if (!scope) return;
      const cards = Adapter.collectCards(scope);
      for (const el of cards) {
        const meta = Adapter.extractCardMeta(el);
        if (predicateFn(meta)) {
          el.classList.add('ysf-preview-match');
        }
      }
    }

    function clearPreviewHighlight() {
      const prev = document.querySelectorAll('.ysf-preview-match');
      for (let i = 0; i < prev.length; i++) {
        prev[i].classList.remove('ysf-preview-match');
      }
    }

    function attachBadgeAndQuickActions(el, meta, result) {
      const oldBadges = el.querySelectorAll('.ysf-badge-wrap');
      for (let i = 0; i < oldBadges.length; i++) oldBadges[i].remove();

      const showLang = config.rules.showLangBadge && meta.kind === 'video' && result.langInfo && result.langInfo.lang !== 'other';
      const showReasons = result.reasons.length > 0 && (result.action === 'tag' || result.action === 'dim');
      const showQuick = meta.kind === 'video' && Boolean(meta.channelName);
      if (!showLang && !showReasons && !showQuick && !result.isVip) return;

      const wrap = createEl('div', { className: 'ysf-badge-wrap' });
      if (result.isVip) {
        wrap.appendChild(createEl('span', { className: 'ysf-badge ysf-badge-vip', text: 'VIP放行' }));
      }
      if (showLang) {
        wrap.appendChild(
          createEl('span', {
            className: 'ysf-badge',
            text: LANG_LABELS[result.langInfo.lang] || result.langInfo.lang,
          })
        );
      }
      if (showReasons) {
        wrap.appendChild(
          createEl('span', {
            className: 'ysf-badge ysf-badge-warn',
            text: result.reasons.join(' · '),
          })
        );
      }
      if (showQuick) {
        const actions = createEl('span', { className: 'ysf-card-actions' });
        actions.appendChild(
          createEl('button', {
            type: 'button',
            className: 'ysf-mini-btn ysf-mini-btn-danger',
            text: '拉黑频道',
            onClick: (e) => {
              e.preventDefault();
              e.stopPropagation();
              Store.update((cfg) => {
                if (!cfg.rules.channels.blacklist.includes(meta.channelName)) {
                  cfg.rules.channels.blacklist.push(meta.channelName);
                }
                cfg.rules.channels.vip = cfg.rules.channels.vip.filter((c) => c !== meta.channelName);
              });
              bumpEpoch();
              showToast(`已拉黑频道：${meta.channelName}`);
              scheduleProcess();
            },
          })
        );
        actions.appendChild(
          createEl('button', {
            type: 'button',
            className: 'ysf-mini-btn',
            text: '放行频道',
            onClick: (e) => {
              e.preventDefault();
              e.stopPropagation();
              Store.update((cfg) => {
                if (!cfg.rules.channels.vip.includes(meta.channelName)) {
                  cfg.rules.channels.vip.push(meta.channelName);
                }
                cfg.rules.channels.blacklist = cfg.rules.channels.blacklist.filter((c) => c !== meta.channelName);
              });
              bumpEpoch();
              showToast(`已加入 VIP 放行：${meta.channelName}`);
              scheduleProcess();
            },
          })
        );
        wrap.appendChild(actions);
      }
      Adapter.resolveBadgeHost(el).appendChild(wrap);
    }

    function relaxFilters() {
      Store.update((cfg) => {
        cfg.rules.metrics.minViews = null;
        cfg.rules.metrics.maxViews = null;
        cfg.rules.metrics.minAgeHours = null;
        cfg.rules.metrics.maxAgeHours = null;
        cfg.rules.metrics.minDurationSec = null;
        cfg.rules.metrics.maxDurationSec = null;
        cfg.rules.language.enabled = false;
      });
      bumpEpoch();
      showToast('已放宽筛选（清空硬指标并关闭语言过滤）');
      renderToolbar();
      if (state.drawerOpen) renderDrawerBody();
      scheduleProcess();
    }

    function maybeAutoContinue(scope, visibleVideoCount) {
      if (!config.autoContinue) return;
      const pageCfg = getCurrentPageConfig();
      if (!pageCfg.enabled) return;
      if (state.pageType === 'watch' || state.pageType === 'other') return;
      if (state.autoLoadPausedReason) return;

      if (visibleVideoCount >= AUTO_LOAD_MIN_VISIBLE) {
        state.zeroMatchStreak = 0;
        return;
      }

      const now = Date.now();
      if (now - state.lastAutoLoadAt < AUTO_LOAD_COOLDOWN_MS) return;

      const cont = scope && scope.querySelector('ytd-continuation-item-renderer');
      if (!cont) return;

      if (state.zeroMatchStreak >= AUTO_LOAD_MAX_ZERO_STREAK) {
        state.autoLoadPausedReason = `已连续续载 ${AUTO_LOAD_MAX_ZERO_STREAK} 次仍无足够匹配结果，已暂停自动续载。`;
        renderToolbar();
        return;
      }

      state.zeroMatchStreak++;
      state.lastAutoLoadAt = now;
      try {
        cont.scrollIntoView({ behavior: 'smooth', block: 'end' });
      } catch (_err) {
        cont.scrollIntoView();
      }
    }

    function processPage() {
      state.rafPending = false;
      ensureStyle();

      const nextPageType = Adapter.getPageType();
      if (location.href !== state.lastHref || nextPageType !== state.pageType) {
        state.lastHref = location.href;
        state.pageType = nextPageType;
        state.zeroMatchStreak = 0;
        state.autoLoadPausedReason = '';
      }

      if (state.pageType === 'other') {
        if (state.toolbarEl) state.toolbarEl.remove();
        state.toolbarEl = null;
        return;
      }

      mountToolbar();

      const scope = Adapter.getScanScope(state.pageType);
      if (!scope) return;

      const pageCfg = getCurrentPageConfig();
      const cards = Adapter.collectCards(scope);
      const hiddenList = [];
      const sortCandidates = [];
      let kept = 0;
      let hidden = 0;
      let visibleVideos = 0;

      for (const el of cards) {
        const meta = Adapter.extractCardMeta(el);
        const sig = metaSignature(meta);
        const cached = state.cardEvalCache.get(el);
        let result;
        if (cached && cached.epoch === state.configEpoch && cached.metaSig === sig) {
          result = cached.result;
        } else {
          result = RuleEngine.evaluateCard(meta, pageCfg, config.rules, state.sessionAllowIds);
          state.cardEvalCache.set(el, { epoch: state.configEpoch, metaSig: sig, result });
        }

        el.classList.remove('ysf-card-hidden', 'ysf-card-dim', 'ysf-card-highlight');

        if (!pageCfg.enabled) {
          kept++;
          if (meta.kind === 'video') visibleVideos++;
          const oldBadges = el.querySelectorAll('.ysf-badge-wrap');
          for (let i = 0; i < oldBadges.length; i++) oldBadges[i].remove();
          continue;
        }

        if (result.matchedHighlight) el.classList.add('ysf-card-highlight');

        if (result.action === 'hide') {
          el.classList.add('ysf-card-hidden');
          hidden++;
          hiddenList.push({ meta, reasons: result.reasons });
        } else if (result.action === 'dim') {
          el.classList.add('ysf-card-dim');
          kept++;
          if (meta.kind === 'video') visibleVideos++;
          hiddenList.push({ meta, reasons: result.reasons });
          attachBadgeAndQuickActions(el, meta, result);
          sortCandidates.push({ el, meta });
        } else {
          kept++;
          if (meta.kind === 'video') visibleVideos++;
          attachBadgeAndQuickActions(el, meta, result);
          sortCandidates.push({ el, meta });
        }
      }

      state.keptCount = kept;
      state.hiddenCount = hidden;
      state.hiddenItems = hiddenList;

      if (pageCfg.enabled) {
        Sorter.applySort(sortCandidates, config.rules.clientSort, scope);
      } else {
        Sorter.clearSort(scope);
      }

      updateToolbarCounts();
      if (state.drawerOpen && state.activeTab === 'hidden') {
        renderDrawerBody();
      }
      if (hidden > 0) {
        maybeAutoContinue(scope, visibleVideos);
      }
    }

    function scheduleProcess() {
      if (state.rafPending) return;
      state.rafPending = true;
      requestAnimationFrame(processPage);
    }

    function findToolbarMountTarget() {
      const root = Adapter.getActivePageRoot(state.pageType);
      if (!root) return null;
      if (state.pageType === 'search') {
        return root.querySelector('#container.ytd-search, ytd-two-column-search-results-renderer #primary') || root;
      }
      if (state.pageType === 'watch') {
        return root.querySelector('ytd-watch-next-secondary-results-renderer #items, #related') || null;
      }
      return (
        root.querySelector('ytd-rich-grid-renderer #header, ytd-two-column-browse-results-renderer #primary, #primary') ||
        root
      );
    }

    function updateToolbarCounts() {
      const btn = document.getElementById('ysf-counter-btn');
      if (btn) {
        btn.textContent = `留 ${state.keptCount} / 藏 ${state.hiddenCount}`;
      }
    }

    function renderToolbar() {
      if (!state.toolbarEl) return;
      const tb = state.toolbarEl;
      clearNode(tb);
      tb.classList.toggle('ysf-collapsed', Boolean(config.toolbarCollapsed));

      const pageCfg = getCurrentPageConfig();
      const pageLabel = PAGE_LABELS[state.pageType] || state.pageType;

      // Brand + collapse
      tb.appendChild(createEl('span', { className: 'ysf-brand', text: `YSF · ${pageLabel}` }));

      // Per-page enable toggle chip
      tb.appendChild(
        createEl('button', {
          type: 'button',
          className: `ysf-chip ${pageCfg.enabled ? 'ysf-chip-active' : ''}`,
          text: pageCfg.enabled ? '已启用' : '已暂停',
          onClick: () => {
            Store.update((cfg) => {
              if (!cfg.pages[state.pageType]) cfg.pages[state.pageType] = { enabled: true };
              cfg.pages[state.pageType].enabled = !cfg.pages[state.pageType].enabled;
            });
            bumpEpoch();
            renderToolbar();
            scheduleProcess();
          },
        })
      );

      const body = createEl('div', { className: 'ysf-tb-body' });

      // Preset selector
      const presetSel = createEl('select', {
        className: 'ysf-select',
        title: '场景预设',
        onChange: (e) => {
          Store.applyPreset(e.target.value);
          bumpEpoch();
          renderToolbar();
          if (state.drawerOpen) renderDrawerBody();
          scheduleProcess();
        },
      });
      for (const p of Store.getAllPresets()) {
        presetSel.appendChild(
          createEl('option', {
            value: p.id,
            text: p.name,
            selected: config.activePresetId === p.id,
          })
        );
      }
      body.appendChild(presetSel);

      // Client lossless sort selector
      const sortSel = createEl('select', {
        className: 'ysf-select',
        title: '客户端无损精排（CSS order，不破坏无限滚动）',
        onChange: (e) => {
          Store.update((cfg) => {
            cfg.rules.clientSort = e.target.value;
          });
          bumpEpoch();
          scheduleProcess();
        },
      });
      for (const key of Object.keys(SORT_LABELS)) {
        sortSel.appendChild(
          createEl('option', {
            value: key,
            text: SORT_LABELS[key],
            selected: config.rules.clientSort === key,
          })
        );
      }
      body.appendChild(sortSel);

      // Search page server-side sp sort selector
      if (state.pageType === 'search') {
        const spSel = createEl('select', {
          className: 'ysf-select',
          title: 'YouTube 搜索服务端粗排（写入 sp 参数重查）',
          onChange: (e) => {
            const val = e.target.value;
            Store.update((cfg) => {
              cfg.rules.serverFilter.sort = val;
            });
            Store.flush();
            const targetUrl = Parser.buildSearchUrl(location.href, config.rules.serverFilter);
            location.assign(targetUrl);
          },
        });
        for (const key of Object.keys(SERVER_SORT_LABELS)) {
          spSel.appendChild(
            createEl('option', {
              value: key,
              text: `搜:${SERVER_SORT_LABELS[key]}`,
              selected: config.rules.serverFilter.sort === key,
            })
          );
        }
        body.appendChild(spSel);
      }

      // Quick filter chips with hover preview
      const quickChips = [
        {
          label: '去 Shorts',
          active: config.rules.noise.hideShorts,
          preview: (m) => m.kind === 'short' || m.isShort,
          toggle: () => {
            config.rules.noise.hideShorts = !config.rules.noise.hideShorts;
          },
        },
        {
          label: '去直播',
          active: config.rules.noise.hideLive,
          preview: (m) => m.isLive,
          toggle: () => {
            config.rules.noise.hideLive = !config.rules.noise.hideLive;
          },
        },
        {
          label: '去已看',
          active: config.rules.noise.hideWatched,
          preview: (m) => typeof m.percentWatched === 'number' && m.percentWatched >= config.rules.noise.watchedThreshold,
          toggle: () => {
            config.rules.noise.hideWatched = !config.rules.noise.hideWatched;
          },
        },
        {
          label: config.rules.language.enabled ? '语种筛:开' : '语种筛:关',
          active: config.rules.language.enabled,
          preview: (m) => {
            const info = Parser.detectLanguage(m);
            const sel = config.rules.language.selected;
            return config.rules.language.mode === 'blacklist' ? sel.includes(info.lang) : !sel.includes(info.lang);
          },
          toggle: () => {
            config.rules.language.enabled = !config.rules.language.enabled;
          },
        },
      ];

      for (const qc of quickChips) {
        const chip = createEl('button', {
          type: 'button',
          className: `ysf-chip ${qc.active ? 'ysf-chip-active' : ''}`,
          text: qc.label,
          onMouseenter: () => applyPreviewHighlight(qc.preview),
          onMouseleave: clearPreviewHighlight,
          onClick: () => {
            Store.update(qc.toggle);
            bumpEpoch();
            renderToolbar();
            if (state.drawerOpen) renderDrawerBody();
            scheduleProcess();
          },
        });
        body.appendChild(chip);
      }

      // Live counter -> opens Hidden List tab
      body.appendChild(
        createEl('button', {
          id: 'ysf-counter-btn',
          type: 'button',
          className: 'ysf-counter',
          text: `留 ${state.keptCount} / 藏 ${state.hiddenCount}`,
          title: '点击查看被隐藏清单与一键放行',
          onClick: () => openDrawer('hidden'),
        })
      );

      // Drawer button
      body.appendChild(
        createEl('button', {
          type: 'button',
          className: 'ysf-btn',
          text: '设置 (Alt+F)',
          onClick: () => toggleDrawer(),
        })
      );

      tb.appendChild(body);

      // Collapse button
      tb.appendChild(
        createEl('button', {
          type: 'button',
          className: 'ysf-btn',
          text: config.toolbarCollapsed ? '展开' : '折叠',
          onClick: () => {
            Store.update((cfg) => {
              cfg.toolbarCollapsed = !cfg.toolbarCollapsed;
            });
            renderToolbar();
          },
        })
      );

      // Auto-load paused banner
      if (state.autoLoadPausedReason) {
        tb.appendChild(
          createEl('div', { className: 'ysf-banner' }, [
            createEl('span', { text: state.autoLoadPausedReason }),
            createEl('button', {
              type: 'button',
              className: 'ysf-btn',
              text: '放宽条件',
              onClick: relaxFilters,
            }),
            createEl('button', {
              type: 'button',
              className: 'ysf-btn',
              text: '继续加载',
              onClick: () => {
                state.zeroMatchStreak = 0;
                state.autoLoadPausedReason = '';
                renderToolbar();
                scheduleProcess();
              },
            }),
          ])
        );
      }
    }

    function mountToolbar() {
      const target = findToolbarMountTarget();
      if (!target) return;
      if (state.toolbarEl && target.contains(state.toolbarEl)) {
        return;
      }
      if (!state.toolbarEl) {
        state.toolbarEl = createEl('div', { id: 'ysf-toolbar' });
      }
      if (target.firstChild) {
        target.insertBefore(state.toolbarEl, target.firstChild);
      } else {
        target.appendChild(state.toolbarEl);
      }
      renderToolbar();
    }

    function ensureDrawer() {
      if (state.drawerEl) return;
      const head = createEl('div', { className: 'ysf-drawer-head' }, [
        createEl('span', { className: 'ysf-drawer-title', text: `YouTube Smart Filter v${VERSION}` }),
        createEl('button', {
          type: 'button',
          className: 'ysf-btn',
          text: '关闭 (Esc)',
          onClick: () => closeDrawer(),
        }),
      ]);

      const tabs = createEl('div', { className: 'ysf-tabs', id: 'ysf-tabs' });
      const body = createEl('div', { className: 'ysf-drawer-body', id: 'ysf-drawer-body' });

      state.drawerEl = createEl('aside', { id: 'ysf-drawer' }, [head, tabs, body]);
      state.drawerBodyEl = body;
      (document.body || document.documentElement).appendChild(state.drawerEl);
      renderDrawerTabs();
      renderDrawerBody();
    }

    function renderDrawerTabs() {
      const tabsEl = document.getElementById('ysf-tabs');
      if (!tabsEl) return;
      clearNode(tabsEl);
      const defs = [
        { id: 'general', label: '通用与去噪' },
        { id: 'language', label: '语言过滤' },
        { id: 'channels', label: '频道与词库' },
        { id: 'hidden', label: `清单与预设` },
      ];
      for (const d of defs) {
        tabsEl.appendChild(
          createEl('button', {
            type: 'button',
            className: `ysf-tab ${state.activeTab === d.id ? 'ysf-tab-active' : ''}`,
            text: d.label,
            onClick: () => {
              state.activeTab = d.id;
              renderDrawerTabs();
              renderDrawerBody();
            },
          })
        );
      }
    }

    function makeCheckboxRow(label, checked, onChange) {
      return createEl('label', { className: 'ysf-row' }, [
        createEl('span', { text: label }),
        createEl('input', {
          type: 'checkbox',
          checked,
          onChange: (e) => {
            onChange(e.target.checked);
            bumpEpoch();
            renderToolbar();
            scheduleProcess();
          },
        }),
      ]);
    }

    function renderGeneralTab(container) {
      const r = config.rules;

      // Action mode & sort
      const secMode = createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: '处置方式与排序（独立于语言过滤）' }),
        createEl('label', { className: 'ysf-row' }, [
          createEl('span', { text: '命中规则处置' }),
          createEl('select', {
            className: 'ysf-select',
            onChange: (e) => {
              Store.update((cfg) => { cfg.rules.actionMode = e.target.value; });
              bumpEpoch();
              scheduleProcess();
            },
          }, [
            createEl('option', { value: 'hide', text: '彻底隐藏', selected: r.actionMode === 'hide' }),
            createEl('option', { value: 'dim', text: '半透明淡化（悬停还原）', selected: r.actionMode === 'dim' }),
            createEl('option', { value: 'tag', text: '仅贴语种与原因角标', selected: r.actionMode === 'tag' }),
          ]),
        ]),
        createEl('label', { className: 'ysf-row' }, [
          createEl('span', { text: '客户端无损排序' }),
          createEl('select', {
            className: 'ysf-select',
            onChange: (e) => {
              Store.update((cfg) => { cfg.rules.clientSort = e.target.value; });
              bumpEpoch();
              renderToolbar();
              scheduleProcess();
            },
          }, Object.keys(SORT_LABELS).map((k) =>
            createEl('option', { value: k, text: SORT_LABELS[k], selected: r.clientSort === k })
          )),
        ]),
        makeCheckboxRow('可视区卡片不足时平滑自动续载', config.autoContinue, (v) => {
          Store.update((cfg) => { cfg.autoContinue = v; });
        }),
      ]);
      container.appendChild(secMode);

      // Search server sp filter
      if (state.pageType === 'search') {
        const sf = r.serverFilter;
        const secServer = createEl('div', { className: 'ysf-section' }, [
          createEl('div', { className: 'ysf-section-title', text: '搜索页原生服务端筛选 (sp)' }),
          createEl('div', { className: 'ysf-grid-2' }, [
            createEl('label', { className: 'ysf-field' }, [
              createEl('span', { text: '排序' }),
              createEl('select', {
                className: 'ysf-select',
                onChange: (e) => Store.update((cfg) => { cfg.rules.serverFilter.sort = e.target.value; }),
              }, Object.keys(SERVER_SORT_LABELS).map((k) =>
                createEl('option', { value: k, text: SERVER_SORT_LABELS[k], selected: sf.sort === k })
              )),
            ]),
            createEl('label', { className: 'ysf-field' }, [
              createEl('span', { text: '上传时间' }),
              createEl('select', {
                className: 'ysf-select',
                onChange: (e) => Store.update((cfg) => { cfg.rules.serverFilter.uploadDate = e.target.value; }),
              }, Object.keys(UPLOAD_DATE_LABELS).map((k) =>
                createEl('option', { value: k, text: UPLOAD_DATE_LABELS[k], selected: sf.uploadDate === k })
              )),
            ]),
            createEl('label', { className: 'ysf-field' }, [
              createEl('span', { text: '时长' }),
              createEl('select', {
                className: 'ysf-select',
                onChange: (e) => Store.update((cfg) => { cfg.rules.serverFilter.duration = e.target.value; }),
              }, Object.keys(SERVER_DURATION_LABELS).map((k) =>
                createEl('option', { value: k, text: SERVER_DURATION_LABELS[k], selected: sf.duration === k })
              )),
            ]),
          ]),
          createEl('div', { className: 'ysf-row' }, [
            createEl('label', { className: 'ysf-row' }, [
              createEl('input', {
                type: 'checkbox',
                checked: sf.fourK,
                onChange: (e) => Store.update((cfg) => { cfg.rules.serverFilter.fourK = e.target.checked; }),
              }),
              createEl('span', { text: '4K' }),
            ]),
            createEl('label', { className: 'ysf-row' }, [
              createEl('input', {
                type: 'checkbox',
                checked: sf.cc,
                onChange: (e) => Store.update((cfg) => { cfg.rules.serverFilter.cc = e.target.checked; }),
              }),
              createEl('span', { text: 'CC 字幕' }),
            ]),
            createEl('button', {
              type: 'button',
              className: 'ysf-btn',
              text: '应用并重查',
              onClick: () => {
                Store.flush();
                location.assign(Parser.buildSearchUrl(location.href, config.rules.serverFilter));
              },
            }),
          ]),
        ]);
        container.appendChild(secServer);
      }

      // Noise toggles
      const n = r.noise;
      const secNoise = createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: '清噪开关' }),
        makeCheckboxRow('隐藏 Shorts（单条 + 货架）', n.hideShorts, (v) => Store.update((c) => { c.rules.noise.hideShorts = v; })),
        makeCheckboxRow('隐藏广告位', n.hideAds, (v) => Store.update((c) => { c.rules.noise.hideAds = v; })),
        makeCheckboxRow('隐藏直播', n.hideLive, (v) => Store.update((c) => { c.rules.noise.hideLive = v; })),
        makeCheckboxRow('隐藏首播/预告', n.hidePremiere, (v) => Store.update((c) => { c.rules.noise.hidePremiere = v; })),
        makeCheckboxRow('隐藏 Mix 合辑', n.hideMix, (v) => Store.update((c) => { c.rules.noise.hideMix = v; })),
        makeCheckboxRow('隐藏播放列表', n.hidePlaylists, (v) => Store.update((c) => { c.rules.noise.hidePlaylists = v; })),
        makeCheckboxRow('隐藏频道卡', n.hideChannels, (v) => Store.update((c) => { c.rules.noise.hideChannels = v; })),
        makeCheckboxRow('隐藏混杂推荐货架', n.hideShelves, (v) => Store.update((c) => { c.rules.noise.hideShelves = v; })),
        makeCheckboxRow('隐藏已观看视频', n.hideWatched, (v) => Store.update((c) => { c.rules.noise.hideWatched = v; })),
        createEl('label', { className: 'ysf-row' }, [
          createEl('span', { text: `已观看进度阈值：${n.watchedThreshold}%` }),
          createEl('input', {
            type: 'range',
            min: '5',
            max: '100',
            step: '5',
            value: String(n.watchedThreshold),
            onInput: (e) => {
              const val = Number(e.target.value);
              Store.update((c) => { c.rules.noise.watchedThreshold = val; });
              bumpEpoch();
              scheduleProcess();
              renderDrawerBody();
            },
          }),
        ]),
      ]);
      container.appendChild(secNoise);

      // Hard metrics
      const m = r.metrics;
      const metricInput = (label, key, placeholder) =>
        createEl('label', { className: 'ysf-field' }, [
          createEl('span', { text: label }),
          createEl('input', {
            type: 'number',
            className: 'ysf-input',
            placeholder,
            value: m[key] === null || m[key] === undefined ? '' : String(m[key]),
            onChange: (e) => {
              Store.update((c) => { c.rules.metrics[key] = toNumOrNull(e.target.value); });
              bumpEpoch();
              scheduleProcess();
            },
          }),
        ]);

      const secMetrics = createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: '硬指标筛选（留空表示不限）' }),
        createEl('div', { className: 'ysf-grid-2' }, [
          metricInput('最小播放量', 'minViews', '如 10000'),
          metricInput('最大播放量', 'maxViews', '不限'),
          metricInput('最短发布小时', 'minAgeHours', '如 24'),
          metricInput('最长发布小时', 'maxAgeHours', '如 720'),
          metricInput('最短时长(秒)', 'minDurationSec', '如 300'),
          metricInput('最长时长(秒)', 'maxDurationSec', '不限'),
        ]),
      ]);
      container.appendChild(secMetrics);
    }

    function renderLanguageTab(container) {
      const l = config.rules.language;
      const sec = createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: '语言过滤（完全独立模块）' }),
        createEl('div', { className: 'ysf-note', text: '关闭下方总开关时，排序、硬指标、去噪、频道拉黑/放行、关键词和场景预设全部独立照常工作。' }),
        makeCheckboxRow('启用语言过滤总开关', l.enabled, (v) => {
          Store.update((c) => { c.rules.language.enabled = v; });
          renderDrawerBody();
        }),
        makeCheckboxRow('在卡片上显示语种角标', config.rules.showLangBadge, (v) => {
          Store.update((c) => { c.rules.showLangBadge = v; });
        }),
        createEl('label', { className: 'ysf-row' }, [
          createEl('span', { text: '过滤模式' }),
          createEl('select', {
            className: 'ysf-select',
            onChange: (e) => {
              Store.update((c) => { c.rules.language.mode = e.target.value; });
              bumpEpoch();
              scheduleProcess();
            },
          }, [
            createEl('option', { value: 'whitelist', text: '白名单（只看所选语种）', selected: l.mode === 'whitelist' }),
            createEl('option', { value: 'blacklist', text: '黑名单（排除所选语种）', selected: l.mode === 'blacklist' }),
          ]),
        ]),
        createEl('label', { className: 'ysf-row' }, [
          createEl('span', { text: '疑似自动机翻处理' }),
          createEl('select', {
            className: 'ysf-select',
            onChange: (e) => {
              Store.update((c) => { c.rules.language.autoTranslate = e.target.value; });
              bumpEpoch();
              scheduleProcess();
            },
          }, [
            createEl('option', { value: 'ignore', text: '忽略', selected: l.autoTranslate === 'ignore' }),
            createEl('option', { value: 'tag', text: '仅贴标提醒', selected: l.autoTranslate === 'tag' }),
            createEl('option', { value: 'hide', text: '按处置规则隐藏/淡化', selected: l.autoTranslate === 'hide' }),
          ]),
        ]),
      ]);

      const chipGroup = createEl('div', { className: 'ysf-chip-group' });
      for (const code of Object.keys(LANG_LABELS)) {
        const active = l.selected.includes(code);
        chipGroup.appendChild(
          createEl('button', {
            type: 'button',
            className: `ysf-chip ${active ? 'ysf-chip-active' : ''}`,
            text: LANG_LABELS[code],
            onClick: () => {
              Store.update((c) => {
                const list = c.rules.language.selected;
                const idx = list.indexOf(code);
                if (idx >= 0) list.splice(idx, 1);
                else list.push(code);
              });
              bumpEpoch();
              renderDrawerBody();
              scheduleProcess();
            },
          })
        );
      }
      sec.appendChild(createEl('div', { className: 'ysf-note', text: l.mode === 'blacklist' ? '选择要排除的语种：' : '选择要保留的语种：' }));
      sec.appendChild(chipGroup);
      container.appendChild(sec);
    }

    function makeListEditorSection(title, note, listRef, onSave) {
      const ta = createEl('textarea', {
        className: 'ysf-textarea',
        value: listRef.join('\n'),
      });
      return createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: title }),
        note ? createEl('div', { className: 'ysf-note', text: note }) : null,
        ta,
        createEl('div', { className: 'ysf-row' }, [
          createEl('span', { className: 'ysf-note', text: `共 ${listRef.length} 条` }),
          createEl('button', {
            type: 'button',
            className: 'ysf-btn',
            text: '保存此列表',
            onClick: () => {
              const items = ta.value.split('\n').map((s) => s.trim()).filter(Boolean);
              onSave(items);
              bumpEpoch();
              showToast(`已保存「${title}」（${items.length} 条）`);
              renderDrawerBody();
              scheduleProcess();
            },
          }),
        ]),
      ]);
    }

    function renderChannelsTab(container) {
      container.appendChild(
        makeListEditorSection(
          'VIP 白名单频道',
          '每行一个频道名或频道 ID（优先放行，绕过语言、播放量、时长限制）。',
          config.rules.channels.vip,
          (items) => Store.update((c) => { c.rules.channels.vip = items; })
        )
      );
      container.appendChild(
        makeListEditorSection(
          '黑名单频道',
          '每行一个频道名或频道 ID。',
          config.rules.channels.blacklist,
          (items) => Store.update((c) => { c.rules.channels.blacklist = items; })
        )
      );
      container.appendChild(
        makeListEditorSection(
          '屏蔽关键词 / 正则',
          '每行一条；支持 /regex/i 正则格式。',
          config.rules.keywords.block,
          (items) => Store.update((c) => { c.rules.keywords.block = items; })
        )
      );
      container.appendChild(
        makeListEditorSection(
          '必含词高亮',
          '命中后为卡片添加主题色高亮边框。',
          config.rules.keywords.highlight,
          (items) => Store.update((c) => { c.rules.keywords.highlight = items; })
        )
      );
    }

    function renderHiddenAndPresetsTab(container) {
      // Per-page switches
      const secPages = createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: '各页面独立开关' }),
      ]);
      for (const pk of Object.keys(PAGE_LABELS)) {
        const enabled = Boolean(config.pages[pk] && config.pages[pk].enabled);
        secPages.appendChild(
          makeCheckboxRow(PAGE_LABELS[pk], enabled, (v) => {
            Store.update((c) => {
              if (!c.pages[pk]) c.pages[pk] = { enabled: v };
              else c.pages[pk].enabled = v;
            });
          })
        );
      }
      container.appendChild(secPages);

      // Custom presets & JSON import/export
      const presetNameInput = createEl('input', {
        type: 'text',
        className: 'ysf-input',
        placeholder: '输入新预设名称…',
      });
      const jsonTa = createEl('textarea', {
        className: 'ysf-textarea',
        placeholder: '在此粘贴配置 JSON 进行导入，或点击下方「导出」生成',
      });

      const secPresets = createEl('div', { className: 'ysf-section' }, [
        createEl('div', { className: 'ysf-section-title', text: '场景预设与 JSON 导入导出' }),
        createEl('div', { className: 'ysf-row' }, [
          presetNameInput,
          createEl('button', {
            type: 'button',
            className: 'ysf-btn',
            text: '保存当前为预设',
            onClick: () => {
              const p = Store.saveCustomPreset(presetNameInput.value);
              if (p) {
                showToast(`已保存预设：${p.name}`);
                renderToolbar();
                renderDrawerBody();
              }
            },
          }),
        ]),
        createEl('div', { className: 'ysf-chip-group' },
          Store.getAllPresets().map((p) => {
            const group = createEl('span', { className: 'ysf-row' });
            group.appendChild(
              createEl('button', {
                type: 'button',
                className: `ysf-chip ${config.activePresetId === p.id ? 'ysf-chip-active' : ''}`,
                text: p.name,
                onClick: () => {
                  Store.applyPreset(p.id);
                  bumpEpoch();
                  renderToolbar();
                  renderDrawerBody();
                  scheduleProcess();
                },
              })
            );
            if (!p.builtIn) {
              group.appendChild(
                createEl('button', {
                  type: 'button',
                  className: 'ysf-mini-btn ysf-mini-btn-danger',
                  text: '×',
                  title: '删除自定义预设',
                  onClick: () => {
                    Store.deleteCustomPreset(p.id);
                    renderToolbar();
                    renderDrawerBody();
                  },
                })
              );
            }
            return group;
          })
        ),
        jsonTa,
        createEl('div', { className: 'ysf-row' }, [
          createEl('button', {
            type: 'button',
            className: 'ysf-btn',
            text: '导出 JSON',
            onClick: () => {
              jsonTa.value = Store.exportJson();
              showToast('已导出到文本框');
            },
          }),
          createEl('button', {
            type: 'button',
            className: 'ysf-btn',
            text: '导入 JSON',
            onClick: () => {
              try {
                Store.importJson(jsonTa.value);
                bumpEpoch();
                renderToolbar();
                renderDrawerBody();
                scheduleProcess();
                showToast('配置导入成功');
              } catch (err) {
                showToast(`导入失败：${err.message}`);
              }
            },
          }),
          createEl('button', {
            type: 'button',
            className: 'ysf-btn',
            text: '恢复默认',
            onClick: () => {
              Store.reset();
              bumpEpoch();
              renderToolbar();
              renderDrawerBody();
              scheduleProcess();
              showToast('已恢复默认配置');
            },
          }),
        ]),
      ]);
      container.appendChild(secPresets);

      // Hidden list
      const secHidden = createEl('div', { className: 'ysf-section' }, [
        createEl('div', {
          className: 'ysf-section-title',
          text: `当前页被隐藏 / 淡化清单（${state.hiddenItems.length}）`,
        }),
      ]);
      if (state.hiddenItems.length === 0) {
        secHidden.appendChild(createEl('div', { className: 'ysf-note', text: '当前没有被过滤的卡片。' }));
      } else {
        const cap = Math.min(state.hiddenItems.length, 60);
        for (let i = 0; i < cap; i++) {
          const item = state.hiddenItems[i];
          const meta = item.meta;
          const titleText = meta.title || `[${meta.kind}]`;
          const card = createEl('div', { className: 'ysf-hidden-item' }, [
            meta.url
              ? createEl('a', {
                className: 'ysf-hidden-link',
                href: meta.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                text: titleText,
              })
              : createEl('div', { className: 'ysf-hidden-link', text: titleText }),
            createEl('div', {
              className: 'ysf-note',
              text: `${meta.channelName ? `${meta.channelName} · ` : ''}原因：${item.reasons.join('、')}`,
            }),
            createEl('div', { className: 'ysf-row' }, [
              meta.videoId
                ? createEl('button', {
                  type: 'button',
                  className: 'ysf-mini-btn',
                  text: '本页放行',
                  onClick: () => {
                    state.sessionAllowIds.add(meta.videoId);
                    bumpEpoch();
                    scheduleProcess();
                  },
                })
                : null,
              meta.channelName
                ? createEl('button', {
                  type: 'button',
                  className: 'ysf-mini-btn',
                  text: '加 VIP 白名单',
                  onClick: () => {
                    Store.update((c) => {
                      if (!c.rules.channels.vip.includes(meta.channelName)) {
                        c.rules.channels.vip.push(meta.channelName);
                      }
                      c.rules.channels.blacklist = c.rules.channels.blacklist.filter((x) => x !== meta.channelName);
                    });
                    bumpEpoch();
                    showToast(`已加 VIP：${meta.channelName}`);
                    scheduleProcess();
                  },
                })
                : null,
            ]),
          ]);
          secHidden.appendChild(card);
        }
        if (state.hiddenItems.length > cap) {
          secHidden.appendChild(
            createEl('div', { className: 'ysf-note', text: `仅展示前 ${cap} 条（共 ${state.hiddenItems.length} 条）。` })
          );
        }
      }
      container.appendChild(secHidden);
    }

    function renderDrawerBody() {
      if (!state.drawerBodyEl) return;
      clearNode(state.drawerBodyEl);
      if (state.activeTab === 'general') renderGeneralTab(state.drawerBodyEl);
      else if (state.activeTab === 'language') renderLanguageTab(state.drawerBodyEl);
      else if (state.activeTab === 'channels') renderChannelsTab(state.drawerBodyEl);
      else renderHiddenAndPresetsTab(state.drawerBodyEl);
    }

    function openDrawer(tab) {
      ensureDrawer();
      if (tab) {
        state.activeTab = tab;
        renderDrawerTabs();
      }
      state.drawerOpen = true;
      state.drawerEl.classList.add('ysf-open');
      renderDrawerBody();
    }

    function closeDrawer() {
      if (!state.drawerEl) return;
      state.drawerOpen = false;
      state.drawerEl.classList.remove('ysf-open');
    }

    function toggleDrawer() {
      if (state.drawerOpen) closeDrawer();
      else openDrawer();
    }

    function isOwnNode(node) {
      if (!node || !node.closest) return false;
      return Boolean(node.closest('#ysf-toolbar, #ysf-drawer, #ysf-toast, .ysf-badge-wrap'));
    }

    function installObserver() {
      if (state.observer) return;
      const target = document.querySelector('ytd-app') || document.body || document.documentElement;
      if (!target) return;
      state.observer = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.target && m.target.nodeType === 1 && isOwnNode(m.target)) continue;
          scheduleProcess();
          return;
        }
      });
      // STRICT: only childList + subtree; NEVER enable attributes observation
      state.observer.observe(target, { childList: true, subtree: true });
    }

    function startUi() {
      ensureStyle();
      installObserver();
      scheduleProcess();

      window.addEventListener('yt-navigate-finish', () => {
        state.zeroMatchStreak = 0;
        state.autoLoadPausedReason = '';
        scheduleProcess();
      });

      window.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        const typing = tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable);
        if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'f' || e.key === 'F')) {
          e.preventDefault();
          toggleDrawer();
          return;
        }
        if (e.key === 'Escape' && state.drawerOpen && !typing) {
          closeDrawer();
        }
      });

      if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('打开设置抽屉 (Alt+F)', () => openDrawer('general'));
        GM_registerMenuCommand('切换当前页启用/暂停', () => {
          Store.update((cfg) => {
            if (!cfg.pages[state.pageType]) cfg.pages[state.pageType] = { enabled: true };
            cfg.pages[state.pageType].enabled = !cfg.pages[state.pageType].enabled;
          });
          bumpEpoch();
          renderToolbar();
          scheduleProcess();
        });
        GM_registerMenuCommand('恢复默认配置', () => {
          Store.reset();
          bumpEpoch();
          renderToolbar();
          if (state.drawerOpen) renderDrawerBody();
          scheduleProcess();
        });
      }
    }

    // Intercept at document-start immediately
    Adapter.installInterceptors(() => {
      bumpEpoch();
      scheduleProcess();
    });

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startUi, { once: true });
    } else {
      startUi();
    }
  }

  // Node unit-test export hook
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      VERSION,
      Adapter,
      Parser,
      RuleEngine,
      Sorter,
      Store,
      DEFAULT_CONFIG,
      PRESETS,
      LANG_LABELS,
      SERVER_DURATION_LABELS,
    };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    bootstrap();
  }
})();
