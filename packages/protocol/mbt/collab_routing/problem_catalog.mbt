///| Problem catalog tables, placeholder interpolation, legacy refusal-note code
/// parsing, and stored failure reason classification for `@xmatrix/protocol`.

///|
pub(all) struct MbtProblemWords {
  title : String
  explanation : String
  steps : FixedArray[String]
}

///|
pub(all) struct MbtProblemRowEntry {
  code : String
  en : MbtProblemWords
  zh : MbtProblemWords
}

///|
pub(all) struct MbtBilingualEntry {
  code : String
  en : String
  zh : String
}

///|
pub(all) struct MbtLocaleEntry {
  code : String
  text : String
}

///|
pub(all) struct MbtStoredFailureReason {
  code : String
  detail : String?
  hasColonDetail : Bool
  allTokenChars : Bool
  hasSeparator : Bool
  isUpperCode : Bool
  isLowerWord : Bool
}

///|
const STOPPED_EN : String = "{source} has stopped and its work is kept, but"

///|
const STOPPED_ZH : String = "{source} 已经停下，工作都保留着；但"

///|
fn mk_words(
  title : String,
  explanation : String,
  steps : FixedArray[String],
) -> MbtProblemWords {
  { title, explanation, steps }
}

///|
fn mk_row(
  code : String,
  en_title : String,
  en_exp : String,
  en_steps : FixedArray[String],
  zh_title : String,
  zh_exp : String,
  zh_steps : FixedArray[String],
) -> MbtProblemRowEntry {
  {
    code,
    en: mk_words(en_title, en_exp, en_steps),
    zh: mk_words(zh_title, zh_exp, zh_steps),
  }
}

///|
fn handoff_refusal_rows() -> FixedArray[MbtProblemRowEntry] {
  [
    mk_row(
      "registration_quota_exhausted",
      "{successor} couldn't take over {source}: out of quota",
      STOPPED_EN + " every {successor} that could continue it has used up its provider quota, so no new Agent started.",
      [
        "Hand it to another Agent: send {other}. xMatrix picks one that still has quota.",
        "Or wait until {successor}'s quota resets, then send the same handoff again.",
      ],
      "{successor} 额度用完了，没能接手 {source}",
      STOPPED_ZH + "所有能接手的 {successor} 都用完了服务商额度，所以没有新的 Agent 启动。",
      [
        "换一个 Agent 接手：发送 {other}，xMatrix 会挑一个还有额度的。",
        "或者等 {successor} 的额度重置后，再发一次同样的交接。",
      ],
    ),
    mk_row(
      "no_machine",
      "No machine here can run {successor}",
      STOPPED_EN + " none of the machines this conversation can use runs {successor}, so no new Agent started.",
      [
        "Hand it to another Agent: send {other}.",
        "Or connect a machine that runs {successor}, then send the same handoff again.",
      ],
      "这里没有能运行 {successor} 的电脑",
      STOPPED_ZH + "这个对话能用的电脑上都没有 {successor}，所以没有新的 Agent 启动。",
      [
        "换一个 Agent 接手：发送 {other}。",
        "或者接入一台装了 {successor} 的电脑，再发一次同样的交接。",
      ],
    ),
    mk_row(
      "registration_daemon_offline",
      "The computer that runs {successor} is offline",
      STOPPED_EN + " xMatrix can't reach the computer {successor} runs on, so no new Agent started.",
      [
        "Turn that computer on and open xMatrix there, then send the same handoff again.",
        "Or hand it to another Agent: send {other}.",
      ],
      "运行 {successor} 的电脑离线了",
      STOPPED_ZH + "xMatrix 连不上运行 {successor} 的电脑，所以没有新的 Agent 启动。",
      [
        "打开那台电脑并启动 xMatrix，再发一次同样的交接。",
        "或者换一个 Agent 接手：发送 {other}。",
      ],
    ),
    mk_row(
      "launch_failed",
      "{successor} didn't start after {source} stopped",
      STOPPED_EN + " {successor} could not be started.",
      [
        "Hand it to another Agent: send {other}.",
        "Or send the same handoff again.",
      ],
      "{source} 停下后，{successor} 没有启动",
      STOPPED_ZH + "{successor} 没能启动。",
      [
        "换一个 Agent 接手：发送 {other}。",
        "或者再发一次同样的交接。",
      ],
    ),
    mk_row(
      "handoff_kept_quota_exhausted",
      "{successor} couldn't take over {source}: out of quota",
      "Every {successor} that could take over currently reads as out of provider quota. {source} keeps running while xMatrix verifies fresh quota and will hand off automatically if headroom is confirmed within a minute.",
      [
        "Hand it to another Agent: send {other}. xMatrix picks one that still has quota.",
        "Or wait until {successor}'s quota resets, then send the same handoff again.",
      ],
      "{successor} 额度用完了，没能接手 {source}",
      "所有能接手的 {successor} 当前读数均显示服务商额度已用完。{source} 会继续运行；xMatrix 正在实时复核额度，若 1 分钟内确认有余量将自动完成交接。",
      [
        "换一个 Agent 接手：发送 {other}，xMatrix 会挑一个还有额度的。",
        "或者等 {successor} 的额度重置后，再发一次同样的交接。",
      ],
    ),
    mk_row(
      "handoff_kept_placement_quota_exhausted",
      "{successor} couldn't take over {source} on that machine: out of quota",
      "This handoff is pinned to one machine (by machine: or {source}'s registered directory), and {successor} there currently reads as out of provider quota. {source} keeps running while xMatrix verifies fresh quota and will hand off automatically if headroom is confirmed within a minute.",
      [
        "Name another machine: add machine:<name> after {successor}. A registered directory stays on its machine.",
        "Or hand it to another Agent: send {other}.",
      ],
      "{successor} 在那台电脑上额度用完了，没能接手 {source}",
      "这次交接被限定在一台电脑上（交接里写了 machine:，或者 {source} 用的是注册目录），而那里的 {successor} 当前读数显示服务商额度已用完。{source} 会继续运行；xMatrix 正在实时复核额度，若 1 分钟内确认有余量将自动完成交接。",
      [
        "换一台电脑：在 {successor} 后面写 machine:<名字>。注册目录只能留在它所在的电脑上。",
        "或者换一个 Agent 接手：发送 {other}。",
      ],
    ),
    mk_row(
      "handoff_kept_placement",
      "{successor} can't take over {source} on that machine",
      "This handoff is held to one machine, by its machine: condition or by {source}'s registered directory, and no {successor} there can start now (offline, unavailable, or not installed). {source} keeps running; nothing was stopped or started.",
      [
        "Name another machine: add machine:<name> after {successor}. A registered directory stays on its machine.",
        "Or hand it to another Agent: send {other}.",
      ],
      "{successor} 没法在那台电脑上接手 {source}",
      "这次交接被限定在一台电脑上（交接里写了 machine:，或者 {source} 用的是注册目录），而那里的 {successor} 现在启动不了（离线、不可用或没装）。{source} 继续运行，什么都没停、什么都没启动。",
      [
        "换一台电脑：在 {successor} 后面写 machine:<名字>。注册目录只能留在它所在的电脑上。",
        "或者换一个 Agent 接手：发送 {other}。",
      ],
    ),
    mk_row(
      "handoff_kept_unavailable",
      "{successor} can't take over {source} now",
      "No machine this conversation can use can start {successor} with these conditions. {source} keeps running; nothing was stopped or started.",
      [
        "Hand it to another Agent: send {other}.",
        "Or change the conditions, then send the handoff again.",
      ],
      "{successor} 现在没法接手 {source}",
      "这个对话能用的电脑都没法按这些条件启动 {successor}。{source} 继续运行，什么都没停、什么都没启动。",
      [
        "换一个 Agent 接手：发送 {other}。",
        "或者改一下条件，再发一次交接。",
      ],
    ),
    mk_row(
      "handoff_source_stop_pending",
      "{source} is still stopping",
      "A handoff stops {source} before {successor} starts. Its computer hasn't confirmed the stop yet, so {successor} hasn't started.",
      ["Wait until {source} shows Stopped, then send the same handoff again."],
      "{source} 还在停止中",
      "交接会先停下 {source} 再启动 {successor}。它的电脑还没确认已经停下，所以 {successor} 还没启动。",
      ["等 {source} 显示 Stopped 后，再发一次同样的交接。"],
    ),
    mk_row(
      "handoff_source_stop_unavailable",
      "{source} couldn't be stopped for the handoff",
      "A handoff stops {source} before {successor} starts, and that stop didn't go through. {source} keeps its work; nothing new started.",
      ["Check that the computer {source} runs on is online, then send the same handoff again."],
      "没能停下 {source} 来交接",
      "交接会先停下 {source} 再启动 {successor}，这一步没有成功。{source} 的工作都还在，没有启动新的 Agent。",
      ["确认运行 {source} 的电脑在线，再发一次同样的交接。"],
    ),
    mk_row(
      "handoff_location_conflict",
      "{successor} has to continue where {source} worked",
      "A handoff keeps {source}'s repository or directory. This one asked for a different repo: or pwd:, so nothing was stopped or started.",
      ["Remove the repo: or pwd: condition and send the handoff again."],
      "{successor} 只能在 {source} 原来的位置接着做",
      "交接会沿用 {source} 的仓库或目录，这次却指定了别的 repo: 或 pwd:，所以什么都没停、什么都没启动。",
      ["去掉 repo: 或 pwd: 条件，再发一次交接。"],
    ),
    mk_row(
      "handoff_source_not_transferable",
      "{source} can't be handed off",
      "{source} works for this Space's management or a direct conversation, and stays where it is. Nothing was stopped or started.",
      ["Start {successor} on its own instead."],
      "{source} 不能交接",
      "{source} 负责这个 Space 的管理或私聊对话，会一直留在原处。什么都没停、什么都没启动。",
      ["需要的话，直接单独启动 {successor}。"],
    ),
    mk_row(
      "lifecycle_source_not_found",
      "{source} isn't in this conversation",
      "xMatrix found no {source} here to hand off. Nothing was stopped or started.",
      ["Check the number after the Agent's name in the member list, then send the handoff again."],
      "这个对话里没有 {source}",
      "xMatrix 在这里找不到要交接的 {source}，什么都没停、什么都没启动。",
      ["在成员列表里核对 Agent 名字后面的编号，再发一次交接。"],
    ),
    mk_row(
      "lifecycle_source_invalid",
      "{source} belongs to another conversation",
      "A handoff only moves an Agent of this conversation. Nothing was stopped or started.",
      ["Send the handoff in the conversation {source} works in."],
      "{source} 属于别的对话",
      "交接只能移交这个对话里的 Agent，什么都没停、什么都没启动。",
      ["到 {source} 所在的对话里发送交接。"],
    ),
    mk_row(
      "invalid_registration_launch",
      "This handoff couldn't be read",
      "Nothing was stopped or started.",
      ["Write it as {source}:handoff:@<agent>, for example {source}:handoff:@auto."],
      "这条交接没法识别",
      "什么都没停、什么都没启动。",
      ["写成 {source}:handoff:@<agent>，比如 {source}:handoff:@auto。"],
    ),
    mk_row(
      "registration_handoff_failed",
      "{source} wasn't handed off to {successor}",
      "xMatrix could not finish the handoff.",
      ["Check whether {source} is still running, then send the handoff again, or send {other}."],
      "{source} 没有交接给 {successor}",
      "xMatrix 没能完成这次交接。",
      ["先看看 {source} 是否还在运行，再发一次交接，或者发送 {other}。"],
    ),
  ]
}

