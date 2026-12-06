# 第二月亮科研命令行

[English](CLI.md)

`secondmoon` 把选题、文献、方案、实验、撰稿、终稿核对放在**同一个持久化研究对话**里。它使用桌面端相同的研究服务、Pi 模型连接、证据记录与审批逻辑，不是生成几份空模板。只预览、不传 `--run` 时不会调用模型。

## 第一次使用

在 Mac 上安装第二月亮后，打开终端即可查看命令和研究阶段。使用 DMG 时，先把应用拖进“应用程序”并启动一次。若电脑的命令目录不允许普通用户写入，使用随发行提供的 PKG 安装器，不用自行安装 Node.js 或编辑终端配置。

在 Windows 上运行 **NSIS 安装程序**，选择安装目录。安装程序将原生启动器放在安装目录的 `cli\secondmoon.exe`，只把 `cli` 子目录加入**当前用户的 PATH**。它使用应用内置的 Node，不需要另装 Node，也不需要修改 PowerShell 执行策略。

安装后重新打开 PowerShell 或命令提示符。如果使用 Windows Terminal，先关闭所有窗口再重新打开；仅新建标签页可能仍使用旧 PATH。

```sh
secondmoon --help
secondmoon stages
```

如果 PowerShell 中已有其他同名命令，可用 `Get-Command secondmoon -All` 查看实际命中的命令。无需删除旧命令；可以用完整路径启动，例如 `& 'D:\Apps\Second Moon\cli\secondmoon.exe' --help`（替换为你实际选择的安装目录）。手动复制目录不会登记 PATH，不能只复制启动器而不带应用内的运行时。卸载时只移除本安装程序自己添加的 PATH 项。

在 Linux 上，用系统包管理器安装对应的 DEB、RPM 或 Arch 包。包管理器会安装 `/usr/bin/secondmoon`，不用先开桌面应用，不用装 Node，也不用改 shell 配置；卸载时一并移除命令。

AppImage 是便携文件，下载后不会注册系统命令。可从所在目录执行 `./Second-Moon.AppImage --cli stages`（文件已设为可执行，文件名换成实际名称）。如果想安装完就直接输入 `secondmoon`，请选发行版原生包。

接下来选择模型。

如果想像使用 Codex 一样在终端里对话，直接输入 **`secondmoon`**，不带参数。出现「第二月亮 ›」后可以连续输入，直到用 `/exit` 或 Ctrl+D 退出。`/help` 和 `/stages` 可离线使用。用 `/project <目录>` 指定研究目录，`/use <连接 UUID>` 选择模型连接，然后直接输入研究问题。发送前会提示确认，后续提问沿用同一会话；`/sessions` 和 `/resume <会话 UUID>` 可以找回以前的会话。脚本或重定向场景请用显式子命令；非交互环境下不带参数只打印帮助并退出。

```sh
secondmoon catalog
secondmoon connect --preset ollama --model qwen3:8b --name 本地研究模型
secondmoon providers
```

上例需要你已有本机 Ollama 服务且已下载指定模型；CLI 不会自行下载模型。如果用云供应商，从 `catalog` 选择具体预设而不是仅输入品牌名：

- OAuth：例如 `secondmoon connect --preset chatgpt`；仅通过供应商授权页登录。完成后运行 `models --provider UUID`，再用 `model --provider UUID --model 模型ID` 指定实际可用模型。取消或过期可用 `login --provider UUID` 重试。
- 套餐、积分或按量 API：例如 `secondmoon connect --preset openai-api --model 模型ID`。需要时终端隐藏输入密钥；从脚本调用也可通过 `SECOND_MOON_KEY` 显式传入。不要把密钥写入命令行参数、仓库或研究文件。密钥由原有服务保存到系统凭据库。账号、套餐和按量连接不相互回退。

## 从方向到论文

把已有文献、允许使用的数据和实验说明放在一个专用目录。用 `providers` 输出中的真实 UUID 替换示例变量：

**Linux 或 macOS 终端（bash 或 zsh）：**

```sh
PROVIDER='替换为连接UUID'
PROJECT='/绝对路径/我的研究'
SESSION=$(secondmoon start --project "$PROJECT" --provider "$PROVIDER")
secondmoon pipeline                       # 离线查看顺序，不产生费用
secondmoon pipeline --session "$SESSION" --task '研究公开样例中的缺失值插补。仅使用项目内数据，实验上限 5 分钟，不安装依赖。' --run
secondmoon audit --session "$SESSION"
secondmoon export --session "$SESSION" --output '论文候选稿.md'
```

**Windows PowerShell：**以下示例停在方案阶段，方便你先审阅实验计划。`$PROJECT` 要指向已存在的目录，路径可以包含空格。

