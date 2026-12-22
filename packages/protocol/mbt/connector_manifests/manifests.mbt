///|
let sentry_scopes_base : FixedArray[String] = [
  "event:read", "event:write", "org:read", "project:read",
]

///|
let sentry_scopes_project_write : FixedArray[String] = [
  "event:read", "event:write", "org:read", "project:read", "project:write", "team:read",
]

///|
let sentry_scopes_project_admin : FixedArray[String] = [
  "event:read", "event:write", "org:read", "project:admin", "project:read", "project:write",
  "team:read",
]

///|
#export_name("sentryPublicIntegrationScopes")
pub fn sentry_public_integration_scopes() -> FixedArray[String] {
  sentry_scopes_base
}

///|
#export_name("sentryPublicIntegrationProjectWriteScopes")
pub fn sentry_public_integration_project_write_scopes() -> FixedArray[String] {
  sentry_scopes_project_write
}

///|
#export_name("sentryPublicIntegrationProjectAdminScopes")
pub fn sentry_public_integration_project_admin_scopes() -> FixedArray[String] {
  sentry_scopes_project_admin
}

///|
fn compare_utf16_strings(a : String, b : String) -> Int {
  let la = a.length()
  let lb = b.length()
  let min_len = if la < lb { la } else { lb }
  for i = 0; i < min_len; i = i + 1 {
    let ca = a.code_unit_at(i).to_int()
    let cb = b.code_unit_at(i).to_int()
    if ca != cb {
      return ca - cb
    }
  }
  la - lb
}

///|
fn split_space_non_empty(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut start = 0
  for i = 0; i <= len; i = i + 1 {
    if i == len || s.code_unit_at(i).to_int() == 0x20 {
      if i > start {
        out.push(slice_str(s, start, i))
      }
      start = i + 1
    }
  }
  out
}

///|
fn match_sorted_scope_set(
  sorted : Array[String],
  allowed : FixedArray[String],
) -> String? {
  if sorted.length() != allowed.length() {
    return None
  }
  let buf = StringBuilder()
  for i = 0; i < allowed.length(); i = i + 1 {
    if sorted[i] != allowed[i] {
      return None
    }
    if i > 0 {
      buf.write_char(' ')
    }
    buf.write_string(allowed[i])
  }
  Some(buf.to_string())
}

///|
#export_name("normalizeSentryPublicIntegrationScopesJson")
pub fn normalize_sentry_public_integration_scopes_json(
  rawJson : String,
) -> String? {
  let list : Array[String] = match parse_wrapped_json(rawJson) {
    Some(String(s)) => split_space_non_empty(s)
    Some(Array(items)) => {
      let arr : Array[String] = []
      for item in items {
        match item {
          String(s) => arr.push(s)
          _ => return None
        }
      }
      arr
    }
    _ => return None
  }
  // Insertion sort (scope lists are tiny, <= 10 elements).
  for i = 1; i < list.length(); i = i + 1 {
    let key = list[i]
    let mut j = i - 1
    while j >= 0 && compare_utf16_strings(list[j], key) > 0 {
      list[j + 1] = list[j]
      j = j - 1
    }
    list[j + 1] = key
  }
  let allowed_sets : FixedArray[FixedArray[String]] = [
    sentry_scopes_base, sentry_scopes_project_write, sentry_scopes_project_admin,
  ]
  for allowed in allowed_sets {
    match match_sorted_scope_set(list, allowed) {
      Some(joined) => return Some(joined)
      None => ()
    }
  }
  None
}

///|
let github_repo_features_list : FixedArray[String] = [
  "issues", "pulls", "comments", "reviews", "commits", "checks", "status", "releases",
  "code-scanning",
]

///|
let github_default_repo_features_list : FixedArray[String] = [
  "issues", "comments",
]

///|
#export_name("githubRepositoryFeatures")
pub fn github_repository_features() -> FixedArray[String] {
  github_repo_features_list
}

///|
#export_name("githubDefaultRepositoryFeatures")
pub fn github_default_repository_features() -> FixedArray[String] {
  github_default_repo_features_list
}

///|
#export_name("githubRepositoryFeatureLabel")
pub fn github_repository_feature_label(feature : String) -> String? {
  if feature == "issues" {
    Some("Issues")
  } else if feature == "pulls" {
    Some("Pull requests")
  } else if feature == "comments" {
    Some("Comments")
  } else if feature == "reviews" {
    Some("Reviews")
  } else if feature == "commits" {
    Some("Commits")
  } else if feature == "checks" {
    Some("Checks")
  } else if feature == "status" {
    Some("Status & workflows")
  } else if feature == "releases" {
    Some("Releases")
  } else if feature == "code-scanning" {
    Some("Code scanning alerts")
  } else {
    None
  }
}

