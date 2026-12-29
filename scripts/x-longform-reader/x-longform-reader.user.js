// ==UserScript==
// @name         X Longform Reader
// @namespace    https://github.com/itsfengfeng/tampermonkey-scripts
// @version      26.1229.1
// @description  专为 X (Twitter) 桌面端长文与长推文打造的现代排版与沉浸阅读增强脚本（遵循 Cuvii Web 字体排版原则）
// @author       itsfengfeng
// @match        https://x.com/*
// @match        https://twitter.com/*
// @icon         https://x.com/favicon.ico
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/x-longform-reader/x-longform-reader.user.js
// @downloadURL  https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/x-longform-reader/x-longform-reader.user.js
// @homepageURL  https://github.com/itsfengfeng/tampermonkey-scripts
// @supportURL   https://github.com/itsfengfeng/tampermonkey-scripts/issues
// ==/UserScript==

(() => {
  'use strict';

  const VERSION = 'v26.1229.1';

  const STORAGE_KEYS = {
    SETTINGS: 'xlr_settings_v2',
    LEGACY_SETTINGS: 'xlr_settings_v1',
    PROGRESS: 'xlr_progress_v1',
  };

  // NOTE: latin & cjk stacks intentionally omit trailing generic families (sans-serif / serif)
  // so that --xlr-font-cjk is ALWAYS reachable for CJK glyphs before falling back to --xlr-font-generic.
  const FONT_PRESETS = {
    sans: {
      label: '无衬线 · 现代清透',
      latin: "'Inter', 'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI'",
      cjk: "'PingFang SC', 'HarmonyOS Sans SC', 'Noto Sans SC', 'Source Han Sans SC', 'Microsoft YaHei'",
      mono: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Consolas",
      generic: 'sans-serif',
    },
    serif: {
      label: '衬线体 · 纸书质感',
      latin: "'Newsreader', 'Lora', Georgia, 'Times New Roman'",
      cjk: "'Noto Serif SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun'",
      mono: "'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Consolas",
      generic: 'serif',
    },
    wenkai: {
      label: '文楷体 · 温和散文',
      latin: "'Inter', Georgia",
      cjk: "'LXGW WenKai', 'LXGW WenKai Screen', 'Kaiti SC', 'STKaiti', 'KaiTi'",
      mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas",
      generic: 'serif',
    },
    system: {
      label: '系统原生',
      latin: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial",
      cjk: "'PingFang SC', 'Microsoft YaHei'",
      mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas",
      generic: 'sans-serif',
    },
  };

  const DEFAULT_SETTINGS = {
    autoEnable: true,
    optimizeLongPosts: true,
    longPostThreshold: 120,
    themePreset: 'auto-paper', // 'auto-paper' | 'warm-sepia' | 'mint-eye' | 'midnight' | 'native'
    fontPreset: 'sans',
    customLatinFont: '',
    customCjkFont: '',
    customMonoFont: '',
    fontSize: 17,
    fontWeight: 430,
    lineHeight: 1.78,
    measure: 40, // ic
    paraGap: 1.15, // em
    letterSpacing: 0.005, // em
    firstLineIndent: false,
    wideMedia: true,
    focusMode: false,
    hideFloatingWidgets: true,
    showToc: true,
    showProgressBar: true,
    showReadingMeta: true,
    autoHideHeader: true,
    collapseComments: false,
    rememberProgress: true,
    enableLightbox: true,
    enableShortcuts: true,
    zenMode: false,
    enableSelectionPopover: true,
  };

  let settings = loadSettings();

  const state = {
    url: location.href,
    pageKey: getPageKey(),
    pageKind: 'none', // 'article' | 'longpost' | 'status' | 'none'
    active: false,
    manualOverride: new Map(),
    nativeThemeMode: 'light', // 'light' | 'dim' | 'dark'
    tocItems: [],
    tocSignature: '',
    metaSignature: '',
    tocHiddenTemp: false,
    tocMode: 'hidden', // 'hidden' | 'docked' | 'compact'
    tocDrawerOpen: false,
    tocShiftPx: 0,
    commentsExpanded: false,
    lastScrollY: window.scrollY,
    headerHidden: false,
    progressPct: 0,
    progressRestoredFor: null,
    settingsOpen: false,
    settingsTab: 'type', // 'type' | 'theme' | 'extra'
    lightboxOpen: false,
    selfMutating: false,
  };

  // ============================================================================
  // Storage & URL Helpers
  // ============================================================================

  function loadSettings() {
    try {
      const raw = GM_getValue(STORAGE_KEYS.SETTINGS, null);
      if (raw && typeof raw === 'object') return { ...DEFAULT_SETTINGS, ...raw };
      if (typeof raw === 'string') return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };

      // Migrate v1 settings if present
      const legacy = GM_getValue(STORAGE_KEYS.LEGACY_SETTINGS, null);
      if (legacy && typeof legacy === 'object') {
        const migrated = { ...DEFAULT_SETTINGS, ...legacy };
        if (legacy.paperTheme === false) migrated.themePreset = 'native';
        return migrated;
      }
    } catch (_) {
      // ignore
    }
    return { ...DEFAULT_SETTINGS };
  }

  function saveSettings() {
    try {
      GM_setValue(STORAGE_KEYS.SETTINGS, settings);
    } catch (_) {
      // ignore
    }
  }

  function loadProgressMap() {
    try {
      const raw = GM_getValue(STORAGE_KEYS.PROGRESS, {});
      if (raw && typeof raw === 'object') return raw;
      if (typeof raw === 'string') return JSON.parse(raw);
    } catch (_) {
      // ignore
    }
    return {};
  }

  function saveProgress(pageKey, scrollY, ratio) {
    if (!settings.rememberProgress || !pageKey) return;
    const map = loadProgressMap();
    map[pageKey] = {
      scrollY: Math.round(scrollY),
      ratio: Number(ratio.toFixed(4)),
      updatedAt: Date.now(),
    };
    const entries = Object.entries(map);
    if (entries.length > 60) {
      entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      GM_setValue(STORAGE_KEYS.PROGRESS, Object.fromEntries(entries.slice(0, 60)));
    } else {
      GM_setValue(STORAGE_KEYS.PROGRESS, map);
    }
  }

  function getPageKey(urlStr = location.href) {
    try {
      const u = new URL(urlStr);
      const mStatus = u.pathname.match(/^\/([^/]+)\/status\/(\d+)/i);
      if (mStatus) return `status:${mStatus[2]}`;
      const mArticle = u.pathname.match(/^\/([^/]+)\/article\/(\d+)/i);
      if (mArticle) return `article:${mArticle[2]}`;
      const mIArticle = u.pathname.match(/^\/i\/articles\/([^/?#]+)/i);
      if (mIArticle) return `iarticle:${mIArticle[1]}`;
      return '';
    } catch (_) {
      return '';
    }
  }

  function isCandidateUrl(pathname = location.pathname) {
    return (
      /^\/[^/]+\/status\/\d+/i.test(pathname) ||
      /^\/[^/]+\/article\/\d+/i.test(pathname) ||
      /^\/i\/articles\/[^/]+/i.test(pathname)
    );
  }

  function parseRgbLuminance(bg) {
    if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') return null;
    const m = bg.match(/\d+/g);
    if (!m || m.length < 3) return null;
    const [r, g, b] = m.map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function detectNativeThemeMode() {
    if (document.documentElement.classList.contains('xlr-active') && document.documentElement.classList.contains('xlr-themed')) {
      return state.nativeThemeMode;
    }
    const htmlLum = parseRgbLuminance(getComputedStyle(document.documentElement).backgroundColor);
    const bodyLum = parseRgbLuminance(getComputedStyle(document.body).backgroundColor);
    const lum = htmlLum ?? bodyLum ?? 255;
    if (lum > 180) return 'light';
    if (lum > 18) return 'dim';
    return 'dark';
  }

  function stripTrailingGeneric(fontStr) {
    return fontStr
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !/^(sans-serif|serif|monospace|system-ui|ui-sans-serif|ui-serif)$/i.test(s))
      .join(', ');
  }

  // ============================================================================
  // Dual-Engine DOM Discovery (New X Tailwind/BaseUI + Classic X data-testid)
  // ============================================================================

  function findLayoutNodes() {
    const classicPrimary = document.querySelector('[data-testid="primaryColumn"]');
    if (classicPrimary) {
      return {
        mode: 'classic',
        main: classicPrimary,
        mainGrid: classicPrimary.parentElement,
        aside: document.querySelector('[data-testid="sidebarColumn"]'),
        shell: document.querySelector('main[role="main"]'),
        leftRail: document.querySelector('header[role="banner"]'),
        stickyHeader: classicPrimary.querySelector(':scope > div > div:first-child'),
        timelineWrap: null,
        floatingDock: null,
      };
    }

    const main = document.querySelector('main');
    if (!main) return null;

    const mainGrid = main.parentElement;
    const aside =
      (mainGrid && Array.from(mainGrid.children).find((el) => el.tagName === 'ASIDE')) ||
      document.querySelector('aside');
    const outerGrid = mainGrid?.parentElement || null;
    const shell = outerGrid?.parentElement || null;
    const leftRailCol =
      outerGrid && outerGrid.children.length >= 2 && outerGrid.children[0] !== mainGrid
        ? outerGrid.children[0]
        : null;
    const leftRail = leftRailCol?.firstElementChild || leftRailCol || null;
    // X 新版顶栏类名实测为 x-page-header-surface（旧代码误写 .x-page-head 永远命中不了）
    const stickyHeader =
      main.querySelector('.x-page-header-surface, [class*="x-page-header"]') ||
      Array.from(main.querySelectorAll('div')).find(
        (el) => getComputedStyle(el).position === 'sticky' && el.getBoundingClientRect().top <= 8
      ) ||
      null;
    const timelineWrap =
      main.querySelector('section ul')?.parentElement ||
      main.querySelector('[class*="--x-timeline-max-width"]') ||
      null;
    const grokBtn = document.querySelector('button[aria-label*="Grok"]');
    const floatingDock = grokBtn ? grokBtn.closest('div.fixed') : null;

    return {
      mode: 'new',
      main,
      mainGrid,
      aside,
      shell,
      outerGrid,
      leftRailCol,
      leftRail,
      stickyHeader,
      timelineWrap,
      floatingDock,
    };
  }

  function findFocalArticle(layout = findLayoutNodes()) {
    if (!layout || !layout.main) return null;

    if (layout.mode === 'classic') {
      const readView =
        document.querySelector('[data-testid="twitterArticleReadView"]') ||
        document.querySelector('[data-testid="twitterArticleRichTextView"]') ||
        document.querySelector('[data-testid="longformRichTextComponent"]');
      if (readView) return readView.closest('article[data-testid="tweet"]') || readView;

      const tweets = Array.from(layout.main.querySelectorAll('article[data-testid="tweet"]'));
      const statusMatch = location.pathname.match(/\/status\/(\d+)/i);
      if (statusMatch) {
        const id = statusMatch[1];
        const exact = tweets.find(
          (t) => t.querySelector(`a[href*="/status/${id}"]`) && !t.closest('[data-testid="quoteTweet"]')
        );
        if (exact) return exact;
      }
      return tweets[0] || null;
    }

    const articles = layout.main.querySelectorAll('article');
    for (const art of articles) {
      if (art.closest('div[role="article"]')) continue;
      if (art.parentElement?.closest('article')) continue;
      return art;
    }
    return articles[0] || null;
  }

  function getFocalPureText(focal) {
    if (!focal) return '';
    const articleBody = focal.querySelector('.x-article-body');
    if (articleBody) {
      return (articleBody.textContent || '').trim();
    }
    const lead = focal.querySelector('[data-testid="tweetText"], .whitespace-pre-wrap');
    if (lead && !lead.closest('.xlr-quote-card')) {
      return (lead.textContent || '').trim();
    }
    const clone = focal.cloneNode(true);
    clone.querySelectorAll('article, [data-testid="quoteTweet"], button, svg, nav, style, script').forEach((el) => el.remove());
    return (clone.textContent || '').trim();
  }

  function detectPageKind() {
    if (!isCandidateUrl()) return 'none';
    if (/^\/[^/]+\/article\/\d+/i.test(location.pathname) || /^\/i\/articles\//i.test(location.pathname)) {
      return 'article';
    }
    const layout = findLayoutNodes();
    if (!layout || !layout.main) return 'status';

    if (
      document.querySelector('[data-testid="twitterArticleReadView"]') ||
      layout.main.querySelector('.x-article-body, h1.font-article, h2.font-article')
    ) {
      return 'article';
    }

    const headText = (layout.stickyHeader?.textContent || '').trim();
    if (/^(文章|Article|Articles)\b/i.test(headText)) {
      return 'article';
    }

    const focal = findFocalArticle(layout);
    if (focal) {
      const pure = getFocalPureText(focal);
      const lineBreaks = (pure.match(/\n/g) || []).length;
      if (pure.length >= settings.longPostThreshold || lineBreaks >= 3) {
        return 'longpost';
      }
    }
    return 'status';
  }

  function shouldActivate() {
    if (!isCandidateUrl()) return false;
    const key = state.pageKey;
    if (state.manualOverride.has(key)) return state.manualOverride.get(key);
    if (!settings.autoEnable) return false;
    if (state.pageKind === 'article') return true;
    if (state.pageKind === 'longpost' && settings.optimizeLongPosts) return true;
    return false;
  }

  // ============================================================================
  // Styles
  // ============================================================================

  GM_addStyle(`
    :root {
      --xlr-font-latin: 'Inter', 'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI';
      --xlr-font-cjk: 'PingFang SC', 'HarmonyOS Sans SC', 'Noto Sans SC', 'Source Han Sans SC', 'Microsoft YaHei';
      --xlr-font-mono: 'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Consolas;
      --xlr-font-generic: sans-serif;

      --xlr-font-size: 17px;
      --xlr-font-weight: 430;
      --xlr-line-height: 1.78;
      --xlr-measure-n: 40;
      --xlr-measure-px: calc(var(--xlr-measure-n) * var(--xlr-font-size));
      --xlr-para-gap: 1.15em;
      --xlr-letter-spacing: 0.005em;

      --xlr-bg: #FAF9F5;
      --xlr-fg: #1F2328;
      --xlr-muted: #59636E;
      --xlr-surface: #F1EFE8;
      --xlr-surface-hover: #E8E5DC;
      --xlr-border: rgba(31, 35, 40, 0.09);
      --xlr-accent: #1D9BF0;
      --xlr-link: #1A6FB3;
      --xlr-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
    }

    /* Theme Presets */
    html.xlr-palette-dim {
      --xlr-bg: #17212B;
      --xlr-fg: #DCE3EA;
      --xlr-muted: #8B9BB0;
      --xlr-surface: #1F2C3A;
      --xlr-surface-hover: #273748;
      --xlr-border: rgba(220, 227, 234, 0.10);
      --xlr-link: #6CB8F6;
      --xlr-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
    }

    html.xlr-palette-dark {
      --xlr-bg: #141619;
      --xlr-fg: #E2E5E9;
      --xlr-muted: #8E96A0;
      --xlr-surface: #1D2025;
      --xlr-surface-hover: #262A31;
      --xlr-border: rgba(226, 229, 233, 0.10);
      --xlr-link: #74B9FF;
      --xlr-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
    }

    html.xlr-palette-sepia {
      --xlr-bg: #F4ECD8;
      --xlr-fg: #2C241B;
      --xlr-muted: #6E5F4D;
      --xlr-surface: #EAE0C8;
      --xlr-surface-hover: #E0D3B6;
      --xlr-border: rgba(44, 36, 27, 0.11);
      --xlr-accent: #B45309;
      --xlr-link: #9A4A10;
      --xlr-shadow: 0 8px 30px rgba(44, 36, 27, 0.12);
    }

    html.xlr-palette-mint {
      --xlr-bg: #EEF4EE;
      --xlr-fg: #1E2A22;
      --xlr-muted: #526658;
      --xlr-surface: #E2ECE2;
      --xlr-surface-hover: #D5E3D6;
      --xlr-border: rgba(30, 42, 34, 0.10);
      --xlr-accent: #1F7A4C;
      --xlr-link: #196B42;
      --xlr-shadow: 0 8px 30px rgba(30, 42, 34, 0.10);
    }

    html.xlr-palette-midnight {
      --xlr-bg: #121821;
      --xlr-fg: #D8E0EA;
      --xlr-muted: #7F8FA4;
      --xlr-surface: #1A2330;
      --xlr-surface-hover: #233042;
      --xlr-border: rgba(216, 224, 234, 0.10);
      --xlr-accent: #38BDF8;
      --xlr-link: #7DD3FC;
      --xlr-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
    }

    /* ============ X Native Semantic Variable Takeover (Anti-Bleed) ============
       X 新版 Tailwind 语义类（text-primary/bg-modal/border-normal 等）最终都读
       --x-* 变量。把这组变量整体映射到阅读主题变量上，深色主题下顶栏标题、
       作者名、时间戳、发帖按钮、引用卡、评论区就不会再出现黑字压暗底的穿透。 */
    html.xlr-active.xlr-themed {
      /* X 的 --x-* 变量定义带 !important，普通声明压不过去，必须同样加 !important。
         作用域限定激活+已主题化：阅读模式关闭时 --xlr-* 仍可供工具栏使用，
         但 --x-* 必须原样归还 X，否则主页等页面会被主题变量染色污染。
         不再按 palette 类枚举：auto-paper 在 X 浅色模式下不挂任何 palette 类，
         枚举会漏掉默认纸感浅色模式；native 主题不带 xlr-themed，天然零污染。 */
      --x-fg-primary: var(--xlr-fg) !important;
      --x-fg-secondary: var(--xlr-muted) !important;
      --x-bg-primary: var(--xlr-bg) !important;
      --x-bg-secondary: var(--xlr-surface) !important;
      --x-bg-modal: var(--xlr-bg) !important;
      --x-border-normal: var(--xlr-border) !important;
      --x-border-divider: var(--xlr-border) !important;
      --x-border-hover: var(--xlr-border) !important;
      --x-border-media: var(--xlr-border) !important;
      --x-btn-primary: var(--xlr-accent) !important;
      --x-btn-primary-hover: var(--xlr-accent) !important;
      --x-btn-primary-pressed: var(--xlr-accent) !important;
      --x-btn-secondary: var(--xlr-surface) !important;
      --x-btn-secondary-hover: var(--xlr-surface-hover) !important;
      --x-btn-secondary-pressed: var(--xlr-surface-hover) !important;
    }
    html.xlr-active.xlr-themed.xlr-palette-dim,
    html.xlr-active.xlr-themed.xlr-palette-dark,
    html.xlr-active.xlr-themed.xlr-palette-midnight {
      color-scheme: dark;
    }

    /* ==================== Unlock New X Timeline Width Variable ==================== */
    html.xlr-active {
      --x-timeline-max-width: calc(var(--xlr-measure-px) + 64px) !important;
    }

    /* ==================== Full-Page Theme Surface (A1) ==================== */
    html.xlr-active.xlr-themed,
    html.xlr-active.xlr-themed body {
      background-color: var(--xlr-bg) !important;
      color: var(--xlr-fg) !important;
      min-height: 100% !important;
    }

    html.xlr-active.xlr-themed .xlr-main,
    html.xlr-active.xlr-themed .xlr-left-rail,
    html.xlr-active.xlr-themed .xlr-shell {
      background-color: var(--xlr-bg) !important;
    }

    html.xlr-active.xlr-themed .xlr-sticky-header {
      background-color: color-mix(in srgb, var(--xlr-bg) 88%, transparent) !important;
      backdrop-filter: blur(12px) !important;
      -webkit-backdrop-filter: blur(12px) !important;
      border-bottom-color: var(--xlr-border) !important;
      color: var(--xlr-fg) !important;
    }
    /* 引用卡内链接跟随主题（原生链接色在深色底上对比不足时兜底） */
    html.xlr-active.xlr-themed .xlr-quote-card a {
      color: var(--xlr-link) !important;
    }

    /* ==================== Layout: Keep Left, Expand Middle + Right ==================== */
    html.xlr-active .xlr-aside,
    html.xlr-active [data-testid="sidebarColumn"] {
      display: none !important;
    }

    html.xlr-active.xlr-hide-dock .xlr-floating-dock {
      display: none !important;
    }

    html.xlr-active .xlr-shell {
      max-width: min(1600px, 100vw) !important;
      width: 100% !important;
    }

    html.xlr-active .xlr-main-grid {
      grid-template-columns: minmax(0, 1fr) !important;
      display: grid !important;
      width: 100% !important;
      max-width: none !important;
    }

    html.xlr-active .xlr-main {
      max-width: none !important;
      width: 100% !important;
      flex: 1 1 auto !important;
      border-right: none !important;
      border-left: 1px solid var(--xlr-border) !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
    }

    html.xlr-active .xlr-main section {
      width: 100% !important;
      max-width: none !important;
    }

    html.xlr-active .xlr-timeline-wrap {
      max-width: calc(var(--xlr-measure-px) + 64px) !important;
      width: 100% !important;
      margin-left: auto !important;
      margin-right: auto !important;
      box-sizing: border-box !important;
      transition: transform 0.2s ease;
    }

    /* Classic X fallback */
    html.xlr-active [data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div {
      max-width: calc(var(--xlr-measure-px) + 64px) !important;
      width: 100% !important;
      margin-left: auto !important;
      margin-right: auto !important;
      padding-left: 32px !important;
      padding-right: 32px !important;
      box-sizing: border-box !important;
    }

    html.xlr-active.xlr-has-toc.xlr-toc-docked .xlr-timeline-wrap,
    html.xlr-active.xlr-has-toc.xlr-toc-docked [data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div {
      transform: translateX(var(--xlr-toc-shift, 0px));
    }

    /* ==================== Cuvii Typography Engine (A2) ==================== */
    html.xlr-active .xlr-focal-article .x-article-body,
    html.xlr-active .xlr-focal-article .x-article-body p,
    html.xlr-active .xlr-focal-article .x-article-body li,
    html.xlr-active .xlr-focal-article .xlr-prose:not(h1):not(h2):not(h3),
    html.xlr-active [data-testid="twitterArticleReadView"] p,
    html.xlr-active [data-testid="twitterArticleRichTextView"] div[data-block="true"],
    html.xlr-active .xlr-focal-article [data-testid="tweetText"] {
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), var(--xlr-font-generic) !important;
      font-size: var(--xlr-font-size) !important;
      line-height: var(--xlr-line-height) !important;
      font-weight: var(--xlr-font-weight) !important;
      letter-spacing: var(--xlr-letter-spacing) !important;
      text-autospace: normal;
      text-wrap: pretty;
      font-variant-numeric: tabular-nums;
      font-kerning: normal;
      font-feature-settings: "kern" 1, "liga" 1;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }

    html.xlr-active.xlr-themed .xlr-focal-article .x-article-body,
    html.xlr-active.xlr-themed .xlr-focal-article .x-article-body p,
    html.xlr-active.xlr-themed .xlr-focal-article .x-article-body li,
    html.xlr-active.xlr-themed .xlr-focal-article .xlr-prose:not(h1):not(h2):not(h3),
    html.xlr-active.xlr-themed .xlr-focal-article [data-testid="tweetText"] {
      color: var(--xlr-fg) !important;
    }

    html.xlr-active .xlr-focal-article .x-article-body p span,
    html.xlr-active .xlr-focal-article .xlr-prose:not(h1):not(h2):not(h3) span {
      font-family: inherit !important;
      font-size: inherit !important;
      line-height: inherit !important;
      font-weight: inherit !important;
      letter-spacing: inherit !important;
      text-autospace: normal;
    }

    /* Preserve bold/strong inside prose */
    html.xlr-active .xlr-focal-article .x-article-body strong,
    html.xlr-active .xlr-focal-article .x-article-body b,
    html.xlr-active .xlr-focal-article .xlr-prose strong,
    html.xlr-active .xlr-focal-article .xlr-prose b {
      font-weight: 700 !important;
    }

    /* Refined subtle links inside prose */
    html.xlr-active .xlr-focal-article .x-article-body a,
    html.xlr-active .xlr-focal-article .xlr-prose a {
      color: var(--xlr-link) !important;
      text-decoration: underline !important;
      text-decoration-color: color-mix(in srgb, var(--xlr-link) 38%, transparent) !important;
      text-underline-offset: 0.22em !important;
      text-decoration-thickness: 1px !important;
      transition: text-decoration-color 0.15s ease;
    }
    html.xlr-active .xlr-focal-article .x-article-body a:hover,
    html.xlr-active .xlr-focal-article .xlr-prose a:hover {
      text-decoration-color: var(--xlr-link) !important;
    }

    /* Paragraph rhythm */
    html.xlr-active .xlr-focal-article .x-article-body p,
    html.xlr-active .xlr-focal-article .xlr-prose-para,
    html.xlr-active [data-testid="twitterArticleRichTextView"] div[data-block="true"] {
      margin-top: 0 !important;
      margin-bottom: var(--xlr-para-gap) !important;
      text-wrap: pretty;
    }

    /* Optional First-Line Indent (Chinese essay style) */
    html.xlr-active.xlr-indent .xlr-focal-article .x-article-body p,
    html.xlr-active.xlr-indent .xlr-focal-article .xlr-prose-para,
    html.xlr-active.xlr-indent .xlr-lp-para {
      text-indent: 2em !important;
    }

    /* Long-post virtual paragraphs (whitespace-pre-wrap 无 <p> 时的安全分段) */
    html.xlr-active .xlr-lp-para {
      display: block !important;
      margin-top: 0 !important;
      margin-bottom: var(--xlr-para-gap) !important;
      white-space: pre-wrap;
      overflow-wrap: break-word;
    }
    html.xlr-active .xlr-lp-para:last-child {
      margin-bottom: 0 !important;
    }
    html.xlr-active.xlr-focus-mode .xlr-lp-para {
      opacity: 0.36 !important;
      transition: opacity 0.16s ease !important;
    }
    html.xlr-active.xlr-focus-mode .xlr-lp-para:hover {
      opacity: 1 !important;
    }

    /* Zen Mode: 收起左侧栏整列（搜索框在栏内一并收起）。
       注意：外层网格第一轨为 auto，空轨仍会被内容撑开，且主列带 col-start-2，
       必须显式收成单列并把子项钉回第 1 列，否则正文会被挤到右侧窄条。 */
    html.xlr-active.xlr-zen .xlr-left-rail,
    html.xlr-active.xlr-zen .xlr-left-col {
      display: none !important;
    }
    html.xlr-active.xlr-zen .xlr-outer {
      grid-template-columns: minmax(0, 1fr) !important;
      justify-content: stretch !important;
    }
    html.xlr-active.xlr-zen .xlr-outer > * {
      grid-column: 1 !important;
    }
    html.xlr-active.xlr-zen [data-testid="sidebarColumn"] {
      display: none !important;
    }
    /* 禅模式精修：左栏已收起，主列那条 border-left 是残留分隔线，必须去掉；
       正文偏移交由自适应 TOC 布局变量 --xlr-toc-shift 统一计算（宽屏下自动为 0px 居中）。 */
    html.xlr-active.xlr-zen .xlr-main {
      border-left: none !important;
    }

    /* Lists */
    html.xlr-active .xlr-focal-article .x-article-body ul,
    html.xlr-active .xlr-focal-article .x-article-body ol {
      padding-left: 1.5em !important;
      margin-top: 0.4em !important;
      margin-bottom: var(--xlr-para-gap) !important;
    }
    html.xlr-active .xlr-focal-article .x-article-body li {
      margin-bottom: 0.45em !important;
    }

    /* Headings: inner-tight / outer-loose proximity + scroll-margin for TOC jump */
    html.xlr-active .xlr-focal-article h1,
    html.xlr-active .xlr-focal-article h1.font-article,
    html.xlr-active [data-testid="twitter-article-title"] {
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), var(--xlr-font-generic) !important;
      font-size: calc(var(--xlr-font-size) * 1.85) !important;
      line-height: 1.24 !important;
      letter-spacing: -0.025em !important;
      font-weight: 700 !important;
      text-wrap: balance !important;
      margin-top: 0.7em !important;
      margin-bottom: 0.75em !important;
      scroll-margin-top: 76px !important;
    }

    html.xlr-active .xlr-focal-article h2,
    html.xlr-active .xlr-focal-article h2.font-article {
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), var(--xlr-font-generic) !important;
      font-size: calc(var(--xlr-font-size) * 1.38) !important;
      line-height: 1.3 !important;
      letter-spacing: -0.018em !important;
      font-weight: 650 !important;
      text-wrap: balance !important;
      margin-top: 2.25em !important;
      margin-bottom: 0.55em !important;
      scroll-margin-top: 76px !important;
    }

    html.xlr-active .xlr-focal-article h3,
    html.xlr-active .xlr-focal-article h3.font-article {
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), var(--xlr-font-generic) !important;
      font-size: calc(var(--xlr-font-size) * 1.16) !important;
      line-height: 1.36 !important;
      letter-spacing: -0.01em !important;
      font-weight: 600 !important;
      text-wrap: balance !important;
      margin-top: 1.75em !important;
      margin-bottom: 0.45em !important;
      scroll-margin-top: 76px !important;
    }

    html.xlr-active.xlr-themed .xlr-focal-article h1,
    html.xlr-active.xlr-themed .xlr-focal-article h2,
    html.xlr-active.xlr-themed .xlr-focal-article h3 {
      color: var(--xlr-fg) !important;
    }

    /* Inline code visual-size calibration (0.875em) */
    html.xlr-active .xlr-focal-article code {
      font-family: var(--xlr-font-mono), monospace !important;
      font-size: 0.875em !important;
      padding: 0.14em 0.38em;
      border-radius: 5px;
      background: var(--xlr-surface);
    }

    html.xlr-active .xlr-focal-article pre {
      position: relative !important;
      font-family: var(--xlr-font-mono), monospace !important;
      font-size: 0.86em !important;
      line-height: 1.6 !important;
      background: var(--xlr-surface) !important;
      border-radius: 10px !important;
      border: 1px solid var(--xlr-border) !important;
      padding: 16px 20px !important;
      overflow-x: auto !important;
    }

    html.xlr-active .xlr-focal-article pre code {
      background: transparent !important;
      padding: 0 !important;
      font-size: 1em !important;
    }

    .xlr-code-copy {
      position: absolute;
      top: 8px;
      right: 10px;
      padding: 3px 9px;
      border-radius: 6px;
      border: 1px solid var(--xlr-border);
      background: var(--xlr-bg);
      color: var(--xlr-muted);
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-size: 11.5px;
      cursor: pointer;
      opacity: 0.72;
      transition: opacity 0.15s ease, color 0.15s ease;
    }
    .xlr-code-copy:hover {
      opacity: 1;
      color: var(--xlr-fg);
    }

    /* Blockquote & Quote Tweet Softening (A3) */
    html.xlr-active .xlr-focal-article blockquote {
      margin: 1.5em 0 !important;
      padding: 0.75em 1.25em !important;
      border-left: 3px solid var(--xlr-accent) !important;
      background: var(--xlr-surface) !important;
      border-radius: 0 10px 10px 0 !important;
      color: var(--xlr-muted) !important;
    }

    html.xlr-active .xlr-quote-card {
      border-color: var(--xlr-border) !important;
      background-color: var(--xlr-surface) !important;
      border-radius: 14px !important;
    }

    /* Wide Media Breakout (A3) */
    @media (min-width: 1200px) {
      html.xlr-active.xlr-wide-media .xlr-focal-article figure,
      html.xlr-active.xlr-wide-media .xlr-focal-article pre {
        width: min(calc(100% + 96px), calc(100vw - 460px)) !important;
        max-width: none !important;
        margin-left: 50% !important;
        transform: translateX(-50%) !important;
        border-radius: 12px !important;
      }
      html.xlr-active.xlr-wide-media .xlr-focal-article figure a,
      html.xlr-active.xlr-wide-media .xlr-focal-article figure img {
        max-width: 100% !important;
      }
    }

    html.xlr-active.xlr-lightbox-on .xlr-focal-article img {
      cursor: zoom-in !important;
    }

    /* Paragraph Focus Mode (A4) */
    html.xlr-active.xlr-focus-mode .xlr-focal-article .x-article-body p,
    html.xlr-active.xlr-focus-mode .xlr-focal-article .x-article-body li,
    html.xlr-active.xlr-focus-mode .xlr-focal-article .xlr-prose-para,
    html.xlr-active.xlr-focus-mode [data-testid="twitterArticleRichTextView"] div[data-block="true"] {
      opacity: 0.36 !important;
      transition: opacity 0.16s ease !important;
    }
    html.xlr-active.xlr-focus-mode .xlr-focal-article .x-article-body p:hover,
    html.xlr-active.xlr-focus-mode .xlr-focal-article .x-article-body li:hover,
    html.xlr-active.xlr-focus-mode .xlr-focal-article .xlr-prose-para:hover,
    html.xlr-active.xlr-focus-mode [data-testid="twitterArticleRichTextView"] div[data-block="true"]:hover {
      opacity: 1 !important;
    }

    /* Auto-Hide Sticky Top Header (B2) */
    html.xlr-active .xlr-sticky-header {
      transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
    }
    html.xlr-active.xlr-header-hidden .xlr-sticky-header {
      transform: translateY(-105%);
      opacity: 0;
      pointer-events: none;
    }

    /* ==================== Left Sidebar Proxy Search Box ==================== */
    #xlr-left-search {
      display: none;
      margin: 8px 12px 10px 8px;
      width: calc(100% - 20px);
      max-width: 236px;
      position: relative;
      z-index: 20;
      flex-shrink: 0;
    }
    html.xlr-active #xlr-left-search {
      display: block;
    }
    @media (max-width: 1180px) {
      #xlr-left-search {
        display: none !important;
      }
    }
    #xlr-left-search form {
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--xlr-surface);
      border: 1px solid var(--xlr-border);
      border-radius: 9999px;
      padding: 8px 14px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    #xlr-left-search form:focus-within {
      border-color: var(--xlr-accent);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--xlr-accent) 18%, transparent);
    }
    #xlr-left-search svg {
      width: 15px;
      height: 15px;
      flex: 0 0 auto;
      color: var(--xlr-muted);
    }
    #xlr-left-search input {
      width: 100%;
      border: none;
      outline: none;
      background: transparent;
      color: var(--xlr-fg);
      font-size: 13.5px;
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
    }
    #xlr-left-search input::placeholder {
      color: var(--xlr-muted);
    }

    /* ==================== Top Reading Progress Bar (B1) ==================== */
    #xlr-progress-bar {
      position: fixed;
      top: 0;
      left: 0;
      height: 2.5px;
      width: 0%;
      background: linear-gradient(90deg, var(--xlr-accent), color-mix(in srgb, var(--xlr-accent) 60%, #FFFFFF));
      z-index: 99990;
      pointer-events: none;
      transition: width 0.08s linear;
      display: none;
    }
    html.xlr-active.xlr-show-progress #xlr-progress-bar {
      display: block;
    }

    /* ==================== Reading Meta Bar (B1) ==================== */
    #xlr-meta-bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin: 12px 0 10px 0;
      padding: 0 16px;
      box-sizing: border-box;
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-size: 12.5px;
      color: var(--xlr-muted);
      font-variant-numeric: tabular-nums;
    }
    #xlr-meta-bar .xlr-meta-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--xlr-surface);
      border: 1px solid var(--xlr-border);
    }

    /* ==================== Right-Side Floating Auto TOC (B1) ==================== */
    #xlr-toc {
      position: fixed;
      top: 86px;
      right: var(--xlr-toc-right, 24px);
      width: var(--xlr-toc-width, 224px);
      max-height: calc(100vh - 170px);
      overflow-y: auto;
      padding: 12px 14px;
      border-radius: 14px;
      background: color-mix(in srgb, var(--xlr-bg) 88%, transparent);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid var(--xlr-border);
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-size: 13px;
      line-height: 1.45;
      z-index: 9990;
      display: none;
      scrollbar-width: thin;
      box-sizing: border-box;
    }
    html.xlr-active.xlr-has-toc.xlr-toc-docked #xlr-toc {
      display: block;
    }
    html.xlr-active.xlr-toc-compact #xlr-toc {
      top: auto;
      bottom: 76px;
      right: 16px;
      width: min(280px, calc(100vw - 32px));
      max-height: min(62vh, calc(100vh - 140px));
      background: color-mix(in srgb, var(--xlr-bg) 96%, transparent);
      box-shadow: var(--xlr-shadow);
      z-index: 99945;
      display: none;
    }
    html.xlr-active.xlr-toc-compact.xlr-toc-drawer-open #xlr-toc {
      display: block;
    }
    #xlr-toc .xlr-toc-title {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--xlr-muted);
      margin-bottom: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-variant-numeric: tabular-nums;
    }
    #xlr-toc ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #xlr-toc li a {
      display: block;
      padding: 4px 8px;
      border-radius: 7px;
      color: var(--xlr-muted);
      text-decoration: none;
      transition: background 0.15s ease, color 0.15s ease;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #xlr-toc li a:hover {
      background: var(--xlr-surface);
      color: var(--xlr-fg);
    }
    #xlr-toc li a.xlr-toc-active {
      background: var(--xlr-surface);
      color: var(--xlr-accent);
      font-weight: 600;
    }
    #xlr-toc li.xlr-toc-h3 a {
      padding-left: 18px;
      font-size: 12.5px;
    }

    /* ==================== Comment Collapse (B3) ==================== */
    html.xlr-active .xlr-reply-hidden {
      display: none !important;
    }
    #xlr-comments-bar {
      margin: 20px 0 28px 0;
      padding: 0 16px;
      box-sizing: border-box;
    }
    #xlr-comments-bar button {
      width: 100%;
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid var(--xlr-border);
      background: var(--xlr-surface);
      color: var(--xlr-fg);
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s ease;
    }
    #xlr-comments-bar button:hover {
      background: var(--xlr-surface-hover);
    }

    /* ==================== Floating Control Pill (Zero-Overlap) ==================== */
    #xlr-toolbar {
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 99950;
      display: none;
      align-items: center;
      gap: 4px;
      padding: 5px 6px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--xlr-bg) 92%, transparent);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid var(--xlr-border);
      box-shadow: var(--xlr-shadow);
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      transition: right 0.2s ease;
    }
    html.xlr-active:not(.xlr-hide-dock) #xlr-toolbar {
      right: 88px;
    }
    #xlr-toolbar.xlr-visible {
      display: inline-flex;
    }
    #xlr-toolbar button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      height: 32px;
      padding: 0 11px;
      border: none;
      border-radius: 999px;
      background: transparent;
      color: var(--xlr-fg);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
      white-space: nowrap;
    }
    #xlr-toolbar button:hover {
      background: var(--xlr-surface);
    }
    #xlr-toolbar button.xlr-btn-on {
      background: var(--xlr-accent);
      color: #FFFFFF;
    }
    #xlr-toolbar button.xlr-icon-btn {
      width: 32px;
      padding: 0;
    }

    /* ==================== Tabbed Settings Drawer ==================== */
    #xlr-settings-backdrop {
      position: fixed;
      inset: 0;
      /* 无暗幕 + pointer-events:none：打开设置时正文保持完全可见且可交互，
         滚轮能直接滚正文、边滚边调字号/行宽/主题实时预览；
         收起改由 document mousedown 在点击抽屉/工具栏外部时触发 */
      background: transparent;
      pointer-events: none;
      z-index: 99960;
      display: none;
    }
    #xlr-settings-backdrop.xlr-open {
      display: block;
    }
    #xlr-settings-drawer {
      position: fixed;
      top: 16px;
      right: 16px;
      bottom: 16px;
      width: 356px;
      max-width: calc(100vw - 32px);
      background: var(--xlr-bg);
      color: var(--xlr-fg);
      border: 1px solid var(--xlr-border);
      border-radius: 18px;
      box-shadow: var(--xlr-shadow);
      z-index: 99970;
      display: none;
      flex-direction: column;
      overflow: hidden;
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
    }
    #xlr-settings-drawer.xlr-open {
      display: flex;
    }
    .xlr-drawer-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 15px 20px 10px 20px;
    }
    .xlr-drawer-head h3 {
      margin: 0;
      font-size: 15px;
      font-weight: 650;
      color: var(--xlr-fg);
    }
    .xlr-drawer-head span {
      font-size: 11px;
      color: var(--xlr-muted);
      margin-left: 6px;
      font-weight: 400;
    }
    .xlr-drawer-close {
      border: none;
      background: transparent;
      color: var(--xlr-muted);
      font-size: 18px;
      cursor: pointer;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: grid;
      place-items: center;
    }
    .xlr-drawer-close:hover {
      background: var(--xlr-surface);
      color: var(--xlr-fg);
    }
    .xlr-tabs {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      margin: 0 16px 12px 16px;
      padding: 3px;
      border-radius: 10px;
      background: var(--xlr-surface);
      border: 1px solid var(--xlr-border);
    }
    .xlr-tab-btn {
      border: none;
      background: transparent;
      color: var(--xlr-muted);
      font-size: 12.5px;
      font-weight: 500;
      padding: 6px 0;
      border-radius: 7px;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .xlr-tab-btn.xlr-tab-active {
      background: var(--xlr-bg);
      color: var(--xlr-fg);
      font-weight: 600;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    }
    .xlr-drawer-body {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 4px 20px 24px 20px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .xlr-tab-pane {
      display: none;
      flex-direction: column;
      gap: 18px;
    }
    .xlr-tab-pane.xlr-pane-active {
      display: flex;
    }
    .xlr-group {
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .xlr-group-title {
      font-size: 11px;
      font-weight: 650;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--xlr-muted);
    }
    .xlr-theme-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .xlr-theme-card {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid var(--xlr-border);
      background: var(--xlr-surface);
      color: var(--xlr-fg);
      font-size: 12.5px;
      cursor: pointer;
      text-align: left;
      transition: border-color 0.15s ease, transform 0.1s ease;
    }
    .xlr-theme-card:hover {
      background: var(--xlr-surface-hover);
    }
    .xlr-theme-card.xlr-theme-selected {
      border-color: var(--xlr-accent);
      box-shadow: 0 0 0 1.5px var(--xlr-accent);
    }
    .xlr-swatch {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      border: 1px solid rgba(128, 128, 128, 0.35);
      flex: 0 0 auto;
    }
    .xlr-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13.5px;
    }
    .xlr-row label {
      color: var(--xlr-fg);
      cursor: pointer;
    }
    .xlr-slider-row {
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
    }
    .xlr-slider-top {
      display: flex;
      justify-content: space-between;
      color: var(--xlr-fg);
    }
    .xlr-slider-val {
      color: var(--xlr-muted);
      font-variant-numeric: tabular-nums;
      font-size: 12.5px;
    }
    .xlr-slider-row input[type="range"] {
      width: 100%;
      accent-color: var(--xlr-accent);
      cursor: pointer;
    }
    .xlr-input,
    .xlr-select {
      width: 100%;
      padding: 7px 10px;
      border-radius: 9px;
      border: 1px solid var(--xlr-border);
      background: var(--xlr-surface);
      color: var(--xlr-fg);
      font-size: 13px;
      box-sizing: border-box;
      outline: none;
    }
    .xlr-input:focus,
    .xlr-select:focus {
      border-color: var(--xlr-accent);
    }
    .xlr-switch {
      appearance: none;
      width: 36px;
      height: 20px;
      border-radius: 999px;
      background: var(--xlr-surface-hover);
      border: 1px solid var(--xlr-border);
      position: relative;
      cursor: pointer;
      transition: background 0.16s ease;
      flex: 0 0 auto;
    }
    .xlr-switch::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #FFFFFF;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
      transition: transform 0.16s ease;
    }
    .xlr-switch:checked {
      background: var(--xlr-accent);
      border-color: var(--xlr-accent);
    }
    .xlr-switch:checked::after {
      transform: translateX(16px);
    }
    .xlr-shortcut-list {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 6px 12px;
      font-size: 12px;
      color: var(--xlr-muted);
      background: var(--xlr-surface);
      padding: 10px 12px;
      border-radius: 10px;
    }
    .xlr-shortcut-list kbd {
      font-family: var(--xlr-font-mono), monospace;
      font-size: 11px;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--xlr-bg);
      border: 1px solid var(--xlr-border);
      color: var(--xlr-fg);
      justify-self: start;
    }
    .xlr-drawer-foot {
      padding: 12px 20px;
      border-top: 1px solid var(--xlr-border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--xlr-muted);
    }
    .xlr-reset-btn {
      border: 1px solid var(--xlr-border);
      background: var(--xlr-surface);
      color: var(--xlr-fg);
      padding: 6px 12px;
      border-radius: 8px;
      font-size: 12.5px;
      cursor: pointer;
    }
    .xlr-reset-btn:hover {
      background: var(--xlr-surface-hover);
    }

    /* ==================== Toast & Resume Pill ==================== */
    #xlr-toast {
      position: fixed;
      left: 50%;
      bottom: 28px;
      transform: translateX(-50%) translateY(16px);
      z-index: 99995;
      padding: 9px 16px;
      border-radius: 999px;
      background: var(--xlr-fg);
      color: var(--xlr-bg);
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-size: 13px;
      font-weight: 500;
      box-shadow: var(--xlr-shadow);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    #xlr-toast.xlr-show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
      pointer-events: auto;
    }
    #xlr-toast button {
      border: none;
      background: var(--xlr-accent);
      color: #FFFFFF;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    /* ==================== Smooth Image Lightbox (C4) ==================== */
    #xlr-lightbox {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: rgba(10, 12, 16, 0.88);
      backdrop-filter: blur(8px);
      display: none;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      user-select: none;
    }
    #xlr-lightbox.xlr-open {
      display: flex;
    }
    #xlr-lightbox img {
      max-width: 90vw;
      max-height: 90vh;
      border-radius: 8px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
      transform-origin: center center;
      cursor: grab;
      transition: transform 0.06s ease-out;
    }
    #xlr-lightbox img:active {
      cursor: grabbing;
    }
    #xlr-lightbox-hint {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      color: rgba(255, 255, 255, 0.72);
      font-size: 12px;
      background: rgba(0, 0, 0, 0.45);
      padding: 5px 12px;
      border-radius: 999px;
      pointer-events: none;
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
    }
    .xlr-lb-nav {
      position: fixed;
      top: 50%;
      transform: translateY(-50%);
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(20, 24, 32, 0.65);
      color: #fff;
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
      transition: background 0.15s ease;
    }
    .xlr-lb-nav:hover { background: rgba(20, 24, 32, 0.9); }
    .xlr-lb-prev { left: 20px; }
    .xlr-lb-next { right: 20px; }
    .xlr-lb-bar {
      position: fixed;
      bottom: 52px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 12px;
      color: rgba(255, 255, 255, 0.9);
      font-size: 12.5px;
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-variant-numeric: tabular-nums;
      z-index: 2;
    }
    .xlr-lb-bar a {
      color: #fff;
      background: rgba(20, 24, 32, 0.65);
      border: 1px solid rgba(255, 255, 255, 0.25);
      padding: 4px 12px;
      border-radius: 999px;
      text-decoration: none;
    }
    .xlr-lb-bar a:hover { background: rgba(20, 24, 32, 0.9); }

    /* ==================== Selection Popover (划词微浮窗) ==================== */
    #xlr-selpop {
      position: fixed;
      z-index: 99980;
      display: none;
      align-items: center;
      gap: 2px;
      padding: 3px;
      border-radius: 999px;
      background: var(--xlr-fg);
      color: var(--xlr-bg);
      box-shadow: var(--xlr-shadow);
      font-family: var(--xlr-font-latin), var(--xlr-font-cjk), sans-serif;
      font-size: 12.5px;
      transform: translate(-50%, -130%);
      white-space: nowrap;
    }
    #xlr-selpop.xlr-show { display: inline-flex; }
    #xlr-selpop button {
      border: none;
      background: transparent;
      color: inherit;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 12.5px;
      cursor: pointer;
    }
    #xlr-selpop button:hover {
      background: color-mix(in srgb, var(--xlr-bg) 18%, transparent);
    }
  `);

  // ============================================================================
  // Idempotent, Zero-Reflow DOM Marking & CSS Variable Sync
  // ============================================================================

  function addClassOnce(el, cls) {
    if (el && !el.classList.contains(cls)) el.classList.add(cls);
  }

  // ============================================================================
  // Long-Post Virtual Paragraphs
  // X 长推文只有单个 whitespace-pre-wrap 容器（段落间是空行，内部是单个换行），
  // 没有 <p> 可挂样式。这里仅在阅读模式激活时，把容器子节点按空行切成
  // span.xlr-lp-para（移动原节点、不复制文本），停用/切页时无损还原；
  // 若 X 已重渲染导致文本签名变化，则只展平我们的 span 保留新文本。
  // ============================================================================

  const lpOriginals = new WeakMap();

  function unwrapLongpostLead(el) {
    if (!el || !el.classList?.contains('xlr-lp-wrapped')) return;
    const saved = lpOriginals.get(el);
    const spans = Array.from(el.querySelectorAll('.xlr-lp-para'));
    el.classList.remove('xlr-lp-wrapped');
    delete el.dataset.xlrLpSig;
    if (saved && saved.wrappedText === el.textContent) {
      saved.container.replaceChildren(...saved.nodes);
    } else {
      for (const sp of spans) sp.replaceWith(...sp.childNodes);
    }
    lpOriginals.delete(el);
  }

  // X 长推文文本常外包一两层单子 span（如 div.whitespace-pre-wrap > span > text），
  // 沿单子元素链钻到最里层文本容器再分段，否则整篇只有一个元素节点切不开。
  function lpTextContainer(el) {
    let node = el;
    while (
      node.childNodes.length === 1 &&
      node.firstElementChild &&
      node.firstElementChild.childNodes.length > 0
    ) {
      node = node.firstElementChild;
    }
    return node;
  }

  function wrapLongpostLead(el) {
    if (!el || el.classList.contains('xlr-lp-wrapped') || el.classList.contains('xlr-quote-card')) return;
    if (el.querySelector('p, [data-block="true"]')) return;
    const rawText = el.textContent || '';
    if (rawText.trim().length < 40) return;

    const sig = `${rawText.length}:${rawText.slice(0, 80)}`;
    if (el.dataset.xlrLpSig === sig) return;

    // 单换行兜底：不少中文作者只敲单个回车不用空行。整篇没有空行、但单换行
    // >= 4 处且总长 >= 160 时，退而按单换行安全切分，否则虚拟分段永远不生效。
    const hasBlankLine = /\n[ \t]*\n/.test(rawText);
    const singleNewlineCount = (rawText.match(/\n/g) || []).length;
    const useSingleNewline =
      !hasBlankLine && singleNewlineCount >= 4 && rawText.trim().length >= 160;

    const container = lpTextContainer(el);
    const originalNodes = Array.from(container.childNodes);
    // 文本节点分段模式：X 新版 React 把每个段落渲染成独立文本节点、节点间不带
    // 任何换行符，按空行/单换行都切不开（实测宝玉长推文容器内是 26 个纯文本节点）。
    // 容器内全是文本节点且数量足够多时，每个文本节点本身就是一段；混入链接等
    // 行内元素时不启用，避免拆碎行内结构。
    const useTextNodeSegments =
      !hasBlankLine &&
      !useSingleNewline &&
      originalNodes.length >= 4 &&
      originalNodes.every((n) => n.nodeType === Node.TEXT_NODE) &&
      rawText.trim().length >= 160;
    const segments = [];
    let current = [];
    const pushText = (text) => {
      // 空行（含仅空白行）为段落边界；段内单换行保留在段内文本里。
      // 兜底模式下单换行即边界。
      const parts = useSingleNewline ? text.split(/\r?\n/) : text.split(/\r?\n[ \t]*\r?\n+/);
      parts.forEach((part, i) => {
        if (i > 0) {
          segments.push(current);
          current = [];
        }
        if (part) current.push(document.createTextNode(part));
      });
    };
    for (const node of originalNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (useTextNodeSegments) {
          if (current.length) {
            segments.push(current);
            current = [];
          }
          if ((node.nodeValue || '').trim()) current.push(node);
        } else {
          pushText(node.nodeValue || '');
        }
      } else current.push(node);
    }
    segments.push(current);

    const nonEmpty = segments.filter((seg) => seg.some((n) => (n.textContent || '').trim()));
    if (nonEmpty.length < 2) return;

    el.dataset.xlrLpSig = sig;
    el.classList.add('xlr-lp-wrapped');
    const frag = document.createDocumentFragment();
    for (const seg of nonEmpty) {
      const span = document.createElement('span');
      span.className = 'xlr-lp-para';
      seg.forEach((n) => span.appendChild(n));
      frag.appendChild(span);
    }
    container.replaceChildren(frag);
    lpOriginals.set(el, { container, nodes: originalNodes, wrappedText: el.textContent });
  }

  function clearLayoutMarkers() {
    document.querySelectorAll('.xlr-lp-wrapped').forEach((el) => unwrapLongpostLead(el));
    const classes = [
      'xlr-main',
      'xlr-main-grid',
      'xlr-aside',
      'xlr-shell',
      'xlr-outer',
      'xlr-left-col',
      'xlr-left-rail',
      'xlr-sticky-header',
      'xlr-timeline-wrap',
      'xlr-floating-dock',
      'xlr-focal-article',
      'xlr-prose',
      'xlr-prose-para',
      'xlr-quote-card',
      'xlr-reply-item',
      'xlr-reply-hidden',
    ];
    for (const cls of classes) {
      document.querySelectorAll(`.${cls}`).forEach((el) => el.classList.remove(cls));
    }
  }

  function enhanceCodeBlocks(focal) {
    if (!focal) return;
    focal.querySelectorAll('pre').forEach((pre) => {
      if (pre.querySelector('.xlr-code-copy')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xlr-code-copy';
      btn.textContent = '复制';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const codeEl = pre.querySelector('code') || pre;
        const clone = codeEl.cloneNode(true);
        clone.querySelectorAll('.xlr-code-copy').forEach((b) => b.remove());
        const txt = (clone.textContent || '').trim();
        try {
          if (typeof GM_setClipboard === 'function') GM_setClipboard(txt, 'text');
          else navigator.clipboard?.writeText(txt);
          btn.textContent = '已复制';
          setTimeout(() => {
            btn.textContent = '复制';
          }, 1500);
        } catch (_) {
          showToast('复制代码失败');
        }
      });
      pre.appendChild(btn);
    });
  }

  function isArticleReadContainer(el) {
    return Boolean(
      el?.matches?.(
        '[data-testid="twitterArticleReadView"], [data-testid="twitterArticleRichTextView"], [data-testid="longformRichTextComponent"]'
      )
    );
  }

  function applyLayoutMarkers() {
    if (!state.active) return null;

    const layout = findLayoutNodes();
    if (!layout || !layout.main) return null;

    addClassOnce(layout.main, 'xlr-main');
    addClassOnce(layout.mainGrid, 'xlr-main-grid');
    addClassOnce(layout.aside, 'xlr-aside');
    addClassOnce(layout.shell, 'xlr-shell');
    addClassOnce(layout.outerGrid, 'xlr-outer');
    addClassOnce(layout.leftRail, 'xlr-left-rail');
    addClassOnce(layout.leftRailCol, 'xlr-left-col');
    addClassOnce(layout.stickyHeader, 'xlr-sticky-header');
    addClassOnce(layout.timelineWrap, 'xlr-timeline-wrap');
    addClassOnce(layout.floatingDock, 'xlr-floating-dock');

    const focal = findFocalArticle(layout);
    if (focal) {
      document.querySelectorAll('.xlr-focal-article').forEach((el) => {
        if (el !== focal) el.classList.remove('xlr-focal-article');
      });
      addClassOnce(focal, 'xlr-focal-article');

      const quoteScope = focal.closest('li') || focal;
      quoteScope.querySelectorAll('article, [data-testid="quoteTweet"]').forEach((qt) => {
        if (qt !== focal && !isArticleReadContainer(qt) && !qt.closest('div[role="article"]')) {
          addClassOnce(qt, 'xlr-quote-card');
        }
      });

      const proseNodes = focal.querySelectorAll(
        '[data-testid="tweetText"], [data-testid="twitterArticleRichTextView"], [data-testid="longformRichTextComponent"], .whitespace-pre-wrap, [lang]'
      );
      for (const el of proseNodes) {
        if (el.classList.contains('xlr-prose')) continue;
        const tag = el.tagName.toLowerCase();
        if (['h1', 'h2', 'h3', 'button', 'nav', 'a'].includes(tag)) continue;
        if (el.closest('.xlr-quote-card') || el.closest('button') || el.closest('nav')) continue;
        if ((el.textContent || '').trim().length >= 16) {
          el.classList.add('xlr-prose');
          if (tag === 'p' || el.hasAttribute('data-block')) {
            el.classList.add('xlr-prose-para');
          }
        }
      }

      // 长推文无 <p>：把纯文本容器安全切成虚拟段落，段落间距/聚焦/缩进才生效
      if (state.pageKind === 'longpost') {
        focal.querySelectorAll('[data-testid="tweetText"], .whitespace-pre-wrap').forEach((el) => {
          if (el.closest('.xlr-quote-card') || el.closest('button') || el.closest('nav')) return;
          if ((el.textContent || '').trim().length >= 40) wrapLongpostLead(el);
        });
      }

      enhanceCodeBlocks(focal);
    }

    if (layout.mode === 'new') {
      const reps = layout.main.querySelectorAll('div[role="article"]');
      for (const rep of reps) {
        if (!focal || !focal.contains(rep)) {
          addClassOnce(rep, 'xlr-reply-item');
        }
      }
    }

    return { layout, focal };
  }

  function applySettingsToDom() {
    const root = document.documentElement;
    const preset = FONT_PRESETS[settings.fontPreset] || FONT_PRESETS.sans;
    const latin = stripTrailingGeneric(settings.customLatinFont.trim()) || preset.latin;
    const cjk = stripTrailingGeneric(settings.customCjkFont.trim()) || preset.cjk;
    const mono = stripTrailingGeneric(settings.customMonoFont.trim()) || preset.mono;

    root.style.setProperty('--xlr-font-latin', latin);
    root.style.setProperty('--xlr-font-cjk', cjk);
    root.style.setProperty('--xlr-font-mono', mono);
    root.style.setProperty('--xlr-font-generic', preset.generic || 'sans-serif');

    root.style.setProperty('--xlr-font-size', `${settings.fontSize}px`);
    root.style.setProperty('--xlr-font-weight', String(settings.fontWeight));
    root.style.setProperty('--xlr-line-height', String(settings.lineHeight));
    root.style.setProperty('--xlr-measure-n', String(settings.measure));
    root.style.setProperty('--xlr-para-gap', `${settings.paraGap}em`);
    root.style.setProperty('--xlr-letter-spacing', `${settings.letterSpacing}em`);

    state.nativeThemeMode = detectNativeThemeMode();

    // Resolve palette class
    const palettes = ['xlr-palette-dim', 'xlr-palette-dark', 'xlr-palette-sepia', 'xlr-palette-mint', 'xlr-palette-midnight'];
    root.classList.remove(...palettes);

    const isThemed = settings.themePreset !== 'native';
    if (settings.themePreset === 'auto-paper') {
      if (state.nativeThemeMode === 'dim') root.classList.add('xlr-palette-dim');
      else if (state.nativeThemeMode === 'dark') root.classList.add('xlr-palette-dark');
    } else if (settings.themePreset === 'warm-sepia') {
      root.classList.add('xlr-palette-sepia');
    } else if (settings.themePreset === 'mint-eye') {
      root.classList.add('xlr-palette-mint');
    } else if (settings.themePreset === 'midnight') {
      root.classList.add('xlr-palette-midnight');
    } else if (settings.themePreset === 'native') {
      // Keep UI controls matching native X theme
      if (state.nativeThemeMode === 'dim') root.classList.add('xlr-palette-dim');
      else if (state.nativeThemeMode === 'dark') root.classList.add('xlr-palette-dark');
    }

    root.classList.toggle('xlr-active', state.active);
    root.classList.toggle('xlr-themed', isThemed);
    root.classList.toggle('xlr-indent', settings.firstLineIndent);
    root.classList.toggle('xlr-wide-media', settings.wideMedia);
    root.classList.toggle('xlr-focus-mode', settings.focusMode);
    root.classList.toggle('xlr-zen', Boolean(settings.zenMode) && state.active);
    root.classList.toggle('xlr-hide-dock', settings.hideFloatingWidgets);
    root.classList.toggle('xlr-show-progress', settings.showProgressBar);
    root.classList.toggle('xlr-lightbox-on', settings.enableLightbox);

    if (!state.active || !settings.autoHideHeader) {
      state.headerHidden = false;
      root.classList.remove('xlr-header-hidden');
    }

    updateTocLayout();
    scheduleTocLayout();
  }

  // ============================================================================
  // UI Components
  // ============================================================================

  let toastTimer = null;
  function showToast(message, actionLabel = '', onAction = null, duration = 2600) {
    let el = document.getElementById('xlr-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'xlr-toast';
      document.body.appendChild(el);
    }
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = message;
    el.appendChild(span);

    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        onAction();
        el.classList.remove('xlr-show');
      });
      el.appendChild(btn);
    }

    el.classList.add('xlr-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('xlr-show');
    }, duration);
  }

  function ensureLeftSearchBox(layout) {
    const rail = layout?.leftRail || document.querySelector('.xlr-left-rail') || document.querySelector('header[role="banner"]');
    if (!rail) return;
    const existing = document.getElementById('xlr-left-search');
    if (existing) {
      // X/React 重渲染可能把搜索框挪到 Logo 前或换掉左栏容器：位置不对就归位
      const logo = rail.querySelector(':scope > h1');
      const correctlyPlaced =
        existing.parentElement === rail && logo && existing.previousElementSibling === logo;
      if (!correctlyPlaced) {
        if (logo && logo.nextSibling) rail.insertBefore(existing, logo.nextSibling);
        else if (logo) rail.appendChild(existing);
        else rail.prepend(existing);
      }
      return;
    }

    const wrap = document.createElement('div');
    wrap.id = 'xlr-left-search';
    wrap.innerHTML = `
      <form role="search" aria-label="搜索 X">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
        <input type="search" placeholder="搜索 X" autocomplete="off" />
      </form>
    `;
    const form = wrap.querySelector('form');
    const input = wrap.querySelector('input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      window.location.href = `${location.origin}/search?q=${encodeURIComponent(q)}&src=typed_query`;
    });

    const logoH1 = rail.querySelector(':scope > h1');
    if (logoH1 && logoH1.nextSibling) {
      rail.insertBefore(wrap, logoH1.nextSibling);
    } else {
      const nav = rail.querySelector('nav');
      if (nav && nav.parentElement) {
        nav.parentElement.insertBefore(wrap, nav.nextSibling);
      } else {
        rail.appendChild(wrap);
      }
    }
  }

  function ensureProgressBar() {
    if (!document.getElementById('xlr-progress-bar')) {
      const bar = document.createElement('div');
      bar.id = 'xlr-progress-bar';
      document.body.appendChild(bar);
    }
  }

  function ensureToolbar() {
    let bar = document.getElementById('xlr-toolbar');
    if (bar) return bar;

    bar = document.createElement('div');
    bar.id = 'xlr-toolbar';
    bar.innerHTML = `
      <button type="button" data-act="toggle" title="切换阅读模式 (Alt+R)">阅读模式</button>
      <button type="button" data-act="copy-md" title="复制净版 Markdown">复制 MD</button>
      <button type="button" data-act="top" class="xlr-icon-btn" title="回到顶部" style="display:none;">↑</button>
      <button type="button" data-act="toc" class="xlr-icon-btn" title="显示/隐藏目录 (T)">☰</button>
      <button type="button" data-act="zen" class="xlr-icon-btn" title="禅模式：收起左侧栏 (Z)">禅</button>
      <button type="button" data-act="settings" class="xlr-icon-btn" title="排版设置 (Alt+,)">⚙</button>
    `;

    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'toggle') toggleReadingMode();
      else if (act === 'copy-md') exportCurrentMarkdown();
      else if (act === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
      else if (act === 'toc') toggleTocVisibility();
      else if (act === 'zen') toggleZenMode();
      else if (act === 'settings') toggleSettingsDrawer();
    });

    document.body.appendChild(bar);
    return bar;
  }

  function updateToolbarState() {
    const bar = ensureToolbar();
    const visible = isCandidateUrl();
    bar.classList.toggle('xlr-visible', visible);
    const toggleBtn = bar.querySelector('button[data-act="toggle"]');
    if (toggleBtn) {
      toggleBtn.classList.toggle('xlr-btn-on', state.active);
      toggleBtn.textContent = state.active ? '阅读中' : '阅读模式';
    }
    const tocBtn = bar.querySelector('button[data-act="toc"]');
    if (tocBtn) {
      tocBtn.style.display = state.active && state.tocItems.length >= 2 ? 'inline-flex' : 'none';
      const tocVisible =
        state.tocMode === 'docked'
          ? !state.tocHiddenTemp
          : state.tocMode === 'compact' && state.tocDrawerOpen;
      tocBtn.classList.toggle('xlr-btn-on', tocVisible);
      tocBtn.title =
        state.tocMode === 'compact'
          ? tocVisible
            ? '收起目录面板 (T)'
            : '展开目录面板 (T)'
          : tocVisible
            ? '隐藏侧边目录 (T)'
            : '显示侧边目录 (T)';
    }
    const zenBtn = bar.querySelector('button[data-act="zen"]');
    if (zenBtn) {
      zenBtn.style.display = state.active ? 'inline-flex' : 'none';
      zenBtn.classList.toggle('xlr-btn-on', Boolean(settings.zenMode));
    }
    const topBtn = bar.querySelector('button[data-act="top"]');
    if (topBtn) {
      topBtn.style.display = state.active && window.scrollY > 600 ? 'inline-flex' : 'none';
    }
  }

  function toggleReadingMode() {
    if (!isCandidateUrl()) return;
    const next = !state.active;
    state.manualOverride.set(state.pageKey, next);
    state.active = next;
    applySettingsToDom();
    if (next) {
      runEnhancements();
      showToast('已开启沉浸阅读模式');
    } else {
      cleanupPageEnhancements();
      showToast('已切回 X 原版视图');
    }
  }

  function toggleZenMode() {
    if (!state.active) return;
    settings.zenMode = !settings.zenMode;
    saveSettings();
    syncDrawerInputs();
    applySettingsToDom();
    showToast(settings.zenMode ? '已进入禅模式（按 Z 恢复左栏）' : '已恢复左侧导航栏', '', null, 1800);
  }

  const TOC_LAYOUT = {
    MIN_WIDTH: 168,
    IDEAL_WIDTH: 224,
    MAX_WIDTH: 248,
    GAP_ARTICLE: 20,
    GAP_EDGE: 16,
    GAP_EDGE_WIDE: 24,
    MIN_LEFT_SLACK: 20,
    MAX_SHIFT: 120,
  };

  let tocLayoutRaf = 0;

  function scheduleTocLayout() {
    if (tocLayoutRaf) return;
    tocLayoutRaf = window.requestAnimationFrame(() => {
      tocLayoutRaf = 0;
      updateTocLayout();
    });
  }

  function getRenderedTranslateX(el) {
    if (!el) return 0;
    try {
      const transform = window.getComputedStyle(el).transform;
      if (!transform || transform === 'none') return 0;
      if (typeof DOMMatrixReadOnly === 'function') {
        const m = new DOMMatrixReadOnly(transform);
        return Number.isFinite(m.m41) ? m.m41 : 0;
      }
      const match = transform.match(/matrix\(([^)]+)\)/);
      if (match) {
        const parts = match[1].split(',').map((v) => parseFloat(v.trim()));
        return Number.isFinite(parts[4]) ? parts[4] : 0;
      }
    } catch (_) {
      // ignore
    }
    return 0;
  }

  function getTocLayoutTargets() {
    const contentEl =
      document.querySelector('.xlr-timeline-wrap') ||
      document.querySelector('[data-testid="primaryColumn"] [data-testid="cellInnerDiv"] > div') ||
      document.querySelector('.xlr-focal-article');
    const mainEl =
      document.querySelector('.xlr-main') ||
      document.querySelector('[data-testid="primaryColumn"]') ||
      contentEl?.parentElement;
    return { contentEl, mainEl };
  }

  function updateTocLayout() {
    const root = document.documentElement;
    const hasTocData = state.active && settings.showToc && state.tocItems.length >= 2;

    if (!hasTocData) {
      state.tocMode = 'hidden';
      state.tocDrawerOpen = false;
      state.tocShiftPx = 0;
      root.style.setProperty('--xlr-toc-shift', '0px');
      root.classList.remove('xlr-has-toc', 'xlr-toc-docked', 'xlr-toc-compact', 'xlr-toc-drawer-open');
      updateToolbarState();
      return;
    }

    const viewportW = document.documentElement.clientWidth || window.innerWidth;
    const { contentEl, mainEl } = getTocLayoutTargets();

    let canDock = false;
    let shiftPx = 0;
    let tocWidth = TOC_LAYOUT.IDEAL_WIDTH;
    let tocRightPx = TOC_LAYOUT.GAP_EDGE_WIDE;

    if (contentEl) {
      const contentRect = contentEl.getBoundingClientRect();
      if (contentRect.width >= 120) {
        const renderedTx = getRenderedTranslateX(contentEl);
        const unshiftedLeft = contentRect.left - renderedTx;
        const unshiftedRight = contentRect.right - renderedTx;
        const mainLeft = mainEl ? Math.max(0, mainEl.getBoundingClientRect().left) : 0;
        const leftSlack = Math.max(0, unshiftedLeft - mainLeft);
        const rightRaw = Math.max(0, viewportW - unshiftedRight);

        const maxShift = Math.min(TOC_LAYOUT.MAX_SHIFT, Math.max(0, leftSlack - TOC_LAYOUT.MIN_LEFT_SLACK));
        const maxRightGutter = rightRaw + maxShift;
        const minRequiredGutter = TOC_LAYOUT.MIN_WIDTH + TOC_LAYOUT.GAP_ARTICLE + TOC_LAYOUT.GAP_EDGE;

        if (maxRightGutter >= minRequiredGutter) {
          canDock = true;
          const edgeGap =
            rightRaw >= TOC_LAYOUT.IDEAL_WIDTH + TOC_LAYOUT.GAP_ARTICLE + TOC_LAYOUT.GAP_EDGE_WIDE
              ? TOC_LAYOUT.GAP_EDGE_WIDE
              : TOC_LAYOUT.GAP_EDGE;
          const idealGutter = TOC_LAYOUT.IDEAL_WIDTH + TOC_LAYOUT.GAP_ARTICLE + edgeGap;
          const neededShift = Math.max(0, idealGutter - rightRaw);
          shiftPx = Math.round(Math.min(maxShift, neededShift));

          const actualGutter = rightRaw + shiftPx;
          const availableForToc = actualGutter - TOC_LAYOUT.GAP_ARTICLE - edgeGap;
          tocWidth = Math.round(
            Math.max(TOC_LAYOUT.MIN_WIDTH, Math.min(TOC_LAYOUT.MAX_WIDTH, availableForToc))
          );

          const articleFinalRight = unshiftedRight - shiftPx;
          const minLeft = articleFinalRight + TOC_LAYOUT.GAP_ARTICLE;
          const maxLeft = viewportW - edgeGap - tocWidth;
          const chosenLeft = Math.max(minLeft, Math.min(maxLeft, articleFinalRight + 32));
          tocRightPx = Math.max(edgeGap, Math.round(viewportW - chosenLeft - tocWidth));
        }
      }
    }

    if (canDock) {
      state.tocMode = 'docked';
      state.tocDrawerOpen = false;
      const showDocked = !state.tocHiddenTemp;
      state.tocShiftPx = showDocked ? shiftPx : 0;

      root.style.setProperty('--xlr-toc-width', `${tocWidth}px`);
      root.style.setProperty('--xlr-toc-right', `${tocRightPx}px`);
      root.style.setProperty('--xlr-toc-shift', `${showDocked ? -shiftPx : 0}px`);

      root.classList.toggle('xlr-has-toc', showDocked);
      root.classList.add('xlr-toc-docked');
      root.classList.remove('xlr-toc-compact', 'xlr-toc-drawer-open');
    } else {
      state.tocMode = 'compact';
      state.tocShiftPx = 0;
      root.style.setProperty('--xlr-toc-shift', '0px');

      root.classList.remove('xlr-toc-docked');
      root.classList.add('xlr-toc-compact');
      root.classList.toggle('xlr-toc-drawer-open', state.tocDrawerOpen);
      root.classList.toggle('xlr-has-toc', state.tocDrawerOpen);
    }

    updateToolbarState();
  }

  function toggleTocVisibility() {
    if (!state.active || state.tocItems.length < 2) return;
    if (state.tocMode === 'compact') {
      state.tocDrawerOpen = !state.tocDrawerOpen;
    } else {
      state.tocHiddenTemp = !state.tocHiddenTemp;
    }
    updateTocLayout();
  }

  // ============================================================================
  // Reading Meta (Word Count & Read Time) + Auto TOC (B1)
  // ============================================================================

  function countWordsAndTime(text) {
    const cleaned = (text || '').replace(/\s+/g, ' ').trim();
    const cjkMatches = cleaned.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || [];
    const latinWords = cleaned
      .replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ')
      .split(/\s+/)
      .filter((w) => /[A-Za-z0-9]/.test(w));
    const totalUnits = cjkMatches.length + latinWords.length;
    const minutes = Math.max(1, Math.ceil(cjkMatches.length / 420 + latinWords.length / 220));
    return { totalUnits, minutes };
  }

  function renderReadingMeta(focal) {
    const existing = document.getElementById('xlr-meta-bar');
    if (!state.active || !settings.showReadingMeta || !focal) {
      existing?.remove();
      state.metaSignature = '';
      return;
    }

    const text = getFocalPureText(focal);
    if (text.length < 60) {
      existing?.remove();
      state.metaSignature = '';
      return;
    }

    const sig = `${state.pageKey}:${state.pageKind}:${text.length}`;
    if (existing && state.metaSignature === sig && document.contains(existing)) {
      return;
    }
    state.metaSignature = sig;
    existing?.remove();

    const { totalUnits, minutes } = countWordsAndTime(text);
    const bar = document.createElement('div');
    bar.id = 'xlr-meta-bar';
    bar.innerHTML = `
      <span class="xlr-meta-pill">${state.pageKind === 'article' ? 'X 长文' : '长推文'}</span>
      <span class="xlr-meta-pill">约 ${totalUnits.toLocaleString()} 字</span>
      <span class="xlr-meta-pill">预计阅读 ${minutes} 分钟</span>
    `;
    // 元信息栏放在正文区首段之前（长文在标题之后、长推文在作者行之后），
    // 不再浮在作者名上方。
    const proseRoot =
      focal.querySelector('.x-article-body') ||
      focal.querySelector('[data-testid="tweetText"]') ||
      Array.from(focal.querySelectorAll('.whitespace-pre-wrap')).find((el) => !el.closest('.xlr-quote-card'));
    const anchor = proseRoot && focal.contains(proseRoot) ? proseRoot : focal;
    anchor.parentElement?.insertBefore(bar, anchor);
  }

  function buildToc(focal) {
    let tocEl = document.getElementById('xlr-toc');
    if (!tocEl) {
      tocEl = document.createElement('aside');
      tocEl.id = 'xlr-toc';
      document.body.appendChild(tocEl);
    }

    if (!state.active || !settings.showToc || !focal) {
      state.tocItems = [];
      state.tocSignature = '';
      tocEl.innerHTML = '';
      applySettingsToDom();
      return;
    }

    const headings = Array.from(focal.querySelectorAll('h1, h2, h3')).filter((h) => {
      if (h.classList.contains('sr-only')) return false;
      if (h.closest('.xlr-quote-card')) return false;
      return h.textContent && h.textContent.trim().length > 0;
    });

    if (headings.length < 2) {
      state.tocItems = [];
      state.tocSignature = '';
      tocEl.innerHTML = '';
      applySettingsToDom();
      return;
    }

    const sig = `${state.pageKey}:${headings.map((h) => h.textContent.trim()).join('|')}`;
    if (state.tocSignature === sig && tocEl.children.length > 0) {
      applySettingsToDom();
      return;
    }
    state.tocSignature = sig;
    state.tocItems = [];
    lastActiveTocId = '';

    const ul = document.createElement('ul');
    headings.forEach((h, idx) => {
      const id = `xlr-heading-${idx}`;
      h.dataset.xlrHeadingId = id;
      const tag = h.tagName.toLowerCase();
      const text = h.textContent.trim();
      state.tocItems.push({ id, el: h, tag, text });

      const li = document.createElement('li');
      li.className = tag === 'h3' ? 'xlr-toc-h3' : 'xlr-toc-h2';
      const a = document.createElement('a');
      a.href = `#${id}`;
      a.textContent = text;
      a.title = text;
      a.dataset.targetId = id;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (state.tocMode === 'compact' && state.tocDrawerOpen) {
          state.tocDrawerOpen = false;
          updateTocLayout();
        }
      });
      li.appendChild(a);
      ul.appendChild(li);
    });

    tocEl.innerHTML = `<div class="xlr-toc-title"><span>目录 (${headings.length})</span><span id="xlr-toc-pct">${state.progressPct}%</span></div>`;
    tocEl.appendChild(ul);
    applySettingsToDom();
    updateActiveTocItem();
  }

  let lastActiveTocId = '';

  function updateActiveTocItem() {
    if (!state.tocItems.length) return;
    let activeId = state.tocItems[0].id;
    const offset = 130;
    for (const item of state.tocItems) {
      const rect = item.el.getBoundingClientRect();
      if (rect.top <= offset) {
        activeId = item.id;
      } else {
        break;
      }
    }
    document.querySelectorAll('#xlr-toc a[data-target-id]').forEach((a) => {
      a.classList.toggle('xlr-toc-active', a.dataset.targetId === activeId);
    });
    const pctEl = document.getElementById('xlr-toc-pct');
    if (pctEl) pctEl.textContent = `${state.progressPct}%`;

    // 章节多到目录滚出可视区时，让当前高亮项跟随滚回目录可视区内。
    // 只在高亮项变化且确实不在容器可视范围内时触发，避免每次滚动都抢滚动条。
    if (activeId !== lastActiveTocId) {
      lastActiveTocId = activeId;
      const tocEl = document.getElementById('xlr-toc');
      const link = tocEl?.querySelector(`a[data-target-id="${CSS.escape(activeId)}"]`);
      if (tocEl && link && tocEl.scrollHeight > tocEl.clientHeight) {
        const tocRect = tocEl.getBoundingClientRect();
        const linkRect = link.getBoundingClientRect();
        if (linkRect.top < tocRect.top || linkRect.bottom > tocRect.bottom) {
          link.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    }
  }

  function jumpHeading(direction) {
    if (state.tocItems.length >= 2) {
      const offset = 110;
      let idx = 0;
      for (let i = 0; i < state.tocItems.length; i++) {
        if (state.tocItems[i].el.getBoundingClientRect().top <= offset) idx = i;
      }
      const nextIdx = Math.min(state.tocItems.length - 1, Math.max(0, idx + direction));
      state.tocItems[nextIdx].el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollBy({ top: direction * Math.round(window.innerHeight * 0.55), behavior: 'smooth' });
    }
  }

  // ============================================================================
  // Comment Section Collapse (B3)
  // ============================================================================

  function applyCommentCollapse(layout, focal) {
    document.getElementById('xlr-comments-bar')?.remove();
    document.querySelectorAll('.xlr-reply-hidden').forEach((el) => el.classList.remove('xlr-reply-hidden'));

    if (!state.active || !settings.collapseComments || !layout || !focal) return;

    let replyNodes = [];
    let insertAnchor = null;

    if (layout.mode === 'new') {
      replyNodes = Array.from(layout.main.querySelectorAll('.xlr-reply-item'));
      insertAnchor = replyNodes[0] || null;
    } else {
      const focalCell = focal.closest('[data-testid="cellInnerDiv"]');
      if (focalCell && focalCell.parentElement) {
        const cells = Array.from(focalCell.parentElement.children).filter(
          (el) => el.getAttribute && el.getAttribute('data-testid') === 'cellInnerDiv'
        );
        const idx = cells.indexOf(focalCell);
        if (idx !== -1) {
          replyNodes = cells.slice(idx + 1);
          insertAnchor = replyNodes[0] || null;
        }
      }
    }

    if (!replyNodes.length || !insertAnchor || !insertAnchor.parentElement) return;

    if (!state.commentsExpanded) {
      replyNodes.forEach((node) => node.classList.add('xlr-reply-hidden'));
    }

    const bar = document.createElement('div');
    bar.id = 'xlr-comments-bar';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = state.commentsExpanded ? '收起评论区' : `展开评论区（当前已加载 ${replyNodes.length} 条）`;
    btn.addEventListener('click', () => {
      state.commentsExpanded = !state.commentsExpanded;
      applyCommentCollapse(layout, focal);
    });
    bar.appendChild(btn);
    insertAnchor.parentElement.insertBefore(bar, insertAnchor);
  }

  // ============================================================================
  // Reading Progress Bookmark & Scroll Handler (B1, B2, C1)
  // ============================================================================

  let saveProgressTimer = null;

  function onScroll() {
    if (!state.active) return;

    const scrollY = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, scrollY / maxScroll));
    state.progressPct = Math.round(ratio * 100);

    const bar = document.getElementById('xlr-progress-bar');
    if (bar && settings.showProgressBar) {
      bar.style.width = `${(ratio * 100).toFixed(2)}%`;
    }

    const topBtn = document.querySelector('#xlr-toolbar button[data-act="top"]');
    if (topBtn) {
      topBtn.style.display = scrollY > 600 ? 'inline-flex' : 'none';
    }

    if (settings.autoHideHeader) {
      const delta = scrollY - state.lastScrollY;
      if (scrollY > 140 && delta > 8 && !state.headerHidden) {
        state.headerHidden = true;
        document.documentElement.classList.add('xlr-header-hidden');
      } else if ((delta < -8 || scrollY < 80) && state.headerHidden) {
        state.headerHidden = false;
        document.documentElement.classList.remove('xlr-header-hidden');
      }
    }
    state.lastScrollY = scrollY;

    if (state.tocItems.length >= 2) {
      updateActiveTocItem();
    }

    if (settings.rememberProgress && state.pageKey) {
      clearTimeout(saveProgressTimer);
      saveProgressTimer = setTimeout(() => {
        saveProgress(state.pageKey, window.scrollY, ratio);
      }, 900);
    }
  }

  function checkAndOfferResume() {
    if (!state.active || !settings.rememberProgress || !state.pageKey) return;
    if (state.progressRestoredFor === state.pageKey) return;
    state.progressRestoredFor = state.pageKey;

    const map = loadProgressMap();
    const record = map[state.pageKey];
    if (!record || record.ratio < 0.06 || record.ratio > 0.96 || record.scrollY < 260) return;

    const pct = Math.round(record.ratio * 100);
    showToast(
      `上次读到 ${pct}%`,
      '继续阅读',
      () => {
        window.scrollTo({ top: record.scrollY, behavior: 'smooth' });
      },
      7000
    );
  }

  // ============================================================================
  // Smart Clean Markdown Export (C3 — Zero UI Chrome)
  // ============================================================================

  function nodeToMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'button', 'nav'].includes(tag)) return '';
    if (node.classList?.contains('sr-only') || node.classList?.contains('xlr-code-copy')) return '';

    if (tag === 'img') {
      const src = node.getAttribute('src') || '';
      const alt = node.getAttribute('alt') || '';
      if (src.includes('emoji') || src.includes('profile_images')) return alt;
      return src ? `\n\n![${alt}](${src})\n\n` : '';
    }

    if (tag === 'br') return '\n';

    const childrenMd = Array.from(node.childNodes).map(nodeToMarkdown).join('');

    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      // Skip internal media zoom wrapper links around images
      if (node.querySelector('img') && !childrenMd.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim()) {
        return childrenMd;
      }
      const fullHref = href.startsWith('/') ? `${location.origin}${href}` : href;
      const text = childrenMd.trim();
      if (!fullHref || !text) return text;
      return `[${text}](${fullHref})`;
    }
    if (tag === 'strong' || tag === 'b') return childrenMd.trim() ? `**${childrenMd.trim()}**` : '';
    if (tag === 'em' || tag === 'i') return childrenMd.trim() ? `*${childrenMd.trim()}*` : '';
    if (tag === 'code' && node.parentElement?.tagName.toLowerCase() !== 'pre') {
      return `\`${childrenMd.trim()}\``;
    }
    if (tag === 'pre') {
      const clone = node.cloneNode(true);
      clone.querySelectorAll('.xlr-code-copy').forEach((b) => b.remove());
      return `\n\n\`\`\`\n${(clone.textContent || '').trim()}\n\`\`\`\n\n`;
    }
    if (tag === 'h1') return `\n\n# ${childrenMd.trim()}\n\n`;
    if (tag === 'h2') return `\n\n## ${childrenMd.trim()}\n\n`;
    if (tag === 'h3') return `\n\n### ${childrenMd.trim()}\n\n`;
    if (tag === 'blockquote' || node.classList?.contains('xlr-quote-card')) {
      const lines = childrenMd
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n');
      return `\n\n${lines}\n\n`;
    }
    if (tag === 'li') return `- ${childrenMd.trim()}\n`;
    if (tag === 'ul' || tag === 'ol') return `\n\n${childrenMd.trim()}\n\n`;
    // 长推文虚拟段落：wrapLongpostLead 切出的 .xlr-lp-para 原文里的 \n\n 已被吃掉，
    // 导出 Markdown 必须在这里补回段落分隔，否则整篇会粘成一坨。
    if (node.classList?.contains('xlr-lp-para')) {
      return `${childrenMd.trim()}\n\n`;
    }
    if (tag === 'p' || node.getAttribute('data-block') === 'true') {
      return `${childrenMd.trim()}\n\n`;
    }
    return childrenMd;
  }

  function extractHandle(container) {
    if (!container) return '';
    for (const el of container.querySelectorAll('span, a')) {
      if (el.children.length === 0) {
        const t = (el.textContent || '').trim();
        if (/^@[A-Za-z0-9_]{1,15}$/.test(t)) return t;
      }
    }
    return (container.textContent || '').match(/@[A-Za-z0-9_]{1,15}/)?.[0] || '';
  }

  function exportCurrentMarkdown() {
    const focal = findFocalArticle();
    if (!focal) {
      showToast('未检测到可导出的正文内容');
      return;
    }

    const parts = [];
    const articleBody =
      focal.querySelector('.x-article-body') ||
      focal.querySelector('[data-testid="twitterArticleRichTextView"]') ||
      focal.querySelector('[data-testid="longformRichTextComponent"]');

    if (articleBody) {
      const titleEl = focal.querySelector('h1, [data-testid="twitter-article-title"]');
      if (titleEl && titleEl.textContent.trim()) {
        parts.push(`# ${titleEl.textContent.trim()}`);
      }
      // Optional cover image above h1
      const coverImg = focal.querySelector('a.x-image-shimmer img, [data-testid="twitterArticleReadView"] > div img');
      if (coverImg && coverImg.src && !articleBody.contains(coverImg)) {
        parts.push(`![${coverImg.alt || '封面'}](${coverImg.src})`);
      }
      parts.push(nodeToMarkdown(articleBody));
    } else {
      // Long post: extract ONLY the prose block + attached images + quote card
      const proseBlock =
        focal.querySelector('[data-testid="tweetText"]') ||
        Array.from(focal.querySelectorAll('.whitespace-pre-wrap')).find((el) => !el.closest('.xlr-quote-card'));
      if (proseBlock) {
        parts.push(nodeToMarkdown(proseBlock));
      }

      const mediaImgs = Array.from(focal.querySelectorAll('img')).filter((img) => {
        if (img.closest('.xlr-quote-card')) return false;
        const src = img.src || '';
        return src && !src.includes('profile_images') && !src.includes('emoji');
      });
      mediaImgs.forEach((img) => parts.push(`![](${img.src})`));

      const quoteScope = focal.closest('li') || focal;
      const quoteCard =
        focal.querySelector('.xlr-quote-card') ||
        Array.from(quoteScope.querySelectorAll('article, [data-testid="quoteTweet"]')).find(
          (qt) => qt !== focal && !isArticleReadContainer(qt) && !qt.closest('div[role="article"]')
        );
      if (quoteCard) {
        const qtHandle = extractHandle(quoteCard);
        const qtBody =
          quoteCard.querySelector('[data-testid="tweetText"], .whitespace-pre-wrap') || quoteCard;
        const rawQt = (qtBody === quoteCard ? (quoteCard.textContent || '') : nodeToMarkdown(qtBody))
          .replace(/^>\s?/gm, '')
          .trim();
        const qtLines = rawQt
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => `> ${l}`)
          .join('\n');
        if (qtLines) {
          parts.push(qtHandle ? `> [!引用 ${qtHandle}]\n${qtLines}` : qtLines);
        }
      }
    }

    const md = parts
      .join('\n\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!md) {
      showToast('未检测到可导出的正文内容');
      return;
    }

    try {
      if (typeof GM_setClipboard === 'function') GM_setClipboard(md, 'text');
      else navigator.clipboard?.writeText(md);
      showToast(`已复制净版 Markdown（${md.length.toLocaleString()} 字符）`);
    } catch (_) {
      showToast('复制失败，请检查剪贴板权限');
    }
  }

  // ============================================================================
  // Smooth Image Lightbox (C4)
  // ============================================================================

  const lbState = { scale: 1, tx: 0, ty: 0, dragging: false, startX: 0, startY: 0, images: [], index: 0 };

  function lbHighRes(src) {
    let highSrc = src;
    try {
      const u = new URL(src);
      if (u.hostname.includes('twimg.com') && u.searchParams.has('name')) {
        u.searchParams.set('name', 'large');
        highSrc = u.toString();
      }
    } catch (_) {
      // keep original
    }
    return highSrc;
  }

  function ensureLightbox() {
    let lb = document.getElementById('xlr-lightbox');
    if (lb) return lb;

    lb = document.createElement('div');
    lb.id = 'xlr-lightbox';
    lb.innerHTML = `
      <img alt="Preview" />
      <button type="button" class="xlr-lb-nav xlr-lb-prev" aria-label="上一张">‹</button>
      <button type="button" class="xlr-lb-nav xlr-lb-next" aria-label="下一张">›</button>
      <div class="xlr-lb-bar"><span class="xlr-lb-count"></span><a class="xlr-lb-origin" target="_blank" rel="noopener noreferrer">打开原图</a></div>
      <div id="xlr-lightbox-hint">滚轮缩放 · 拖拽平移 · 双击复原 · ← → 切图 · Esc 关闭</div>`;

    const img = lb.querySelector('img');
    const applyTransform = () => {
      img.style.transform = `translate(${lbState.tx}px, ${lbState.ty}px) scale(${lbState.scale})`;
    };

    lb.addEventListener('click', (e) => {
      if (e.target === lb) closeLightbox();
    });
    lb.querySelector('.xlr-lb-prev')?.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateLightbox(-1);
    });
    lb.querySelector('.xlr-lb-next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateLightbox(1);
    });

    lb.addEventListener(
      'wheel',
      (e) => {
        if (!state.lightboxOpen) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        lbState.scale = Math.min(4.5, Math.max(0.5, lbState.scale * factor));
        applyTransform();
      },
      { passive: false }
    );

    img.addEventListener('dblclick', () => {
      lbState.scale = 1;
      lbState.tx = 0;
      lbState.ty = 0;
      applyTransform();
    });

    img.addEventListener('mousedown', (e) => {
      e.preventDefault();
      lbState.dragging = true;
      lbState.startX = e.clientX - lbState.tx;
      lbState.startY = e.clientY - lbState.ty;
    });

    window.addEventListener('mousemove', (e) => {
      if (!lbState.dragging) return;
      lbState.tx = e.clientX - lbState.startX;
      lbState.ty = e.clientY - lbState.startY;
      applyTransform();
    });

    window.addEventListener('mouseup', () => {
      lbState.dragging = false;
    });

    document.body.appendChild(lb);
    return lb;
  }

  // 规范化图片 URL：去掉 ?name=... 后再比对。srcset 实际选中的 currentSrc
  // 与 img.src 只差 name 参数时也要能对上索引，避免点第 N 张跳回第 1 张。
  function normalizeMediaUrl(src) {
    if (!src) return '';
    try {
      const u = new URL(src);
      u.searchParams.delete('name');
      return `${u.origin}${u.pathname}`;
    } catch (_) {
      return src.split('?')[0];
    }
  }

  function collectGalleryImages(focal) {
    if (!focal) return [];
    const seen = new Set();
    const out = [];
    focal.querySelectorAll('img').forEach((img) => {
      const src = img.currentSrc || img.src || '';
      if (!src || src.includes('emoji') || src.includes('profile_images')) return;
      if ((img.naturalWidth || img.width || 0) < 100) return;
      const key = normalizeMediaUrl(src);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(src);
    });
    return out;
  }

  function renderLightboxImage() {
    const lb = ensureLightbox();
    const img = lb.querySelector('img');
    const src = lbState.images[lbState.index] || '';
    lbState.scale = 1;
    lbState.tx = 0;
    lbState.ty = 0;
    img.style.transform = 'translate(0px, 0px) scale(1)';
    img.src = lbHighRes(src);
    const total = lbState.images.length;
    const countEl = lb.querySelector('.xlr-lb-count');
    if (countEl) countEl.textContent = total > 1 ? `${lbState.index + 1} / ${total}` : '';
    const originEl = lb.querySelector('.xlr-lb-origin');
    if (originEl) originEl.href = lbHighRes(src);
    const showNav = total > 1;
    lb.querySelector('.xlr-lb-prev')?.style.setProperty('display', showNav ? 'flex' : 'none');
    lb.querySelector('.xlr-lb-next')?.style.setProperty('display', showNav ? 'flex' : 'none');
    lb.querySelector('.xlr-lb-bar')?.style.setProperty('display', 'flex');
  }

  function navigateLightbox(dir) {
    if (!lbState.images.length) return;
    const next = (lbState.index + dir + lbState.images.length) % lbState.images.length;
    lbState.index = next;
    renderLightboxImage();
  }

  function openLightbox(src) {
    const focal = document.querySelector('.xlr-focal-article');
    lbState.images = collectGalleryImages(focal);
    let found = lbState.images.indexOf(src);
    if (found < 0) {
      const wanted = normalizeMediaUrl(src);
      found = lbState.images.findIndex((s) => normalizeMediaUrl(s) === wanted);
    }
    lbState.index = found >= 0 ? found : 0;
    if (!lbState.images.length) lbState.images = [src];
    const lb = ensureLightbox();
    renderLightboxImage();
    lb.classList.add('xlr-open');
    state.lightboxOpen = true;
  }

  function closeLightbox() {
    const lb = document.getElementById('xlr-lightbox');
    if (lb) lb.classList.remove('xlr-open');
    state.lightboxOpen = false;
  }

  document.addEventListener(
    'click',
    (e) => {
      if (!state.active || !settings.enableLightbox) return;
      const img = e.target.closest('img');
      if (!img) return;
      if (!img.closest('.xlr-focal-article')) return;
      if (img.src.includes('emoji') || img.src.includes('profile_images') || img.width < 100) return;

      e.preventDefault();
      e.stopPropagation();
      openLightbox(img.currentSrc || img.src);
    },
    true
  );

  // ============================================================================
  // Selection Popover (划词微浮窗：复制纯文本 / 引用格式)
  // ============================================================================

  let selPopEl = null;
  let selPopTimer = null;

  function hideSelectionPopover() {
    selPopEl?.classList.remove('xlr-show');
  }

  function ensureSelectionPopover() {
    if (selPopEl) return selPopEl;
    selPopEl = document.createElement('div');
    selPopEl.id = 'xlr-selpop';
    selPopEl.innerHTML =
      '<button type="button" data-sel="plain">复制纯文本</button><button type="button" data-sel="quote">引用复制</button>';
    selPopEl.addEventListener('mousedown', (e) => e.preventDefault());
    selPopEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sel]');
      if (!btn) return;
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (!text) return;
      const payload =
        btn.dataset.sel === 'quote'
          ? `> ${text.split('\n').join('\n> ')}\n\n来源：${location.href}`
          : text;
      try {
        if (typeof GM_setClipboard === 'function') GM_setClipboard(payload, 'text');
        else navigator.clipboard?.writeText(payload);
        showToast(btn.dataset.sel === 'quote' ? '已复制引用格式（含原文链接）' : '已复制选中纯文本', '', null, 1600);
      } catch (_) {
        showToast('复制失败，请检查剪贴板权限');
      }
      hideSelectionPopover();
    });
    document.body.appendChild(selPopEl);
    return selPopEl;
  }

  function maybeShowSelectionPopover() {
    if (!state.active || !settings.enableSelectionPopover) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      hideSelectionPopover();
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) {
      hideSelectionPopover();
      return;
    }
    const range = sel.getRangeAt(0);
    const anc = range.commonAncestorContainer;
    const ancEl = anc && anc.nodeType === Node.ELEMENT_NODE ? anc : anc?.parentElement;
    const host = ancEl?.closest?.('.xlr-focal-article');
    if (!host) {
      hideSelectionPopover();
      return;
    }
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    const pop = ensureSelectionPopover();
    pop.style.left = `${Math.min(Math.max(rect.left + rect.width / 2, 90), window.innerWidth - 90)}px`;
    pop.style.top = `${Math.max(rect.top, 48)}px`;
    pop.classList.add('xlr-show');
  }

  document.addEventListener('selectionchange', () => {
    clearTimeout(selPopTimer);
    selPopTimer = setTimeout(maybeShowSelectionPopover, 120);
  });
  window.addEventListener('scroll', hideSelectionPopover, { passive: true });
  document.addEventListener('mousedown', (e) => {
    if (selPopEl && !selPopEl.contains(e.target)) hideSelectionPopover();
  });

  // ============================================================================
  // Tabbed Settings Drawer UI
  // ============================================================================

  function ensureSettingsDrawer() {
    if (document.getElementById('xlr-settings-drawer')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'xlr-settings-backdrop';
    // 遮罩本身 pointer-events:none 不拦事件；点击抽屉与悬浮工具栏外部才收起，
    // 工具栏按钮的开/关继续走它自己的 click-toggle，避免双触发翻转两次。
    document.addEventListener('mousedown', (e) => {
      if (!state.settingsOpen) return;
      const drawer = document.getElementById('xlr-settings-drawer');
      const toolbar = document.getElementById('xlr-toolbar');
      if (drawer?.contains(e.target) || toolbar?.contains(e.target)) return;
      toggleSettingsDrawer(false);
    });

    const drawer = document.createElement('div');
    drawer.id = 'xlr-settings-drawer';
    drawer.innerHTML = `
      <div class="xlr-drawer-head">
        <h3>X Longform Reader <span>${VERSION}</span></h3>
        <button type="button" class="xlr-drawer-close" aria-label="关闭">✕</button>
      </div>
      <div class="xlr-tabs" role="tablist">
        <button type="button" class="xlr-tab-btn xlr-tab-active" data-tab="type">排版</button>
        <button type="button" class="xlr-tab-btn" data-tab="theme">外观</button>
        <button type="button" class="xlr-tab-btn" data-tab="extra">增强</button>
      </div>
      <div class="xlr-drawer-body">
        <!-- Tab 1: Typography -->
        <div class="xlr-tab-pane xlr-pane-active" data-pane="type">
          <div class="xlr-group">
            <div class="xlr-group-title">版心与节奏（Cuvii 原则）</div>
            <div class="xlr-slider-row">
              <div class="xlr-slider-top"><span>字号</span><span class="xlr-slider-val" data-val="fontSize"></span></div>
              <input type="range" min="14" max="24" step="1" data-key="fontSize" />
            </div>
            <div class="xlr-slider-row">
              <div class="xlr-slider-top"><span>正文行宽（ic 汉字数）</span><span class="xlr-slider-val" data-val="measure"></span></div>
              <input type="range" min="30" max="56" step="1" data-key="measure" />
            </div>
            <div class="xlr-slider-row">
              <div class="xlr-slider-top"><span>相对行高</span><span class="xlr-slider-val" data-val="lineHeight"></span></div>
              <input type="range" min="1.4" max="2.2" step="0.04" data-key="lineHeight" />
            </div>
            <div class="xlr-slider-row">
              <div class="xlr-slider-top"><span>正文字重</span><span class="xlr-slider-val" data-val="fontWeight"></span></div>
              <input type="range" min="350" max="600" step="10" data-key="fontWeight" />
            </div>
            <div class="xlr-slider-row">
              <div class="xlr-slider-top"><span>段落间距</span><span class="xlr-slider-val" data-val="paraGap"></span></div>
              <input type="range" min="0.6" max="2.0" step="0.05" data-key="paraGap" />
            </div>
            <div class="xlr-slider-row">
              <div class="xlr-slider-top"><span>字距微调</span><span class="xlr-slider-val" data-val="letterSpacing"></span></div>
              <input type="range" min="-0.02" max="0.08" step="0.005" data-key="letterSpacing" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-firstLineIndent">中文段落首行缩进（2em）</label>
              <input id="xlr-opt-firstLineIndent" class="xlr-switch" type="checkbox" data-key="firstLineIndent" />
            </div>
          </div>

          <div class="xlr-group">
            <div class="xlr-group-title">字体栈</div>
            <select class="xlr-select" data-key="fontPreset">
              <option value="sans">无衬线 · 现代清透（Inter + 苹方/思源黑）</option>
              <option value="serif">衬线体 · 纸书质感（Newsreader + 思源宋）</option>
              <option value="wenkai">文楷体 · 温和散文（霞鹜文楷）</option>
              <option value="system">系统默认字体</option>
            </select>
            <input class="xlr-input" type="text" data-key="customLatinFont" placeholder="自定义西文字体（留空用预设）" />
            <input class="xlr-input" type="text" data-key="customCjkFont" placeholder="自定义中文字体（留空用预设）" />
            <input class="xlr-input" type="text" data-key="customMonoFont" placeholder="自定义等宽字体（留空用预设）" />
          </div>
        </div>

        <!-- Tab 2: Theme & Layout -->
        <div class="xlr-tab-pane" data-pane="theme">
          <div class="xlr-group">
            <div class="xlr-group-title">阅读配色方案</div>
            <div class="xlr-theme-grid">
              <button type="button" class="xlr-theme-card" data-theme="auto-paper">
                <span class="xlr-swatch" style="background:#FAF9F5;"></span><span>自动纸感</span>
              </button>
              <button type="button" class="xlr-theme-card" data-theme="warm-sepia">
                <span class="xlr-swatch" style="background:#F4ECD8;"></span><span>暖羊皮纸</span>
              </button>
              <button type="button" class="xlr-theme-card" data-theme="mint-eye">
                <span class="xlr-swatch" style="background:#EEF4EE;"></span><span>豆沙护眼</span>
              </button>
              <button type="button" class="xlr-theme-card" data-theme="midnight">
                <span class="xlr-swatch" style="background:#121821;"></span><span>深夜墨蓝</span>
              </button>
              <button type="button" class="xlr-theme-card" data-theme="native">
                <span class="xlr-swatch" style="background:linear-gradient(135deg,#FFF 50%,#000 50%);"></span><span>X 原生色</span>
              </button>
            </div>
          </div>

          <div class="xlr-group">
            <div class="xlr-group-title">视觉与版面</div>
            <div class="xlr-row">
              <label for="xlr-opt-wideMedia">宽图与代码块适度破栏</label>
              <input id="xlr-opt-wideMedia" class="xlr-switch" type="checkbox" data-key="wideMedia" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-focusMode">段落聚焦模式（悬停高亮）</label>
              <input id="xlr-opt-focusMode" class="xlr-switch" type="checkbox" data-key="focusMode" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-autoHideHeader">向下滚动自动隐藏顶栏</label>
              <input id="xlr-opt-autoHideHeader" class="xlr-switch" type="checkbox" data-key="autoHideHeader" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-hideFloatingWidgets">阅读时隐藏右下角 Grok 浮窗</label>
              <input id="xlr-opt-hideFloatingWidgets" class="xlr-switch" type="checkbox" data-key="hideFloatingWidgets" />
            </div>
          </div>
        </div>

        <!-- Tab 3: Enhancements & Shortcuts -->
        <div class="xlr-tab-pane" data-pane="extra">
          <div class="xlr-group">
            <div class="xlr-group-title">触发与范围</div>
            <div class="xlr-row">
              <label for="xlr-opt-autoEnable">进入长文页自动开启</label>
              <input id="xlr-opt-autoEnable" class="xlr-switch" type="checkbox" data-key="autoEnable" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-optimizeLongPosts">同时优化普通长推文</label>
              <input id="xlr-opt-optimizeLongPosts" class="xlr-switch" type="checkbox" data-key="optimizeLongPosts" />
            </div>
          </div>

          <div class="xlr-group">
            <div class="xlr-group-title">效率与沉浸组件</div>
            <div class="xlr-row">
              <label for="xlr-opt-showToc">右侧悬浮自动目录（TOC）</label>
              <input id="xlr-opt-showToc" class="xlr-switch" type="checkbox" data-key="showToc" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-showProgressBar">顶部极细阅读进度条</label>
              <input id="xlr-opt-showProgressBar" class="xlr-switch" type="checkbox" data-key="showProgressBar" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-showReadingMeta">显示字数与预计阅读时长</label>
              <input id="xlr-opt-showReadingMeta" class="xlr-switch" type="checkbox" data-key="showReadingMeta" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-collapseComments">默认折叠文末评论区</label>
              <input id="xlr-opt-collapseComments" class="xlr-switch" type="checkbox" data-key="collapseComments" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-rememberProgress">断点续读进度记忆</label>
              <input id="xlr-opt-rememberProgress" class="xlr-switch" type="checkbox" data-key="rememberProgress" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-enableLightbox">顺滑灯箱看图（缩放/拖拽）</label>
              <input id="xlr-opt-enableLightbox" class="xlr-switch" type="checkbox" data-key="enableLightbox" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-enableShortcuts">启用键盘快捷键</label>
              <input id="xlr-opt-enableShortcuts" class="xlr-switch" type="checkbox" data-key="enableShortcuts" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-zenMode">禅模式（收起左侧栏，快捷键 Z）</label>
              <input id="xlr-opt-zenMode" class="xlr-switch" type="checkbox" data-key="zenMode" />
            </div>
            <div class="xlr-row">
              <label for="xlr-opt-enableSelectionPopover">划词微浮窗（复制 / 引用摘录）</label>
              <input id="xlr-opt-enableSelectionPopover" class="xlr-switch" type="checkbox" data-key="enableSelectionPopover" />
            </div>
          </div>

          <div class="xlr-group">
            <div class="xlr-group-title">快捷键速查</div>
            <div class="xlr-shortcut-list">
              <kbd>Alt + R</kbd><span>开关沉浸阅读模式</span>
              <kbd>Alt + ,</kbd><span>打开 / 关闭设置面板</span>
              <kbd>[</kbd> / <kbd>]</kbd><span>减小 / 增大正文字号</span>
              <kbd>J</kbd> / <kbd>K</kbd><span>跳转下一章 / 上一章</span>
              <kbd>T</kbd><span>显示 / 隐藏右侧目录</span>
              <kbd>Z</kbd><span>禅模式：收起 / 恢复左侧栏</span>
              <kbd>←</kbd> / <kbd>→</kbd><span>灯箱内切换多图</span>
              <kbd>Esc</kbd><span>关闭设置或图片灯箱</span>
            </div>
          </div>
        </div>
      </div>
      <div class="xlr-drawer-foot">
        <span>Alt+R 开关 · Alt+, 设置</span>
        <button type="button" class="xlr-reset-btn">恢复默认</button>
      </div>
    `;

    drawer.querySelector('.xlr-drawer-close').addEventListener('click', () => toggleSettingsDrawer(false));

    drawer.querySelectorAll('.xlr-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        state.settingsTab = tab;
        drawer.querySelectorAll('.xlr-tab-btn').forEach((b) => b.classList.toggle('xlr-tab-active', b.dataset.tab === tab));
        drawer.querySelectorAll('.xlr-tab-pane').forEach((p) => p.classList.toggle('xlr-pane-active', p.dataset.pane === tab));
      });
    });

    drawer.querySelectorAll('.xlr-theme-card').forEach((card) => {
      card.addEventListener('click', () => {
        settings.themePreset = card.dataset.theme;
        saveSettings();
        syncDrawerInputs();
        applySettingsToDom();
      });
    });

    drawer.querySelector('.xlr-reset-btn').addEventListener('click', () => {
      settings = { ...DEFAULT_SETTINGS };
      saveSettings();
      syncDrawerInputs();
      applySettingsToDom();
      runEnhancements();
      showToast('已恢复默认排版设置');
    });

    drawer.addEventListener('input', (e) => {
      const target = e.target;
      const key = target.dataset.key;
      if (!key) return;
      if (target.type === 'checkbox') settings[key] = target.checked;
      else if (target.type === 'range') settings[key] = Number(target.value);
      else settings[key] = target.value;

      saveSettings();
      syncDrawerLabels();
      applySettingsToDom();
      if (['showToc', 'showReadingMeta', 'collapseComments'].includes(key)) {
        runEnhancements();
      }
    });

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);
    syncDrawerInputs();
  }

  function syncDrawerLabels() {
    const drawer = document.getElementById('xlr-settings-drawer');
    if (!drawer) return;
    const map = {
      fontSize: `${settings.fontSize}px`,
      measure: `${settings.measure}ic`,
      lineHeight: `${settings.lineHeight.toFixed(2)}×`,
      fontWeight: `${settings.fontWeight}`,
      paraGap: `${settings.paraGap.toFixed(2)}em`,
      letterSpacing: `${settings.letterSpacing >= 0 ? '+' : ''}${settings.letterSpacing.toFixed(3)}em`,
    };
    Object.entries(map).forEach(([k, v]) => {
      const el = drawer.querySelector(`[data-val="${k}"]`);
      if (el) el.textContent = v;
    });
  }

  function syncDrawerInputs() {
    const drawer = document.getElementById('xlr-settings-drawer');
    if (!drawer) return;
    drawer.querySelectorAll('[data-key]').forEach((el) => {
      const key = el.dataset.key;
      if (el.type === 'checkbox') el.checked = Boolean(settings[key]);
      else el.value = settings[key] ?? '';
    });
    drawer.querySelectorAll('.xlr-theme-card').forEach((card) => {
      card.classList.toggle('xlr-theme-selected', card.dataset.theme === settings.themePreset);
    });
    syncDrawerLabels();
  }

  function toggleSettingsDrawer(force) {
    ensureSettingsDrawer();
    const next = typeof force === 'boolean' ? force : !state.settingsOpen;
    state.settingsOpen = next;
    document.getElementById('xlr-settings-backdrop')?.classList.toggle('xlr-open', next);
    document.getElementById('xlr-settings-drawer')?.classList.toggle('xlr-open', next);
    if (next) syncDrawerInputs();
  }

  // ============================================================================
  // Keyboard Shortcuts (C2)
  // ============================================================================

  document.addEventListener('keydown', (e) => {
    if (state.lightboxOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      navigateLightbox(e.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (e.key === 'Escape') {
      if (state.lightboxOpen) {
        closeLightbox();
        return;
      }
      if (selPopEl?.classList.contains('xlr-show')) {
        hideSelectionPopover();
        return;
      }
      if (state.settingsOpen) {
        toggleSettingsDrawer(false);
        return;
      }
      if (state.tocMode === 'compact' && state.tocDrawerOpen) {
        state.tocDrawerOpen = false;
        updateTocLayout();
        return;
      }
    }

    if (!settings.enableShortcuts) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;

    if (e.altKey && (e.key === 'r' || e.key === 'R')) {
      e.preventDefault();
      toggleReadingMode();
    } else if (e.altKey && e.key === ',') {
      e.preventDefault();
      toggleSettingsDrawer();
    } else if (state.active && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key === '[') {
        settings.fontSize = Math.max(14, settings.fontSize - 1);
        saveSettings();
        applySettingsToDom();
        syncDrawerInputs();
        showToast(`字号：${settings.fontSize}px`, '', null, 1200);
      } else if (e.key === ']') {
        settings.fontSize = Math.min(24, settings.fontSize + 1);
        saveSettings();
        applySettingsToDom();
        syncDrawerInputs();
        showToast(`字号：${settings.fontSize}px`, '', null, 1200);
      } else if (e.key === 't' || e.key === 'T') {
        toggleTocVisibility();
      } else if (e.key === 'z' || e.key === 'Z') {
        toggleZenMode();
      } else if (e.key === 'j' || e.key === 'J') {
        jumpHeading(1);
      } else if (e.key === 'k' || e.key === 'K') {
        jumpHeading(-1);
      }
    }
  });

  // ============================================================================
  // Lifecycle & SPA Observer
  // ============================================================================

  function cleanupPageEnhancements() {
    state.selfMutating = true;
    try {
      document.getElementById('xlr-meta-bar')?.remove();
      document.getElementById('xlr-comments-bar')?.remove();
      document.getElementById('xlr-left-search')?.remove();
      hideSelectionPopover();
      document.querySelectorAll('.xlr-code-copy').forEach((b) => b.remove());
      clearLayoutMarkers();
      const toc = document.getElementById('xlr-toc');
      if (toc) toc.innerHTML = '';
      state.tocItems = [];
      state.tocSignature = '';
      state.metaSignature = '';
      applySettingsToDom();
    } finally {
      setTimeout(() => {
        state.selfMutating = false;
      }, 80);
    }
  }

  function runEnhancements() {
    if (!state.active) {
      cleanupPageEnhancements();
      return;
    }
    state.selfMutating = true;
    try {
      const res = applyLayoutMarkers();
      if (!res) return;
      ensureLeftSearchBox(res.layout);
      ensureProgressBar();
      renderReadingMeta(res.focal);
      buildToc(res.focal);
      applyCommentCollapse(res.layout, res.focal);
      checkAndOfferResume();
    } finally {
      setTimeout(() => {
        state.selfMutating = false;
      }, 80);
    }
  }

  let evaluateTimer = null;
  function scheduleEvaluate(delay = 280) {
    clearTimeout(evaluateTimer);
    evaluateTimer = setTimeout(evaluatePage, delay);
  }

  function evaluatePage() {
    const newUrl = location.href;
    const newKey = getPageKey(newUrl);
    if (newKey !== state.pageKey) {
      state.url = newUrl;
      state.pageKey = newKey;
      state.tocHiddenTemp = false;
      state.tocDrawerOpen = false;
      state.tocSignature = '';
      state.metaSignature = '';
      state.commentsExpanded = false;
      state.progressRestoredFor = null;
      state.headerHidden = false;
      state.progressPct = 0;
      document.documentElement.classList.remove('xlr-header-hidden');
    }

    state.pageKind = detectPageKind();
    const nextActive = shouldActivate();
    const changed = nextActive !== state.active;
    state.active = nextActive;

    applySettingsToDom();
    if (state.active) {
      runEnhancements();
    } else if (changed) {
      cleanupPageEnhancements();
    }
  }

  function hookHistory() {
    const wrap = (fn) =>
      function (...args) {
        const ret = fn.apply(this, args);
        scheduleEvaluate(260);
        return ret;
      };
    history.pushState = wrap(history.pushState);
    history.replaceState = wrap(history.replaceState);
    window.addEventListener('popstate', () => scheduleEvaluate(260));
  }

  function init() {
    hookHistory();
    ensureToolbar();
    ensureProgressBar();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', scheduleTocLayout, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleTocLayout, { passive: true });
    }
    document.addEventListener('click', (e) => {
      if (state.tocMode !== 'compact' || !state.tocDrawerOpen) return;
      if (e.target.closest('#xlr-toc') || e.target.closest('#xlr-toolbar')) return;
      state.tocDrawerOpen = false;
      updateTocLayout();
    });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        if (state.active && state.tocItems.length >= 2) scheduleTocLayout();
      });
      ro.observe(document.documentElement);
    }

    const observer = new MutationObserver(() => {
      if (state.selfMutating) return;
      if (isCandidateUrl()) {
        scheduleEvaluate(500);
      } else if (state.active) {
        scheduleEvaluate(120);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    if (typeof GM_registerMenuCommand === 'function') {
      GM_registerMenuCommand('切换沉浸阅读模式 (Alt+R)', toggleReadingMode);
      GM_registerMenuCommand('打开排版设置面板 (Alt+,)', () => toggleSettingsDrawer(true));
      GM_registerMenuCommand('复制当前文章 Markdown', exportCurrentMarkdown);
    }

    evaluatePage();
  }

  init();
})();
