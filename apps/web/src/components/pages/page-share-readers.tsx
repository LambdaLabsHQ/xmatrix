"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Globe, Link2, Lock, UserPlus, Users, X } from "lucide-react";
import { unifiedSharePath, type PageSharing, type PublicShareKind, type SpaceMember } from "@xmatrix/protocol";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { DialogButton } from "@/components/dashboard/centered-dialog-shell";
import { actionClass } from "@/components/ui/action-tone";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { statusInkClass } from "@/components/ui/status-tone";
import { siteAddressOrigin } from "@/lib/app-address";
import { pageApi } from "@/lib/pages/page-client";
import { buildAttributedShareUrl, buildPublicOgPreviewUrl, buildXIntentUrl } from "@/lib/pages/public-share-x";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { XBrandIcon } from "@/app/(en)/p/[spaceId]/[pageId]/public-page-engagement";
import { ShareFooter } from "./page-chrome";

export type ShareAccessLevel = "restricted" | "space" | "public";

/**
 * Who reads a page (pages-and-conversations.md §5.5), as Share shows it:
 * clean top email invite bar, one General Access row that unrolls in place,
 * quiet contextual lines without nested boxes, and a single Copy link footer.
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
  publicId, publicSlug, published, publicHistoryEnabled = false, loadingPublicId = false, rulesSlot, onChanged }: {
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
  /** Optional governance rules rendered above the footer divider. */
  rulesSlot?: ReactNode;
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
  const ownRestriction = state?.accessMode === "restricted";
  const effectiveRestricted = restricted || ownRestriction || Boolean(state?.restrictedBy);
  const resolvedPublished = (state?.published ?? effectivePublishedProp) && !effectiveRestricted;
  const resolvedPublicId = state?.publicId ?? effectivePublicIdProp;
  const resolvedPublicSlug = state?.publicSlug !== undefined ? state.publicSlug : effectivePublicSlugProp;
  const resolvedPublicHistory = (state?.publicHistoryEnabled ?? effectivePublicHistoryProp) && resolvedPublished && !effectiveRestricted;
  const accessLevel: ShareAccessLevel = effectiveRestricted ? "restricted" : resolvedPublished ? "public" : "space";

  const buildPageShareLink = (id: string | null, slug: string | null, pub: boolean) =>
    id
      ? `${siteAddressOrigin()}${unifiedSharePath("page", {
          publicId: id,
          publicSlug: slug,
          title: pageTitle,
          published: pub && !effectiveRestricted,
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
          const freshPublished = (fresh?.published ?? published) && !effectiveRestricted;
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
  const restrictedDetail = state?.restrictedBy
    ? `Restricted by “${state.restrictedBy.title}”`
    : "Only owners, admins, and members below";
  const spaceDetail = `Everyone in this Space · ${peopleDetail}`;
  const publicDetail = "Anyone with the link sees this page and every change to it";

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
    const nextPublicHistory = nextPublished && !effectiveRestricted && Boolean(updated.publicHistoryEnabled);
    const nextTag = pageShareSnapshotTag(effectiveRestricted, nextPublished, nextPublicSlug, nextPublicHistory);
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

  const selectAccessLevel = async (next: ShareAccessLevel) => {
    if (next === accessLevel) return;
    if (next === "restricted") {
      if (resolvedPublished) {
        await pageApi.publish(spaceId, pageId, token, false);
      }
      await pageApi.update(spaceId, pageId, token, { accessMode: "restricted" });
      await settle();
      return;
    }
    if (next === "space") {
      if (ownRestriction) {
        await pageApi.update(spaceId, pageId, token, { accessMode: "open" });
        if (state?.published) {
          await pageApi.publish(spaceId, pageId, token, false);
        }
        await settle();
        return;
      }
      const baseTag = snapshotTag;
      const result = await pageApi.publish(spaceId, pageId, token, false);
      settlePublication(baseTag, result.page);
      return;
    }
    if (ownRestriction) {
      await pageApi.update(spaceId, pageId, token, { accessMode: "open" });
    }
    const baseTag = snapshotTag;
    const result = await pageApi.publish(spaceId, pageId, token, true);
    settlePublication(baseTag, result.page);
  };

  const footer = (
    <ShareFooter
      text={shareLink}
      busy={waitingForPublicId}
      disabled={waitingForPublicId}
      onResolveText={resolveCopyLink}
      previewUrl={accessLevel === "public" ? `${shareLink}?preview=1` : null}
      previewTitle="Preview the public page"
    />
  );

  if (!admin) {
    const readOnlyOption: ShareAccessChoice<ShareAccessLevel> = accessLevel === "restricted"
      ? { value: "restricted", label: "Restricted", detail: restrictedDetail, icon: Lock }
      : accessLevel === "public"
        ? { value: "public", label: "Public", detail: publicDetail, icon: Globe }
        : { value: "space", label: "Space only", detail: spaceDetail, icon: Users };
    return (
      <>
        <ShareAccessList level={accessLevel} options={[readOnlyOption]} />
        {rulesSlot}
        {footer}
      </>
    );
  }

  const setAccess = (access: PageSharing["people"]) =>
    pageApi.update(spaceId, pageId, token, { access: access.map(({ userId: id, access: level }) => ({ userId: id, access: level })) })
      .then(() => settle());

  const inheritedRestriction = Boolean(state?.restrictedBy);
  return (
    <>
      <ShareGuestBar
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
      <ShareAccessList
        level={accessLevel}
        failureAction="Couldn't change who can read this page"
        options={[
          {
            value: "restricted",
            label: "Restricted",
            detail: restrictedDetail,
            icon: Lock,
            disabled: !state,
            body: state && ownRestriction ? <SharePeople sharing={state} members={members} onChange={setAccess} /> : null,
          },
          {
            value: "space",
            label: "Space only",
            detail: spaceDetail,
            icon: Users,
            disabled: !state || inheritedRestriction,
          },
          {
            value: "public",
            label: "Public",
            detail: publicDetail,
            icon: Globe,
            disabled: !state || inheritedRestriction,
            body: accessLevel === "public" ? (
              <SharePublicRows
                publicLink={shareLink}
                publicId={resolvedPublicId}
                publicSlug={resolvedPublicSlug}
                publicHistoryEnabled={resolvedPublicHistory}
                shareTitle={pageTitle}
                shareKind="page"
                openTitle="Preview the public page"
                failureAction="Couldn't change who can read this page"
                onSaveSlug={(slug) => {
                  const baseTag = snapshotTag;
                  return pageApi.setPublicSlug(spaceId, pageId, token, slug).then((result) => settlePublication(baseTag, result.page));
                }}
                onTogglePublicHistory={(enabled) => {
                  const baseTag = snapshotTag;
                  return pageApi.setPublicHistory(spaceId, pageId, token, enabled).then((result) => settlePublication(baseTag, result.page));
                }}
              />
            ) : null,
          },
        ]}
        onChange={selectAccessLevel}
      />
      {rulesSlot}
      {footer}
    </>
  );
}

/** A clean flat line inside Share lists. */
const LINE = "flex h-8 items-center gap-2 text-[13px]";
/** A flat field capsule: clean, quiet, no glass rim noise. */
const FIELD = "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full px-3 text-[13px]";
/** A quiet round action at a line's end. */
const QUIET = "flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-50";
const FLAT_FIELD = { "--app-glass-edge": "0 0 transparent", "--app-liquid-meniscus-top": "transparent",
  "--app-liquid-control-bg": "color-mix(in oklab, var(--foreground) 6%, transparent)" } as CSSProperties;

export interface ShareAccessChoice<T extends ShareAccessLevel> {
  readonly value: T;
  readonly label: string;
  readonly detail: string;
  readonly icon: typeof Lock;
  readonly disabled?: boolean;
  /** Optional contextual sub-rows rendered directly below this choice when active. */
  readonly body?: ReactNode;
}

/**
 * Direct 1-click access list (zero dropdown, zero nested boxes):
 * the active level is softly tinted with a checkmark; inactive levels switch in one click.
 */
export function ShareAccessList<T extends ShareAccessLevel>({
  level,
  options,
  failureAction,
  onChange,
}: {
  readonly level: T;
  readonly options: readonly ShareAccessChoice<T>[];
  readonly failureAction?: Parameters<typeof userErrorMessage>[1];
  readonly onChange?: (next: T) => Promise<void>;
}) {
  const change = useMutation({
    mutationFn: (next: T) => (onChange ? onChange(next) : Promise.resolve()),
  });
  const interactive = Boolean(onChange && options.length > 1);
  const error = change.error && failureAction ? userErrorMessage(change.error, failureAction) : null;

  return (
    <div
      role={interactive ? "radiogroup" : undefined}
      aria-label={interactive ? "Access level" : undefined}
      data-testid="share-access-list"
      className="flex flex-col gap-1"
    >
      {options.map((option) => {
        const Icon = option.icon;
        const active = option.value === level;
        const publicActive = active && option.value === "public";
        const iconTone = publicActive
          ? "bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_14%,transparent)] text-[var(--m-ink-attention,var(--foreground))]"
          : active
            ? "bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)] text-foreground"
            : "bg-transparent text-muted-foreground";
        const rowContent = (
          <>
            <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full transition-colors", iconTone)}>
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className={cn("block text-[13.5px]", active ? "font-semibold text-foreground" : "font-medium text-foreground/80")}>
                {option.label}
              </span>
              <span
                role={publicActive ? "note" : undefined}
                data-testid={publicActive ? "page-share-public-warning" : undefined}
                className={cn(
                  "mt-0.5 block text-[12px] leading-snug",
                  publicActive ? statusInkClass("attention") : "text-muted-foreground",
                )}
              >
                {option.detail}
              </span>
            </span>
            {active && <Check className="size-4 shrink-0 text-foreground" aria-hidden="true" />}
          </>
        );
        return (
          <div key={option.value}>
            {interactive ? (
              <button
                type="button"
                role="radio"
                aria-checked={active}
                disabled={Boolean(option.disabled) || change.isPending}
                onClick={() => {
                  if (active) return;
                  if (change.isError) change.reset();
                  change.mutate(option.value);
                }}
                className={cn(
                  "-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2.5 py-2 transition-colors",
                  active
                    ? "bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)]"
                    : "hover:bg-[color-mix(in_oklab,var(--foreground)_3.5%,transparent)]",
                  option.disabled && !active && "opacity-45 cursor-not-allowed",
                )}
              >
                {rowContent}
              </button>
            ) : (
              <div className="-mx-2 flex items-center gap-3 rounded-xl bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] px-2.5 py-2">
                {rowContent}
              </div>
            )}
            {active && option.body}
          </div>
        );
      })}
      {error && <p role="alert" className={cn("mt-1 pl-11 text-[12px]", statusInkClass("alert"))}>{error}</p>}
    </div>
  );
}

/** Flat member list directly under Restricted — no nested box. */
function SharePeople({ sharing, members, onChange }: {
  sharing: PageSharing; members: readonly SpaceMember[];
  onChange: (people: PageSharing["people"]) => Promise<void>;
}) {
  const change = useMutation({ mutationFn: onChange });
  const [adding, setAdding] = useState(false);
  const error = change.error ? userErrorMessage(change.error, "Couldn't change who can read this page") : null;
  const given = new Set(sharing.people.map((person) => person.userId));
  const addable = members.filter((member) => !given.has(member.userId) && member.role !== "owner" && member.role !== "admin");
  const name = (member: SpaceMember) => member.name || member.email || member.userId;
  return (
    <div className="mt-1.5 mb-1 flex flex-col gap-0.5 pl-11" data-testid="page-share-people">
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
              className={cn(LINE, "-mx-2 rounded-lg px-2 text-left hover:bg-foreground/5")}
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
      {error && <p role="alert" className={cn("text-[12px]", statusInkClass("alert"))}>{error}</p>}
    </div>
  );
}

/**
 * Clean top email-invite bar (Figma / Google Docs pattern): no icon, no heading, no subtitle.
 * Invited external guests list cleanly underneath only when present.
 */
export function ShareGuestBar({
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
    <div className="mb-4 flex flex-col gap-2" data-testid="page-share-guests">
      <form className="flex items-center gap-2" onSubmit={submit}>
        <Input type="text" inputMode="email" autoComplete="off" value={draft} placeholder="Invite by email…"
          aria-label="Share with an email address" className={cn(FIELD, "h-9")}
          style={FLAT_FIELD}
          disabled={!ready || add.isPending} onChange={(event) => setDraft(event.target.value)} />
        <DialogButton type="submit" busy={add.isPending} disabled={!ready || !draft.trim()}
          className="h-9 min-w-0 shrink-0 px-3.5 text-[13px]">Invite</DialogButton>
      </form>
      {guests.length > 0 && (
        <div className="flex flex-col gap-0.5 pt-0.5">
          {guests.map((guest) => (
            <div key={guest.email} className={LINE}>
              <span className="min-w-0 flex-1 truncate text-foreground">{guest.email}</span>
              <span className="shrink-0 text-[12px] text-muted-foreground">
                {guest.openedAt ? `Opened ${formatRelativeAge(guest.openedAt)}` : "Not opened yet"}
              </span>
              <button type="button" className={QUIET} disabled={remove.isPending || !ready}
                aria-label={`Stop sharing with ${guest.email}`} onClick={() => remove.mutate(guest.email)}>
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {failed.length > 0 && (
        <p role="status" className={cn("text-[12px]", statusInkClass("alert"))}>
          Shared, but the email to {failed.map((item) => item.email).join(", ")} did not go out. Use Copy link below to send it directly.
        </p>
      )}
      {error && <p role="alert" className={cn("text-[12px]", statusInkClass("alert"))}>{error}</p>}
    </div>
  );
}

/** Flat, borderless contextual rows shown directly under Public — zero nested boxes. */
export function SharePublicRows({
  publicLink,
  publicId,
  publicSlug,
  publicHistoryEnabled = false,
  shareTitle = "",
  shareKind = "page",
  openTitle,
  failureAction,
  onSaveSlug,
  onTogglePublicHistory,
}: {
  readonly publicLink: string;
  readonly publicId?: string | null;
  readonly publicSlug?: string | null;
  readonly publicHistoryEnabled?: boolean;
  readonly shareTitle?: string;
  readonly shareKind?: PublicShareKind;
  readonly openTitle: string;
  readonly failureAction: Parameters<typeof userErrorMessage>[1];
  readonly onSaveSlug?: (slug: string | null) => Promise<void>;
  readonly onTogglePublicHistory?: (enabled: boolean) => Promise<void>;
}) {
  const [slugDraft, setSlugDraft] = useState(publicSlug ?? "");
  const [confirmingHistory, setConfirmingHistory] = useState(false);
  const [copiedXLink, setCopiedXLink] = useState(false);
  const [ogFallback, setOgFallback] = useState(false);
  useEffect(() => {
    setSlugDraft(publicSlug ?? "");
  }, [publicSlug]);
  useEffect(() => {
    setOgFallback(false);
  }, [publicId, publicLink]);
  useEffect(() => {
    if (publicHistoryEnabled) {
      setConfirmingHistory(false);
    }
  }, [publicHistoryEnabled]);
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
  const xIntentHref = buildXIntentUrl({
    canonicalUrl: publicLink,
    title: shareTitle || "xMatrix",
    content: "share_dialog",
  });
  const xReplyLink = buildAttributedShareUrl(publicLink, { content: "share_dialog_copy" });
  const ogPreviewUrl = ogFallback ? "/brand/xmatrix-share-card.jpg" : buildPublicOgPreviewUrl(publicLink, shareKind, publicId);
  return (
    <div className="mt-2 mb-1 flex flex-col gap-2 pl-11">
      <a
        href={`${publicLink}?preview=1`}
        target="_blank"
        rel="noreferrer"
        title={openTitle}
        className="inline-flex min-w-0 items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <span className="min-w-0 truncate">{publicLink.replace(/^https?:\/\//u, "")}</span>
        <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden="true" />
      </a>
      {ogPreviewUrl && (
        <div
          data-testid="share-x-card-preview"
          className="overflow-hidden rounded-xl border border-foreground/10 bg-foreground/[0.02]"
        >
          <div className="relative aspect-[1200/630] w-full overflow-hidden bg-foreground/[0.04]">
            <img
              src={ogPreviewUrl}
              alt={shareTitle ? `${shareTitle} X preview` : "X card preview"}
              loading="lazy"
              onError={() => setOgFallback(true)}
              className="size-full object-cover"
            />
            <span className="pointer-events-none absolute bottom-1.5 left-2 rounded-md bg-black/65 px-1.5 py-0.5 text-[10.5px] font-medium text-white">
              {publicLink.replace(/^https?:\/\//u, "").split("/")[0] || "xmatrix.page"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1.5">
            <a
              href={xIntentHref}
              target="_blank"
              rel="noreferrer"
              data-testid="share-post-on-x"
              className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground px-2.5 text-[12px] font-semibold text-background transition-opacity hover:opacity-90"
            >
              <XBrandIcon className="size-3" />
              <span>Share on X</span>
            </a>
            <button
              type="button"
              data-testid="share-copy-x-link"
              onClick={() => {
                void navigator.clipboard?.writeText(xReplyLink).then(() => {
                  setCopiedXLink(true);
                  window.setTimeout(() => setCopiedXLink(false), 1500);
                }).catch(() => {});
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/[0.06] px-2.5 text-[12px] font-medium text-foreground transition-colors hover:bg-foreground/[0.11]"
            >
              {copiedXLink ? <Check className="size-3" /> : <Link2 className="size-3" />}
              <span>{copiedXLink ? "Copied" : "X link"}</span>
            </button>
          </div>
        </div>
      )}
      {publicId && onSaveSlug && (
        <form className="flex items-center gap-2" onSubmit={submitSlug}>
          <span className="shrink-0 text-[12px] text-muted-foreground">Slug</span>
          <Input
            type="text"
            autoComplete="off"
            value={slugDraft}
            maxLength={64}
            placeholder="optional"
            aria-label="Custom URL slug"
            className={FIELD}
            style={FLAT_FIELD}
            disabled={saveSlug.isPending}
            onChange={(event) => {
              if (saveSlug.isError) saveSlug.reset();
              setSlugDraft(event.target.value);
            }}
          />
          {slugChanged && (
            <DialogButton
              type="submit"
              busy={saveSlug.isPending}
              className="h-8 min-w-0 shrink-0 px-3 text-[12.5px]"
            >
              Save
            </DialogButton>
          )}
        </form>
      )}
      {slugError && <p role="alert" className={cn("text-[12px]", statusInkClass("alert"))}>{slugError}</p>}
      {onTogglePublicHistory && (
        <div className="flex flex-col gap-2 pt-0.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-foreground">Show version history publicly</span>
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
              className="flex flex-col gap-2 rounded-xl bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] p-3 text-[12px]"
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
          {historyError && <p role="alert" className={cn("text-[12px]", statusInkClass("alert"))}>{historyError}</p>}
        </div>
      )}
    </div>
  );
}
