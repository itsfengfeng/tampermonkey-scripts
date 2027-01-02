# Tampermonkey Scripts

个人日常使用的油猴（Tampermonkey / Violentmonkey）脚本合集。

版本控制遵循 [CalVer](https://calver.org/) 规范：`vYY.MMDD.MICRO`（脚本内 `@version` 为 `YY.MMDD.MICRO`）。

## 脚本目录

| 脚本 | 说明 | 当前版本 | 一键安装 |
| :--- | :--- | :--- | :--- |
| [X Longform Reader](./scripts/x-longform-reader/README.md) | 优化 X (Twitter) 长文与长推文的桌面端排版与沉浸阅读体验 | `v26.1229.2` | [安装 / 更新](https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/x-longform-reader/x-longform-reader.user.js) |
| [YouTube Smart Filter](./scripts/youtube-smart-filter/README.md) | YouTube 多语言识别与信息流强力过滤排序（语言与通用去噪/硬指标/无损排序彻底解耦） | `v27.0102.1` | [安装 / 更新](https://raw.githubusercontent.com/itsfengfeng/tampermonkey-scripts/main/scripts/youtube-smart-filter/youtube-smart-filter.user.js) |

## 安装方式

1. 在浏览器中安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/) 扩展。
2. 点击上方表格中的 **安装 / 更新** 链接，扩展会自动弹出安装确认页。
3. 所有脚本均已配置 `@updateURL` 与 `@downloadURL`，后续发版后可在油猴面板自动检查更新。

## 仓库结构

```text
tampermonkey-scripts/
├── README.md
├── CHANGELOG.md
├── LICENSE
└── scripts/
    └── <script-name>/
        ├── README.md
        └── <script-name>.user.js
```
