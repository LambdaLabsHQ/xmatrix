import {
  computeRelativeTimeParts,
  formatProblemCount,
  formatProblemTemplate,
  formatStalledTurnSettledSummary,
  formatStalledTurnTitle,
  getProblemCopyStatic,
} from "#mbt/lib_core";
import type { OnboardingLocale } from "@xmatrix/protocol";

/* The words of a problem card (problem-card.tsx), in English and Chinese,
   picked by the same locale as the first-ten-minutes path
   (onboarding-locale.ts). Each sentence says what happened or what to do;
   codes stay in Details. */

function relativeTime(locale: OnboardingLocale, at: string | undefined, now: number): string | undefined {
  const then = at ? Date.parse(at) : Number.NaN;
  const parts = computeRelativeTimeParts(Boolean(at) && Number.isFinite(then), Number.isFinite(then) ? then : 0, now);
  if (!parts.valid) return undefined;
  const format = new Intl.RelativeTimeFormat(locale === "zh" ? "zh-CN" : "en", { numeric: "auto" });
  return format.format(parts.value, parts.unit as Intl.RelativeTimeFormatUnit);
}

export interface ProblemCopy {
  stepsLabel: string;
  detailsLabel: string;
  quotaResets: (at: string) => string;
  noProviderDetail: string;
  errorCode: (code: string) => string;
  copy: string;
  copied: string;
  sendAgain: string;
  sending: string;
  resent: string;
  resendFailed: string;
  openMachine: string;
  machineOffline: {
    automaticTitle: string;
    automaticReason: string;
    automaticRetry: string;
    title: (machine: string | undefined) => string;
    explanation: (mention: string) => string;
    someoneElses: string;
    stepsLabel: string;
    powerOn: (machine: string | undefined) => string;
    openApp: string;
    openAppOrRun: string;
    sendAgain: string;
    offline: (lastSeen: string | undefined) => string;
    online: (machine: string | undefined) => string;
    waiting: string;
  };
  daemon: {
    tryAgain: string;
    tryingAgain: string;
    exitCode: (code: number) => string;
    task_permission_denied: { title: string; explanation: string; steps: string[] };
    file_in_use: { title: string; explanation: string; steps: string[] };
    stopped_by_setup: { title: string; explanation: string; steps: string[] };
  };
  turn: {
    usage_limited: { title: (agent: string) => string; explanation: string; steps: string[] };
    rate_limited: { title: (agent: string) => string; explanation: string; steps: string[] };
    provider_refused: { title: (agent: string) => string; explanation: string; steps: string[] };
    turn_stalled: { title: (agent: string) => string; explanation: string; steps: string[] };
    unreachable: { title: (agent: string) => string; explanation: string; steps: string[] };
    process_exited: { title: (agent: string) => string; explanation: string; steps: string[] };
    no_status: { title: (agent: string) => string; explanation: string; steps: string[] };
    unknown: { title: (agent: string) => string; explanation: string; steps: string[] };
    continueLabel: string;
    continued: (agent: string) => string;
  };
  stalledTurn: {
    title: (agent: string | undefined, minutes: number | undefined, turns: number | undefined) => string;
    explanation: string;
    stepsLabel: string;
    steps: string[];
    stop: string;
    stopping: string;
    trace: string;
    repeatCount: (count: number) => string;
    settledSummary: (agent: string | undefined, minutes: number | undefined, count: number) => string;
    endedLabel: string;
    earlierNotices: (count: number) => string;
  };
  lifecycle: {
    stepsLabel: string;
    rawLabel: string;
  };
  relativeTime: (at: string | undefined, now: number) => string | undefined;
}

