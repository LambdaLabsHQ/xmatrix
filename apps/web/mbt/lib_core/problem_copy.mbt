///| Localized problem-card copy (English & Chinese) and relative-time bucketing.

///|
pub(all) struct MbtRelativeTimeParts {
  valid : Bool
  value : Int
  unit : String
}

///|
pub(all) struct MbtProblemCopyStatic {
  stepsLabel : String
  detailsLabel : String
  noProviderDetail : String
  copy : String
  copied : String
  sendAgain : String
  sending : String
  resent : String
  resendFailed : String
  openMachine : String
  machineAutomaticTitle : String
  machineAutomaticReason : String
  machineAutomaticRetry : String
  machineSomeoneElses : String
  machineStepsLabel : String
  machineOpenApp : String
  machineOpenAppOrRun : String
  machineSendAgain : String
  machineWaiting : String
  daemonTryAgain : String
  daemonTryingAgain : String
  daemonPermTitle : String
  daemonPermExplanation : String
  daemonPermSteps : FixedArray[String]
  daemonFileInUseTitle : String
  daemonFileInUseExplanation : String
  daemonFileInUseSteps : FixedArray[String]
  daemonStoppedTitle : String
  daemonStoppedExplanation : String
  daemonStoppedSteps : FixedArray[String]
  turnUsageExplanation : String
  turnUsageSteps : FixedArray[String]
  turnRateExplanation : String
  turnRateSteps : FixedArray[String]
  turnRefusedExplanation : String
  turnRefusedSteps : FixedArray[String]
  turnStalledExplanation : String
  turnStalledSteps : FixedArray[String]
  turnUnreachableExplanation : String
  turnUnreachableSteps : FixedArray[String]
  turnExitedExplanation : String
  turnExitedSteps : FixedArray[String]
  turnNoStatusExplanation : String
  turnNoStatusSteps : FixedArray[String]
  turnUnknownExplanation : String
  turnUnknownSteps : FixedArray[String]
  turnContinueLabel : String
  stalledExplanation : String
  stalledStepsLabel : String
  stalledSteps : FixedArray[String]
  stalledStop : String
  stalledStopping : String
  stalledTrace : String
  stalledEndedLabel : String
  lifecycleStepsLabel : String
  lifecycleRawLabel : String
}

///|
#export_name("computeRelativeTimeParts")
pub fn compute_relative_time_parts(
  has_then : Bool,
  then_ms : Double,
  now_ms : Double,
) -> MbtRelativeTimeParts {
  if !has_then || !is_finite_double(then_ms) || !is_finite_double(now_ms) {
    return { valid: false, value: 0, unit: "minute" }
  }
  let seconds = js_round((then_ms - now_ms) / 1000.0)
  let abs_sec = if seconds < 0 { -seconds } else { seconds }
  if abs_sec >= 86400 {
    return { valid: true, value: js_round(seconds.to_double() / 86400.0), unit: "day" }
  }
  if abs_sec >= 3600 {
    return { valid: true, value: js_round(seconds.to_double() / 3600.0), unit: "hour" }
  }
  if abs_sec >= 60 {
    return { valid: true, value: js_round(seconds.to_double() / 60.0), unit: "minute" }
  }
  { valid: true, value: 0, unit: "minute" }
}

