"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Globe, History, Lock, Mail, UserPlus, Users, X } from "lucide-react";
import { unifiedSharePath, type PageSharing, type SpaceMember } from "@xmatrix/protocol";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { DialogButton } from "@/components/dashboard/centered-dialog-shell";
import { actionClass } from "@/components/ui/action-tone";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { statusInkClass } from "@/components/ui/status-tone";
import { siteAddressOrigin } from "@/lib/app-address";
import { pageApi } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { ShareLinkHeader, ShareRow, ShareSectionHeading, ShareSwitch } from "./page-chrome";

/**
 * Who reads a page (pages-and-conversations.md §5.5), as Share shows it. One link opens the page for
 * everyone with access (Space members, invited email guests, and anyone once published). A Space owner
 * or admin changes each audience in place; everyone else sees where the page stands and copies the link.
 */
function pageShareSnapshotTag(
  restricted: boolean,
  published: boolean,
  publicSlug?: string | null,
  publicHistoryEnabled?: boolean,
): string {
  const slug = publicSlug === null || publicSlug === undefined ? "null" : `s:${publicSlug}`;
  return `${restricted ? "r" : "o"}|${published ? "1" : "0"}|${publicHistoryEnabled ? "1" : "0"}|${slug}`;
}

export function ShareReaders({ userId, spaceId, pageId, pageTitle, token, admin, restricted, members, pageLink,
  publicId, publicSlug, published, publicHistoryEnabled = false, loadingPublicId = false, onChanged }: {
  userId: string; spaceId: string; pageId: string; pageTitle: string; token: string;
  /** A Space owner or admin, who decides who reads it. */
  admin: boolean;
  /** Whether it or a page above it is restricted. */
  restricted: boolean;
  members: readonly SpaceMember[];
  /** Fallback link before `publicId` is minted. */
  pageLink: string;
  /** Immutable 12-char short id. */
  publicId?: string | null;
  /** Optional custom ASCII slug chosen by an admin (`""` locks bare `publicId`). */
  publicSlug?: string | null;
  published: boolean;
  /** Whether the author explicitly opted in to expose version history publicly. */
  publicHistoryEnabled?: boolean;
  /** True while the page read is still loading a legacy page's lazily-minted `publicId`. */
  loadingPublicId?: boolean;
  /** The page tree has changed (restricted, published): read it again. */
  onChanged: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const snapshotTag = pageShareSnapshotTag(restricted, published, publicSlug, publicHistoryEnabled);
  const snapshotTagRef = useRef(snapshotTag);
  snapshotTagRef.current = snapshotTag;
  const [pendingPub, setPendingPub] = useState<{
    readonly spaceId: string;
    readonly pageId: string;
    readonly baseTag: string;
    readonly published: boolean;
    readonly publicId: string | null;
    readonly publicSlug: string | null;
    readonly publicHistoryEnabled: boolean;
  } | null>(null);
  useEffect(() => {
    setPendingPub((current) => (
      current && (current.spaceId !== spaceId || current.pageId !== pageId || current.baseTag !== snapshotTag)
        ? null
        : current
    ));
  }, [spaceId, pageId, snapshotTag]);
  const activePending =
    pendingPub
    && pendingPub.spaceId === spaceId
    && pendingPub.pageId === pageId
    && pendingPub.baseTag === snapshotTag
      ? pendingPub
      : null;
  const effectivePublishedProp = activePending ? activePending.published : published;
  const effectivePublicIdProp = activePending?.publicId ?? publicId ?? null;
  const effectivePublicSlugProp = activePending ? activePending.publicSlug : (publicSlug ?? null);
  const effectivePublicHistoryProp = activePending ? activePending.publicHistoryEnabled : publicHistoryEnabled;
  const effectiveTag = pageShareSnapshotTag(
    restricted,
    effectivePublishedProp,
    effectivePublicSlugProp,
    effectivePublicHistoryProp,
  );
  const key = xmatrixQueryKeys.domain({ userId }, "page-sharing", [spaceId, pageId, effectiveTag]);
  const sharing = useQuery({ queryKey: key, enabled: admin,
    queryFn: ({ signal }) => pageApi.sharing(spaceId, pageId, token, signal).then((r) => r.sharing) });
  const settle = async (next?: PageSharing) => {
    if (next) {
      const nextTag = pageShareSnapshotTag(
        restricted || next.accessMode === "restricted",
        Boolean(next.published),
        next.publicSlug,
        Boolean(next.publicHistoryEnabled),
      );
      const nextKey = xmatrixQueryKeys.domain({ userId }, "page-sharing", [spaceId, pageId, nextTag]);
      if (nextTag !== effectiveTag) {
        queryClient.removeQueries({ queryKey: key, exact: true });
      }
      queryClient.setQueryData(nextKey, next);
    } else {
      await queryClient.invalidateQueries({ queryKey: key });
    }
    await onChanged();
  };
  const state = sharing.data;
  const resolvedPublished = (state?.published ?? effectivePublishedProp) && !restricted;
  const resolvedPublicId = state?.publicId ?? effectivePublicIdProp;
  const resolvedPublicSlug = state?.publicSlug !== undefined ? state.publicSlug : effectivePublicSlugProp;
  const resolvedPublicHistory = (state?.publicHistoryEnabled ?? effectivePublicHistoryProp) && resolvedPublished && !restricted;
  const buildPageShareLink = (id: string | null, slug: string | null, pub: boolean) =>
    id
      ? `${siteAddressOrigin()}${unifiedSharePath("page", {
          publicId: id,
          publicSlug: slug,
          title: pageTitle,
          published: pub && !restricted,
        })}`
      : pageLink;
  const shareLink = buildPageShareLink(resolvedPublicId, resolvedPublicSlug, resolvedPublished);
  const waitingForPublicId = !resolvedPublicId && (admin ? sharing.isPending : loadingPublicId);
  const resolveCopyLink = !resolvedPublicId
    ? async () => {
        if (admin) {
          const result = await sharing.refetch();
          if (result.isError) return null;
          const fresh = result.data;
          const freshId = fresh?.publicId ?? publicId ?? null;
          const freshSlug = fresh?.publicSlug !== undefined ? fresh.publicSlug : (publicSlug ?? null);
          const freshPublished = (fresh?.published ?? published) && !restricted;
          return buildPageShareLink(freshId, freshSlug, freshPublished);
        }
        try {
          const { page: loaded } = await pageApi.read(spaceId, pageId, token);
          if (!loaded.publicId) return null;
          void onChanged();
          return buildPageShareLink(loaded.publicId, loaded.publicSlug ?? null, Boolean(loaded.publishedAt));
        } catch {
          return null;
        }
      }
    : undefined;
  const people = members.length;
  const peopleDetail = `${people === 1 ? "1 person" : `${people} people`} and their Agents`;
  const ownRestriction = state?.accessMode === "restricted";
  const toggleRestriction = useMutation({
    mutationFn: () =>
      pageApi.update(spaceId, pageId, token, { accessMode: ownRestriction ? "open" : "restricted" }).then(() => settle()),
  });
  const restrictionError = toggleRestriction.error
    ? userErrorMessage(toggleRestriction.error, "Couldn't change who can read this page")
    : null;
  const header = (
    <>
      <ShareLinkHeader
        text={shareLink}
        busy={waitingForPublicId}
        disabled={waitingForPublicId}
        onResolveText={resolveCopyLink}
      />
      <ShareSectionHeading>Access</ShareSectionHeading>
    </>
  );
  const spaceDetail = state?.restrictedBy
    ? `Restricted by “${state.restrictedBy.title}”.`
    : restricted
      ? "Owners, admins and the members named below."
      : peopleDetail;
  const spaceRow = (
    <>
      <ShareRow
        icon={restricted ? Lock : Users}
        title={restricted ? "Only people given access" : "Everyone in this Space"}
        detail={spaceDetail}
      >
        {admin && !state?.restrictedBy && (
          <DialogButton
            type="button"
            busy={toggleRestriction.isPending}
            disabled={!state || toggleRestriction.isPending}
            aria-label="Only people given access read this page"
            aria-pressed={ownRestriction}
            title={resolvedPublished && !ownRestriction
              ? "Restrict to chosen members (also takes the public link down)"
              : undefined}
            onClick={() => toggleRestriction.mutate()}
            className="h-7 min-w-0 shrink-0 px-2.5 text-[12px]"
          >
            {ownRestriction ? "Make open" : "Restrict"}
          </DialogButton>
        )}
      </ShareRow>
      {restrictionError && (
        <ShareBody>
          <p role="alert" className={cn(NOTE, statusInkClass("alert"))}>{restrictionError}</p>
        </ShareBody>
      )}
    </>
  );
  if (!admin) {
    return (
      <>
        {header}
        {spaceRow}
      </>
    );
  }
  const setAccess = (access: PageSharing["people"]) =>
    pageApi.update(spaceId, pageId, token, { access: access.map(({ userId: id, access: level }) => ({ userId: id, access: level })) })
      .then(() => settle());
  const settlePublication = (
    baseTag: string,
    updated: {
      publishedAt: string | null;
      publicId?: string | null;
      publicSlug?: string | null;
      publicHistoryEnabled?: boolean;
    },
  ) => {
    const nextPublished = updated.publishedAt !== null;
    const nextPublicSlug = updated.publicSlug !== undefined ? updated.publicSlug : (resolvedPublicSlug ?? null);
    const nextPublicHistory = nextPublished && !restricted && Boolean(updated.publicHistoryEnabled);
    const nextTag = pageShareSnapshotTag(restricted, nextPublished, nextPublicSlug, nextPublicHistory);
    const prev = queryClient.getQueryData<PageSharing>(key);
    if (nextTag !== effectiveTag) {
      queryClient.removeQueries({ queryKey: key, exact: true });
    }
    if (snapshotTagRef.current !== baseTag) {
      void queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain({ userId }, "page-sharing", [spaceId, pageId, snapshotTagRef.current]),
        exact: true,
      });
      void onChanged();
      return;
    }
    if (prev) {
      const merged: PageSharing = {
        ...prev,
        published: nextPublished,
        publicId: updated.publicId ?? prev.publicId ?? null,
        publicSlug: nextPublicSlug,
        publicHistoryEnabled: nextPublicHistory,
      };
      const nextKey = xmatrixQueryKeys.domain({ userId }, "page-sharing", [spaceId, pageId, nextTag]);
      queryClient.setQueryData(nextKey, merged);
    }
    setPendingPub({
      spaceId,
      pageId,
      baseTag,
      published: nextPublished,
      publicId: updated.publicId ?? resolvedPublicId ?? null,
      publicSlug: nextPublicSlug,
      publicHistoryEnabled: nextPublicHistory,
    });
    void onChanged();
  };
  return (
    <>
      {header}
      {spaceRow}
      {state && ownRestriction && <SharePeople sharing={state} members={members} onChange={setAccess} />}
      <SharePublicSection
        published={resolvedPublished}
        restricted={restricted}
        restrictedDetail="A restricted page stays in the Space."
        toggleLabel="Anyone with the link can read this page"
        failureAction="Couldn't change who can read this page"
        publicLink={shareLink}
        publicId={resolvedPublicId}
        publicSlug={resolvedPublicSlug}
        publicHistoryEnabled={resolvedPublicHistory}
        openTitle="Preview the public page"
        warningText="Public: anyone with the link sees this page and every change to it."
        onToggle={() => {
          const baseTag = snapshotTag;
          return pageApi.publish(spaceId, pageId, token, !resolvedPublished).then((result) => settlePublication(baseTag, result.page));
        }}
        onSaveSlug={(slug) => {
          const baseTag = snapshotTag;
          return pageApi.setPublicSlug(spaceId, pageId, token, slug).then((result) => settlePublication(baseTag, result.page));
        }}
        onTogglePublicHistory={(enabled) => {
          const baseTag = snapshotTag;
          return pageApi.setPublicHistory(spaceId, pageId, token, enabled).then((result) => settlePublication(baseTag, result.page));
        }}
      />
      <ShareGuestSection
        guests={state?.guests ?? []}
        ready={Boolean(state)}
        onAdd={(emails) => pageApi.addGuests(spaceId, pageId, token, emails).then(async (result) => {
          await settle(result.sharing);
          return result;
        })}
        onRemove={(email) => pageApi.removeGuest(spaceId, pageId, token, email).then((result) => settle(result.sharing))}
        addErrorAction="Couldn't share this page"
        removeErrorAction="Couldn't stop sharing this page"
      />
    </>
  );
}

