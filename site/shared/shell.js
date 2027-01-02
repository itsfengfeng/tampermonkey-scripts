const THEME_STORAGE_KEY = 'ts_site_theme';
const SVG_NS = 'http://www.w3.org/2000/svg';

let toastTimer = null;

export function getEffectiveTheme() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function createIconSvg(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (kind === 'sun') {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '4');
    svg.appendChild(circle);
    const rays = [
      'M12 2v2',
      'M12 20v2',
      'M4.93 4.93l1.41 1.41',
      'M17.66 17.66l1.41 1.41',
      'M2 12h2',
      'M20 12h2',
      'M6.34 17.66l-1.41 1.41',
      'M19.07 4.93l-1.41 1.41',
    ];
    for (const d of rays) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
  } else {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');
    svg.appendChild(p);
  }
  return svg;
}

function syncThemeButtons() {
  const effective = getEffectiveTheme();
  const isDark = effective === 'dark';
  const buttons = document.querySelectorAll('[data-theme-toggle]');
  for (const btn of buttons) {
    btn.replaceChildren();
    btn.appendChild(createIconSvg(isDark ? 'sun' : 'moon'));
    const label = document.createElement('span');
    label.textContent = isDark ? '浅色' : '深色';
    btn.appendChild(label);
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('aria-label', isDark ? '切换到浅色外观' : '切换到深色外观');
  }
}

export function initThemeToggle() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  } catch (_err) {
    // ignore storage errors
  }

  syncThemeButtons();

  const buttons = document.querySelectorAll('[data-theme-toggle]');
  for (const btn of buttons) {
    if (btn.dataset.themeBound === '1') continue;
    btn.dataset.themeBound = '1';
    btn.addEventListener('click', () => {
      const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch (_err) {
        // ignore storage errors
      }
      syncThemeButtons();
      showToast(next === 'dark' ? '已切到深色外观' : '已切到浅色外观');
    });
  }

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      if (!document.documentElement.hasAttribute('data-theme')) {
        syncThemeButtons();
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onSystemChange);
    }
  }
}

export function showToast(message, durationMs = 2400) {
  let el = document.getElementById('site-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'site-toast';
    el.className = 'site-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('is-visible');
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    el.classList.remove('is-visible');
    toastTimer = null;
  }, durationMs);
}

export function isMobileDevice() {
  const ua = navigator.userAgent || '';
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarseNarrow =
    window.matchMedia &&
    window.matchMedia('(pointer: coarse)').matches &&
    window.innerWidth < 900;
  const veryNarrow = window.innerWidth < 640;
  return uaMobile || coarseNarrow || veryNarrow;
}

async function copyTextSafe(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_err) {
      // fall through to legacy textarea copy
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch (_err) {
    return false;
  }
}

function updateInstallButtonLabel(el) {
  const mobile = isMobileDevice();
  const pcLabel = el.dataset.pcLabel || '一键安装油猴脚本';
  const mobileLabel = el.dataset.mobileLabel || '复制安装链接发到电脑';
  el.textContent = mobile ? mobileLabel : pcLabel;
  el.dataset.deviceMode = mobile ? 'mobile' : 'desktop';
}

export function initInstallButtons(root = document) {
  const els = root.querySelectorAll('[data-install-btn]');
  for (const el of els) {
    if (el.dataset.installUrl && el.tagName === 'A') {
      el.setAttribute('href', el.dataset.installUrl);
    }
    updateInstallButtonLabel(el);

    if (el.dataset.installBound === '1') continue;
    el.dataset.installBound = '1';
    el.addEventListener('click', async (e) => {
      if (!isMobileDevice()) return;
      e.preventDefault();
      const url = el.dataset.installUrl || el.getAttribute('href') || '';
      if (!url) return;
      const ok = await copyTextSafe(url);
      if (ok) {
        showToast('已复制安装链接，发到电脑浏览器打开即可安装', 3000);
      } else {
        showToast('复制失败，请长按链接手动复制', 3000);
      }
    });
  }

  if (!window.__tsInstallResizeBound) {
    window.__tsInstallResizeBound = true;
    const refreshAll = () => {
      const all = document.querySelectorAll('[data-install-btn]');
      for (const el of all) updateInstallButtonLabel(el);
    };
    window.addEventListener('resize', refreshAll, { passive: true });
    if (window.matchMedia) {
      const mq = window.matchMedia('(pointer: coarse)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', refreshAll);
      }
    }
  }
}

export async function fetchJson(relativeUrl) {
  const res = await fetch(relativeUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${relativeUrl}`);
  }
  return res.json();
}

export function renderInlineMarkdown(container, text) {
  const src = String(text || '');
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(src)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(src.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      container.appendChild(strong);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      container.appendChild(code);
    } else if (token.startsWith('[')) {
      const lm = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (lm) {
        const a = document.createElement('a');
        a.href = lm[2];
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = lm[1];
        container.appendChild(a);
      } else {
        container.appendChild(document.createTextNode(token));
      }
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < src.length) {
    container.appendChild(document.createTextNode(src.slice(lastIndex)));
  }
}

export function createChevronSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', 'accordion-chevron');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'm6 9 6 6 6-6');
  svg.appendChild(p);
  return svg;
}
