import { renderChangelog } from '../shared/changelog.js';
import { fetchJson, initInstallButtons, initThemeToggle, showToast } from '../shared/shell.js';
import { DEMO_SAMPLES, INITIAL_VIP_CHANNELS, createThumbnailSvg } from './samples.js';

const PRESET_SHORT_LABELS = {
  minimal_clean: '极简去噪',
  fresh_high_views: '最新高播深看',
  japanese_immersion: '日语沉浸',
  chinese_deep_watch: '纯中文深看',
};

const SORT_OPTIONS = [
  { id: 'none', label: '默认原序' },
  { id: 'newest', label: '最新发布' },
  { id: 'views_desc', label: '最多播放' },
  { id: 'velocity_desc', label: '日均热度' },
];

const ACTION_OPTIONS = [
  { id: 'hide', label: '彻底隐藏' },
  { id: 'dim', label: '淡化（悬停还原）' },
  { id: 'tag', label: '仅贴角标' },
];

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function mergeRules(base, patch) {
  const out = clone(base);
  if (!patch || typeof patch !== 'object') return out;
  for (const key of Object.keys(patch)) {
    const val = patch[key];
    if (Array.isArray(val)) {
      out[key] = clone(val);
    } else if (val && typeof val === 'object' && out[key] && typeof out[key] === 'object' && !Array.isArray(out[key])) {
      out[key] = mergeRules(out[key], val);
    } else if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

function formatCompactViews(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  if (n >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  return String(Math.round(n));
}

function formatVelocity(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '';
  return `日均 ${formatCompactViews(v)}`;
}

function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(target.isContentEditable);
}

function buildParsedSamples(engine) {
  return DEMO_SAMPLES.map((sample, index) => {
    const durInfo = engine.Parser.parseDurationSec(sample.durationText);
    const meta = {
      videoId: sample.videoId,
      kind: sample.kind,
      title: sample.title,
      channelName: sample.channelName,
      channelId: sample.channelId,
      description: sample.description,
      views: engine.Parser.parseViews(sample.viewText),
      viewText: sample.viewText,
      ageHours: engine.Parser.parseAgeHours(sample.ageText),
      ageText: sample.ageText,
      durationSec: durInfo.seconds,
      isLive: durInfo.isLive,
      isPremiere: durInfo.isPremiere,
      isShort: Boolean(sample.isShort || durInfo.isShort),
      percentWatched: sample.percentWatched,
    };
    return { sample, meta, index };
  });
}

function createInitialRules(engine) {
  const base = clone(engine.DEFAULT_CONFIG.rules);
  const minimal = engine.PRESETS.find((p) => p.id === 'minimal_clean');
  const next = minimal ? mergeRules(base, minimal.patch.rules) : base;
  next.channels.vip = [...INITIAL_VIP_CHANNELS];
  next.channels.blacklist = [];
  return next;
}

function initDemo() {
  initThemeToggle();
  initInstallButtons();

  const engine = window.__YSF_ENGINE__;
  const stageEl = document.getElementById('demo-cards-grid');
  if (!engine || !engine.Parser || !engine.RuleEngine || !engine.Sorter) {
    if (stageEl) {
      stageEl.textContent = '演示引擎未能加载，请刷新页面重试。';
    }
    return;
  }

  const parsedSamples = buildParsedSamples(engine);
  const state = {
    activePresetId: 'minimal_clean',
    previewPresetId: null,
    rules: createInitialRules(engine),
    sessionAllowIds: new Set(),
    hiddenPanelOpen: false,
  };

  // DOM references
  const presetBarEl = document.getElementById('demo-preset-segmented');
  const sortSelectEl = document.getElementById('demo-sort-select');
  const actionSelectEl = document.getElementById('demo-action-select');
  const toggleGroupEl = document.getElementById('demo-toggle-chips');
  const counterBtnEl = document.getElementById('demo-counter-btn');
  const hiddenToggleEl = document.getElementById('demo-hidden-toggle');
  const hiddenPanelEl = document.getElementById('demo-hidden-panel');
  const hiddenListEl = document.getElementById('demo-hidden-list');
  const hiddenCloseEl = document.getElementById('demo-hidden-close');
  const resetBtnEl = document.getElementById('demo-reset-btn');
  const channelBarEl = document.getElementById('demo-channel-bar');

  // Create card DOM nodes once so CSS order sorting is genuinely lossless (never re-inserts cards!)
  const cardNodes = new Map();
  const emptyStateEl = document.createElement('div');
  emptyStateEl.className = 'demo-empty-state';
  emptyStateEl.hidden = true;
  emptyStateEl.textContent = '当前筛选条件藏掉了全部卡片，点右上角「查看被拦清单」或切回「极简去噪」即可恢复。';

  if (stageEl) {
    stageEl.replaceChildren();
    for (const item of parsedSamples) {
      const { sample, meta } = item;
      const card = document.createElement('article');
      card.className = 'video-card';
      card.dataset.videoId = sample.videoId;

      const thumb = document.createElement('div');
      thumb.className = 'video-thumb';
      thumb.appendChild(createThumbnailSvg(sample));

      const scenario = document.createElement('span');
      scenario.className = 'thumb-scenario';
      scenario.textContent = sample.scenarioLabel;
      thumb.appendChild(scenario);

      const previewChip = document.createElement('span');
      previewChip.className = 'thumb-preview-chip';
      previewChip.hidden = true;
      thumb.appendChild(previewChip);

      if (sample.durationText) {
        const dur = document.createElement('span');
        dur.className = `thumb-duration${meta.isShort ? ' is-short' : ''}`;
        dur.textContent = sample.durationText;
        thumb.appendChild(dur);
      }

      if (meta.percentWatched > 0) {
        const track = document.createElement('div');
        track.className = 'thumb-progress-track';
        const fill = document.createElement('div');
        fill.className = 'thumb-progress-fill';
        fill.style.width = `${Math.min(100, Math.max(0, meta.percentWatched))}%`;
        track.appendChild(fill);
        thumb.appendChild(track);
      }

      card.appendChild(thumb);

      const body = document.createElement('div');
      body.className = 'video-body';

      const head = document.createElement('div');
      head.className = 'video-head';

      const avatar = document.createElement('span');
      avatar.className = 'channel-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = Array.from(sample.channelName || '?')[0];
      head.appendChild(avatar);

      const titleWrap = document.createElement('div');
      titleWrap.className = 'video-title-wrap';

      const title = document.createElement('h3');
      title.className = 'video-title';
      title.textContent = sample.title;
      titleWrap.appendChild(title);

      const metaLine = document.createElement('div');
      metaLine.className = 'video-meta';
      const metaParts = [sample.channelName];
      if (sample.viewText) metaParts.push(sample.viewText);
      if (sample.ageText) metaParts.push(sample.ageText);
      metaLine.textContent = metaParts.join(' · ');
      titleWrap.appendChild(metaLine);

      head.appendChild(titleWrap);
      body.appendChild(head);

      const badges = document.createElement('div');
      badges.className = 'video-badges';
      body.appendChild(badges);

      const actions = document.createElement('div');
      actions.className = 'video-actions';

      const vipBtn = document.createElement('button');
      vipBtn.type = 'button';
      vipBtn.className = 'mini-action-btn';
      vipBtn.addEventListener('click', () => {
        const name = sample.channelName;
        const exists = state.rules.channels.vip.includes(name);
        if (exists) {
          state.rules.channels.vip = state.rules.channels.vip.filter((x) => x !== name);
          showToast(`已移出 VIP：${name}`);
        } else {
          state.rules.channels.vip.push(name);
          state.rules.channels.blacklist = state.rules.channels.blacklist.filter((x) => x !== name);
          showToast(`已设为 VIP 放行：${name}`);
        }
        render();
      });

      const blockBtn = document.createElement('button');
      blockBtn.type = 'button';
      blockBtn.className = 'mini-action-btn';
      blockBtn.addEventListener('click', () => {
        const name = sample.channelName;
        const exists = state.rules.channels.blacklist.includes(name);
        if (exists) {
          state.rules.channels.blacklist = state.rules.channels.blacklist.filter((x) => x !== name);
          showToast(`已解除拉黑：${name}`);
        } else {
          state.rules.channels.blacklist.push(name);
          state.rules.channels.vip = state.rules.channels.vip.filter((x) => x !== name);
          showToast(`已拉黑频道：${name}`);
        }
        render();
      });

      actions.appendChild(vipBtn);
      actions.appendChild(blockBtn);
      body.appendChild(actions);

      card.appendChild(body);
      stageEl.appendChild(card);

      cardNodes.set(sample.videoId, { card, badges, previewChip, vipBtn, blockBtn });
    }
    stageEl.appendChild(emptyStateEl);
  }

  function applyPreset(presetId, announce = true) {
    const preset = engine.PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    state.rules = mergeRules(state.rules, preset.patch.rules);
    state.activePresetId = preset.id;
    render();
    if (announce) {
      const label = PRESET_SHORT_LABELS[preset.id] || preset.name;
      showToast(`已切换预设：${label}`);
    }
  }

  // Build preset segmented buttons (1-4)
  function renderPresetButtons() {
    if (!presetBarEl) return;
    presetBarEl.replaceChildren();
    engine.PRESETS.forEach((preset, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-btn${state.activePresetId === preset.id ? ' is-active' : ''}`;
      btn.dataset.presetId = preset.id;
      btn.setAttribute('aria-pressed', String(state.activePresetId === preset.id));

      const kbd = document.createElement('kbd');
      kbd.className = 'preset-kbd';
      kbd.textContent = String(idx + 1);
      btn.appendChild(kbd);

      const text = document.createElement('span');
      text.textContent = PRESET_SHORT_LABELS[preset.id] || preset.name;
      btn.appendChild(text);

      btn.addEventListener('click', () => applyPreset(preset.id, true));

      btn.addEventListener('mouseenter', () => {
        if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
          state.previewPresetId = preset.id;
          renderCardsOnly();
        }
      });

      btn.addEventListener('mouseleave', () => {
        if (state.previewPresetId === preset.id) {
          state.previewPresetId = null;
          renderCardsOnly();
        }
      });

      presetBarEl.appendChild(btn);
    });
  }

  // Populate select controls
  if (sortSelectEl) {
    sortSelectEl.replaceChildren();
    for (const opt of SORT_OPTIONS) {
      const el = document.createElement('option');
      el.value = opt.id;
      el.textContent = `排序：${opt.label}`;
      sortSelectEl.appendChild(el);
    }
    sortSelectEl.addEventListener('change', () => {
      state.rules.clientSort = sortSelectEl.value;
      render();
    });
  }

  if (actionSelectEl) {
    actionSelectEl.replaceChildren();
    for (const opt of ACTION_OPTIONS) {
      const el = document.createElement('option');
      el.value = opt.id;
      el.textContent = `处置：${opt.label}`;
      actionSelectEl.appendChild(el);
    }
    actionSelectEl.addEventListener('change', () => {
      state.rules.actionMode = actionSelectEl.value;
      render();
    });
  }

  function renderToggleChips() {
    if (!toggleGroupEl) return;
    toggleGroupEl.replaceChildren();

    const toggles = [
      {
        label: '语言过滤',
        active: Boolean(state.rules.language.enabled),
        onClick: () => {
          state.rules.language.enabled = !state.rules.language.enabled;
          if (state.rules.language.enabled && state.rules.language.autoTranslate === 'ignore') {
            state.rules.language.autoTranslate = 'hide';
          }
          render();
        },
      },
      {
        label: '去 Shorts',
        active: Boolean(state.rules.noise.hideShorts),
        onClick: () => {
          state.rules.noise.hideShorts = !state.rules.noise.hideShorts;
          render();
        },
      },
      {
        label: '去广告',
        active: Boolean(state.rules.noise.hideAds),
        onClick: () => {
          state.rules.noise.hideAds = !state.rules.noise.hideAds;
          render();
        },
      },
      {
        label: '去已看',
        active: Boolean(state.rules.noise.hideWatched),
        onClick: () => {
          state.rules.noise.hideWatched = !state.rules.noise.hideWatched;
          render();
        },
      },
    ];

    for (const item of toggles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `toggle-chip${item.active ? ' is-on' : ''}`;
      btn.setAttribute('aria-pressed', String(item.active));
      const dot = document.createElement('span');
      dot.className = 'toggle-chip-dot';
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
      btn.appendChild(document.createTextNode(item.label));
      btn.addEventListener('click', item.onClick);
      toggleGroupEl.appendChild(btn);
    }
  }

  function renderChannelBar() {
    if (!channelBarEl) return;
    const vips = state.rules.channels.vip || [];
    const blocks = state.rules.channels.blacklist || [];
    const tempAllows = Array.from(state.sessionAllowIds);

    if (vips.length === 0 && blocks.length === 0 && tempAllows.length === 0) {
      channelBarEl.hidden = true;
      return;
    }
    channelBarEl.hidden = false;
    channelBarEl.replaceChildren();

    const label = document.createElement('span');
    label.textContent = '当前特例：';
    channelBarEl.appendChild(label);

    for (const name of vips) {
      const pill = document.createElement('span');
      pill.className = 'channel-pill is-vip';
      pill.textContent = `VIP · ${name} `;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `移出 VIP ${name}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        state.rules.channels.vip = state.rules.channels.vip.filter((x) => x !== name);
        render();
      });
      pill.appendChild(rm);
      channelBarEl.appendChild(pill);
    }

    for (const name of blocks) {
      const pill = document.createElement('span');
      pill.className = 'channel-pill is-block';
      pill.textContent = `黑名单 · ${name} `;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `解除拉黑 ${name}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        state.rules.channels.blacklist = state.rules.channels.blacklist.filter((x) => x !== name);
        render();
      });
      pill.appendChild(rm);
      channelBarEl.appendChild(pill);
    }

    for (const id of tempAllows) {
      const found = parsedSamples.find((p) => p.sample.videoId === id);
      const pill = document.createElement('span');
      pill.className = 'channel-pill';
      pill.textContent = `已临时放行 · ${found ? found.sample.scenarioLabel : id} `;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', '撤销临时放行');
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        state.sessionAllowIds.delete(id);
        render();
      });
      pill.appendChild(rm);
      channelBarEl.appendChild(pill);
    }
  }

  function makeBadge(text, extraClass = '') {
    const span = document.createElement('span');
    span.className = `v-badge${extraClass ? ` ${extraClass}` : ''}`;
    span.textContent = text;
    return span;
  }

  let latestEvaluated = [];

  function renderCardsOnly() {
    const evaluated = parsedSamples.map((entry) => {
      const res = engine.RuleEngine.evaluateCard(
        entry.meta,
        { enabled: true },
        state.rules,
        state.sessionAllowIds
      );
      return { ...entry, result: res };
    });

    latestEvaluated = evaluated;

    // Optional hover preview evaluation (without mutating live rules)
    let previewMap = null;
    if (state.previewPresetId && state.previewPresetId !== state.activePresetId) {
      const targetPreset = engine.PRESETS.find((p) => p.id === state.previewPresetId);
      if (targetPreset) {
        const previewRules = mergeRules(state.rules, targetPreset.patch.rules);
        previewMap = new Map();
        for (const entry of parsedSamples) {
          const pRes = engine.RuleEngine.evaluateCard(
            entry.meta,
            { enabled: true },
            previewRules,
            state.sessionAllowIds
          );
          previewMap.set(entry.sample.videoId, pRes);
        }
      }
    }

    // Lossless CSS order sorting using real Sorter.computeSortOrder
    const ranked = engine.Sorter.computeSortOrder(evaluated, state.rules.clientSort);
    const rankMap = new Map();
    for (const r of ranked) {
      rankMap.set(r.item.sample.videoId, { order: r.order, value: r.value });
    }

    let keptCount = 0;
    let hiddenCount = 0;

    for (const entry of evaluated) {
      const { sample, meta, result } = entry;
      const node = cardNodes.get(sample.videoId);
      if (!node) continue;

      const isMatchedRule = result.reasons.length > 0;
      const isHidden = result.action === 'hide';
      const isDimmed = result.action === 'dim';

      if (isHidden) hiddenCount += 1;
      else keptCount += 1;

      const rankInfo = rankMap.get(sample.videoId);
      node.card.style.order = rankInfo ? String(rankInfo.order) : String(entry.index);
      node.card.classList.toggle('is-hidden-card', isHidden);
      node.card.classList.toggle('is-dimmed', isDimmed);
      node.card.classList.toggle('is-vip', Boolean(result.isVip));

      // Preview hover diff highlight
      let previewState = '';
      if (previewMap) {
        const nextRes = previewMap.get(sample.videoId);
        const curBlocked = result.reasons.length > 0;
        const nextBlocked = nextRes.reasons.length > 0;
        if (!curBlocked && nextBlocked) previewState = 'hide';
        else if (curBlocked && !nextBlocked) previewState = 'show';
      }
      node.card.classList.toggle('is-preview-hide', previewState === 'hide');
      node.card.classList.toggle('is-preview-show', previewState === 'show');
      if (previewState === 'hide') {
        node.previewChip.hidden = false;
        node.previewChip.className = 'thumb-preview-chip is-hide';
        node.previewChip.textContent = '切此预设将隐藏';
      } else if (previewState === 'show') {
        node.previewChip.hidden = false;
        node.previewChip.className = 'thumb-preview-chip is-show';
        node.previewChip.textContent = '切此预设将恢复';
      } else {
        node.previewChip.hidden = true;
      }

      // Badges (real engine outputs)
      node.badges.replaceChildren();
      const langLabel = engine.LANG_LABELS[result.langInfo.lang] || result.langInfo.lang;
      node.badges.appendChild(makeBadge(`语种：${langLabel}`));

      if (result.isVip) {
        node.badges.appendChild(makeBadge('VIP 放行', 'is-vip'));
      }

      if (result.langInfo.isAutoTranslated) {
        node.badges.appendChild(makeBadge('疑似自动机翻', 'is-warn'));
      }

      if (
        result.langInfo.lang === 'ja' &&
        result.langInfo.titleLang !== 'ja' &&
        !result.langInfo.isAutoTranslated
      ) {
        node.badges.appendChild(makeBadge('已补救为日语', 'is-rescue'));
      }

      if (state.rules.clientSort === 'velocity_desc' && rankInfo && typeof rankInfo.value === 'number') {
        node.badges.appendChild(makeBadge(formatVelocity(rankInfo.value), 'is-sort-order'));
      }

      if (isMatchedRule) {
        for (const reason of result.reasons) {
          node.badges.appendChild(makeBadge(reason, 'is-danger'));
        }
      }

      // Per-card channel buttons
      const inVip = state.rules.channels.vip.includes(sample.channelName);
      const inBlock = state.rules.channels.blacklist.includes(sample.channelName);
      node.vipBtn.textContent = inVip ? '移出 VIP' : '放行频道 (VIP)';
      node.vipBtn.classList.toggle('is-vip-active', inVip);
      node.blockBtn.textContent = inBlock ? '解除拉黑' : '拉黑频道';
      node.blockBtn.classList.toggle('is-block-active', inBlock);
    }

    emptyStateEl.hidden = keptCount > 0;
    emptyStateEl.style.order = '9999';

    if (counterBtnEl) {
      counterBtnEl.replaceChildren();
      counterBtnEl.appendChild(document.createTextNode('留 '));
      const keepSpan = document.createElement('span');
      keepSpan.className = 'cnt-keep';
      keepSpan.textContent = String(keptCount);
      counterBtnEl.appendChild(keepSpan);
      counterBtnEl.appendChild(document.createTextNode(' / 藏 '));
      const hideSpan = document.createElement('span');
      hideSpan.className = 'cnt-hide';
      hideSpan.textContent = String(hiddenCount);
      counterBtnEl.appendChild(hideSpan);
    }

    if (hiddenToggleEl) {
      hiddenToggleEl.textContent = state.hiddenPanelOpen
        ? '收起被拦清单'
        : `查看被拦清单 (${hiddenCount})`;
    }

    renderHiddenPanel();
  }

  function renderHiddenPanel() {
    if (!hiddenPanelEl || !hiddenListEl) return;
    hiddenPanelEl.hidden = !state.hiddenPanelOpen;
    if (!state.hiddenPanelOpen) return;

    hiddenListEl.replaceChildren();
    const blocked = latestEvaluated.filter((e) => e.result.reasons.length > 0);
    if (blocked.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'hidden-row';
      empty.textContent = '当前规则未拦截任何卡片。';
      hiddenListEl.appendChild(empty);
      return;
    }

    for (const entry of blocked) {
      const { sample, result } = entry;
      const row = document.createElement('div');
      row.className = 'hidden-row';

      const info = document.createElement('div');
      const t = document.createElement('div');
      t.className = 'hidden-row-title';
      t.textContent = sample.title;
      info.appendChild(t);

      const m = document.createElement('div');
      m.className = 'hidden-row-meta';
      m.textContent = `${sample.channelName} · 原因：${result.reasons.join('、')}`;
      info.appendChild(m);
      row.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'hidden-row-actions';

      const allowOne = document.createElement('button');
      allowOne.type = 'button';
      allowOne.className = 'mini-action-btn';
      allowOne.textContent = '本页放行';
      allowOne.addEventListener('click', () => {
        state.sessionAllowIds.add(sample.videoId);
        showToast('已临时放行该卡片');
        render();
      });
      actions.appendChild(allowOne);

      const vipOne = document.createElement('button');
      vipOne.type = 'button';
      vipOne.className = 'mini-action-btn';
      vipOne.textContent = '加 VIP 白名单';
      vipOne.addEventListener('click', () => {
        if (!state.rules.channels.vip.includes(sample.channelName)) {
          state.rules.channels.vip.push(sample.channelName);
        }
        state.rules.channels.blacklist = state.rules.channels.blacklist.filter(
          (x) => x !== sample.channelName
        );
        showToast(`已加 VIP：${sample.channelName}`);
        render();
      });
      actions.appendChild(vipOne);

      row.appendChild(actions);
      hiddenListEl.appendChild(row);
    }
  }

  function render() {
    renderPresetButtons();
    renderToggleChips();
    renderChannelBar();
    if (sortSelectEl) sortSelectEl.value = state.rules.clientSort || 'none';
    if (actionSelectEl) actionSelectEl.value = state.rules.actionMode || 'hide';
    renderCardsOnly();
  }

  const toggleHiddenPanel = () => {
    state.hiddenPanelOpen = !state.hiddenPanelOpen;
    renderCardsOnly();
  };

  if (counterBtnEl) counterBtnEl.addEventListener('click', toggleHiddenPanel);
  if (hiddenToggleEl) hiddenToggleEl.addEventListener('click', toggleHiddenPanel);
  if (hiddenCloseEl) {
    hiddenCloseEl.addEventListener('click', () => {
      state.hiddenPanelOpen = false;
      renderCardsOnly();
    });
  }

  if (resetBtnEl) {
    resetBtnEl.addEventListener('click', () => {
      state.activePresetId = 'minimal_clean';
      state.previewPresetId = null;
      state.rules = createInitialRules(engine);
      state.sessionAllowIds.clear();
      state.hiddenPanelOpen = false;
      showToast('已重置演示状态');
      render();
    });
  }

  // Keyboard shortcuts 1-4 for preset switching (herdr.dev style)
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (isEditableTarget(e.target)) return;
    const idx = Number(e.key) - 1;
    if (Number.isInteger(idx) && idx >= 0 && idx < engine.PRESETS.length) {
      applyPreset(engine.PRESETS[idx].id, true);
    }
  });

  // Initial draw using the real engine version
  const pillVer = document.getElementById('ysf-release-ver');
  if (pillVer && engine.VERSION) {
    pillVer.textContent = `v${engine.VERSION}`;
  }

  render();
  hydrateRemoteMetadata();
}

async function hydrateRemoteMetadata() {
  const changelogEl = document.getElementById('ysf-changelog');
  try {
    const [manifest, changelog] = await Promise.all([
      fetchJson('../manifest.json'),
      fetchJson('../changelog.json'),
    ]);

    const scripts = Array.isArray(manifest.scripts) ? manifest.scripts : [];
    const ysf = scripts.find((s) => s.slug === 'youtube-smart-filter');
    if (ysf) {
      const pillVer = document.getElementById('ysf-release-ver');
      if (pillVer) pillVer.textContent = ysf.versionTag;

      const installBtns = document.querySelectorAll('[data-install-btn]');
      for (const btn of installBtns) {
        btn.dataset.installUrl = ysf.installUrl;
        if (btn.tagName === 'A') btn.href = ysf.installUrl;
      }
      initInstallButtons();
    }

    const releases = Array.isArray(changelog.releases) ? changelog.releases : [];
    renderChangelog({
      container: changelogEl,
      releases,
      defaultOpenCount: 3,
      filterSlug: 'youtube-smart-filter',
      showFilter: true,
    });
  } catch (_err) {
    if (changelogEl) {
      changelogEl.textContent = '更新日志暂未加载，请前往 GitHub 仓库查看 CHANGELOG.md。';
    }
  }
}

initDemo();
