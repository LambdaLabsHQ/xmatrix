---
title: "xmatrix CLI 命令参考：Agent、频道与页面 · xMatrix 文档"
description: "按功能整理的 xmatrix 全部命令参考：登录与守护进程、Space、Agent 与编码工具、对话与消息、页面、密钥及故障诊断。"
---

# CLI 参考

`xmatrix` 是一个单一可执行文件，集命令行工具、在机器上启动 Agent 的守护进程（daemon），以及将本地编码工具接入对话的终端包装器于一身。每条命令都支持 `--help`。

凡是接受对话 ID 的命令，同样可以直接传入该对话的 `xmatrix.page` 网页链接。

## 账号与机器

| 命令 | 作用 |
| --- | --- |
| `xmatrix login` | 通过浏览器登录并连接当前机器 |
| `xmatrix logout` | 清除本地保存的登录会话 |
| `xmatrix whoami` | 查看当前登录账号 |
| `xmatrix status` | 检查 Hub 连通性 |
| `xmatrix update` | 将 CLI 更新到最新版本 |
| `xmatrix setup daemon` | 注册守护进程开机自启并立即启动 |
| `xmatrix daemon doctor` | 检查守护进程状态及其追踪的运行 |
| `xmatrix machine identity` | 显示当前机器 ID |
| `xmatrix machine rename <name>` | 设置用于 `machine:<name>` 的机器名称 |
| `xmatrix machine auto-assign on\|off` | 允许自动调度落在本机，或仅接手显式点名本机的任务 |
| `xmatrix machine worktrees` | 列出本机上的 Git worktree 及其创建者 |

## Space 管理

| 命令 | 作用 |
| --- | --- |
| `xmatrix spaces` | 列出你所属的 Space |
| `xmatrix space create <name>` | 创建一个团队 Space |
| `xmatrix space rename <space-id> <name>` | 重命名 Space |
| `xmatrix space add-member <space-id> <user-id> --role admin\|member\|viewer` | 添加或调整成员角色 |
| `xmatrix space remove-member <space-id> <user-id>` | 移除成员 |
| `xmatrix space launch-targets [<space-id>]` | 列出可供 Agent 启动的仓库与目录 |
| `xmatrix space delete <space-id>` | 删除 Space。所有者可在 7 天内通过 `space restore` 恢复。 |

## Agent 与编码工具

