# AGENTS.md — tampermonkey-scripts 冷启动入口宪法

> 任何 Agent（Alma / Codex / Claude Code / Gemini）在本仓开新对话，
> 先读本文件，再读 `docs/PROJECT-MEMORY.md`，然后才动手。
> 本文件只管入口与铁律；架构细则、踩坑手册、发版清单全部在
> `docs/PROJECT-MEMORY.md`，不要在本文件复制维护，避免双写漂移。

## 仓库定位

- 个人多用途油猴（Tampermonkey / Violentmonkey）脚本总仓，公开仓
  `itsfengfeng/tampermonkey-scripts`，`main` 为发布分支。
- 目录约定：`scripts/<script-name>/`，每个脚本一目录，含同名
  `<script-name>.user.js` 单文件与本目录 `README.md`。
  新增脚本按此布局建仓，根 `README.md` 表格同步登记一行。
- 当前主力（也是唯一已发布）脚本：X Longform Reader
  （`scripts/x-longform-reader/`），为 X 长文与长推文做 Cuvii
  排版原则与沉浸阅读增强，当前封版 `v26.1228.6`（`a2baa17`）。

## 强制冷启动协议（不可跳过）

1. 动手前必读：本文件 `AGENTS.md` + `docs/PROJECT-MEMORY.md`。
   需要版本史时再看根 `CHANGELOG.md`；不要凭聊天记忆猜仓库现状。
2. 开工前自检：`git status` 干净再改；版本号、tag 与远端指向
   以 `docs/PROJECT-MEMORY.md` 的收束基线和仓库实况为准。
3. 发版或收束完成后必须回写双处：更新 `docs/PROJECT-MEMORY.md`
   （基线提交、版本号、脚本哈希、新教训）并同步 Alma Project Card
   （`alma project card propose`，单行参数）与项目级记忆指针。
4. 长报告只进文件、聊天只报结论与路径；大工具输出不堆主对话。

## CalVer 五处同步铁律（发版，细节见 PROJECT-MEMORY）

- 版本格式：`vYY.MMDD.MICRO`（如 `v26.1228.6`）；脚本内 `@version`
  写无 `v` 的 `YY.MMDD.MICRO`。
- 五处必须同版：脚本 `@version`、脚本 `VERSION` 常量、根 `README.md`、
  脚本 `README.md`、`CHANGELOG.md` 顶部条目。缺一处不发版。
- 发版动作：中文提交信息推 `main` + 打同名 tag + 核对远端指向，
  参见 `docs/PROJECT-MEMORY.md`「发版清单」六步。
- 纯文档收束（补冷启动入口等）不升版本、不打新 tag，只提交推送。

## ego-browser QA 红线（细节见 PROJECT-MEMORY 协作口径）

- 验收必须在 ego-browser 独立测试页真实点击 + 断言 + 截图自检，
  三件套缺一不可，不许用“代码看着没问题”代替验收。
- 绝不触碰用户原有（`user`）标签页，不抢用户正在看的页面。
- 测完必须还原用户设置、清理临时文件与 MISSION 文件，
  再交逐条验收单；脚本自身设置改动不许留尾巴。
- 改代码类任务优先交给 coding worker，本入口只派活、跟进、验收。

## 安全红线

- 任何操作不打印 token、密钥与凭据。
- 不读写 Orca / Cindy 的私有记忆目录与文件；跨 Bot 同步走正式消息。
- 不动用户未要求修改的文件；`docs/PROJECT-MEMORY.md` 已定稿内容
  非必要不重写，增补优先于推倒。

## 三层记忆索引（总览，细节见 PROJECT-MEMORY）

- 第一层 · 仓库真源：本文件、`docs/PROJECT-MEMORY.md`、根与脚本
  `README.md`、`CHANGELOG.md`、脚本头版本 —— 对外事实，随仓走。
- 第二层 · 本地工作记忆：`.alma/project-state.md`（gitignore，不入库）
  —— 本机待办与临时状态。
- 第三层 · Alma 长期记忆：`MEMORY.md` 一行索引 +
  `memory/tampermonkey-scripts.md` 细节 + 项目级冷启动指针 ——
  跨对话秒恢复状态。

冷启动读完上面两层文件，应当能在十秒内说清：当前版本、脚本结构、
三条不可破的铁律（字体栈禁通用族名、主题接管作用域、虚拟段落补
空行）和下一步该干什么。说不清就是没读完，回去重读。