///|
fn reborn_refusal_rows() -> FixedArray[MbtProblemRowEntry] {
  [
    mk_row(
      "lifecycle_source_not_found",
      "{source} isn't in this conversation",
      "xMatrix found no {source} here to restart. Nothing was started.",
      ["Check the number after the Agent's name in the member list, then send the reborn again."],
      "这个对话里没有 {source}",
      "xMatrix 在这里找不到要重启的 {source}，什么都没有启动。",
      ["在成员列表里核对 Agent 名字后面的编号，再发一次 reborn。"],
    ),
    mk_row(
      "lifecycle_source_invalid",
      "{source} belongs to another conversation",
      "A reborn only restarts an Agent of this conversation. Nothing was started.",
      ["Send the reborn in the conversation {source} works in."],
      "{source} 属于别的对话",
      "reborn 只能重启这个对话里的 Agent，什么都没有启动。",
      ["到 {source} 所在的对话里发送 reborn。"],
    ),
    mk_row(
      "reborn_target_lookup_failed",
      "xMatrix couldn't read {source}",
      "{source} could not be read, or you don't have access to it. Nothing was started.",
      ["Check that you can still see {source} in this conversation, then send the reborn again."],
      "xMatrix 读不到 {source}",
      "读取 {source} 失败，或者你没有它的权限，什么都没有启动。",
      ["确认你在这个对话里还能看到 {source}，再发一次 reborn。"],
    ),
    mk_row(
      "registration_quota_exhausted",
      "{source} can't restart: out of quota",
      "Every machine that runs {source}'s Agent has used up its provider quota. Nothing was started.",
      [
        "Wait for the quota to reset, then send the reborn again.",
        "Or hand the work to another Agent: send {source}:handoff:@auto.",
      ],
      "{source} 额度用完了，没法重启",
      "能运行 {source} 的电脑都用完了服务商额度，什么都没有启动。",
      [
        "等额度重置后，再发一次 reborn。",
        "或者交给别的 Agent：发送 {source}:handoff:@auto。",
      ],
    ),
    mk_row(
      "registration_daemon_offline",
      "The computer that runs {source} is offline",
      "xMatrix can't reach the computer {source} runs on. Nothing was started.",
      [
        "Turn that computer on and open xMatrix there, then send the reborn again.",
        "Or hand the work to another Agent: send {source}:handoff:@auto.",
      ],
      "运行 {source} 的电脑离线了",
      "xMatrix 连不上运行 {source} 的电脑，什么都没有启动。",
      [
        "打开那台电脑并启动 xMatrix，再发一次 reborn。",
        "或者交给别的 Agent：发送 {source}:handoff:@auto。",
      ],
    ),
    mk_row(
      "registration_reborn_failed",
      "{source} couldn't be restarted",
      "xMatrix could not prepare the restart. Nothing was started.",
      ["Check that {source}'s Agent is still connected to this Space, then send the reborn again."],
      "{source} 没能重启",
      "xMatrix 没能准备好这次重启，什么都没有启动。",
      ["确认 {source} 的 Agent 还接在这个 Space 上，再发一次 reborn。"],
    ),
  ]
}