function buildProblemCopy(locale: OnboardingLocale): ProblemCopy {
  const s = getProblemCopyStatic(locale);
  const tmpl = (kind: string, arg?: string) => formatProblemTemplate(locale, kind, arg ?? "");
  return {
    stepsLabel: s.stepsLabel,
    detailsLabel: s.detailsLabel,
    quotaResets: (at) => tmpl("quotaResets", at),
    noProviderDetail: s.noProviderDetail,
    errorCode: (code) => tmpl("errorCode", code),
    copy: s.copy,
    copied: s.copied,
    sendAgain: s.sendAgain,
    sending: s.sending,
    resent: s.resent,
    resendFailed: s.resendFailed,
    openMachine: s.openMachine,
    machineOffline: {
      automaticTitle: s.machineAutomaticTitle,
      automaticReason: s.machineAutomaticReason,
      automaticRetry: s.machineAutomaticRetry,
      title: (machine) => tmpl("machineTitle", machine),
      explanation: (mention) => tmpl("machineExplanation", mention),
      someoneElses: s.machineSomeoneElses,
      stepsLabel: s.machineStepsLabel,
      powerOn: (machine) => tmpl("machinePowerOn", machine),
      openApp: s.machineOpenApp,
      openAppOrRun: s.machineOpenAppOrRun,
      sendAgain: s.machineSendAgain,
      offline: (lastSeen) => tmpl("machineOffline", lastSeen),
      online: (machine) => tmpl("machineOnline", machine),
      waiting: s.machineWaiting,
    },
    daemon: {
      tryAgain: s.daemonTryAgain,
      tryingAgain: s.daemonTryingAgain,
      exitCode: (code) => formatProblemCount(locale, "daemonExitCode", code),
      task_permission_denied: {
        title: s.daemonPermTitle,
        explanation: s.daemonPermExplanation,
        steps: [...s.daemonPermSteps],
      },
      file_in_use: {
        title: s.daemonFileInUseTitle,
        explanation: s.daemonFileInUseExplanation,
        steps: [...s.daemonFileInUseSteps],
      },
      stopped_by_setup: {
        title: s.daemonStoppedTitle,
        explanation: s.daemonStoppedExplanation,
        steps: [...s.daemonStoppedSteps],
      },
    },
    turn: {
      usage_limited: {
        title: (agent) => tmpl("turnUsageTitle", agent),
        explanation: s.turnUsageExplanation,
        steps: [...s.turnUsageSteps],
      },
      rate_limited: {
        title: (agent) => tmpl("turnRateTitle", agent),
        explanation: s.turnRateExplanation,
        steps: [...s.turnRateSteps],
      },
      provider_refused: {
        title: (agent) => tmpl("turnRefusedTitle", agent),
        explanation: s.turnRefusedExplanation,
        steps: [...s.turnRefusedSteps],
      },
      turn_stalled: {
        title: (agent) => tmpl("turnStalledTitle", agent),
        explanation: s.turnStalledExplanation,
        steps: [...s.turnStalledSteps],
      },
      unreachable: {
        title: (agent) => tmpl("turnUnreachableTitle", agent),
        explanation: s.turnUnreachableExplanation,
        steps: [...s.turnUnreachableSteps],
      },
      process_exited: {
        title: (agent) => tmpl("turnExitedTitle", agent),
        explanation: s.turnExitedExplanation,
        steps: [...s.turnExitedSteps],
      },
      no_status: {
        title: (agent) => tmpl("turnNoStatusTitle", agent),
        explanation: s.turnNoStatusExplanation,
        steps: [...s.turnNoStatusSteps],
      },
      unknown: {
        title: (agent) => tmpl("turnUnknownTitle", agent),
        explanation: s.turnUnknownExplanation,
        steps: [...s.turnUnknownSteps],
      },
      continueLabel: s.turnContinueLabel,
      continued: (agent) => tmpl("turnContinued", agent),
    },
    stalledTurn: {
      title: (agent, minutes, turns) =>
        formatStalledTurnTitle(
          locale,
          agent !== undefined,
          agent ?? "",
          minutes !== undefined,
          minutes ?? 0,
          turns !== undefined,
          turns ?? 0,
        ),
      explanation: s.stalledExplanation,
      stepsLabel: s.stalledStepsLabel,
      steps: [...s.stalledSteps],
      stop: s.stalledStop,
      stopping: s.stalledStopping,
      trace: s.stalledTrace,
      repeatCount: (count) => formatProblemCount(locale, "repeatCount", count),
      settledSummary: (agent, minutes, count) =>
        formatStalledTurnSettledSummary(
          locale,
          agent !== undefined,
          agent ?? "",
          minutes !== undefined,
          minutes ?? 0,
          count,
        ),
      endedLabel: s.stalledEndedLabel,
      earlierNotices: (count) => formatProblemCount(locale, "earlierNotices", count),
    },
    lifecycle: {
      stepsLabel: s.lifecycleStepsLabel,
      rawLabel: s.lifecycleRawLabel,
    },
    relativeTime: (at, now) => relativeTime(locale, at, now),
  };
}

export const PROBLEM_COPY: Record<OnboardingLocale, ProblemCopy> = {
  en: buildProblemCopy("en"),
  zh: buildProblemCopy("zh"),
};
