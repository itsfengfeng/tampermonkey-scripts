import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(ROOT_DIR, 'scripts');
const SITE_DIR = path.join(ROOT_DIR, 'site');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const CHANGELOG_PATH = path.join(ROOT_DIR, 'CHANGELOG.md');

const REPO = 'itsfengfeng/tampermonkey-scripts';
const PAGES_BASE_URL = 'https://itsfengfeng.github.io/tampermonkey-scripts/';
const RAW_BASE_URL = `https://raw.githubusercontent.com/${REPO}/main/`;
const GITHUB_BASE_URL = `https://github.com/${REPO}/blob/main/`;

const SCRIPT_DISPLAY_META = {
  'youtube-smart-filter': {
    order: 1,
    siteLabel: 'YouTube',
    tagline: '多语言识别与信息流过滤排序，语言开关和去噪规则彻底分离。',
  },
  'x-longform-reader': {
    order: 2,
    siteLabel: 'X / Twitter',
    tagline: '桌面端长文与长推文沉浸排版，自带目录、主题、灯箱和 Markdown 导出。',
  },
};

function stripInlineMarkdown(text) {
  return String(text || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseUserscriptHeader(source) {
  const match = source.match(/\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/);
  if (!match) return {};
  const meta = { matches: [] };
  const lines = match[1].split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*\/\/\s*@([A-Za-z0-9_-]+)\s+(.*)$/);
    if (!m) continue;
    const key = m[1];
    const value = m[2].trim();
    if (key === 'match') {
      meta.matches.push(value);
    } else if (!meta[key]) {
      meta[key] = value;
    }
  }
  return meta;
}

function inferScriptSlug(release, knownSlugs) {
  const fullText = [
    release.version,
    ...release.sections.flatMap((sec) => [
      sec.title,
      ...sec.items.flatMap((it) => [it.text, ...it.subitems]),
    ]),
  ].join('\n');

  if (/youtube-smart-filter|YouTube Smart Filter/i.test(fullText)) {
    return 'youtube-smart-filter';
  }
  if (/x-longform-reader|X Longform Reader|长推文|X 原生长文|自适应悬浮目录|xlr-/i.test(fullText)) {
    return 'x-longform-reader';
  }
  for (const slug of knownSlugs) {
    if (fullText.toLowerCase().includes(slug.toLowerCase())) {
      return slug;
    }
  }
  return 'repo';
}

function buildReleaseSummary(sections) {
  for (const sec of sections) {
    if (sec.items.length > 0) {
      const cleaned = stripInlineMarkdown(sec.items[0].text);
      if (cleaned) {
        return cleaned.length > 88 ? `${cleaned.slice(0, 87)}…` : cleaned;
      }
    }
    if (sec.title) {
      return stripInlineMarkdown(sec.title);
    }
  }
  return '版本更新';
}