///|
#export_name("githubRequiredCapabilities")
pub fn github_required_capabilities(
  features : FixedArray[String],
) -> FixedArray[String] {
  let mut has_commits = false
  let mut has_issues = false
  let mut has_pulls = false
  let mut has_checks = false
  let mut has_scanning = false
  for f in features {
    if f == "commits" {
      has_commits = true
    } else if f == "issues" || f == "comments" {
      has_issues = true
    } else if f == "pulls" || f == "reviews" {
      has_pulls = true
    } else if f == "checks" {
      has_checks = true
    } else if f == "code-scanning" {
      has_scanning = true
    }
  }
  let out : Array[String] = []
  if has_commits {
    out.push("github.metadata.read")
  }
  if has_issues {
    out.push("github.issues.read")
  }
  if has_pulls {
    out.push("github.pull_requests.read")
  }
  if has_checks {
    out.push("github.checks.read")
  }
  if has_scanning {
    out.push("github.code_scanning.read")
  }
  FixedArray::from_array(out)
}

///|
fn github_org_arg(repo_delim : String) -> MbtCompletionArgument {
  {
    id: "github-organization",
    label: "GitHub owner or organization",
    source: "github-organizations",
    trailingDelimiter: Some("/"),
    next: Some({
      id: "github-repository",
      label: "GitHub repository",
      source: "github-repositories",
      trailingDelimiter: Some(repo_delim),
    }),
  }
}

///|
fn github_cap(
  id : String,
  label : String,
  description : String,
  scope : String,
) -> MbtConnectorAuthCapability {
  { id, label, description, scopes: [scope] }
}

///|
fn github_action(
  id : String,
  effect : String?,
  label : String,
  description : String,
  required_caps : FixedArray[String]?,
  arg : MbtCompletionArgument,
) -> MbtConnectorAction {
  {
    id,
    label,
    description,
    requiredCapabilities: required_caps,
    effect,
    resultPreview: None,
    usage: None,
    completion: Some({ trailingDelimiter: Some(":"), arguments: Some(arg) }),
  }
}

