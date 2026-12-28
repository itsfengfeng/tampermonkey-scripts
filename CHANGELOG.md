# Changelog

本仓库采用 [CalVer](https://calver.org/)：`vYY.MMDD.MICRO`。

## v26.1228.2 (2026-12-28)

### 修复与重构
- **适配 X 新版前端架构（Tailwind + Base UI）**：新增双引擎 DOM 识别（同时兼容新版语义标签 `<main>` / `<aside>` / `<article>` / `.font-article` / `div[role="article"]` 与旧版 `data-testid`），修复新版 X 上无法识别正文、右侧栏未隐藏与左侧搜索栏未挂载的问题。
- **修复纸感配色仅覆盖首屏的问题**：同步接管 `html`、`body`、主栏、左侧轨及粘性顶栏背景色，全页滚动保持一致底色。
- **优化 DOM 监听防抖**：避免脚本自身标记类名触发重复重算。

## v26.1228.1 (2026-12-28)

### 新增
- **X Longform Reader (`scripts/x-longform-reader/x-longform-reader.user.js`)**：首发版本。
  - 自动适配 X Articles（长文）与普通长推文，支持一键开关与快捷键切换。
  - 保留左侧导航栏，将搜索栏迁移至左侧，正文区接管中间与右侧画布。
  - 基于《Web 字体排版》原则内置 `ic` 动态行宽、`text-autospace: normal`、`text-wrap: pretty / balance`、行内代码视觉校准与亲密性间距层级。
  - 自动适配 X 原生浅色 / 暗淡 / 深黑三种主题，提供低疲劳纸感柔化配色（可切换回原色）。
  - 内置宽图破栏、引用块重塑、段落聚焦模式、右侧悬浮自动目录（TOC）、阅读时长与顶部进度条、顶栏滚动自动隐藏、评论区防干扰折叠、断点续读记忆、一键导出净版 Markdown、顺滑灯箱看图与全局键盘快捷键。