```powershell
$PROJECT = 'C:\Research\我的研究'
$PROVIDER = '替换为连接的完整 UUID'
$TASK = '只用项目内的数据比较缺失值处理方法，不安装依赖。'
$SESSION = (secondmoon start --project "$PROJECT" --provider "$PROVIDER").Trim()
secondmoon pipeline --session "$SESSION" --task "$TASK" --through plan --run
secondmoon status --session "$SESSION"
```

流程分为 `direction → literature → plan → experiment → draft → final`。文献阶段可以用服务的文献检索工具；有元数据不等于读过全文。非实验阶段只开放阅读、文献检索和研究记录等工具。实验阶段可使用本机执行工具，需要人工在场，并对每一条 shell/后台实验命令展示原文、逐项确认。**它不是 OS 沙箱**：请核对命令、数据许可和预算，不信任项目应放在隔离环境运行。CLI 只在项目范围内导出文件；拒绝覆盖旧稿和写入受保护路径。

交互终端在调用各阶段前展示项目、模型、计费方式。输入 `run` 才发送。审批时需输入显示的完整审批编号；仅按回车表示拒绝并暂停流程。Ctrl+C 可中止当前流程；连接外部常驻服务时，也可从第二个终端用 `secondmoon stop --session UUID` 停止该会话及其后台实验，不会连带取消其他对话。无终端的 API/本地模型可以分段运行只读研究阶段，例如 `--through plan`；无人值守不能执行实验，不能使用订阅或套餐额度。不会为绕过限制自动切换模型。

## 证据、停止与恢复

```sh
secondmoon sessions --project "$PROJECT"
secondmoon status --session "$SESSION"
secondmoon pipeline --session "$SESSION" --task '同一研究目标与边界' --through plan --run
secondmoon stage literature               # 仅预览本阶段内容
secondmoon stage plan --session "$SESSION" --task '依据登记材料改进对照组设计' --run
secondmoon evidence --session "$SESSION" --source 'materials/paper.pdf' --page 3 --quote '原文中真实存在的一句话' --title '文献证据' --note '说明它与研究问题的关系'
secondmoon pipeline --resume --session "$SESSION" --task '同一研究目标与边界' --run
```

`--through` 指定停止位置，`--from` 指定起点。已有阶段的对话默认不重跑整个链；`--resume` 从对话历史中识别带有效助手回复的已完成阶段并跳过。历史被压缩或外部修改后，如不能可靠识别进度，请先查看 `status`，再显式设置 `--from`。流程恢复不会自动批准上次的实验。

项目笔记区分“文件快照”“逐句匹配”和“仅有链接”。`evidence` 调用的是服务端的原始文件校验；PDF 引文要指定页码。`audit` 重新计算文件状态，列出本对话的真实执行事件、退出码与登记产物。只有 URL 或文件已变动时，不当作通过了本地来源核对。CLI 进入 `final` 前至少需要一项未变动的本地来源；没有则停下，可保留草稿继续补证。通过这个最低检查不证明论文结论成立。

审计取自项目登记记录（含历史记录），不是自动的证据质量评级。即使文件哈希未变，旧论断也可能已被修订、结果也可能已过时；作者须按记录 ID 回查来源与当前结论。新运行上游阶段后，使用 `pipeline --resume` 会重新完成受影响的下游阶段。

`export` 只接受 `draft` 或 `final` 轮次产生的助手正文，附本对话/项目共享证据及执行轨迹；不把工具调用、错误消息或普通问答伪装成论文。若未给 `--output`，只打印到标准输出；给出项目相对 `.md` 路径时父目录必须存在且文件不能已存在。终稿是待人工审阅的候选稿，不表示已完成同行评审或可以投稿。

## 默认配置与外部本机服务

默认使用 `~/.second-moon/cli`，与桌面用户资料独立。命令在进程内调用同一个服务，不监听端口，不写访问令牌，不运行调度器。可用 `SECOND_MOON_CLI_HOME` 选择新的空私有目录；不能指向桌面数据库。独立配置一次只运行一条服务命令；运行期间进度和审批直接显示在当前终端。非正常强杀可能留下 `.active`，先检查其中 PID 的进程已退出、且没有该资料库上的活跃作业，再手动移除该锁。

如果你**自行启动**了有明确端口和强令牌的第二月亮服务，可给 CLI 设置 `SECOND_MOON_URL=http://127.0.0.1:端口` 和同一 `AGENTIC_TOKEN`；仅接受数字回环地址，不跟随重定向。此时连接、会话和笔记都来自该服务，CLI 不接管服务的生命周期。普通桌面进程的临时 bearer 仅在内存中，不读取、不扫描、不导出，也不自动复用桌面保存的账号。默认输出和研究提示为中文，可用 `SECOND_MOON_LANGUAGE` 指定服务端的已有响应语言。
