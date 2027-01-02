# 项目记忆 · tampermonkey-scripts / X Longform Reader

> 本文件是随仓库走的项目记忆（第一层）。换机器、换 Bot 都先读这一份，
> 再看根目录 `CHANGELOG.md` 的逐版明细。本次收束基线：`v26.1229.2`，
> 提交 `1bd4093`，脚本 SHA-256 `e362c6800018a57e364c5d990cf9683a7eecc6b4513bfead523413dd57dc50df`。

## 三层记忆分工

| 层 | 位置 | 存什么 | 谁读 |
| :--- | :--- | :--- | :--- |
| 第一层 · 仓库真源 | `README.md`、`CHANGELOG.md`、脚本头 `@version`、`docs/PROJECT-MEMORY.md` | 对外事实：版本号、功能、安装链接、维护要点 | 人、任何接手的 Agent、GitHub 访客 |
| 第二层 · 本地工作记忆 | `.alma/project-state.md`（已 gitignore，不入库） | 本机进行中的状态：待办、临时验收记录、下一步 | 本机 Agent 会话 |
| 第三层 · Alma 长期记忆 | `~/.config/alma/MEMORY.md` 一行索引 + `~/.config/alma/memory/tampermonkey-scripts.md` 细节 + 当日 `memory/YYYY-MM-DD.md` | 跨项目可复用的教训与协作口径 | 小鲸鱼主会话 |

规矩：第一层只写已发布、已验证的事实；推测和半成品只进第二、三层。
版本号变更必须五处同步：脚本 `@version`、`VERSION` 常量、根 `README.md`、
脚本 `README.md`、`CHANGELOG.md`，然后打同名 tag 推送。

## 当前状态（v26.1229.2，2026-12-29 发版）

- 唯一脚本：`scripts/x-longform-reader/x-longform-reader.user.js`（3438 行，单文件）。
- 发布形态：GitHub `main` + tag `v26.1229.2`，`@updateURL`/`@downloadURL`
  指向 raw 直链，油猴可自动更新。
- 版本规范：CalVer `vYY.MMDD.MICRO`。

## 架构要点（改代码前先看）

- **排版底座**：`ic` 单位行宽（默认 40ic，可调 30–56ic，随字号等比）；
  `text-autospace`、`text-wrap: pretty/balance`、`tabular-nums`。
- **字体栈铁律**：Latin 与 CJK 栈末尾**不得**放通用族名
  （`sans-serif`/`serif`），否则 CJK 字形被提前截断、自定义中文字体
  与 `--xlr-font-cjk` 永不生效（v26.1228.4 修复的隐蔽 bug）。
- **双引擎 DOM**：同时兼容 X 新版 Tailwind/Base UI 语义 DOM
  （`<main>`/`<aside>`/`.font-article`）与旧版 `data-testid`。
- **主题接管范围**：`--x-*` 语义变量只在 `html.xlr-active.xlr-themed`
  作用域内接管到阅读主题；浅色 `auto-paper` 同样适用；`native`
  主题与阅读模式关闭时零污染。这是历次「颜色穿透」修复的统一口径。
- **长推文虚拟分段**：纯文本容器按空行钻到最里层 span 链切段
  （移动原节点，停用无损还原）；单换行中文长推文有兜底分段；
  X 新版独立文本节点形态同样处理。导出 MD 时虚拟段落必须补回
  `\n\n`（v26.1228.6 修复的段落粘连）。
- **灯箱多图**：点击传 `img.currentSrc || img.src`，按去掉 `?name=`
  的规范化 URL 匹配索引并去重，禁止直接用 DOM 序号（srcset 会错位）。
- **行宽锁**：覆盖 `--x-timeline-max-width` 解除 X 内部 600px 锁死，
  行宽滑块才真正生效。
- **顶栏真名**：新版粘性顶栏是 `x-page-header-surface`
  （旧写法 `.x-page-head` 永不命中，已纠正并留 sticky 兜底）。
- **自适应悬浮目录（v26.1229.2）**：不再用固定媒体查询断点，`updateTocLayout()`
  按视口/正文实际宽度实时算 `--xlr-toc-width`（168–248px）、`--xlr-toc-right`
  与正文避让 `--xlr-toc-shift`；空间足够走 `docked`（与正文 ≥20px 间距），
  不足自动切 `compact` 抽屉（`☰`/`T` 展开，`Esc`/点空白/跳章节关闭）；
  `resize`、`visualViewport.resize`、`ResizeObserver`、设置变更均联动重算。
- **引用卡片打标排除长文容器**：`applyLayoutMarkers()` 的
  `article, [data-testid="quoteTweet"]` 选择器会命中内层长文正文容器
  （`twitterArticleReadView` / `twitterArticleRichTextView` /
  `longformRichTextComponent`），误加 `xlr-quote-card` 会被 `buildToc()`
  过滤掉全部标题、目录为空（#1，v26.1229.1 修复）；同理导出识别引用推文
  也要排除这些容器，真实引用推文 `article[data-testid="tweet"]` 保留。