///|
fn startup_failure_rows() -> FixedArray[MbtProblemRowEntry] {
  [
    mk_row(
      "startup_failed",
      "{agent} couldn't start on {machine}",
      "Nothing is running. The machine reported:",
      ["Send your message again.", "If it fails the same way, address another Agent."],
      "{agent} 没能在 {machine} 上启动",
      "现在没有任何东西在运行。那台电脑报告：",
      ["再发一次消息。", "如果还是同样失败，换一个 Agent。"],
    ),
    mk_row(
      "repository_access_unavailable",
      "{agent} couldn't reach the repository",
      "This Space's GitHub connection can't access it, so {agent} didn't start on {machine}. GitHub said:",
      [
        "Check that the repository is in the GitHub app's installation for this Space.",
        "Then send your message again.",
      ],
      "{agent} 访问不到这个仓库",
      "这个 Space 的 GitHub 连接访问不了它，所以 {agent} 没有在 {machine} 上启动。GitHub 的原话：",
      [
        "确认这个仓库在这个 Space 的 GitHub 应用授权范围里。",
        "然后再发一次消息。",
      ],
    ),
    mk_row(
      "machine_not_answering",
      "{machine} didn't answer",
      "{machine} is connected but never answered the start command for {agent}. Nothing was started.",
      ["Restart xMatrix on {machine}.", "Then send your message again."],
      "{machine} 没有响应",
      "{machine} 连着，但一直没有响应启动 {agent} 的指令，什么都没有启动。",
      ["在 {machine} 上重启 xMatrix。", "然后再发一次消息。"],
    ),
    mk_row(
      "harness_refused",
      "{agent}'s harness is explicitly refused by xMatrix",
      "xMatrix refuses to run this harness for privacy and credential-boundary reasons:",
      [
        "Address another supported Agent instead.",
        "See https://xmatrix.page/docs/agents#unsupported-harnesses for details.",
      ],
      "xMatrix 明确拒绝运行 {agent} 对应的程序",
      "出于隐私与凭证边界原因，xMatrix 明确拒绝运行该程序：",
      [
        "请改用其他受支持的 Agent。",
        "详见 https://xmatrix.page/docs/agents#unsupported-harnesses 。",
      ],
    ),
    mk_row(
      "harness_missing",
      "{agent}'s program isn't installed on {machine}",
      "The machine couldn't find the program that runs {agent}:",
      [
        "Install it on {machine}, or open a new terminal there if you just installed it.",
        "Then send your message again.",
      ],
      "{machine} 上没有装 {agent} 的程序",
      "那台电脑找不到运行 {agent} 的程序：",
      [
        "在 {machine} 上安装它；刚装好的话，在那台电脑上开一个新终端。",
        "然后再发一次消息。",
      ],
    ),
    mk_row(
      "harness_session_in_use",
      "{agent}'s session is open somewhere else",
      "Another program on {machine} still holds {agent}'s session, so it can't resume here:",
      [
        "Close the other program using this session on {machine}.",
        "Then send your message again.",
      ],
      "{agent} 的会话在别处开着",
      "{machine} 上还有别的程序占着 {agent} 的会话，所以没法在这里接着用：",
      [
        "在 {machine} 上关掉占用这个会话的程序。",
        "然后再发一次消息。",
      ],
    ),
    mk_row(
      "repository_base_unresolved",
      "{agent} couldn't find the repository's default branch",
      "{machine} couldn't work out which branch to start {agent} from:",
      [
        "Check that the repository has a default branch on GitHub.",
        "Then send your message again.",
      ],
      "{agent} 找不到仓库的默认分支",
      "{machine} 没法确定从哪个分支启动 {agent}：",
      [
        "确认这个仓库在 GitHub 上有默认分支。",
        "然后再发一次消息。",
      ],
    ),
    mk_row(
      "machine_disk_full",
      "{machine} is out of disk space",
      "{agent} couldn't start because {machine} has no space left:",
      ["Free up disk space on {machine}.", "Then send your message again."],
      "{machine} 磁盘满了",
      "{machine} 没有剩余空间，{agent} 没能启动：",
      ["清理 {machine} 的磁盘空间。", "然后再发一次消息。"],
    ),
    mk_row(
      "repository_fetch_failed",
      "{machine} couldn't fetch the repository",
      "{agent} needs the latest code, and fetching it failed:",
      [
        "Check {machine}'s network and its access to GitHub.",
        "Then send your message again.",
      ],
      "{machine} 拉不下来仓库",
      "{agent} 需要最新的代码，拉取失败了：",
      [
        "检查 {machine} 的网络，以及它能不能访问 GitHub。",
        "然后再发一次消息。",
      ],
    ),
    mk_row(
      "remote_repo_fetch",
      "Fetching the repository on {machine} timed out",
      "{agent} didn't start because getting the code took too long:",
      [
        "Check {machine}'s network and proxy.",
        "Then send your message again; a second fetch is usually faster.",
      ],
      "{machine} 拉取仓库超时了",
      "获取代码太慢，{agent} 没有启动：",
      [
        "检查 {machine} 的网络和代理。",
        "然后再发一次消息，第二次拉取一般会快一些。",
      ],
    ),
    mk_row(
      "remote_repo_access",
      "{machine} can't access the repository",
      "{agent} didn't start because the repository refused {machine}:",
      [
        "Check that the repository exists and this Space's GitHub connection can reach it.",
        "Then send your message again.",
      ],
      "{machine} 访问不了这个仓库",
      "仓库拒绝了 {machine}，{agent} 没有启动：",
      [
        "确认仓库存在，并且这个 Space 的 GitHub 连接能访问它。",
        "然后再发一次消息。",
      ],
    ),
    mk_row(
      "machine_unavailable",
      "{machine} isn't reachable",
      "xMatrix couldn't hand {agent} to {machine}:",
      [
        "Make sure {machine} is on and xMatrix is open there.",
        "Then send your message again, or address another Agent.",
      ],
      "连不上 {machine}",
      "xMatrix 没法把 {agent} 交给 {machine}：",
      [
        "确认 {machine} 已开机，并且打开了 xMatrix。",
        "然后再发一次消息，或者换一个 Agent。",
      ],
    ),
  ]
}