///|
#export_name("getProblemCopyStatic")
pub fn get_problem_copy_static(locale : String) -> MbtProblemCopyStatic {
  if locale == "zh" {
    return {
      stepsLabel: "怎么修复",
      detailsLabel: "详情",
      noProviderDetail: "运行程序没有提供具体错误。",
      copy: "复制",
      copied: "已复制",
      sendAgain: "重新发送",
      sending: "正在发送…",
      resent: "你的消息已重新交给它。",
      resendFailed: "消息没能重新发出，请再发一次。",
      openMachine: "打开这台电脑",
      machineAutomaticTitle: "没有 Agent 启动",
      machineAutomaticReason: "xMatrix 尝试启动 Agent 时，电脑处于离线状态。",
      machineAutomaticRetry: "要重试，请在原文里用 @ 点名一个 Agent。",
      machineSomeoneElses: "这是 Space 里其他人的电脑。请对方让它重新上线，或者换一个 Agent。",
      machineStepsLabel: "怎么恢复",
      machineOpenApp: "在这台电脑上打开 xMatrix 桌面 App。",
      machineOpenAppOrRun: "在这台电脑上打开 xMatrix 桌面 App，或者在它的终端里运行：",
      machineSendAgain: "重新上线后，再发送一次消息。",
      machineWaiting: "等它重新上线…",
      daemonTryAgain: "重试",
      daemonTryingAgain: "正在重试…",
      daemonPermTitle: "Windows 不允许 xMatrix 注册后台服务",
      daemonPermExplanation: "这台电脑的权限设置拦住了 xMatrix 创建登录时自动启动的任务，公司或学校管理的电脑上很常见。注册成功之前，Agent 在这台电脑上起不来。",
      daemonPermSteps: [
        "退出 xMatrix，右键它的图标选择「以管理员身份运行」，再点「重试」。",
        "没有管理员权限？请 IT 允许你的账户创建计划任务，或者换一台电脑接入。",
      ],
      daemonFileInUseTitle: "旧版 xMatrix 还在运行，挡住了更新",
      daemonFileInUseExplanation: "xMatrix 没能替换命令行工具：旧版本的后台服务还占着这个文件。",
      daemonFileInUseSteps: [
        "完全退出 xMatrix：菜单 xMatrix → Quit，或者关闭它的所有窗口。",
        "打开「任务管理器」，在「详细信息」里找到所有 xmatrix.exe，逐个「结束任务」。",
        "重新打开 xMatrix，点「重试」。",
      ],
      daemonStoppedTitle: "后台服务在启动过程中被关掉了",
      daemonStoppedExplanation: "Windows 从外部结束了它，通常是安装过程中正在替换旧的服务。",
      daemonStoppedSteps: [
        "点「重试」，第二次一般就能起来。",
        "如果反复出现，重启电脑后再打开 xMatrix。",
      ],
      turnUsageExplanation: "它使用的服务商账号没有剩余额度或余额，这一轮无法继续。",
      turnUsageSteps: [
        "等服务商额度重置后（预付费账号要先充值），再让这个 Agent 继续。",
        "需要尽快继续的话，交给还有额度的其他 Agent 接手。",
      ],
      turnRateExplanation: "服务商暂时拒绝了更多请求（HTTP 429），这一轮没有做完。",
      turnRateSteps: [
        "等几分钟，再回复它让它接着做。",
        "如果是订阅额度用完了，要等额度重置；着急的话换一个 Agent 接手。",
      ],
      turnRefusedExplanation: "服务商返回了 401 或 403：通常是登录过期、账号受限，或者所在的网络被拦截。",
      turnRefusedSteps: [
        "在运行它的电脑上重新登录。",
        "如果那台电脑用了代理或公司网络，确认它能访问服务商。",
        "然后回复它让它接着做。",
      ],
      turnStalledExplanation: "Agent 长时间没有新输出，或等待的本地后台命令卡住，xMatrix 已中止并重置这一轮（并非网络或代理问题）。",
      turnStalledSteps: [
        "检查运行它的电脑上是否有卡住的测试或后台命令。",
        "回复它让它接着做。",
      ],
      turnUnreachableExplanation: "运行它的电脑和服务商之间的网络出了问题（超时或连接被断开）。",
      turnUnreachableSteps: [
        "检查那台电脑的网络和代理。",
        "恢复后回复它让它接着做。",
      ],
      turnExitedExplanation: "运行它的程序意外退出，这一轮没有做完。",
      turnExitedSteps: [
        "回复它重试。",
        "如果反复出现，在运行它的电脑上更新它。",
      ],
      turnNoStatusExplanation: "服务商没有返回 HTTP 状态或错误码，这一轮停在了当时的位置。",
      turnNoStatusSteps: ["回复它，让它接着做。"],
      turnUnknownExplanation: "",
      turnUnknownSteps: ["回复它重试。"],
      turnContinueLabel: "接着做",
      stalledExplanation: "该 Agent 仍处于运行中，但长时间没有新的输出或工具进展。",
      stalledStepsLabel: "接下来可以",
      stalledSteps: [
        "如果正在执行耗时步骤，可以再稍等一会儿。",
        "直接在这里或右侧协作者面板停止它，或换其他 Agent 接手。",
      ],
      stalledStop: "停止",
      stalledStopping: "正在停止…",
      stalledTrace: "过程",
      stalledEndedLabel: "当前已不在停滞态",
      lifecycleStepsLabel: "接下来可以",
      lifecycleRawLabel: "xMatrix 的原始记录",
    }
  }
  {
    stepsLabel: "To fix it",
    detailsLabel: "Details",
    noProviderDetail: "The program did not report a specific error.",
    copy: "Copy",
    copied: "Copied",
    sendAgain: "Send again",
    sending: "Sending…",
    resent: "Your message went to it again.",
    resendFailed: "Your message could not be sent again. Send it once more.",
    openMachine: "Open this computer",
    machineAutomaticTitle: "No agent started",
    machineAutomaticReason: "The computer was offline when xMatrix tried to start an agent.",
    machineAutomaticRetry: "To try again, mention an agent with @ in the original block.",
    machineSomeoneElses: "This computer belongs to someone else in this Space. Ask them to bring it back, or address another agent.",
    machineStepsLabel: "To bring it back",
    machineOpenApp: "Open the xMatrix desktop app on it.",
    machineOpenAppOrRun: "Open the xMatrix desktop app on it, or run this in its terminal:",
    machineSendAgain: "When it's back online, send your message again.",
    machineWaiting: "Waiting for it to come back…",
    daemonTryAgain: "Try again",
    daemonTryingAgain: "Trying again…",
    daemonPermTitle: "Windows didn't let xMatrix register its background service",
    daemonPermExplanation: "This computer's permissions blocked creating the task that starts xMatrix when you sign in. This is common on computers a company or school manages. Agents can't start here until it's registered.",
    daemonPermSteps: [
      "Quit xMatrix, right-click its icon and choose Run as administrator, then click Try again.",
      "No administrator rights? Ask your IT team to allow creating a scheduled task for your account, or connect another computer instead.",
    ],
    daemonFileInUseTitle: "An older xMatrix is still running and blocked the update",
    daemonFileInUseExplanation: "xMatrix couldn't replace its command-line tool because a background service from an earlier version still has the file open.",
    daemonFileInUseSteps: [
      "Quit xMatrix completely: xMatrix menu → Quit, or close all its windows.",
      "Open Task Manager, find every xmatrix.exe under Details, and choose End task.",
      "Open xMatrix again and click Try again.",
    ],
    daemonStoppedTitle: "The background service was stopped while it was starting",
    daemonStoppedExplanation: "Windows ended it from outside, which usually happens when an older service is being replaced during setup.",
    daemonStoppedSteps: [
      "Click Try again; it usually starts the second time.",
      "If it keeps happening, restart the computer and open xMatrix again.",
    ],
    turnUsageExplanation: "Its provider account has no usage or balance left, so this turn could not finish.",
    turnUsageSteps: [
      "Wait for the provider quota to reset, or top up a prepaid account, before asking this agent to continue.",
      "To continue sooner, hand the work to another agent with available quota.",
    ],
    turnRateExplanation: "The provider turned down more requests for now (HTTP 429), so this turn didn't finish.",
    turnRateSteps: [
      "Wait a few minutes, then reply to it to continue.",
      "If its subscription quota is used up, it can continue once the quota resets; in a hurry, hand the work to another agent.",
    ],
    turnRefusedExplanation: "The provider answered 401 or 403: usually an expired sign-in, a restricted account, or a network that blocks it.",
    turnRefusedSteps: [
      "Sign it in again on the computer it runs on.",
      "If that computer uses a proxy or a company network, make sure it can reach the provider.",
      "Then reply to it to continue.",
    ],
    turnStalledExplanation: "The agent went silent for too long or waited on a stuck local command, so xMatrix stopped and reset this turn (not a network or proxy issue).",
    turnStalledSteps: [
      "Check whether a local test or background command got stuck.",
      "Reply to it to continue.",
    ],
    turnUnreachableExplanation: "The network between the computer it runs on and its provider failed (a timeout or a dropped connection).",
    turnUnreachableSteps: [
      "Check that computer's network and proxy.",
      "Then reply to it to continue.",
    ],
    turnExitedExplanation: "The program running it exited unexpectedly, so this turn didn't finish.",
    turnExitedSteps: [
      "Reply to it to try again.",
      "If it keeps happening, update it on the computer it runs on.",
    ],
    turnNoStatusExplanation: "This turn stopped without an HTTP status or an error code from the provider.",
    turnNoStatusSteps: ["Reply to it to continue."],
    turnUnknownExplanation: "",
    turnUnknownSteps: ["Reply to it to try again."],
    turnContinueLabel: "To continue",
    stalledExplanation: "It is still running without new output or tool progress.",
    stalledStepsLabel: "What you can do",
    stalledSteps: [
      "Wait a little longer if it is running a slow step.",
      "Stop it directly here or from the Collaborators panel, or ask another agent to take over.",
    ],
    stalledStop: "Stop",
    stalledStopping: "Stopping…",
    stalledTrace: "Trace",
    stalledEndedLabel: "No longer running stalled",
    lifecycleStepsLabel: "What you can do",
    lifecycleRawLabel: "What xMatrix recorded",
  }
}