/*
 * One layout for everything Share lists under a row: it hangs from the row's title (the 32px icon well and its
 * 12px gap), right under its row, with a little more air before the next row than between its own lines. Its lines are as
 * tall as its fields, so a person, an address, the field to add one and the public link line up and space alike.
 */
function ShareBody({ children, testId }: { children: ReactNode; testId?: string }) {
  return <div className="mb-3 flex flex-col gap-2 pl-11" data-testid={testId}>{children}</div>;
}
/** A line under a row: a name or an address, what it stands for, and its action at the end. */
const LINE = "flex h-8 items-center gap-2 text-[13px]";
/** A field or a link in a body: as tall as a line, its text where a line's text starts. */
const FIELD = "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full px-3 text-[13px]";
/** A sentence under the lines: what a choice means, or what went wrong. */
const NOTE = "text-[12px] leading-snug";
/** A quiet round action at a line's end. */
const QUIET = "flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-50";

/** The members a restricted page is given to, each reading or editing it, and the ones to add. */
function SharePeople({ sharing, members, onChange }: {
  sharing: PageSharing; members: readonly SpaceMember[];
  onChange: (people: PageSharing["people"]) => Promise<void>;
}) {
  const change = useMutation({ mutationFn: onChange });
  const [adding, setAdding] = useState(false);
  const error = change.error ? userErrorMessage(change.error, "Couldn't change who can read this page") : null;
  const given = new Set(sharing.people.map((person) => person.userId));
  // Owners and admins read every page already: only the others are given it.
  const addable = members.filter((member) => !given.has(member.userId) && member.role !== "owner" && member.role !== "admin");
  const name = (member: SpaceMember) => member.name || member.email || member.userId;
  return (
    <ShareBody testId="page-share-people">
      {sharing.people.map((person) => (
        <div key={person.userId} className={LINE}>
          <span className="min-w-0 flex-1 truncate" title={person.email ?? undefined}>{person.name}</span>
          <button type="button" disabled={change.isPending}
            className={actionClass({ variant: "quiet", size: "sm" }, "rounded-full font-medium text-muted-foreground")}
            aria-label={`${person.name} ${person.access === "edit" ? "can edit; make read-only" : "can read; let edit"}`}
            onClick={() => change.mutate(sharing.people.map((item) => item.userId === person.userId
              ? { ...item, access: item.access === "edit" ? "read" : "edit" } : item))}>
            {person.access === "edit" ? "Can edit" : "Can read"}
          </button>
          <button type="button" className={QUIET} disabled={change.isPending} aria-label={`Remove ${person.name}`}
            onClick={() => change.mutate(sharing.people.filter((item) => item.userId !== person.userId))}>
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      {addable.length > 0 && !adding && (
        <button type="button" className={cn(LINE, "text-muted-foreground hover:text-foreground")} onClick={() => setAdding(true)}>
          <UserPlus className="size-3.5" />Add a member
        </button>
      )}
      {adding && (
        <div role="listbox" aria-label="Give a member access" className="flex flex-col">
          {addable.map((member) => (
            <button key={member.userId} type="button" role="option" aria-selected={false} disabled={change.isPending}
              className={cn(LINE, "-mx-3 rounded-full px-3 text-left hover:bg-foreground/5")}
              onClick={() => {
                setAdding(false);
                change.mutate([...sharing.people, { userId: member.userId, name: name(member), email: member.email ?? null,
                  access: "read" }]);
              }}>
              <span className="min-w-0 flex-1 truncate">{name(member)}</span>
              {member.email && member.name && <span className="shrink-0 truncate text-[12px] text-muted-foreground">{member.email}</span>}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className={cn(NOTE, statusInkClass("alert"))}>{error}</p>}
    </ShareBody>
  );
}

/** A flat field: the panel's link tint instead of the glass edge, meniscus and shadow every panel field draws. */
const FLAT_FIELD = { "--app-glass-edge": "0 0 transparent", "--app-liquid-meniscus-top": "transparent",
  "--app-liquid-control-bg": "color-mix(in oklab, var(--foreground) 6%, transparent)" } as CSSProperties;

/**
 * Shared external-guest invitation section used by both Memory `ShareReaders`
 * and Flow `FlowShareDialog`.
 */
export function ShareGuestSection({
  guests,
  ready,
  onAdd,
  onRemove,
  addErrorAction,
  removeErrorAction,
}: {
  readonly guests: readonly { readonly email: string; readonly openedAt: string | null }[];
  readonly ready: boolean;
  readonly onAdd: (emails: string[]) => Promise<{ failed?: ReadonlyArray<{ email: string }> }>;
  readonly onRemove: (email: string) => Promise<void>;
  readonly addErrorAction: Parameters<typeof userErrorMessage>[1];
  readonly removeErrorAction: Parameters<typeof userErrorMessage>[1];
}) {
  const [draft, setDraft] = useState("");
  const add = useMutation({
    mutationFn: (emails: string[]) => onAdd(emails),
    onSuccess: () => { setDraft(""); },
  });
  const remove = useMutation({
    mutationFn: (email: string) => onRemove(email),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const emails = draft.split(/[\s,;]+/u).map((value) => value.trim()).filter(Boolean);
    if (emails.length) add.mutate(emails);
  };
  const failed = add.data?.failed ?? [];
  const error = add.error ? userErrorMessage(add.error, addErrorAction)
    : remove.error ? userErrorMessage(remove.error, removeErrorAction) : null;
  return (
    <>
      <ShareRow icon={Mail} title="People outside the Space" detail="They sign in with the address you share with." />
      <ShareBody testId="page-share-guests">
        {guests.map((guest) => (
          <div key={guest.email} className={LINE}>
            <span className="min-w-0 flex-1 truncate">{guest.email}</span>
            <span className="shrink-0 text-[12px] text-muted-foreground">
              {guest.openedAt ? `Opened ${formatRelativeAge(guest.openedAt)}` : "Not opened yet"}
            </span>
            <button type="button" className={QUIET} disabled={remove.isPending || !ready}
              aria-label={`Stop sharing with ${guest.email}`} onClick={() => remove.mutate(guest.email)}>
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <form className="flex items-center gap-2" onSubmit={submit}>
          <Input type="text" inputMode="email" autoComplete="off" value={draft} placeholder="name@company.com"
            aria-label="Share with an email address" className={FIELD}
            // A field on the panel, flat: no glass edge or shadow under it (Daniel 2026-12-01).
            style={FLAT_FIELD}
            disabled={!ready || add.isPending} onChange={(event) => setDraft(event.target.value)} />
          <DialogButton type="submit" icon={UserPlus} busy={add.isPending} disabled={!ready || !draft.trim()}
            className="h-8 min-w-0 shrink-0 px-3 text-[13px]">Invite</DialogButton>
        </form>
        {failed.length > 0 && (
          <p role="status" className={cn(NOTE, statusInkClass("alert"))}>
            Shared, but the email to {failed.map((item) => item.email).join(", ")} did not go out. Use Copy link above to send it directly.
          </p>
        )}
        {error && <p role="alert" className={cn(NOTE, statusInkClass("alert"))}>{error}</p>}
      </ShareBody>
    </>
  );
}

/** Shared public-link publication toggle + link bar for both Memory and Flow Share panels. */
export function SharePublicSection({
  published,
  restricted,
  restrictedDetail,
  toggleLabel,
  failureAction,
  publicLink,
  publicId,
  publicSlug,
  publicHistoryEnabled = false,
  openTitle,
  warningText,
  onToggle,
  onSaveSlug,
  onTogglePublicHistory,
}: {
  readonly published: boolean;
  readonly restricted: boolean;
  readonly restrictedDetail: string;
  readonly toggleLabel: string;
  readonly failureAction: Parameters<typeof userErrorMessage>[1];
  readonly publicLink: string;
  readonly publicId?: string | null;
  readonly publicSlug?: string | null;
  readonly publicHistoryEnabled?: boolean;
  readonly openTitle: string;
  readonly warningText: string;
  readonly onToggle: () => Promise<void>;
  readonly onSaveSlug?: (slug: string | null) => Promise<void>;
  readonly onTogglePublicHistory?: (enabled: boolean) => Promise<void>;
}) {
  const [slugDraft, setSlugDraft] = useState(publicSlug ?? "");
  const [confirmingHistory, setConfirmingHistory] = useState(false);
  useEffect(() => {
    setSlugDraft(publicSlug ?? "");
  }, [publicSlug]);
  useEffect(() => {
    if (!published || restricted || publicHistoryEnabled) {
      setConfirmingHistory(false);
    }
  }, [published, restricted, publicHistoryEnabled]);
  const saveSlug = useMutation({
    mutationFn: (value: string | null) => onSaveSlug ? onSaveSlug(value) : Promise.resolve(),
  });
  const toggleHistory = useMutation({
    mutationFn: (enabled: boolean) => onTogglePublicHistory ? onTogglePublicHistory(enabled) : Promise.resolve(),
    onSuccess: () => setConfirmingHistory(false),
  });
  const trimmedDraft = slugDraft.trim();
  const slugChanged = trimmedDraft !== (publicSlug ?? "");
  const slugError = saveSlug.error ? userErrorMessage(saveSlug.error, failureAction) : null;
  const historyError = toggleHistory.error ? userErrorMessage(toggleHistory.error, failureAction) : null;
  const submitSlug = (event: FormEvent) => {
    event.preventDefault();
    if (!onSaveSlug || !slugChanged) return;
    saveSlug.mutate(trimmedDraft || null);
  };
  return (
    <>
      <ShareRow icon={Globe} title="Anyone with the link"
        detail={!published && restricted ? restrictedDetail : "Read-only, no account needed."}>
        <ShareSwitch label={toggleLabel} checked={published}
          disabled={!published && restricted} failure={failureAction}
          onChange={onToggle} />
      </ShareRow>
      {published && (
        <div className="mb-2.5 ml-11 flex flex-col gap-2.5 rounded-xl border border-solid border-[var(--border)] bg-[color-mix(in_oklab,var(--foreground)_3%,transparent)] p-3">
          <a
            href={`${publicLink}?preview=1`}
            target="_blank"
            rel="noreferrer"
            title={openTitle}
            className={cn(
              FIELD,
              "page-share-link bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="min-w-0 flex-1 truncate">{publicLink.replace(/^https?:\/\//u, "")}</span>
            <ExternalLink className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
          </a>
          {publicId && onSaveSlug && (
            <form className="flex items-center gap-2" onSubmit={submitSlug}>
              <Input
                type="text"
                autoComplete="off"
                value={slugDraft}
                maxLength={64}
                placeholder="custom-slug (optional)"
                aria-label="Custom URL slug"
                className={FIELD}
                style={FLAT_FIELD}
                disabled={saveSlug.isPending}
                onChange={(event) => {
                  if (saveSlug.isError) saveSlug.reset();
                  setSlugDraft(event.target.value);
                }}
              />
              <DialogButton
                type="submit"
                busy={saveSlug.isPending}
                disabled={!slugChanged}
                className="h-8 min-w-0 shrink-0 px-3 text-[13px]"
              >
                Save
              </DialogButton>
            </form>
          )}
          {slugError && <p role="alert" className={cn(NOTE, statusInkClass("alert"))}>{slugError}</p>}
          {!restricted && onTogglePublicHistory && (
            <>
              <div role="separator" className="h-px bg-[var(--border)]" />
              <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2 text-[13px]">
                  <History className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 truncate text-foreground">Show version history publicly</span>
                </div>
                <Switch
                  label="Show version history publicly"
                  checked={publicHistoryEnabled}
                  disabled={toggleHistory.isPending}
                  onChange={(next) => {
                    if (toggleHistory.isError) toggleHistory.reset();
                    if (next) {
                      setConfirmingHistory(true);
                    } else {
                      setConfirmingHistory(false);
                      toggleHistory.mutate(false);
                    }
                  }}
                />
              </div>
              {confirmingHistory && !publicHistoryEnabled && (
                <div
                  role="alertdialog"
                  aria-label="Confirm public version history"
                  data-testid="public-history-confirm"
                  className="flex flex-col gap-2 rounded-lg border border-border/80 bg-[color-mix(in_oklab,var(--foreground)_4%,transparent)] p-3 text-[12px]"
                >
                  <p className={cn("leading-relaxed", statusInkClass("attention"))}>
                    Older versions may contain text you later edited or removed, and copies saved by readers cannot be recalled even if you turn this off later.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <DialogButton
                      type="button"
                      disabled={toggleHistory.isPending}
                      onClick={() => setConfirmingHistory(false)}
                      className="h-7 min-w-0 px-2.5 text-[12px]"
                    >
                      Cancel
                    </DialogButton>
                    <DialogButton
                      type="button"
                      busy={toggleHistory.isPending}
                      onClick={() => toggleHistory.mutate(true)}
                      className="h-7 min-w-0 px-2.5 text-[12px]"
                    >
                      Make history public
                    </DialogButton>
                  </div>
                </div>
              )}
              {historyError && <p role="alert" className={cn(NOTE, statusInkClass("alert"))}>{historyError}</p>}
              </div>
            </>
          )}
          <p role="note" data-testid="page-share-public-warning" className={cn(NOTE, statusInkClass("attention"))}>
            {warningText}
          </p>
        </div>
      )}
    </>
  );
}
