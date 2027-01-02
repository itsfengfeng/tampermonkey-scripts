# YouTube Smart Filter

YouTube 多语言识别与信息流强力过滤排序脚本：将**语言过滤**与**去噪 / 硬指标筛选 / 频道管理 / 双轨无损排序**彻底解耦，遵循 Trusted Types 零富文本注入规范。

- **当前版本**：`v27.0102.1`
- **一键安装**：[点击安装 `youtube-smart-filter.user.js`](https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/youtube-smart-filter/youtube-smart-filter.user.js)

## 核心原则

**语言过滤与通用增强完全解耦。** 关闭语言过滤总开关时，排序、播放量/时间/时长硬指标筛选、Shorts/广告/Mix/已看去噪、频道拉黑/放行、关键词/正则屏蔽、必含词高亮及场景预设全部独立照常工作。

## 6 模块架构（零依赖单文件）

1. **Adapter 层**：在 `document-start` 解析 `ytInitialData`，只读拦截 `fetch('/youtubei/v1/(search|browse|next)')` 的响应副本（绝不篡改 JSON），按 `videoId` 缓存精确播放量、`percentDurationWatched`、频道名/ID、简介片段与时长；DOM 解析作兜底。仅扫描 `ytd-page-manager` 下未带 `hidden` 属性的当前可见页，兼容新版 `yt-lockup-view-model` 与传统渲染器卡片。
2. **Parser 层（零 DOM 纯函数）**：
   - `parseViews`：支持简中/繁中/英/日/韩/德/法/西/俄/土多语播放量，特判直播「正在观看」与土耳其语 `B=1e3`。
   - `parseAgeHours`：按 `•` / `·` 切段隔离频道名，统一折算为小时。
   - `parseDurationSec`：解析 `MM:SS` / `HH:MM:SS`，识别 `LIVE` / `PREMIERE` / `SHORTS`。
   - `detectLanguage`：联合标题、频道名与简介判定日/简中/繁中/英/韩/俄/法/德/西语；纯汉字日语靠频道/简介补救，中文夹单个「の」或颜文字 `ツ` 不误判；识别自动机翻并支持忽略/贴标/隐藏。
   - `buildSpParam`：零依赖精简 Protobuf 编码器生成 YouTube 搜索 `sp` 参数，经 `URLSearchParams` 单次编码；时长枚举对齐线上 `searchFilterRenderer`（`<3m` 为 `short=4` / `EgIYBA==`、`3-20m` 为 `medium=5` / `EgIYBQ==`、`>20m` 为 `long=2` / `EgIYAg==`）。
3. **RuleEngine 层（零 DOM 纯函数）**：VIP 白名单优先放行；独立语言总开关支持白名单与黑名单（反向排除）；支持彻底隐藏、半透明淡化（悬停还原）、仅贴角标三种处置方式。
4. **Sorter 层（双轨无损排序）**：搜索页支持原生服务端 `sp` 粗排重查；全站支持 CSS `order` 客户端无损精排（发布时间、播放量、时长、日均播放热度），固定 `ytd-continuation-item-renderer` 在 `order: 100000` 垫底，严禁搬动 DOM 节点破坏无限滚动。
5. **Store 层**：`GM_getValue` / `GM_setValue` 持久化（400ms 防抖 + `pagehide` 刷盘），按页面类型独立开关，支持自定义预设与 JSON 导入导出。
6. **UI 层（严格 Trusted Types）**：全程使用 `document.createElement` + `textContent` 构建界面，零 `innerHTML` / `outerHTML` / `insertAdjacentHTML`。自动跟随 YouTube `html[dark]` 深浅主题与 `prefers-reduced-motion`。

## 内置 4 套解耦场景预设

| 预设 | 语言过滤 | 说明 |
| :--- | :--- | :--- |
| 极简去噪（不筛语言） | 关闭 | 隐藏 Shorts、广告、Mix 合辑与混杂货架 |
| 最新高播深看 | 关闭 | 过滤 ≥1 万播放、30 天内、≥5 分钟，按日均热度精排 |
| 日语沉浸 | 白名单（日语） | 仅保留日语内容，隐藏疑似自动机翻 |
| 纯中文深看 | 白名单（简中/繁中） | 仅保留中文且 ≥5 分钟内容，隐藏疑似自动机翻 |

## 快捷键与交互

| 操作 | 功能 |
| :--- | :--- |
| `Alt + F` | 打开 / 关闭设置抽屉 |
| `Esc` | 关闭设置抽屉 |
| 悬停快捷芯片 | 预览受影响卡片高亮 |
| 悬停卡片底部操作 | 一键「拉黑频道」或「放行频道 (VIP)」 |
| 点击「留 X / 藏 Y」 | 打开被隐藏清单，支持一键本页放行或加 VIP 白名单 |