- **性能口径**：DOM 标记幂等增量、文本提取用 `textContent` 零重排、
  元信息与目录签名缓存；3 万字长文全套交互须 ≤2 秒。

## 功能版图速查

大画布布局（左栏保留 + 搜索迁移 + 右栏隐藏）、5 套主题、三分栏设置面板
（排版/外观/增强，打开时可滚动正文实时预览）、禅模式 `Z`、多图灯箱画廊、
划词微浮窗、自动目录 TOC（跟随滚动 + 阅读百分比）、断点续读（本地 60 篇）、
净版 Markdown 导出、评论折叠、右下 Grok 浮窗避让、目录跳转 `scroll-margin-top`。

快捷键：`Alt+R` 阅读模式、`Alt+,` 设置面板、`[`/`]` 字号、`J`/`K` 章节、
`T` 目录、`Z` 禅模式、灯箱内 `←`/`→`、`Esc` 关闭。

## 发版清单（每版照走）

1. 改脚本 `@version` 与 `VERSION` 常量（CalVer 当日递增 MICRO）。
2. 同步根 `README.md`、脚本 `README.md` 的当前版本；`CHANGELOG.md` 顶部加新版条目。
3. `node --check` 语法校验通过。
4. 真实浏览器验收：独立测试页点击断言 + 截图自检，**不碰用户原有标签页**；
   测完还原用户设置、清理临时文件与 MISSION 文件。
5. 中文提交信息（`feat/fix(scope): 描述 (vYY.MMDD.N)`），推 `main` 并打同名 tag。
6. 核对远端 `main` 与 tag 指向一致、五处版本号一致后再汇报。

## 协作口径（枫枫定，跨版本有效）

- 先读本文件和 CHANGELOG 再动手；按 MISSION 方案逐项执行、逐条验收汇报。
- 验收用 ego-browser 独立测试页：真实点击、断言、截图视觉自检三件套缺一不可。
- 任何时候不打印 token/密钥；不动 Orca/Cindy 私有记忆目录。
- 报告只报结论与关键路径，细节落本文件或 CHANGELOG，不在聊天里堆日志。

---

## 多脚本总仓架构增补（2027-01-02）

- 仓库按 `scripts/<script-name>/` 独立分目录管理多个零依赖单文件油猴脚本（每个目录含 `<script-name>.user.js` 与 `README.md`）。
- 根 `.gitattributes` 锁定 `* text=auto eol=lf`（二进制扩展名标 `binary`），保障 Mac / Win10 跨平台换行一致。
- 所有脚本共享同一套 CalVer 五处同步与 ego-browser 真机 QA 红线；未完成真机验收前不推送远端、不打发版 tag。

## 新脚本登记：YouTube Smart Filter（`v27.0102.1`，2027-01-02 已发版验收）

- 脚本路径：`scripts/youtube-smart-filter/youtube-smart-filter.user.js`（零依赖单文件，6 模块：Adapter / Parser / RuleEngine / Sorter / Store / UI）。
- 文档路径：`scripts/youtube-smart-filter/README.md`。
- 发版基线：tag `v27.0102.1`，提交 `394de2a`（`394de2ae78532265bf6920eb646a9201fdff7b10`）。
- 脚本 SHA-256：`690e4196e1c9a860fd8afc3f335db3b679cc03c6246d4bb89fc236c46d8253a7`。
- 验收状态：已通过 3 轮 ego-browser 真实浏览器断言与截图验收（覆盖搜索页、首页、播放页侧栏深浅双主题，控制台零 Trusted Types 报错）。
- **核心设计约定**：
  - **语言与通用彻底解耦**：`rules.language.enabled` 为独立总开关；关闭时排序、硬指标、去噪、频道白/黑名单、关键词/正则及预设全部独立可用。
  - **只读拦截 + 可见页限定**：`document-start` 解析 `ytInitialData` 并 `res.clone().json()` 只读拦截 `fetch('/youtubei/v1/(search|browse|next)')`，绝不篡改响应；扫描范围仅限 `ytd-page-manager` 下无 `hidden` 属性的当前可见页。
  - **无损 CSS `order` 排序**：严禁用 `appendChild`/`insertBefore` 搬动视频卡片；将 `ytd-continuation-item-renderer` 固定在 `order: 100000` 垫底，关闭排序时清空 `style.order`。
  - **Strict Trusted Types**：全文零 `innerHTML` / `outerHTML` / `insertAdjacentHTML`，所有 DOM 由 `document.createElement` + `textContent` 构建；`MutationObserver` 仅挂在 `ytd-app` 且仅开 `{ childList: true, subtree: true }`（绝不开 `attributes`）。
  - **多语边界防误判**：土耳其语 `B = 1e3`、直播正在观看返回 `null`、中文夹单个「の」与颜文字 `ツ` 不误判为日语、纯汉字日语靠频道/简介补救、ASCII 频道名不误报自动机翻。
  - **双轨搜索 `sp` 编码**：精简纯 JS Protobuf 编码器输出原生 Base64，交由 `URLSearchParams.set` 单次 percent-encoding；线上 `searchFilterRenderer` 时长枚举为 `short=4`（`<3m`，`EgIYBA==`）、`medium=5`（`3-20m`，`EgIYBQ==`）、`long=2`（`>20m`，`EgIYAg==`）。
  - **首轮 ego-browser 真机验收修复要点（2027-01-02）**：
    - `Adapter.collectCards` 必须排除嵌套在 `ytd-video-renderer`、`ytd-compact-video-renderer`、`ytd-grid-video-renderer`、`ytd-expandable-metadata-renderer`、`yt-lockup-view-model` 内的章节列表（避免 `ytd-horizontal-card-list-renderer` 被误判为混杂货架隐藏）。
    - `.ysf-badge-wrap` 经 `Adapter.resolveBadgeHost` 挂载到卡片内部纵向文字/元信息容器（不直接挂横向 flex 根节点），且 `.ysf-badge` / `.ysf-mini-btn` 强制 `white-space: nowrap; flex-shrink: 0;`。兼容 YouTube 2027 新版 camelCase 类名（`.ytLockupMetadataViewModelTextContainer` / `.ytLockupViewModelMetadata` / `.ytLockupMetadataViewModelTitle` / `.ytContentMetadataViewModelMetadataRow` / `.ytBadgeShapeText`）与旧版 kebab-case BEM 类名，并以 `yt-lockup-view-model` 作为 `ytd-rich-item-renderer` 的兜底容器。
    - 语言检测汉字特征表拆分为严格两两互斥的 4 集合（`JP_DISTINCT_SET` / `SC_ONLY_CHARS` / `TC_STRICT_ONLY_CHARS` / `TC_JP_SHARED_NON_SC`），兼顾高频繁中识别与纯汉字日语补救，绝不把与日语新字体共享的字放进 `TC_STRICT_ONLY_CHARS`。