///|
#export_name("formatProblemTemplate")
pub fn format_problem_template(
  locale : String,
  kind : String,
  arg : String,
) -> String {
  let zh = locale == "zh"
  match kind {
    "quotaResets" =>
      if zh { "额度重置时间：" + arg } else { "Quota resets: " + arg }
    "errorCode" => if zh { "错误码：" + arg } else { "Error code: " + arg }
    "machineTitle" =>
      if arg.length() > 0 {
        if zh { arg + " 离线了" } else { arg + " is offline" }
      } else if zh {
        "运行这个 Agent 的电脑离线了"
      } else {
        "The computer this agent runs on is offline"
      }
    "machineExplanation" =>
      if zh {
        arg + " 没有启动：xMatrix 现在连不上那台电脑，什么都没有运行。"
      } else {
        arg + " didn't start, because xMatrix can't reach that computer right now. Nothing was run."
      }
    "machinePowerOn" =>
      if zh {
        "确认 " +
        (if arg.length() > 0 { arg } else { "那台电脑" }) +
        " 已开机并联网。"
      } else {
        "Make sure " +
        (if arg.length() > 0 { arg } else { "that computer" }) +
        " is on and connected to the internet."
      }
    "machineOffline" =>
      if arg.length() > 0 {
        if zh { "仍然离线 · 最后在线 " + arg } else { "Still offline · last seen " + arg }
      } else if zh {
        "仍然离线"
      } else {
        "Still offline"
      }
    "machineOnline" =>
      if zh {
        (if arg.length() > 0 { arg } else { "这台电脑" }) + " 已重新上线"
      } else {
        (if arg.length() > 0 { arg } else { "The computer" }) + " is back online"
      }
    "turnUsageTitle" =>
      if zh { arg + " 的服务商额度已用尽" } else { arg + "'s provider quota is used up" }
    "turnRateTitle" =>
      if zh { arg + " 被服务商限流了" } else { arg + " was rate limited by its provider" }
    "turnRefusedTitle" =>
      if zh { "服务商拒绝了 " + arg + " 的请求" } else { "The provider refused " + arg + "'s request" }
    "turnStalledTitle" =>
      if zh { arg + " 长时间无进展，回合已中止" } else { arg + " stalled without progress" }
    "turnUnreachableTitle" =>
      if zh { arg + " 连不上服务商" } else { arg + " couldn't reach its provider" }
    "turnExitedTitle" =>
      if zh { arg + " 的程序中途退出了" } else { arg + "'s program stopped in the middle of the turn" }
    "turnNoStatusTitle" | "turnUnknownTitle" =>
      if zh { arg + " 这一轮没有做完" } else { arg + " couldn't finish this turn" }
    "turnContinued" =>
      if zh { arg + " 后来继续了" } else { arg + " continued afterward" }
    _ => arg
  }
}

