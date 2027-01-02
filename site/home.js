import { renderChangelog } from './shared/changelog.js';
import { fetchJson, initInstallButtons, initThemeToggle } from './shared/shell.js';

function createScriptCard(script) {
  const card = document.createElement('article');
  card.className = 'script-card';

  const body = document.createElement('div');

  const top = document.createElement('div');
  top.className = 'script-card-top';

  const site = document.createElement('span');
  site.className = 'script-site-badge';
  site.textContent = script.siteLabel || 'Web';
  top.appendChild(site);

  const ver = document.createElement('span');
  ver.className = 'script-ver-badge tabular-nums';
  ver.textContent = script.versionTag || `v${script.version}`;
  top.appendChild(ver);

  body.appendChild(top);

  const h3 = document.createElement('h3');
  h3.textContent = script.name;
  body.appendChild(h3);

  const desc = document.createElement('p');
  desc.className = 'script-card-desc';
  desc.textContent = script.tagline || script.description;
  body.appendChild(desc);

  if (script.latestChangeSummary) {
    const latest = document.createElement('div');
    latest.className = 'script-card-latest';
    const label = document.createElement('strong');
    label.textContent = script.updatedAt ? `最近改动（${script.updatedAt}）：` : '最近改动：';
    latest.appendChild(label);
    latest.appendChild(document.createTextNode(script.latestChangeSummary));
    body.appendChild(latest);
  }

  card.appendChild(body);

  const actions = document.createElement('div');
  actions.className = 'script-card-actions';

  if (script.hasInteractiveDemo && script.demoPath) {
    const demoLink = document.createElement('a');
    demoLink.className = 'btn btn-primary btn-sm';
    demoLink.href = `./${script.demoPath}`;
    demoLink.textContent = '在线试玩演示 →';
    actions.appendChild(demoLink);
  }

  const installBtn = document.createElement('a');
  installBtn.className = script.hasInteractiveDemo ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm';
  installBtn.href = script.installUrl;
  installBtn.dataset.installBtn = '1';
  installBtn.dataset.installUrl = script.installUrl;
  installBtn.dataset.pcLabel = '一键安装油猴脚本';
  installBtn.dataset.mobileLabel = '复制安装链接发到电脑';
  installBtn.textContent = '一键安装油猴脚本';
  actions.appendChild(installBtn);

  const readmeLink = document.createElement('a');
  readmeLink.className = 'btn btn-secondary btn-sm';
  readmeLink.href = script.readmeUrl;
  readmeLink.target = '_blank';
  readmeLink.rel = 'noopener noreferrer';
  readmeLink.textContent = '说明文档';
  actions.appendChild(readmeLink);

  if (!script.hasInteractiveDemo) {
    const soon = document.createElement('span');
    soon.className = 'script-status-pill';
    soon.textContent = '推广页筹备中';
    actions.appendChild(soon);
  }

  card.appendChild(actions);
  return card;
}

async function initHome() {
  initThemeToggle();

  const grid = document.getElementById('scripts-grid');
  const changelogEl = document.getElementById('home-changelog');

  try {
    const [manifest, changelog] = await Promise.all([
      fetchJson('./manifest.json'),
      fetchJson('./changelog.json'),
    ]);

    const scripts = Array.isArray(manifest.scripts) ? manifest.scripts : [];
    const releases = Array.isArray(changelog.releases) ? changelog.releases : [];

    const countEl = document.getElementById('stat-script-count');
    if (countEl) countEl.textContent = String(scripts.length);

    const relCountEl = document.getElementById('stat-release-count');
    if (relCountEl) relCountEl.textContent = String(releases.length);

    const latestRel = releases[0];
    const dateEl = document.getElementById('stat-latest-date');
    if (dateEl && latestRel && latestRel.date) {
      dateEl.textContent = latestRel.date.slice(5);
    }

    const pillVer = document.getElementById('home-release-ver');
    if (pillVer && latestRel) pillVer.textContent = latestRel.version;

    if (grid) {
      grid.replaceChildren();
      if (scripts.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'script-card script-card-skeleton';
        empty.textContent = '暂未发现可发布的脚本。';
        grid.appendChild(empty);
      } else {
        for (const script of scripts) {
          grid.appendChild(createScriptCard(script));
        }
        initInstallButtons(grid);
      }
    }

    renderChangelog({
      container: changelogEl,
      releases,
      defaultOpenCount: 3,
      showFilter: true,
    });
  } catch (err) {
    if (grid) {
      grid.replaceChildren();
      const fallback = document.createElement('div');
      fallback.className = 'script-card script-card-skeleton';
      fallback.textContent = `加载脚本清单失败，请刷新重试。（${err.message}）`;
      grid.appendChild(fallback);
    }
  }
}

initHome();