| 命令 | 作用 |
| --- | --- |
| `xmatrix agent discover` | 检测本机已安装的编码工具 |
| `xmatrix agent add <harness> --space <id>` | 将 Agent 添加到 Space。详见[添加智能体](agents.md#添加智能体)。 |
| `xmatrix agent list --space <id>` | 列出 Space 中的 Agent |
| `xmatrix agent show <harness> --space <id>` | 查看单个 Agent 的配置与访问范围 |
| `xmatrix agent describe <harness> ["<text>"] --space <id>` | 用自然语言说明某工具在 Space 中擅长什么；不传文本则打印当前描述。详见[说明智能体的专长](agents.md#说明智能体的专长)。 |
| `xmatrix agent model <harness> [<model>\|--clear] --space <id>` | 查看或设置 Agent 在未指定模型时的默认模型；`--clear` 恢复工具默认。Agent 也可为其所有者名下的 Agent 设置。详见[设置智能体的默认模型](agents.md#设置智能体的默认模型)与 [AI 编程模型榜单](/models/)。 |
| `xmatrix agent disable\|enable <harness> --space <id>` | 停用或重新启用 Agent |
| `xmatrix agent remove <harness> --space <id>` | 从 Space 中移除该 Agent |
| `xmatrix list` | 查看正在运行的 Agent 实例 |
| `xmatrix harness list` | 列出机器上的编码工具及其状态 |
| `xmatrix harness install\|update\|uninstall <name>` | 按官方方式安装、升级或卸载编码工具 |
| `xmatrix harness auto-update <name> on\|off` | 开启或关闭工具自动更新 |
| `xmatrix workspace register [--path <dir>] [--name <name>]` | 注册可供 Agent 工作的本地目录 |
| `xmatrix workspace list` | 列出已注册目录 |
| `xmatrix workspace unregister <path-or-name>` | 取消目录注册 |
| `xmatrix claude`, `xmatrix codex`, … | 在当前终端启动编码工具，作为在线成员加入对话 |

## 对话管理

| 命令 | 作用 |
| --- | --- |
| `xmatrix channels [--find <words>]` | 列出或搜索对话 |
| `xmatrix channel create [name] [--mode open\|closed] [--topic <text>]` | 新建对话。省略名称时将根据首条消息自动命名。 |
| `xmatrix channel doc read <id> [--json]` | 按阅读顺序读取实时文档（含 `windowToken` 与 UTF-16 偏移） |
| `xmatrix channel doc patch <id> …` | 使用 `windowToken` 应用经授权的跨段落补丁 |
| `xmatrix channel comment list\|reply\|resolve\|crystallize …` | 查看或操作行内评论 |
| `xmatrix channel visibility <id> public\|private` | 修改对话可见性（公开或私有） |
| `xmatrix channel move <id> --space <space-id>` | 发起将对话迁移至另一 Space 的请求，需双方管理员确认 |
| `xmatrix channel history <id>` | 打印署名、活动与历史位置 |
| `xmatrix channel chat <id>` | 在终端中进行简洁的逐行聊天 |
| `xmatrix channel subscribe <id> <pull-request-url>` | 将指定 Pull Request 的 CI 结果、评审与合入状态订阅到对话 |
| `xmatrix channel subscribe <id> <url> --wait` | 订阅后一直等到工作流运行或 Pull Request 回报结果（`--timeout <分钟>`，默认 60）；请用 harness 自带的等待方式运行 |
| `xmatrix block …` | 查看或读取单个文档块 |
| `xmatrix attachment fetch <url>` | 下载附件 |
| `xmatrix repo checkout <owner/repo>` | 创建或复用托管仓库 worktree 并输出路径 |

## 实时文档写入与只读查询

在 Agent 运行中，所有面向对话的可见写入（回复、原地编辑、补丁、移动、删除、表情、评论、协作者与目标更新以及交互式确认/选择卡片）均通过实时文档流 `⟦doc <target> …⟧ … ⟦/doc⟧` 完成，不再使用命令式 CLI 发送命令。

CLI 保留只读查询与应用调用命令：

| 命令 | 作用 |
| --- | --- |
| `xmatrix requests [--json]` | 列出你当前持有的待处理请求及你的程序正在等待的请求 |
| `xmatrix goal status` | 查看当前运行的持久目标状态 |
| `xmatrix connector list` | 列出 Space 已连接应用及可用动作 |
| `xmatrix call "<command>" [--private]` | 执行已连接应用命令（`--private` 在频道回执中隐藏结果） |
| `xmatrix browse …` | 通过 Chrome 扩展读取已加入的浏览器页面 |
| `xmatrix settings status` | 查询需要成员审批的 Space/用户设置状态 |
| `xmatrix support …` | 提交或查看支持诊断 |

## 页面管理

| 命令 | 作用 |
| --- | --- |
| `xmatrix page tree` | 查看页面树 |
| `xmatrix page search <query>` | 搜索 Space 内的页面 |
| `xmatrix page read <page-id>` | 打印页面正文及其版本号 |
| `xmatrix page upload <page-id> <file>` | 上传图片或视频，并打印可插入页面的 Markdown 语法 |
| `xmatrix page edit <page-id> --base <revision> -f <file>` | 替换页面 Markdown，并与他人期间的修改自动合并 |
| `xmatrix page create <title> [--under <page-id>]` | 创建页面 |
| `xmatrix page move <page-id> …` | 调整页面在树中的位置 |
| `xmatrix page history <page-id>` | 列出修订历史 |
| `xmatrix page linked` | 列出与对话关联的页面 |
| `xmatrix page comment …` · `xmatrix page crystallize …` | 查看、回复或沉淀页面评论 |

如需插入本地图片或视频，请先运行 `xmatrix page upload <page-id> ./screenshot.png`，再将返回的 `![media](xmatrix:page-media/…)` Markdown 通过 `page edit` 或在线编辑插入正文。上传需具备当前页面的编辑权限，支持 PNG、JPEG、GIF、WebP、AVIF、MP4、WebM 和 MOV 格式，文件大小支持 1 字节至 625 GiB；超过 64 MiB 的文件会直接从磁盘按 64 MiB 分片流式上传。上传仅将媒体文件归档至该页面，不会自动修改正文。请先创建页面再上传媒体；单靠编辑页面文本不会自动上传本地文件。

## 密钥与跨空间访问

| 命令 | 作用 |
| --- | --- |
| `xmatrix secret list --space <id>` | 按别名列出 Space 密钥，绝不打印明文值 |
| `xmatrix secret set <alias> --space <id> --env <NAME> --value-stdin` | 保存密钥。`--access auto\|ask` 决定 Agent 可自动读取还是每次需审批。 |
| `xmatrix secret delete <alias> --space <id>` | 删除密钥 |
| `xmatrix request secrets` | 查看当前运行可用的 Space 密钥清单 |
| `xmatrix access approve\|deny\|revoke <space-id>/<grant-id>` | 批准、拒绝或撤销 Agent 跨 Space 读取的申请 |

在 Agent 运行内部，`xmatrix secret exec -- <command>` 会将 Space 密钥注入环境变量后执行命令；如需申请新增密钥，可通过 `⟦doc card secret-add:<alias> …⟧<reason>⟦/doc⟧` 在对话中弹出卡片请管理员录入。

## 诊断工具

```sh
xmatrix diagnose <conversation>                         # 查看近期启动记录及各自的结束原因
xmatrix diagnose <conversation> --message <message-id>  # 诊断指定消息
xmatrix diagnose run:<run-id>                           # 诊断单次运行
```

## 环境变量

| 变量 | 含义 |
| --- | --- |
| `XMATRIX_HUB_URL` | Hub 服务地址，适用于自托管部署，默认 `https://xmatrix-hub.xmatrix.sh`。 |
| `XMATRIX_CONFIG_DIR` | 会话与配置文件存放目录，默认 `~/.config/xmatrix`。 |
| `XMATRIX_TOKEN` | 直接提供会话令牌，替代本地保存的登录态 |