///|
#export_name("formatProblemCount")
pub fn format_problem_count(
  locale : String,
  kind : String,
  count : Int,
) -> String {
  let zh = locale == "zh"
  let num = count.to_string()
  match kind {
    "daemonExitCode" => if zh { "退出码：" + num } else { "Exit code: " + num }
    "repeatCount" => if zh { num + " 次" } else { "×" + num }
    "earlierNotices" =>
      if zh {
        "共记录 " + num + " 条停滞提示"
      } else {
        num + " recorded stall notices"
      }
    _ => num
  }
}

///|
#export_name("formatStalledTurnTitle")
pub fn format_stalled_turn_title(
  locale : String,
  has_agent : Bool,
  agent : String,
  has_minutes : Bool,
  minutes : Int,
  has_turns : Bool,
  turns : Int,
) -> String {
  let zh = locale == "zh"
  let who = if has_agent {
    agent
  } else if zh {
    "该 Agent"
  } else {
    "This agent"
  }
  if has_minutes && has_turns && turns > 1 {
    if zh {
      who + " 已连续 " + turns.to_string() + " 轮无进展（共 " + minutes.to_string() + " 分钟）"
    } else {
      who + " has shown no progress for " + minutes.to_string() + "m across " + turns.to_string() + " turns"
    }
  } else if has_minutes {
    if zh {
      who + " 已无进展 " + minutes.to_string() + " 分钟"
    } else {
      who + " has shown no progress for " + minutes.to_string() + "m"
    }
  } else if zh {
    who + " 可能已卡住"
  } else {
    who + " may be stuck"
  }
}

///|
#export_name("formatStalledTurnSettledSummary")
pub fn format_stalled_turn_settled_summary(
  locale : String,
  has_agent : Bool,
  agent : String,
  has_minutes : Bool,
  minutes : Int,
  count : Int,
) -> String {
  let zh = locale == "zh"
  let who = if has_agent {
    agent
  } else if zh {
    "该 Agent"
  } else {
    "Agent"
  }
  let parts : Array[String] = []
  if has_minutes {
    parts.push(
      if zh {
        who + " 曾停滞 " + minutes.to_string() + " 分钟"
      } else {
        who + " stalled (" + minutes.to_string() + "m)"
      },
    )
  } else {
    parts.push(if zh { who + " 曾停滞" } else { who + " stalled" })
  }
  if count > 1 {
    parts.push(if zh { count.to_string() + " 次" } else { "×" + count.to_string() })
  }
  parts.push(if zh { "已结束" } else { "ended" })
  parts.join(" · ")
}
