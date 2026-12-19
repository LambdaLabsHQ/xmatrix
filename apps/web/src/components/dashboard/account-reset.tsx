"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionClass } from "@/components/ui/action-tone";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { rejoinDesktopMachine } from "@/lib/desktop/rejoin-machine";
import { channelAppPath, spaceAppPath } from "./channel-links";
import { fetchChannelCatalog } from "./workspace-admin-views";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";
import { CenteredDialogShell, DialogButton, DialogPanelHeader, DialogPanelFooter } from "./centered-dialog-shell";
import { resetGroups, resetParts, resetTargets, type ResetGroup, type ResetScope, type ResetTarget } from "./reset-targets";
import { ToolDetailSection, ToolSettingRow } from "./tool-split";

const labels = {
  en: {
    setup: ["Agents and computers (restart setup)", "Disable your agents in this Space and remove all your computers. Tasks on these computers stop across all Spaces. The desktop app reconnects this computer if listed. Other computers stay disconnected."],
    work: ["Flows and Memory", "Permanently delete the listed flows, messages, pages and version history for everyone. Page programs stop. Welcome and governance pages stay. Finish active work first."],
    apps: ["App connections", "Remove selected connections, stored credentials and subscriptions for everyone in this Space. External accounts stay."],
  },
  zh: {
    setup: ["Agent 和电脑（重新开始引导）", "停用你在当前 Space 的 Agent，移除你账号下的所有电脑。这些电脑在所有 Space 的任务都会停止。桌面端会自动重新接入清单中的本机，其他电脑保持断开。"],
    work: ["Flow 和 Memory", "永久删除清单中的 Flow、消息、页面和版本历史，停止页面上的程序，影响所有成员。保留欢迎对话和治理页。请先结束运行中的任务。"],
    apps: ["应用连接器", "移除所选连接、保存的凭据和来源订阅，影响此 Space 全体成员。保留外部账号。"],
  },
};

type Props = ResetScope & { name: string; owner: boolean };

export function AccountReset({ space, userId, token, owner }: {
  space: { id: string; name: string } | null; userId: string; token?: string | null; owner: boolean;
}) {
  const zh = useReaderLocale() === "zh";
  const [open, setOpen] = useState(false);
  return <ToolDetailSection title={zh ? "重置与删除" : "Reset and delete"}>
    {space && token && <>
      <ToolSettingRow title={zh ? "选择要重置的内容" : "Choose what to reset"}
        description={zh ? "保留账号，先查看受影响的内容和连接。" : "Keep your account and review the affected work and connections first."}
        control={<button type="button" onClick={() => setOpen(true)} className={actionClass({ variant: "secondary" })}>
          {zh ? "重置…" : "Reset…"}
        </button>} />
      {open && <ResetDialog spaceId={space.id} name={space.name} userId={userId} token={token} owner={owner}
        onClose={() => setOpen(false)} />}
    </>}
    <ToolSettingRow title={zh ? "全部清除并删除账号" : "Clear data and delete account"}
      description={zh ? "先确认身份并关闭你拥有的 Space。删除账号会移除个人资料、登录和电脑连接。其他人的 Space 保留共享工作。订阅需另行取消。"
        : "Verify your identity and close owned Spaces first. Deletion removes your profile, sessions and computers. Shared work in other Spaces stays. Cancel billing separately."}
      control={<a href="/account/delete" className={actionClass({ variant: "danger" })}>{zh ? "删除账号…" : "Delete account…"}</a>} />
  </ToolDetailSection>;
}

