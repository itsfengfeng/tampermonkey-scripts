import { createChevronSvg, renderInlineMarkdown } from './shell.js';

const SCRIPT_NAME_MAP = {
  'youtube-smart-filter': 'YouTube Smart Filter',
  'x-longform-reader': 'X Longform Reader',
  repo: '仓库更新',
};

export function renderChangelog({
  container,
  releases = [],
  defaultOpenCount = 3,
  filterSlug = null,
  showFilter = true,
}) {
  if (!container) return;
  let activeFilter = filterSlug || 'all';

  const draw = () => {
    container.replaceChildren();

    const filtered =
      activeFilter === 'all'
        ? releases
        : releases.filter((r) => r.scriptSlug === activeFilter);

    if (showFilter && releases.length > 0) {
      const slugs = Array.from(new Set(releases.map((r) => r.scriptSlug))).filter(Boolean);
      if (slugs.length > 1) {
        const toolbar = document.createElement('div');
        toolbar.className = 'cl-toolbar';
        toolbar.setAttribute('role', 'tablist');
        toolbar.setAttribute('aria-label', '按脚本筛选更新日志');

        const options = [{ id: 'all', label: `全部版本 (${releases.length})` }];
        for (const s of slugs) {
          const count = releases.filter((r) => r.scriptSlug === s).length;
          options.push({
            id: s,
            label: `${SCRIPT_NAME_MAP[s] || s} (${count})`,
          });
        }

        for (const opt of options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `cl-filter-btn${activeFilter === opt.id ? ' is-active' : ''}`;
          btn.textContent = opt.label;
          btn.setAttribute('role', 'tab');
          btn.setAttribute('aria-selected', String(activeFilter === opt.id));
          btn.addEventListener('click', () => {
            activeFilter = opt.id;
            draw();
          });
          toolbar.appendChild(btn);
        }
        container.appendChild(toolbar);
      }
    }

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cl-empty';
      empty.textContent = '暂无匹配的更新记录。';
      container.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'accordion-list';

    filtered.forEach((rel, idx) => {
      const details = document.createElement('details');
      details.className = 'accordion-item cl-item';
      details.id = `release-${rel.version}`;
      if (idx < defaultOpenCount) {
        details.open = true;
      }

      const summary = document.createElement('summary');
      const main = document.createElement('div');
      main.className = 'cl-summary-main';

      const ver = document.createElement('span');
      ver.className = 'cl-version tabular-nums';
      ver.textContent = rel.version;
      main.appendChild(ver);

      if (rel.date) {
        const date = document.createElement('span');
        date.className = 'cl-date tabular-nums';
        date.textContent = rel.date;
        main.appendChild(date);
      }

      const tag = document.createElement('span');
      tag.className = 'cl-tag';
      tag.textContent = SCRIPT_NAME_MAP[rel.scriptSlug] || rel.scriptSlug || '更新';
      main.appendChild(tag);

      if (rel.summary) {
        const sumText = document.createElement('span');
        sumText.className = 'cl-summary-text';
        sumText.textContent = rel.summary;
        main.appendChild(sumText);
      }

      summary.appendChild(main);
      summary.appendChild(createChevronSvg());
      details.appendChild(summary);

      const body = document.createElement('div');
      body.className = 'accordion-body cl-body';

      for (const sec of rel.sections || []) {
        if (sec.title) {
          const titleEl = document.createElement('h4');
          titleEl.className = 'cl-section-title';
          titleEl.textContent = sec.title;
          body.appendChild(titleEl);
        }
        if (sec.items && sec.items.length > 0) {
          const ul = document.createElement('ul');
          ul.className = 'cl-bullets';
          for (const item of sec.items) {
            const li = document.createElement('li');
            renderInlineMarkdown(li, item.text);
            if (item.subitems && item.subitems.length > 0) {
              const subUl = document.createElement('ul');
              for (const sub of item.subitems) {
                const subLi = document.createElement('li');
                renderInlineMarkdown(subLi, sub);
                subUl.appendChild(subLi);
              }
              li.appendChild(subUl);
            }
            ul.appendChild(li);
          }
          body.appendChild(ul);
        }
      }

      details.appendChild(body);
      list.appendChild(details);
    });

    container.appendChild(list);
  };

  draw();
}
