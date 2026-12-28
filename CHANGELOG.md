# Changelog

本仓库采用 [CalVer](https://calver.org/)：`vYY.MMDD.MICRO`。

## v26.1228.1 (2026-12-28)

### 新增
- **X Longform Reader (`scripts/x-longform-reader/x-longform-reader.user.js`)**：首发版本。
  - 自动适配 X Articles（长文）与普通长推文，支持一键开关与快捷键切换。
  - 保留左侧导航栏，将搜索栏迁移至左侧，正文区接管中间与右侧画布。
  - 基于《Web 字体排版》原则内置 `ic` 动态行宽、`text-autospace: normal`、`text-wrap: pretty / balance`、行内代码视觉校准与亲密性间距层级。
  - 自动适配 X 原生浅色 / 暗淡 / 深黑三种主题，提供低疲劳纸感柔化配色（可切换回原色）。
  - 内置宽图破栏、引用块重塑、段落聚焦模式、右侧悬浮自动目录（TOC）、阅读时长与顶部进度条、顶栏滚动自动隐藏、评论区防干扰折叠、断点续读记忆、一键导出净版 Markdown、顺滑灯箱看图与全局键盘快捷键。