///|
fn launch_rejection_problem_rows() -> FixedArray[MbtProblemRowEntry] {
  [
    mk_row(
      "registration_launch_changed",
      "This summon's setup changed while it was starting",
      "An earlier start for the same message already used different settings, so no new Agent was started.",
      [
        "Send the message again with the setup you want now.",
        "If you edited a message that was already launching, wait for that start to finish, or address another Agent.",
      ],
      "这次召唤的配置和正在启动的那次不一致",
      "同一条消息先前的启动已经用了另一套配置，所以没有再启动新的 Agent。",
      [
        "按你现在想要的配置再发一次消息。",
        "如果是改了正在启动的消息，等先发出去的那次完成，或者换一个 Agent。",
      ],
    ),
    mk_row(
      "registration_source_changed",
      "The message changed before the Agent could start",
      "The summon's text was edited while xMatrix was still preparing the launch, so nothing started.",
      [
        "Send the message again once you're done editing.",
        "Or address another Agent if you want a fresh start.",
      ],
      "启动还没准备好时，原消息被改过了",
      "xMatrix 还在准备启动时消息被改了，所以什么都没有启动。",
      ["改完后再发一次消息。", "或者换一个 Agent 重新开始。"],
    ),
    mk_row(
      "registration_environment_changed",
      "The chosen computer changed before the Agent could start",
      "The selected machine changed while xMatrix was still preparing the launch, so nothing started.",
      [
        "Send the message again with the computer you want.",
        "Or leave the machine out and let xMatrix pick one.",
      ],
      "启动还没准备好时，选中的电脑变了",
      "xMatrix 还在准备启动时选中的电脑变了，所以什么都没有启动。",
      ["按你想用的电脑再发一次消息。", "或者不指定电脑，让 xMatrix 自己选。"],
    ),
    mk_row(
      "idempotency_mismatch",
      "This summon no longer matches its original request",
      "xMatrix refused a second start that did not match the first request, so no second Agent was started.",
      [
        "Send a new message with the setup you want.",
        "Or address another Agent.",
      ],
      "这次召唤和它最初的请求对不上了",
      "xMatrix 拒绝了与第一次请求不一致的第二次启动，所以没有再启动第二个 Agent。",
      ["用你想要的配置发一条新消息。", "或者换一个 Agent。"],
    ),
  ]
}