function parseChangelog(markdown, knownSlugs) {
  const lines = markdown.split(/\r?\n/);
  const releases = [];
  let current = null;
  let currentSection = null;
  let currentItem = null;

  const flushRelease = () => {
    if (!current) return;
    current.scriptSlug = inferScriptSlug(current, knownSlugs);
    current.summary = buildReleaseSummary(current.sections);
    current.highlights = current.sections
      .flatMap((sec) => sec.items.map((it) => stripInlineMarkdown(it.text)))
      .filter(Boolean)
      .slice(0, 3);
    releases.push(current);
    current = null;
    currentSection = null;
    currentItem = null;
  };

  for (const rawLine of lines) {
    const versionMatch = rawLine.match(/^##\s+(v\d+\.\d+\.\d+)\s*(?:\((\d{4}-\d{2}-\d{2})\))?/);
    if (versionMatch) {
      flushRelease();
      current = {
        version: versionMatch[1],
        date: versionMatch[2] || '',
        scriptSlug: 'repo',
        summary: '',
        highlights: [],
        sections: [],
      };
      continue;
    }

    if (!current) continue;

    const sectionMatch = rawLine.match(/^###\s+(.+)$/);
    if (sectionMatch) {
      currentSection = {
        title: sectionMatch[1].trim(),
        items: [],
      };
      current.sections.push(currentSection);
      currentItem = null;
      continue;
    }

    const subBulletMatch = rawLine.match(/^\s{2,}-\s+(.+)$/);
    if (subBulletMatch && currentItem) {
      currentItem.subitems.push(subBulletMatch[1].trim());
      continue;
    }

    const bulletMatch = rawLine.match(/^-\s+(.+)$/);
    if (bulletMatch) {
      if (!currentSection) {
        currentSection = { title: '更新内容', items: [] };
        current.sections.push(currentSection);
      }
      currentItem = {
        text: bulletMatch[1].trim(),
        subitems: [],
      };
      currentSection.items.push(currentItem);
      continue;
    }

    if (currentItem && /^\s{2,}\S/.test(rawLine)) {
      const targetList = currentItem.subitems;
      if (targetList.length > 0 && !rawLine.trim().startsWith('- ')) {
        targetList[targetList.length - 1] += ` ${rawLine.trim()}`;
      } else {
        currentItem.text += ` ${rawLine.trim()}`;
      }
    }
  }

  flushRelease();
  return releases;
}

function discoverScripts() {
  if (!fs.existsSync(SCRIPTS_DIR)) return [];
  const entries = fs.readdirSync(SCRIPTS_DIR, { withFileTypes: true });
  const scripts = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const slug = entry.name;
    const scriptPath = path.join(SCRIPTS_DIR, slug, `${slug}.user.js`);
    if (!fs.existsSync(scriptPath)) continue;

    const source = fs.readFileSync(scriptPath, 'utf8');
    const header = parseUserscriptHeader(source);
    const sha256 = crypto.createHash('sha256').update(source, 'utf8').digest('hex');
    const rawVersion = String(header.version || '').replace(/^v/i, '');
    const versionTag = rawVersion ? `v${rawVersion}` : '';
    const hasInteractiveDemo = fs.existsSync(path.join(SITE_DIR, slug, 'index.html'));
    const display = SCRIPT_DISPLAY_META[slug] || {};

    scripts.push({
      slug,
      name: header.name || slug,
      version: rawVersion,
      versionTag,
      description: header.description || '',
      tagline: display.tagline || header.description || '',
      author: header.author || 'itsfengfeng',
      matches: header.matches || [],
      siteLabel: display.siteLabel || 'Web',
      installUrl: header.downloadURL || `${RAW_BASE_URL}scripts/${slug}/${slug}.user.js`,
      updateUrl: header.updateURL || `${RAW_BASE_URL}scripts/${slug}/${slug}.user.js`,
      homepageUrl: header.homepageURL || `https://github.com/${REPO}`,
      readmeUrl: `${GITHUB_BASE_URL}scripts/${slug}/README.md`,
      demoPath: hasInteractiveDemo ? `${slug}/` : null,
      demoUrl: hasInteractiveDemo ? `${PAGES_BASE_URL}${slug}/` : null,
      hasInteractiveDemo,
      sha256,
      _order: typeof display.order === 'number' ? display.order : 99,
      _sourcePath: scriptPath,
      _sourceText: source,
    });
  }

  scripts.sort((a, b) => a._order - b._order || a.slug.localeCompare(b.slug));
  return scripts;
}

function wrapYsfEngine(source) {
  return [
    '/* Auto-generated by tools/build-site.mjs — do not edit manually. */',
    '(function (__ysfGlobal) {',
    '  var module = { exports: {} };',
    '  var exports = module.exports;',
    '  var window = undefined;',
    '  var document = undefined;',
    '  var unsafeWindow = undefined;',
    '  var GM_getValue = undefined;',
    '  var GM_setValue = undefined;',
    '  var GM_registerMenuCommand = undefined;',
    '',
    source,
    '',
    '  if (__ysfGlobal) {',
    '    __ysfGlobal.__YSF_ENGINE__ = module.exports;',
    '    if (__ysfGlobal.window && __ysfGlobal.window !== __ysfGlobal) {',
    '      __ysfGlobal.window.__YSF_ENGINE__ = module.exports;',
    '    }',
    '  }',
    "})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));",
    '',
  ].join('\n');
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function build() {
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

  if (fs.existsSync(SITE_DIR)) {
    copyDirRecursive(SITE_DIR, DIST_DIR);
  }

  const scripts = discoverScripts();
  const knownSlugs = scripts.map((s) => s.slug);

  const changelogRaw = fs.existsSync(CHANGELOG_PATH)
    ? fs.readFileSync(CHANGELOG_PATH, 'utf8')
    : '';
  const releases = parseChangelog(changelogRaw, knownSlugs);

  const publicScripts = scripts.map((script) => {
    const scriptReleases = releases.filter(
      (rel) => rel.scriptSlug === script.slug || rel.version === script.versionTag
    );
    const latest = scriptReleases[0] || null;
    const { _order, _sourcePath, _sourceText, ...clean } = script;
    return {
      ...clean,
      updatedAt: latest ? latest.date : '',
      latestChangeSummary: latest ? latest.summary : '',
      latestRelease: latest
        ? {
            version: latest.version,
            date: latest.date,
            summary: latest.summary,
            highlights: latest.highlights,
          }
        : null,
    };
  });

  const manifest = {
    generatedAt: new Date().toISOString(),
    repo: REPO,
    pagesBaseUrl: PAGES_BASE_URL,
    scripts: publicScripts,
    recentReleases: releases.slice(0, 5).map((r) => ({
      version: r.version,
      date: r.date,
      scriptSlug: r.scriptSlug,
      summary: r.summary,
    })),
  };

  fs.writeFileSync(
    path.join(DIST_DIR, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(DIST_DIR, 'changelog.json'),
    `${JSON.stringify({ generatedAt: manifest.generatedAt, releases }, null, 2)}\n`,
    'utf8'
  );

  const ysf = scripts.find((s) => s.slug === 'youtube-smart-filter');
  if (!ysf) {
    throw new Error('Missing scripts/youtube-smart-filter/youtube-smart-filter.user.js');
  }

  const ysfDistDir = path.join(DIST_DIR, 'youtube-smart-filter');
  fs.mkdirSync(ysfDistDir, { recursive: true });
  const wrappedEngine = wrapYsfEngine(ysf._sourceText);
  fs.writeFileSync(path.join(ysfDistDir, 'engine.js'), wrappedEngine, 'utf8');

  console.log(
    `[build-site] Done -> dist/ | scripts=${publicScripts.length} (${publicScripts
      .map((s) => `${s.slug}@${s.versionTag}`)
      .join(', ')}) | releases=${releases.length} | engine.js=${Buffer.byteLength(wrappedEngine, 'utf8')}B`
  );
}

build();