///|
fn build_github_connector_manifest() -> MbtConnectorManifest {
  let org_repo = github_org_arg(" ")
  let org_repo_ref = github_org_arg(":")
  {
    id: "github",
    builtIn: false,
    name: "GitHub",
    kind: "code-host",
    status: "available",
    description: "Route repository commits, issues, pull requests, checks, code scanning alerts, and release events into xMatrix channels.",
    defaultPermission: None,
    resultRetentionDays: None,
    resultPreview: None,
    auth: {
      authType: "oauth",
      scopes: [
        "metadata:read", "contents:read", "contents:write", "issues:read", "issues:write",
        "pull_requests:read", "pull_requests:write", "checks:read", "checks:write",
        "security_events:read", "actions:write", "workflows:write",
      ],
      secretRefs: [
        "GITHUB_APP_ID", "GITHUB_APP_CLIENT_ID", "GITHUB_APP_CLIENT_SECRET", "GITHUB_APP_PRIVATE_KEY",
        "GITHUB_WEBHOOK_SECRET",
      ],
      capabilities: Some([
        github_cap(
          "github.metadata.read",
          "Read code and repository metadata",
          "Resolve repositories and receive commit push updates without exposing installation tokens.",
          "metadata:read",
        ),
        github_cap(
          "github.contents.read",
          "Read repository contents",
          "Clone and fetch repository code with a short-lived, repository-scoped installation token.",
          "contents:read",
        ),
        github_cap(
          "github.contents.write",
          "Write repository contents",
          "Push branches with a short-lived, repository-scoped installation token.",
          "contents:write",
        ),
        github_cap(
          "github.issues.read",
          "Read issues",
          "Import GitHub issue details and receive issue comment updates.",
          "issues:read",
        ),
        github_cap(
          "github.issues.write",
          "Write issues",
          "Create approved GitHub issues and comments.",
          "issues:write",
        ),
        github_cap(
          "github.pull_requests.read",
          "Read pull requests",
          "Import pull request metadata and receive pull request review updates.",
          "pull_requests:read",
        ),
        github_cap(
          "github.pull_requests.write",
          "Write pull request comments",
          "Create approved comments on GitHub pull requests.",
          "pull_requests:write",
        ),
        github_cap(
          "github.checks.read",
          "Read checks",
          "Read check run and check suite status for subscribed pull requests.",
          "checks:read",
        ),
        github_cap(
          "github.checks.write",
          "Write checks",
          "Report agent review outcomes as check runs so a protected branch can require them.",
          "checks:write",
        ),
        github_cap(
          "github.code_scanning.read",
          "Read code scanning alerts",
          "Receive code scanning alert changes in subscribed channels.",
          "security_events:read",
        ),
        github_cap(
          "github.actions.write",
          "Run GitHub Actions workflows",
          "Rerun failed jobs or dispatch a named workflow with bounded typed inputs.",
          "actions:write",
        ),
        github_cap(
          "github.workflows.write",
          "Write workflow definitions",
          "Push changes to .github/workflows, which GitHub gates behind its own permission.",
          "workflows:write",
        ),
      ]),
    },
    connectionMetadata: Some([
      {
        id: "repository",
        label: "Default repository",
        description: "Repository used to resolve short issue references like #42.",
        required: false,
        placeholder: Some("owner/repo"),
        pattern: Some("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$"),
        valueType: None,
        maxItems: None,
        itemMaxLength: None,
      },
      {
        id: "installationId",
        label: "Installation reference",
        description: "Most recent opaque GitHub App installation reference (legacy single-value). Prefer installationIds.",
        required: false,
        placeholder: Some("github-installation-ref"),
        pattern: None,
        valueType: None,
        maxItems: None,
        itemMaxLength: None,
      },
      {
        id: "installationIds",
        label: "Installation references",
        description: "Bounded list of GitHub App installation ids (one User/Org account each). Not a comma-encoded string.",
        required: false,
        placeholder: Some("installation-id"),
        pattern: Some("^[A-Za-z0-9_-]+$"),
        valueType: Some("string-list"),
        maxItems: Some(32),
        itemMaxLength: Some(80),
      },
      {
        id: "actionsWorkflowIds",
        label: "Allowed workflow ids",
        description: "Workflow file names or numeric ids that the dispatch action may invoke.",
        required: false,
        placeholder: Some("release-request.yml"),
        pattern: Some("^(?:[1-9][0-9]*|[A-Za-z0-9_.-]+\\.ya?ml)$"),
        valueType: Some("string-list"),
        maxItems: Some(32),
        itemMaxLength: Some(128),
      },
    ]),
    oauth: None,
    credentials: None,
    events: None,
    actions: [
      github_action(
        "subscribe",
        Some("read"),
        "Subscribe repository, issue, or PR",
        "Link the current channel or thread to repository-wide commit, issue, and pull request updates, or to one issue or PR. Use all for every repository feature; each feature requires its matching read access. Add except:<login> to leave out one account's issues, pull requests and actions.",
        None,
        org_repo,
      ),
      github_action(
        "unsubscribe",
        None,
        "Unsubscribe repository, issue, or PR",
        "Remove the current channel or thread subscription for a GitHub repository, issue, or PR, remove selected features, or use all to remove every repository feature.",
        None,
        org_repo,
      ),
      github_action(
        "comment",
        Some("write"),
        "Comment on issue or PR",
        "Create a GitHub issue or pull request timeline comment.",
        None,
        org_repo_ref,
      ),
      github_action(
        "create_issue",
        Some("write"),
        "Create issue",
        "Create a GitHub issue in a configured repository.",
        None,
        org_repo,
      ),
      github_action(
        "close_issue",
        Some("write"),
        "Close issue or PR",
        "Close a GitHub issue or pull request.",
        None,
        org_repo_ref,
      ),
      github_action(
        "reopen_issue",
        Some("write"),
        "Reopen issue or PR",
        "Reopen a GitHub issue or pull request.",
        None,
        org_repo_ref,
      ),
      github_action(
        "review",
        Some("write"),
        "Review pull request",
        "Submit a GitHub pull request review.",
        None,
        org_repo_ref,
      ),
      github_action(
        "merge",
        Some("write"),
        "Merge pull request",
        "Merge a GitHub pull request with the connected GitHub App.",
        None,
        org_repo_ref,
      ),
      github_action(
        "rerun_failed_jobs",
        Some("write"),
        "Rerun failed workflow jobs",
        "Rerun only failed jobs in a numeric GitHub Actions run. Requires the GitHub App's Actions write permission.",
        Some(["github.actions.write"]),
        org_repo_ref,
      ),
      github_action(
        "dispatch_workflow",
        Some("write"),
        "Dispatch workflow",
        "Dispatch a named workflow at an explicit ref with optional bounded JSON inputs. Requires the GitHub App's Actions write permission.",
        Some(["github.actions.write"]),
        org_repo_ref,
      ),
    ],
  }
}