///|
fn launch_rejection_causes_zh_entries() -> FixedArray[MbtLocaleEntry] {
  let mention_only_zh = "这条消息只是提到了这个 Agent，没有让它开始干活。Agent 要用 `⟦say launch⟧` 才会启动一个。"
  let entries : Array[MbtLocaleEntry] = [
    { code: "registration_parameter_unavailable", text: "没有哪个可用的运行程序支持你指定的参数和取值。" },
    { code: "routing_selection_failed", text: "xMatrix 没能选出运行环境。" },
    { code: "routing_parameter_selection_failed", text: "选择启动参数失败了。" },
    { code: "routing_parameter_constraints_invalid", text: "你指定的参数和选中的运行环境对不上。" },
    { code: "routing_parameter_models_empty", text: "按选中的环境和你指定的参数，没有剩下可用的模型或推理强度。" },
    { code: "routing_parameter_workspaces_empty", text: "按选中的环境和你指定的参数，没有剩下获准使用的仓库或目录。" },
    { code: "routing_parameter_catalog_invalid", text: "启动参数清单无效，或者超出了上限。" },
    { code: "routing_parameter_catalog_unavailable", text: "读不到选中环境的启动参数清单。" },
    { code: "routing_parameter_invalid_answer", text: "xMatrix 在选择启动参数时返回了无效结果。" },
    { code: "routing_parameter_jev_aborted", text: "xMatrix 选择启动参数超时了。" },
    { code: "routing_parameter_jev_invalid_input", text: "xMatrix 拒绝了这次启动参数请求。" },
    { code: "routing_parameter_jev_customer_verification_required", text: "路由模型的服务商需要先完成账号验证。" },
    { code: "routing_parameter_jev_auth_failed", text: "路由模型的服务商认证失败。" },
    { code: "routing_parameter_jev_permission_denied", text: "路由模型的服务商拒绝了这次请求。" },
    { code: "routing_parameter_jev_rate_limited", text: "路由模型的服务商限流了这次请求。" },
    { code: "routing_parameter_jev_evaluation_failed", text: "路由模型的服务商在选择启动参数时出错了。" },
    { code: "routing_evidence_unavailable", text: "没能保存这次判断的记录。" },
    { code: "registration_evidence_unavailable", text: "没能保存这次判断的记录。" },
    { code: "registration_context_unavailable", text: "读不到这个对话的内容，还没开始选择。" },
    { code: "registration_environment_selection_failed", text: "xMatrix 没能选出一台已接入的电脑。" },
    { code: "registration_parameter_selection_failed", text: "已经选好电脑，但选择启动参数失败了。" },
    { code: "registration_selection_failed", text: "选择电脑或启动参数失败了。" },
    { code: "registration_selection_unconfigured", text: "这里还没有为已接入的电脑配置路由。" },
    { code: "registration_selection_invalid", text: "xMatrix 的选择已经和你获准使用的资源对不上了。" },
    { code: "registration_not_found", text: "没有哪台已接入的电脑能用获准的模型和工作目录运行这次调用。" },
    { code: "registration_candidates_limit", text: "匹配这次调用的电脑太多了。" },
    { code: "registration_machine_unavailable", text: "你指定的电脑上没有这个 Agent。可以在 Agents 页面或用 xmatrix agent list 查看每台电脑能跑哪些 Agent。" },
    { code: "registration_machine_ambiguous", text: "不止一个人有同名的电脑；请通过电脑主人的 Agent 来指定。" },
    { code: "registration_harness_unavailable", text: "没有哪台电脑能在其余条件下运行你指定的程序。可以在 Agents 页面或用 xmatrix agent list 查看每台电脑能跑哪些 Agent。" },
    { code: "registration_harness_refused", text: "出于隐私与凭证边界原因，xMatrix 明确拒绝运行该程序（详见 https://xmatrix.page/docs/agents#unsupported-harnesses）。请改用其他受支持的 Agent。" },
    { code: "registration_model_unavailable", text: "没有哪台电脑能在其余条件下提供你指定的模型。" },
    { code: "registration_effort_unavailable", text: "没有哪台电脑能在其余条件下提供你指定的推理强度。" },
    { code: "registration_directory_unavailable", text: "你指定的目录没有对任何符合其余条件的电脑开放。" },
    { code: "registration_quota_exhausted", text: "能运行它的 Agent 都用完了服务商额度。换一个 Agent，或者等额度重置后再发一次消息。" },
    { code: "registration_machine_not_auto_assigned", text: "只有主人设为「不自动分配」的电脑能运行它；用 machine:<名字> 指定一台（xmatrix agent list 会标出这些电脑）。" },
  ]
  let jev_reasons : FixedArray[(String, String)] = [
    ("invalid_answer", "返回了无效的结果"),
    ("jev_aborted", "超时了"),
    ("jev_invalid_input", "拒绝了这次判断请求"),
    ("jev_customer_verification_required", "需要先完成服务商账号验证"),
    ("jev_auth_failed", "服务商认证失败"),
    ("jev_permission_denied", "被服务商拒绝了"),
    ("jev_rate_limited", "被服务商限流了"),
    ("jev_evaluation_failed", "在服务商那边失败了"),
  ]
  let phases : FixedArray[(String, String)] = [
    ("environment", "选择电脑"),
    ("parameter", "选择启动参数"),
  ]
  for p = 0; p < phases.length(); p = p + 1 {
    let (phase_key, phase_zh) = phases[p]
    for r = 0; r < jev_reasons.length(); r = r + 1 {
      let (reason, desc) = jev_reasons[r]
      entries.push({
        code: "registration_" + phase_key + "_" + reason,
        text: "xMatrix 在" + phase_zh + "时" + desc + "。",
      })
    }
  }
  let mention_codes : FixedArray[String] = [
    "launch_not_requested",
    "summon_intent_reference",
    "summon_intent_explanation",
    "summon_intent_example",
  ]
  for i = 0; i < mention_codes.length(); i = i + 1 {
    entries.push({ code: mention_codes[i], text: mention_only_zh })
  }
  let tail : FixedArray[MbtLocaleEntry] = [
    { code: "registration_runtime_unknown", text: "这个 Agent 没有声明启动命令，它的程序也没有 Hub 预设的运行方式。" },
    { code: "registration_launch_rejected", text: "按当前的配置或权限，这次调用没法启动。" },
    { code: "registration_workspace_or_daemon_unavailable", text: "选中电脑上的 xMatrix 后台或工作目录现在不可用。" },
    { code: "registration_daemon_offline", text: "运行这个 Agent 的电脑离线了。打开那台电脑并启动 xMatrix，再发一次消息。" },
    { code: "registration_harness_outdated", text: "那台电脑上的 Agent 程序版本太旧，xMatrix 用不了。在那台电脑上更新后再试。" },
    { code: "registration_workspace_not_configured", text: "选中的 Agent 没有为这次启动配置工作目录。" },
    { code: "registration_workspace_constraint_mismatch", text: "选中的工作目录不符合这次调用要求的仓库或目录。" },
    { code: "registration_workspaces_limit", text: "匹配这次调用的工作目录太多了。" },
    { code: "registration_invocation_target_mismatch", text: "选中的 Agent 和你 @ 的不是同一个。" },
    { code: "registration_source_changed", text: "启动还没准备好时，原消息被改过了。" },
    { code: "registration_environment_changed", text: "启动还没准备好时，选中的电脑变了。" },
    { code: "registration_launch_changed", text: "这次召唤的配置和正在启动的那次不一致。" },
    { code: "registration_launch_aborted", text: "启动在准备好之前被中止了。" },
    { code: "registration_launch_recovery_unavailable", text: "这次调用之前的启动没法恢复。" },
    { code: "invalid_registration_launch", text: "这次启动请求无效。" },
    { code: "invalid_registration_repository", text: "仓库地址无效。" },
    { code: "registration_repo_route_unavailable", text: "选中的电脑上没有唯一一个在线、能克隆并启动这个仓库的 xMatrix 后台。" },
    { code: "registration_managed_route_unavailable", text: "选中的电脑上没有唯一一个在线、能运行托管目录的 xMatrix 后台。" },
    { code: "registration_environment_ineligible", text: "选中的电脑已停用、不在可用时段，或者没有开放所选的模型或能力。" },
    { code: "registration_environment_missing", text: "选中的 Agent 没有声明在哪台电脑上运行。" },
    { code: "registration_not_granted", text: "这个 Agent 的主人没有允许这个 Space 或对话使用它。" },
    { code: "registration_disabled", text: "这个 Agent 在当前 Space 已停用，在 Space 设置里重新启用或改用其他 Agent。" },
    { code: "registration_revoked", text: "这个 Agent 的主人已收回当前 Space 的使用权限，请联系主人重新授权或改用其他 Agent。" },
    { code: "registration_membership", text: "这个 Agent 的主人已不在当前 Space 中，请改用其他 Agent。" },
    { code: "registration_caller", text: "你当前在这个 Space 里的角色不能启动这个 Agent。" },
    { code: "registration_resources", text: "这个 Agent 当前的权限范围不再允许它所需的工作目录或模型。" },
    { code: "space_policy_exceeds_owner_grant", text: "Space 的策略要求的比 Agent 主人允许的更多。" },
    { code: "registration_resource_not_admitted", text: "你要的工作目录、模型、密钥或能力没有对这个 Agent 开放。" },
    { code: "routing_no_eligible", text: "没有符合这次调用的运行环境。" },
    { code: "routing_selection_unconfigured", text: "这个部署没有配置运行环境的选择。" },
    { code: "routing_quota_refresh_failed", text: "刷新运行环境的可用情况失败了。" },
    { code: "routing_candidates_failed", text: "读不到运行环境列表。" },
    { code: "routing_syntax_invalid", text: "这次调用的参数没法解析。" },
    { code: "agent_execution_config_invalid", text: "这个 Agent 的运行配置需要先修好才能启动。" },
    { code: "machine_route_incomplete", text: "这个 Agent 的电脑配置不完整。" },
    { code: "machine_route_ambiguous", text: "这个 Agent 该用哪台电脑不明确。" },
    { code: "workspace_required", text: "请为这次调用选择一个绝对路径的工作目录或一个仓库。" },
    { code: "workspace_syntax_invalid", text: "请使用绝对路径的工作目录或仓库地址；路径里有空格要加引号。" },
    { code: "workspace_ambiguous", text: "这个目录匹配了不止一个工作目录。" },
    { code: "workspace_unavailable", text: "选中的 Agent 用不了这个工作目录。" },
    { code: "workspace_not_found", text: "这个目录没有为选中的 Agent 登记。请选一个可用的工作目录。" },
    { code: "idempotency_mismatch", text: "这次调用和它最初的请求对不上了，没有再启动第二个 Agent。" },
  ]
  for i = 0; i < tail.length(); i = i + 1 {
    entries.push(tail[i])
  }
  FixedArray::from_array(entries)
}

