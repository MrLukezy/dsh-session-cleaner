# dsh-session-cleaner

按工作区批量清理 DeepSeek Harness 已存会话：用「超过多少天没动 / 只保留最近 N 条 / 上下文超过多少 tokens / 仅空白会话」组合出命中项，自动勾选后一次性批量删除；还能开**定时清理**，按「每隔 N 天几点」或「每隔 N 小时」在后台自动跑同样的规则。

![会话清理面板](assets/panel.png)

界面走简约轻玻璃风：柔和渐变底、玻璃卡片、胶囊按钮、iOS 风格开关与自定义勾选框；合并方式与定时模式是带滑动滑块的分段控件；选中的会话会在底部浮出一条玻璃操作条。卡片入场上浮、开关弹性、勾选弹跳、浮条与弹窗回弹都有过渡，并遵守 `prefers-reduced-motion`。

DeepSeek Harness 插件（bundle）：Host 端注册一条鉴权路由 `/api/session-cleanup`，浏览器端提供侧边栏入口和面板。插件图标 `icon.png` 由 hfsy 生图生成，侧边栏入口把同一张图以 data URI 内联进客户端 bundle，不额外请求资源。

## 安装

用 **插件 → 添加插件** 选中本目录安装并启用，侧边栏出现 **会话清理** 后点 **重新扫描** 即可。

## 用法

- **工作区**：可选某个工作区或全部工作区。表格显示会话标题、所属工作区、最后活动时间、消息数、上下文峰值、磁盘占用。
- **筛选规则**（可多选，可组合）：
  - 超过 N 天未活动；
  - 只保留最近 N 条（其余命中）；
  - 上下文超过 N tokens；
  - 仅空白会话（从未对话）。
- **合并方式**：`满足任一规则` 取并集，`同时满足所有规则` 取交集。命中项会自动勾选，仍可逐条手动勾选/取消，最终删除集是真正的多选。
- **额外清理**（默认都不勾）：
  - `置顶的会话`：侧边栏置顶的会话默认保留；
  - `定时任务的会话`：被定时任务（自动化任务）投递或由它创建的会话默认保留。

  两者不勾时，这些会话既不参与规则匹配，也不占用「只保留最近 N 条」的名额；勾上之后才会像普通会话一样被规则选中。表格里它们分别带 `置顶` / `定时` 标记，方便手动判断。
- **批量删除**：底部条显示选中条数与总大小；确认框列出前几条、提示其中多少条正在使用，并声明不可撤销。删除逐条执行，失败会逐条报告，表格与合计实时更新。

![会话列表](assets/list.png)

![确认删除](assets/confirm.png)

## 定时清理

勾选 **启用定时清理** 后，两种节奏二选一：

- **每隔 N 天的 HH:MM**（锚定启用当天，例如「每隔 2 天 03:30」就一直在 03:30）；
- **每隔 N 小时**（锚定启用时刻或上一次触发时刻）。

清理用的是面板当前的工作区与规则：改规则不会打乱节奏，改时间会从此刻重新起算。面板显示下次执行时间和上次执行摘要（删除 / 失败 / 释放空间）。

![定时清理](assets/schedule.png)

Host 端行为：

- 配置存在 `~/.dsh/storages/dsh-session-cleaner/schedule.json`（遵循 `DSH_HOME`），关掉面板、重启 Harness 都继续生效；
- 每 20 秒检查一次，到点跑一轮：扫描 → 按规则匹配 → 删除（使用中的会话跳过，计入「跳过」而不是失败）；
- 关机/关 Harness 错过多个窗口时只补跑最新一次，不会一次补删一串；
- 同一时刻只允许一轮在跑。

## 安全边界

- 仍在运行的 Harness 里打开的会话会被拒绝删除（标记「使用中」），重启 Harness 后重新扫描即可释放。
- 只操作持久化后端报告的会话产物路径，且要求该目录里除 `session.lock` 与 `*.jsonl` / `*.jsonl.zstd` 外没有其他文件。
- 删除后会把该会话从工作区记录里解绑。
- 没有撤销：日志文件是从磁盘上移除的。

更细的行为、限制与验证记录见 [`docs/DETAIL.md`](docs/DETAIL.md)。

## 测试

在本目录执行：

```powershell
node test/host-smoke.mjs    # Host 路由：扫描、统计、删除、拒绝路径、定时配置与槽位计算（临时目录）
node test/client-render.cjs # 浏览器端：注册面板并渲染空表与有数据两种状态
```

两个测试只使用临时目录和替身 React，不会碰真实会话存储。

## 说明

- 删除属于存储层的带外维护：持久化接口没有保留策略 API，插件直接移除后端自己的会话产物目录。
- 侧边栏的会话列表在页面刷新前仍会保留已删除会话的行；面板本身会立即消失。
- 统计按会话修订版本缓存，一直在跑的会话显示上次扫描的值。
- 后台定时删完后面的板不会自动刷新，按 **重新扫描** 更新。
- 面板只在 Web GUI（含桌面端）提供，不新增智能体工具。

## English

A DeepSeek Harness bundle that adds a **Session cleanup** panel: pick a workspace, combine cleanup rules (idle days, keep-newest count, context tokens, blank sessions), review the pre-checked rows, and delete the selection in one batch. The same workspace and rules can also run unattended on a schedule — every N days at HH:MM or every N hours — from the Host, without a panel open.

## License

[MIT](LICENSE)