## 多脚本推广站与自动同步架构（2027-01-02，已通过真机验收并上线 Pages）

- **方案定位**：同仓静态站（纯原生 HTML + CSS + ES6 JS，零前端框架、零外部 npm 依赖），两层复用结构：
  - `site/shared/`：公共外壳（明暗双主题 CSS 变量、导航、设备识别安装按钮、安全内联 Markdown 与更新日志渲染器、`favicon.svg` / `og-cover.svg`），后续给 `x-longform-reader` 加推广页可直接复用。
  - `site/index.html`（+ `home.css` / `home.js`）：仓库脚本合集总览页，从构建生成的 `manifest.json` 与 `changelog.json` 自动渲染，新增脚本只需按约定建仓 `scripts/<name>/<name>.user.js`。
  - `site/youtube-smart-filter/`（`index.html` / `page.css` / `samples.js` / `demo.js`）：YouTube Smart Filter 专属推广页与 12 张样本卡片实时交互演示沙盒。
- **零依赖构建脚本**：`tools/build-site.mjs`（仅用 Node 内置 `node:fs` / `node:path` / `node:crypto` / `node:url`），输出完整静态站到 `dist/`（已写入 `.gitignore`）：
  1. 复制 `site/` 并创建 `dist/.nojekyll`。
  2. 扫描 `scripts/<name>/<name>.user.js` 头部 `@name` / `@version` / `@description` / `@match` / `@downloadURL` / `@updateURL` 并计算 SHA-256。
  3. 自动解析根 `CHANGELOG.md` 切出结构化 `dist/changelog.json`。
  4. 生成 `dist/manifest.json`（含所有脚本当前版本、更新时间、简介、安装链接、演示路径、最新改动摘要与 `recentReleases`），供总览页与 `https://itsfengfeng.github.io/` 同源读取。
  5. **原样包装生产引擎**：将 `scripts/youtube-smart-filter/youtube-smart-filter.user.js` 未修改原文包入 IIFE（遮蔽 `window` / `document` / `unsafeWindow` / `GM_*` 并捕获 `module.exports` 到 `globalThis.__YSF_ENGINE__` / `window.__YSF_ENGINE__`）输出 `dist/youtube-smart-filter/engine.js`，演示页直接运行真实 `Parser` / `RuleEngine` / `Sorter` / `PRESETS` / `VERSION`，绝不触发 `bootstrap()`，也不改动生产脚本本身。
- **CI 部署工作流**：`.github/workflows/deploy-pages.yml`（监听 `push main` 与 `workflow_dispatch`，执行 `node tools/build-site.mjs` 并通过官方 Pages Actions 部署 `dist/`）。
- **路径约定**：页面内全部静态资源与 JSON 请求使用相对路径，同时兼容本地静态服务器与 `https://itsfengfeng.github.io/tampermonkey-scripts/` 子路径部署。
- **当前状态**：已通过 ego-browser PC（1440px）与手机（375px）双主题交互与截图实测（已修复移动端 `.demo-address` 省略号显示），并经 GitHub Actions（`build_type=workflow`）发布至 GitHub Pages。