///|
fn wake_extra_causes_entries() -> FixedArray[MbtBilingualEntry] {
  [
    {
      code: "instance_not_found",
      en: "This Agent Instance is gone.",
      zh: "这个 Agent 实例已经不在了。",
    },
    {
      code: "registration_reborn_unregistered",
      en: "This Agent is no longer registered, so it can't wake.",
      zh: "这个 Agent 已经取消登记，没法唤醒。",
    },
    {
      code: "registration_reborn_not_registered",
      en: "This Agent is not registered, so it can't wake.",
      zh: "这个 Agent 没有登记，没法唤醒。",
    },
    {
      code: "registration_reborn_repo_pool_invalid",
      en: "This Agent's repository pool is invalid, so it can't wake.",
      zh: "这个 Agent 的仓库池无效，没法唤醒。",
    },
    {
      code: "handoff_source_transferred",
      en: "This Instance was already handed off.",
      zh: "这个实例已经交接出去了。",
    },
  ]
}

///|
fn permanent_wake_refusal_codes_list() -> FixedArray[String] {
  [
    "instance_not_found",
    "registration_not_found",
    "registration_reborn_unregistered",
    "registration_reborn_not_registered",
    "registration_environment_missing",
    "registration_reborn_repo_pool_invalid",
    "reborn_source_fenced",
    "handoff_source_transferred",
    "forbidden",
    "registration_not_granted",
    "registration_revoked",
    "registration_disabled",
    "registration_membership",
    "registration_caller",
    "registration_resources",
  ]
}

///|
fn reborn_failure_causes_zh_entries() -> FixedArray[MbtLocaleEntry] {
  [
    { code: "reborn_source_changed", text: "原来的实例绑定变了（Run、频道编号、电脑、工作目录或会话）。" },
    { code: "reborn_source_fenced", text: "原来的实例已被删除、转移或取消。" },
    { code: "reborn_expired", text: "在原来的停止与恢复完成前，恢复已超时。" },
    { code: "forbidden", text: "当前权限不允许这次恢复。" },
    { code: "not_found", text: "原来的恢复目标已经不可用。" },
    { code: "channel_not_found", text: "频道不可用，或访问已被移除。" },
    { code: "channel_archived", text: "频道已归档。" },
    { code: "invalid_runtime_request", text: "恢复请求与所需的执行绑定不一致。" },
    { code: "reborn_stop_rejected", text: "后台拒绝了停止原执行的请求。" },
    { code: "reborn_stop_status_rejected", text: "无权读取原停止结果。" },
    { code: "reborn_stop_failed", text: "停止原执行失败了。" },
    { code: "reborn_spawn_rejected", text: "xMatrix 或后台拒绝了恢复原会话的请求。" },
    { code: "reborn_spawn_status_rejected", text: "无权读取恢复结果。" },
    { code: "reborn_spawn_failed", text: "恢复原会话失败了。" },
    { code: "reborn_internal_error", text: "xMatrix 没法记录后继，再试也会同样失败。" },
    { code: "reborn_failed", text: "恢复没能完成。" },
  ]
}

///|
fn routing_failure_causes_entries() -> FixedArray[MbtBilingualEntry] {
  [
    {
      code: "timeout",
      en: "xMatrix did not answer within the decision budget.",
      zh: "xMatrix 在判定时限内没有响应。",
    },
    {
      code: "jev_aborted",
      en: "xMatrix did not answer within the decision budget.",
      zh: "xMatrix 在判定时限内没有响应。",
    },
    {
      code: "jev_invalid_input",
      en: "xMatrix rejected the decision input.",
      zh: "xMatrix 拒绝了这次判定请求。",
    },
    {
      code: "jev_customer_verification_required",
      en: "The routing model account requires customer verification.",
      zh: "路由模型的服务商账号需要先完成验证。",
    },
    {
      code: "jev_auth_failed",
      en: "Routing model authentication failed.",
      zh: "路由模型的服务商认证失败。",
    },
    {
      code: "jev_permission_denied",
      en: "xMatrix denied permission for this decision.",
      zh: "xMatrix 拒绝了这次判定权限。",
    },
    {
      code: "jev_rate_limited",
      en: "xMatrix rate-limited the decision.",
      zh: "这次判定被服务商限流了。",
    },
    {
      code: "jev_evaluation_failed",
      en: "xMatrix reported an evaluation failure.",
      zh: "xMatrix 在路由评估时失败了。",
    },
    {
      code: "invalid_answer",
      en: "xMatrix returned an answer that did not name a listed environment.",
      zh: "xMatrix 返回的结果不在候选运行环境中。",
    },
    {
      code: "evaluator_unconfigured",
      en: "No routing model is configured on this Hub.",
      zh: "当前 Hub 没有配置路由模型。",
    },
    {
      code: "internal_error",
      en: "The Hub failed while preparing or reading the decision.",
      zh: "Hub 在准备或读取判定结果时出错了。",
    },
  ]
}

///|
#export_name("problemHandoffRefusals")
pub fn problem_handoff_refusals() -> FixedArray[MbtProblemRowEntry] {
  handoff_refusal_rows()
}

///|
#export_name("problemRebornRefusals")
pub fn problem_reborn_refusals() -> FixedArray[MbtProblemRowEntry] {
  reborn_refusal_rows()
}

///|
#export_name("problemStartupFailures")
pub fn problem_startup_failures() -> FixedArray[MbtProblemRowEntry] {
  startup_failure_rows()
}

///|
#export_name("problemLaunchRejectionCausesZh")
pub fn problem_launch_rejection_causes_zh() -> FixedArray[MbtLocaleEntry] {
  launch_rejection_causes_zh_entries()
}

///|
#export_name("problemWakeExtraCauses")
pub fn problem_wake_extra_causes() -> FixedArray[MbtBilingualEntry] {
  wake_extra_causes_entries()
}

///|
#export_name("problemPermanentWakeRefusalCodes")
pub fn problem_permanent_wake_refusal_codes() -> FixedArray[String] {
  permanent_wake_refusal_codes_list()
}

///|
#export_name("problemRebornFailureCausesZh")
pub fn problem_reborn_failure_causes_zh() -> FixedArray[MbtLocaleEntry] {
  reborn_failure_causes_zh_entries()
}

///|
#export_name("problemRoutingFailureCauses")
pub fn problem_routing_failure_causes() -> FixedArray[MbtBilingualEntry] {
  routing_failure_causes_entries()
}