function ResetDialog({ onClose, ...scope }: Props & { onClose: () => void }) {
  const zh = useReaderLocale() === "zh";
  const words = zh ? labels.zh : labels.en;
  const parts = { agents: zh ? "Agent" : "Agents", machines: zh ? "电脑" : "Computers", flows: zh ? "Flow" : "Flows", memory: "Memory" };
  const available = resetGroups.filter(group => scope.owner || group === "setup");
  const [selected, setSelected] = useState<ResetGroup[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const [completed, setCompleted] = useState(0);
  const [current, setCurrent] = useState<ResetTarget | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const mounted = useRef(true);
  const lock = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const preview = useMutation({
    retry: false,
    mutationFn: async () => (await Promise.all(available.filter(g => selected.includes(g)).map(g => resetTargets(scope, g)))).flat(),
  });
  const targets = preview.data?.filter(item => item.group !== "apps" || !excluded.includes(item.identity)) ?? [];
  const apply = useMutation({
    retry: false,
    mutationFn: async (confirmed: ResetTarget[]) => {
      const groups = new Set(confirmed.map(t => t.group));
      const latest = (await Promise.all(Array.from(groups, g => resetTargets(scope, g)))).flat();
      const byId = new Map(latest.map(item => [item.identity, item]));
      const confirmedIds = new Set(confirmed.map(item => item.identity));
      const groupExpanded = latest.some(item => item.group !== "apps" && !confirmedIds.has(item.identity));
      if (groupExpanded || confirmed.some(item => !byId.has(item.identity))) {
        throw new UserFacingProblem(zh ? "清单已变化，请重新核对。" : "The list changed. Review it again.");
      }
      for (const item of confirmed) {
        if (!mounted.current) return;
        setCurrent(item);
        await byId.get(item.identity)!.apply();
        setCompleted(n => n + 1);
      }
      const localId = confirmed.find(item => item.localMachineId)?.localMachineId;
      if (!localId || !mounted.current) return;
      setCurrent(null);
      setReconnecting(true);
      const bridge = getDesktopBridge();
      if (!bridge) throw new UserFacingProblem("The desktop app is unavailable.");
      const rejoined = await rejoinDesktopMachine(bridge, scope.token, scope.userId, localId, () => mounted.current);
      if (!rejoined) throw new UserFacingProblem(zh ? "未确认这台电脑已重新加入。" : "Could not verify that this computer rejoined.");
      const catalog = await fetchChannelCatalog(scope.token, { spaceId: scope.spaceId }).catch(() => null);
      const welcome = catalog?.channels.find(row => row.spaceId === scope.spaceId && row.metadata?.welcome === true);
      if (mounted.current) window.location.replace(welcome ? channelAppPath(welcome, []) : spaceAppPath(scope.spaceId, []));
    },
  });
  const busy = preview.isPending || apply.isPending;
  const finished = apply.isSuccess || apply.isError;
  const close = () => {
    if (finished) window.location.reload();
    else if (!busy) onClose();
  };
  const ready = targets.length > 0 && confirmation === "RESET" && !busy && !finished;
  return <CenteredDialogShell open busy={busy} labelledBy="reset-title" onCancel={close} panelClassName="flex max-w-lg flex-col">
    <DialogPanelHeader labelledBy="reset-title" title={zh ? "重置所选内容" : "Reset selected data"} />
    <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4 text-sm [overflow-wrap:anywhere]">
      <p>{zh ? "当前 Space" : "Current Space"} <strong>{scope.name}</strong></p>
      {!preview.data && <p className="text-muted-foreground">
        {zh ? "只想停用某个 Agent 或移除某台电脑？请到对应的管理面板操作。"
          : "To disable one agent or remove one computer, use its management panel."}
      </p>}
      {!scope.owner && <p>{zh ? "只有所有者能在这里批量重置共享内容。" : "Only the owner can reset shared work here."}</p>}
      {!preview.data && available.map(group => <label key={group} className="flex items-start gap-3">
        <input type="checkbox" className="mt-1" disabled={busy} checked={selected.includes(group)}
          onChange={event => setSelected(event.target.checked ? [...selected, group] : selected.filter(id => id !== group))} />
        <span><b>{words[group][0]}</b><span className="mt-1 block text-muted-foreground">{words[group][1]}</span></span>
      </label>)}
      {preview.data && !finished && available.filter(group => selected.includes(group)).map(group => {
        const items = preview.data.filter(item => item.group === group);
        return <section key={group}>
          <h3 className="font-bold">{words[group][0]} ({items.length})</h3>
          <p className="mb-1 text-muted-foreground">{words[group][1]}</p>
          {group !== "apps" ? resetParts[group].map(part => {
            const rows = items.filter(item => item.part === part);
            return <div key={part} className="mt-2">
              <h4 className="font-semibold">{parts[part]} ({rows.length})</h4>
              <ul className="list-inside list-disc">{rows.map(row => <li key={row.identity}>{row.label}{row.localMachineId && (zh ? "（本机，自动重连）" : " (this computer, reconnect automatically)")}</li>)}</ul>
            </div>;
          }) : items.map(item =>
            <label key={item.identity} className="flex items-start gap-2 py-1">
            <input type="checkbox"
              className="mt-1" checked={!excluded.includes(item.identity)} disabled={busy}
              onChange={event => {
                setConfirmation("");
                setExcluded(event.target.checked ? excluded.filter(id => id !== item.identity) : [...excluded, item.identity]);
              }} />
            {item.label}
          </label>)}
        </section>;
      })}
      {preview.data && !finished && (targets.length ? <label className="block font-semibold">
        {zh ? "操作逐项执行，无法一并撤销。输入 RESET 确认。" : "Changes apply one at a time and cannot be rolled back together. Type RESET to confirm."}
        <input disabled={busy} value={confirmation} autoComplete="off" className="mt-2 block w-full rounded-md border px-3 py-2"
          onChange={e => setConfirmation(e.target.value)} />
      </label> : <p>{zh ? "没有可重置的项目。" : "Nothing selected to reset."}</p>)}
      {(apply.isPending || finished) && <p role="status">{zh ? "已完成" : "Completed"} {completed} / {targets.length}</p>}
      {reconnecting && apply.isPending && <p>{zh ? "正在重新连接这台电脑…" : "Reconnecting this computer…"}</p>}
      {apply.isError && completed > 0 && <ul className="list-inside list-disc">
        {targets.slice(0, completed).map(item => <li key={item.identity}>{item.part ? parts[item.part] : words[item.group][0]} · {item.label}</li>)}
      </ul>}
      {current && !apply.isSuccess && <p>{apply.isError ? (zh ? "未确认完成" : "Unconfirmed") : (zh ? "正在处理" : "Processing")} · {current.label}</p>}
      {apply.isSuccess && <p>{zh ? "刷新后查看更新。" : "Refresh to see your changes."}</p>}
      {preview.isError && <p role="alert">{zh ? "读取失败，未做任何更改。请重试。" : "Could not load the list. Nothing changed. Try again."}</p>}
      {apply.isError && <p role="alert">{reconnecting ? (zh ? "重置已完成，本机还未连上。" : "Reset complete. This computer has not reconnected yet.")
        : (zh ? "操作已停止。刷新后重新核对剩余项目。" : "Stopped. Refresh and review remaining items.")} {userErrorMessage(apply.error, "That didn't work")}</p>}
    </div>
    <DialogPanelFooter>
      {finished ? <DialogButton onClick={close}>{zh ? "刷新" : "Refresh"}</DialogButton> : <>
        <DialogButton disabled={busy} onClick={close}>{zh ? "取消" : "Cancel"}</DialogButton>
        {preview.data ? <>
          <DialogButton disabled={busy} onClick={() => { preview.reset(); setExcluded([]); setConfirmation(""); }}>
            {zh ? "返回" : "Back"}
          </DialogButton>
          <DialogButton tone="destructive" busy={apply.isPending} disabled={!ready} onClick={() => {
            if (!ready || lock.current) return;
            lock.current = true;
            apply.mutate(targets);
          }}>{zh ? "确认重置" : "Confirm reset"}</DialogButton>
        </> : <DialogButton tone="primary" busy={busy} disabled={!selected.length || busy} onClick={() => preview.mutate()}>
          {zh ? "查看清单" : "Review"}
        </DialogButton>}
      </>}
    </DialogPanelFooter>
  </CenteredDialogShell>;
}