///|
fn build_space_connector_manifest() -> MbtConnectorManifest {
  {
    id: "space",
    builtIn: true,
    name: "Space",
    kind: "docs",
    status: "available",
    description: "Follow open Flows and open Memory Pages in this Space.",
    defaultPermission: Some("read"),
    resultRetentionDays: None,
    resultPreview: None,
    auth: { authType: "api-token", scopes: [], secretRefs: [], capabilities: None },
    connectionMetadata: None,
    oauth: None,
    credentials: Some([]),
    events: Some({
      ingressDisabled: true,
      singleSource: Some("flows"),
      source: {
        label: "Source",
        description: "Open Flows or Memory Pages",
        pattern: "^(?:flows|pages)$",
        placeholder: "flows",
      },
      features: [
        {
          id: "updates",
          label: "Updates",
          description: "New Flows, titles, summaries, and open Memory Page updates",
        },
      ],
      defaultFeatures: ["updates"],
    }),
    actions: [
      {
        id: "subscribe",
        label: "Subscribe source",
        description: "Post Space events for a source (or * for all) into the current channel.",
        requiredCapabilities: None,
        effect: None,
        resultPreview: None,
        usage: None,
        completion: Some({ trailingDelimiter: Some(":"), arguments: None }),
      },
      {
        id: "unsubscribe",
        label: "Unsubscribe source",
        description: "Stop posting Space events for a source into the current channel.",
        requiredCapabilities: None,
        effect: None,
        resultPreview: None,
        usage: None,
        completion: Some({ trailingDelimiter: Some(":"), arguments: None }),
      },
    ],
  }
}

///|
let cached_event_manifests : FixedArray[MbtConnectorManifest] = build_event_connector_manifests()

///|
fn build_app_connector_provider_manifests() -> FixedArray[MbtConnectorManifest] {
  let out : Array[MbtConnectorManifest] = [build_github_connector_manifest()]
  for m in cached_event_manifests {
    out.push(m)
  }
  FixedArray::from_array(out)
}

///|
let cached_provider_manifests : FixedArray[MbtConnectorManifest] = build_app_connector_provider_manifests()

///|
fn build_all_connector_manifests() -> FixedArray[MbtConnectorManifest] {
  let out : Array[MbtConnectorManifest] = []
  for m in cached_provider_manifests {
    out.push(m)
  }
  out.push(build_space_connector_manifest())
  FixedArray::from_array(out)
}

///|
let cached_all_manifests : FixedArray[MbtConnectorManifest] = build_all_connector_manifests()

///|
#export_name("eventConnectorManifests")
pub fn event_connector_manifests() -> FixedArray[MbtConnectorManifest] {
  cached_event_manifests
}

///|
#export_name("appConnectorProviderManifests")
pub fn app_connector_provider_manifests() -> FixedArray[MbtConnectorManifest] {
  cached_provider_manifests
}

///|
#export_name("spaceConnectorManifest")
pub fn space_connector_manifest() -> MbtConnectorManifest {
  build_space_connector_manifest()
}

///|
pub fn resolve_connector_result_preview(
  actionPreview : String?,
  manifestPreview : String?,
  actionEffect : String?,
) -> String {
  match actionPreview {
    Some(p) => p
    None =>
      match manifestPreview {
        Some(mp) => mp
        None => if actionEffect == Some("write") { "title" } else { "lines" }
      }
  }
}

///|
#export_name("connectorResultPreviewOf")
pub fn connector_result_preview_of(
  providerId : String,
  actionId : String,
) -> String {
  for manifest in cached_provider_manifests {
    if manifest.id == providerId {
      for action in manifest.actions {
        if action.id == actionId {
          return resolve_connector_result_preview(
            action.resultPreview,
            manifest.resultPreview,
            action.effect,
          )
        }
      }
      return resolve_connector_result_preview(
        None,
        manifest.resultPreview,
        None,
      )
    }
  }
  "lines"
}