///| Fill `{name}` placeholders where `name` is `[a-z]+`. Missing keys stay intact.
#export_name("problemFillTemplate")
pub fn problem_fill_template(
  template : String,
  keys : FixedArray[String],
  values : FixedArray[String],
) -> String {
  let len = template.length()
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    if template.code_unit_at(i).to_int() == 0x7B { // '{'
      let mut j = i + 1
      while j < len && is_ascii_lower(template.code_unit_at(j).to_int()) {
        j = j + 1
      }
      if j > i + 1 && j < len && template.code_unit_at(j).to_int() == 0x7D { // '}'
        let name = slice_str(template, i + 1, j)
        let mut found = false
        let limit = if keys.length() < values.length() {
          keys.length()
        } else {
          values.length()
        }
        for k = 0; k < limit; k = k + 1 {
          if keys[k] == name {
            buf.write_string(values[k])
            found = true
            break
          }
        }
        if !found {
          buf.write_string(slice_str(template, i, j + 1))
        }
        i = j + 1
        continue
      }
    }
    buf.write_string(slice_str(template, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
fn fill_words(
  words : MbtProblemWords,
  keys : FixedArray[String],
  values : FixedArray[String],
) -> MbtProblemWords {
  let steps = FixedArray::makei(words.steps.length(), fn(i) {
    problem_fill_template(words.steps[i], keys, values)
  })
  {
    title: problem_fill_template(words.title, keys, values),
    explanation: problem_fill_template(words.explanation, keys, values),
    steps,
  }
}

///|
fn find_row_by_code(
  rows : FixedArray[MbtProblemRowEntry],
  code : String,
) -> MbtProblemRowEntry? {
  for i = 0; i < rows.length(); i = i + 1 {
    if rows[i].code == code {
      return Some(rows[i])
    }
  }
  None
}

///|
fn row_for_locale(row : MbtProblemRowEntry, locale : String) -> MbtProblemWords {
  if locale == "zh" {
    row.zh
  } else {
    row.en
  }
}

///|
#export_name("problemLifecycleRefusalRowKey")
pub fn problem_lifecycle_refusal_row_key(kind : String, code : String) -> String {
  if kind == "handoff" {
    match find_row_by_code(handoff_refusal_rows(), code) {
      Some(_) => code
      None =>
        if code == "registration_not_found" ||
          code == "registration_harness_unavailable" ||
          code == "registration_machine_unavailable" {
          "no_machine"
        } else if str_starts_with(code, "registration_") &&
          code != "registration_handoff_failed" {
          "launch_failed"
        } else {
          "registration_handoff_failed"
        }
    }
  } else {
    match find_row_by_code(reborn_refusal_rows(), code) {
      Some(_) => code
      None => "registration_reborn_failed"
    }
  }
}

///|
#export_name("problemOtherHandoff")
pub fn problem_other_handoff(source : String, successor : String?) -> String {
  let trimmed = to_ascii_lower(trim_js(opt_str_or_empty(successor)))
  if trimmed == "@auto" {
    source + ":handoff:@<agent>"
  } else {
    source + ":handoff:@auto"
  }
}

///|
#export_name("problemLifecycleRefusalWords")
pub fn problem_lifecycle_refusal_words(
  kind : String,
  code : String,
  locale : String,
  source : String,
  successor : String?,
) -> MbtProblemWords {
  let row_key = problem_lifecycle_refusal_row_key(kind, code)
  let rows = if kind == "handoff" {
    handoff_refusal_rows()
  } else {
    reborn_refusal_rows()
  }
  let row = match find_row_by_code(rows, row_key) {
    Some(r) => r
    None => rows[rows.length() - 1]
  }
  let succ = match successor {
    Some(s) => s
    None => if locale == "zh" { "新的 Agent" } else { "the new Agent" }
  }
  let other = problem_other_handoff(source, successor)
  fill_words(
    row_for_locale(row, locale),
    ["source", "successor", "other"],
    [source, succ, other],
  )
}

///|
#export_name("problemLifecycleRefusalCode")
pub fn problem_lifecycle_refusal_code(code : String?, body : String) -> String? {
  match code {
    Some(c) =>
      if c.length() > 0 {
        return Some(c)
      }
    None => ()
  }
  // 1. /^xMatrix could not hand off \S+ to .+ \(([a-z][a-z0-9_]{0,79})\)\./u
  let handoff_prefix = "xMatrix could not hand off "
  if str_starts_with(body, handoff_prefix) {
    let len = body.length()
    let mut i = handoff_prefix.length()
    let src_start = i
    while i < len && !is_js_ws(body.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i > src_start && str_starts_with(slice_str(body, i, len), " to ") {
      let after_to = i + 4
      // Find " (" followed by code followed by ")."
      let mut p = after_to + 1
      while p < len {
        if body.code_unit_at(p - 1).to_int() == 0x20 &&
          body.code_unit_at(p).to_int() == 0x28 {
          let close = index_of_char(body, 0x29, p + 1)
          if close > p + 1 &&
            close + 1 < len &&
            body.code_unit_at(close + 1).to_int() == 0x2E {
            let candidate = slice_str(body, p + 1, close)
            if is_lower_snake_code(candidate, 80) {
              // Ensure no newline in the `.+` segment between `after_to` and `p - 1`
              let mut has_nl = false
              for k = after_to; k < p - 1; k = k + 1 {
                let c = body.code_unit_at(k).to_int()
                if c == 0x0A || c == 0x0D {
                  has_nl = true
                  break
                }
              }
              if !has_nl {
                return Some(candidate)
              }
            }
          }
        }
        p = p + 1
      }
    }
  }
  // 2. /^Reborn failed \[([a-z][a-z0-9_]{0,79})\] for /u
  let reborn_prefix = "Reborn failed ["
  if str_starts_with(body, reborn_prefix) {
    let close = index_of_char(body, 0x5D, reborn_prefix.length())
    if close > reborn_prefix.length() &&
      str_starts_with(slice_str(body, close, body.length()), "] for ") {
      let candidate = slice_str(body, reborn_prefix.length(), close)
      if is_lower_snake_code(candidate, 80) {
        return Some(candidate)
      }
    }
  }
  // 3. /^xMatrix could not find \S+ to (?:hand off|reborn)\.$/u
  let not_found_prefix = "xMatrix could not find "
  if str_starts_with(body, not_found_prefix) {
    let mut i = not_found_prefix.length()
    let len = body.length()
    while i < len && !is_js_ws(body.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i > not_found_prefix.length() {
      let rest = slice_str(body, i, len)
      if rest == " to hand off." || rest == " to reborn." {
        return Some("lifecycle_source_not_found")
      }
    }
  }
  // 4. /^xMatrix refused an invalid (?:handoff source|reborn target) for /u
  if str_starts_with(body, "xMatrix refused an invalid handoff source for ") ||
    str_starts_with(body, "xMatrix refused an invalid reborn target for ") {
    return Some("lifecycle_source_invalid")
  }
  None
}

///|
#export_name("problemStartupFailureWords")
pub fn problem_startup_failure_words(
  code : String,
  locale : String,
  agent : String,
  machine : String?,
) -> MbtProblemWords {
  let rows = startup_failure_rows()
  let row = match find_row_by_code(rows, code) {
    Some(r) => r
    None => rows[0]
  }
  let m_trimmed = trim_js(opt_str_or_empty(machine))
  let machine_val = if m_trimmed.length() > 0 {
    m_trimmed
  } else if locale == "zh" {
    "那台电脑"
  } else {
    "its computer"
  }
  fill_words(row_for_locale(row, locale), ["agent", "machine"], [agent, machine_val])
}

///|
#export_name("problemLaunchRejectionCauseZh")
pub fn problem_launch_rejection_cause_zh(code : String) -> String? {
  let entries = launch_rejection_causes_zh_entries()
  for i = 0; i < entries.length(); i = i + 1 {
    if entries[i].code == code {
      return Some(entries[i].text)
    }
  }
  None
}

///|
fn strip_trailing_period_ws(s : String) -> String {
  let mut end = s.length()
  while end > 0 && is_js_ws(s.code_unit_at(end - 1).to_int()) {
    end = end - 1
  }
  if end > 0 && s.code_unit_at(end - 1).to_int() == 0x2E { // '.'
    slice_str(s, 0, end - 1)
  } else {
    s
  }
}

///|
#export_name("problemLaunchRejectionWords")
pub fn problem_launch_rejection_words(
  code : String,
  locale : String,
  fallback_cause : String?,
) -> MbtProblemWords {
  match find_row_by_code(launch_rejection_problem_rows(), code) {
    Some(row) => return row_for_locale(row, locale)
    None => ()
  }
  let title = match fallback_cause {
    Some(c) => strip_trailing_period_ws(c)
    None =>
      if locale == "zh" {
        "没法启动这个 Agent"
      } else {
        "Couldn't start this Agent"
      }
  }
  if locale == "zh" {
    mk_words(title, "所以没有启动 Agent。", [
      "再发一次消息。",
      "如果还是同样失败，换一个 Agent。",
    ])
  } else {
    mk_words(title, "So no Agent was started.", [
      "Send your message again.",
      "If it fails the same way, address another Agent.",
    ])
  }
}

///|
fn is_token_chars(s : String) -> Bool {
  let len = s.length()
  if len < 2 || len > 80 {
    return false
  }
  if !is_ascii_letter(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_alnum(c) || c == 0x5F || c == 0x2E || c == 0x2D) {
      return false
    }
  }
  true
}

///|
fn is_upper_code_token(s : String) -> Bool {
  let len = s.length()
  if len < 3 || len > 80 {
    return false
  }
  if !is_ascii_upper(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_upper(c) || is_ascii_digit(c)) {
      return false
    }
  }
  true
}

///|
fn is_lower_word_token(s : String) -> Bool {
  let len = s.length()
  if len < 2 || len > 80 {
    return false
  }
  if !is_ascii_lower(s.code_unit_at(0).to_int()) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !(is_ascii_lower(c) || is_ascii_digit(c)) {
      return false
    }
  }
  true
}

///|
fn has_code_sep(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if c == 0x2E || c == 0x5F || c == 0x2D {
      return true
    }
  }
  false
}

///|
#export_name("problemParseStoredFailureReason")
pub fn problem_parse_stored_failure_reason(raw : String) -> MbtStoredFailureReason {
  let trimmed = trim_js(raw)
  if trimmed.length() == 0 {
    return {
      code: "",
      detail: None,
      hasColonDetail: false,
      allTokenChars: false,
      hasSeparator: false,
      isUpperCode: false,
      isLowerWord: false,
    }
  }
  let colon = index_of_char(trimmed, 0x3A, 0)
  let (code, detail, has_colon) = if colon <= 0 {
    (trimmed, None, false)
  } else {
    let c = trim_js(slice_str(trimmed, 0, colon))
    let d = trim_js(slice_str(trimmed, colon + 1, trimmed.length()))
    (c, if d.length() > 0 { Some(d) } else { None }, true)
  }
  {
    code,
    detail,
    hasColonDetail: has_colon,
    allTokenChars: is_token_chars(code),
    hasSeparator: has_code_sep(code),
    isUpperCode: is_upper_code_token(code),
    isLowerWord: is_lower_word_token(code),
  }
}

///|
#export_name("problemWakeExtraCause")
pub fn problem_wake_extra_cause(code : String, locale : String) -> String? {
  let entries = wake_extra_causes_entries()
  for i = 0; i < entries.length(); i = i + 1 {
    if entries[i].code == code {
      return Some(if locale == "zh" { entries[i].zh } else { entries[i].en })
    }
  }
  None
}

///|
#export_name("problemStartupCause")
pub fn problem_startup_cause(code : String, locale : String) -> String? {
  match find_row_by_code(startup_failure_rows(), code) {
    Some(_) => {
      let agent = if locale == "zh" { "这个 Agent" } else { "This Agent" }
      Some(problem_startup_failure_words(code, locale, agent, None).title)
    }
    None => None
  }
}

///|
#export_name("problemRebornCauseZh")
pub fn problem_reborn_cause_zh(code : String) -> String? {
  let entries = reborn_failure_causes_zh_entries()
  for i = 0; i < entries.length(); i = i + 1 {
    if entries[i].code == code {
      return Some(entries[i].text)
    }
  }
  None
}

///|
#export_name("problemRoutingCause")
pub fn problem_routing_cause(code : String, locale : String) -> String? {
  let entries = routing_failure_causes_entries()
  for i = 0; i < entries.length(); i = i + 1 {
    if entries[i].code == code {
      return Some(if locale == "zh" { entries[i].zh } else { entries[i].en })
    }
  }
  None
}

///|
#export_name("problemGenericCause")
pub fn problem_generic_cause(family : String, locale : String) -> String {
  if family == "launch" {
    if locale == "zh" {
      "没法启动这个 Agent。换一个，或再试一次。"
    } else {
      "Couldn't start this Agent. Choose another, or try again."
    }
  } else if family == "reborn" {
    if locale == "zh" {
      "恢复没能完成。"
    } else {
      "Recovery could not complete."
    }
  } else if family == "routing" {
    if locale == "zh" {
      "环境选择服务返回了未预期的错误。"
    } else {
      "The environment selection service returned an unexpected error."
    }
  } else if family == "routing_unrecorded" {
    if locale == "zh" {
      "未记录原因。"
    } else {
      "Cause: not recorded."
    }
  } else if locale == "zh" {
    "这个 Agent 没法唤醒。发送 reborn，或换一个 Agent。"
  } else {
    "This Agent couldn't wake. Send a reborn, or choose another Agent."
  }
}
