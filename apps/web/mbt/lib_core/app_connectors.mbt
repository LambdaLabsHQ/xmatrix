///| App connector agent use-case catalog, list ordering, and state/category grouping.

///|
pub(all) struct MbtConnectorListItem {
  id : String
  name : String
  status : String
  kind : String
}

///|
pub(all) struct MbtConnectionStatus {
  providerId : String
  status : String
}

///|
pub(all) struct MbtConnectorCategoryIndices {
  title : String
  indices : FixedArray[Int]
}

///|
pub(all) struct MbtConnectorGroupIndices {
  title : String
  indices : FixedArray[Int]
  hasCategories : Bool
  categories : FixedArray[MbtConnectorCategoryIndices]
}

///|
#export_name("getConnectorAgentUseCases")
pub fn get_connector_agent_use_cases(provider_id : String) -> FixedArray[String] {
  match provider_id {
    "space" => ["Follow open Flow activity in this Space."]
    "x" => [
      "Connect company and personal accounts through separate authorizations.",
      "Read posts and timelines with results visible in the calling Channel.",
      "Publish from an explicitly selected account under the app permission; quote posts require X Enterprise API access.",
    ]
    "github" => [
      "Dispatch issue triage to a channel-local agent instance.",
      "Keep PR review comments and CI failures attached to the same work session.",
      "Preserve GitHub tokens in secret stores instead of channel text.",
    ]
    "webhook" => [
      "Route deploy, CI, and monitor notifications into the channel where agents work.",
      "Start a program on a page when an internal system reports an event.",
    ]
    "sentry" => [
      "Hand a new or regressed error to an agent in the channel that owns the service.",
      "Keep the alert, the fix, and the pull request in one conversation.",
    ]
    "linear" => [
      "Read a Linear issue's context, then create an issue or comment with the result.",
      "See status changes without leaving the conversation.",
    ]
    "pagerduty" => [
      "Open the incident conversation the moment PagerDuty triggers.",
      "Let agents gather context while humans acknowledge and resolve.",
    ]
    "gitlab" => [
      "Read a GitLab issue or merge request's context, then comment with the result.",
      "Hand a failed pipeline to an agent in the same channel.",
    ]
    "slack" => [
      "Let people stay in Slack while their messages reach the agents' channel.",
      "Bring a Slack thread's context to an agent without copy and paste.",
    ]
    "jira" => [
      "Pick up Jira issues and comments in the channel where agents work on them.",
    ]
    "vercel" => [
      "See failed and finished deployments where agents can act on them.",
    ]
    "cloudflare" => [
      "Wake agents when Cloudflare alerts fire, with Workers logs, deployments, and rollback at hand.",
    ]
    "gcp" => [
      "Read project cost reports and analyze exported credits/net spend by month, service or SKU.",
      "Investigate Google Cloud alerts using project resources, Cloud Run status, logs and metrics.",
      "Keep GCP credentials in the Space while IAM and the app permission control access.",
    ]
    "feishu" => [
      "Let people stay in Feishu while their messages reach the agents' channel.",
    ]
    "discord" => [
      "Post agent results and release notes into a Discord community channel.",
    ]
    "notion" => [
      "Read an authorized requirements page before writing a plan or results back.",
      "Let agents write findings and plans into Notion pages your team already reads.",
    ]
    "google" => [
      "Read table ranges and write structured results back as explicit RAW values.",
      "Read app-authorized Google Docs as task context.",
      "Create documents and append plans or results where your team works.",
      "Keep file access limited to documents created by or explicitly opened with xMatrix.",
    ]
    "googlesearchconsole" => [
      "Pull clicks, impressions, CTR and ranking for every site the connected Google account manages.",
      "Verify site ownership, manage properties and sitemaps, and inspect search performance.",
      "Run a program on a schedule that reports search traffic changes into the channel.",
    ]
    "bingwebmaster" => [
      "Read Bing clicks, impressions, top queries, top pages and crawl errors next to Search Console.",
      "Submit changed URLs or a sitemap to Bing, or push them to every IndexNow engine at once.",
    ]
    "googleadsense" => [
      "Read daily AdSense earnings, page views, RPM and viewability by site, ad format, ad unit, country or page.",
      "Check ad units, payments, alerts and policy issues without opening AdSense.",
      "Let a program on a schedule track each site's revenue next to its search traffic.",
    ]
    "googleadmob" => [
      "Read daily AdMob network and mediation earnings, impressions, eCPM, match rate and show rate by app, ad unit, format, platform or country.",
      "Inspect apps, approval state, ad units and mediation setup without opening AdMob.",
      "Let a program on a schedule track each mobile app's ad revenue next to Play Console and App Store Connect installs.",
    ]
    "googleanalytics" => [
      "Read sessions, users, key events, and linked Search Console organic clicks/impressions/CTR by landing page, country or device.",
      "Inspect live GA4 Data API metadata and run custom reports alongside Search Console Generative AI metrics.",
    ]
    "googleads" => [
      "Create paused advertising campaigns, budgets, creatives and targeting, then enable or pause them under the app permission.",
      "Read spend and conversions for the selected advertiser and use them to adjust future campaigns.",
    ]
    "googlebusinessprofile" => [
      "Read each location's search and Maps views, website clicks, calls and direction requests.",
      "Read new reviews and post a reply once a Space admin allows it in the channel.",
    ]
    "googleplay" => [
      "Release an Android build from a channel: upload the app bundle, roll it out to internal, closed or production testing and commit.",
      "Manage testers, store listings, subscriptions and base plans, and read reviews and purchases without opening Play Console.",
    ]
    "pagespeed" => [
      "Run a Lighthouse audit on a page and list its scores, lab metrics and failing SEO and performance checks.",
      "Read real-user Core Web Vitals for a page or origin from the Chrome UX Report.",
    ]
    "yandexwebmaster" => [
      "Read a site's Yandex quality index, indexed pages, site problems and top queries.",
      "Queue a changed page for Yandex recrawl.",
    ]
    "googlecalendar" => [
      "Check who is free and find a time before an agent proposes a meeting.",
      "Read today's and this week's events as context for planning and follow-ups.",
      "Add, move or cancel an event once a Space admin allows it in the channel.",
    ]
    "gmail" => [
      "Find a sign-up or login verification email and open its link without leaving the agent.",
      "Read receipts, alerts and replies from the connected mailbox as task context.",
      "Send an email or reply in a thread, once a Space admin allows it in the channel.",
    ]
    "mail" => [
      "Connect NetEase, Tencent, Ali enterprise mail, iCloud, Fastmail or other IMAP/SMTP mailboxes with an app password.",
      "Search and read folders as task context; keep Gmail on the Gmail app for OAuth and thread search.",
      "Send or reply from that mailbox once a Space admin allows it in the channel.",
    ]
    "appstoreconnect" => [
      "Let an agent take an uploaded build to App Review: create the version, write the listing, attach the build and submit.",
      "Hear in the channel when App Review starts, rejects or approves, or when a build finishes processing.",
      "Receive TestFlight tester feedback and crash reports in real time, read crash logs, and drive automated fixes.",
      "Read new App Store reviews and publish replies.",
    ]
    "bitbucket" => ["Follow Bitbucket pull requests and builds alongside agents."]
    "circleci" => ["Hand a failed CircleCI workflow to an agent in the same channel."]
    "buildkite" => ["Hand a failed Buildkite build to an agent in the same channel."]
    "stripe" => ["Route failed payments and disputes to the channel that handles them."]
    "grafana" => [
      "Open the conversation when a Grafana alert fires, and close the loop when it resolves.",
    ]
    "opsgenie" => ["Open the incident conversation when Opsgenie creates an alert."]
    "netlify" => ["See failed and finished Netlify deploys where agents can act on them."]
    "telegram" => [
      "Let people stay in Telegram while their messages reach the agents' channel.",
    ]
    "teams" => [
      "Post agent results into the Microsoft Teams channel people already watch.",
    ]
    "googlechat" => ["Post agent results into a Google Chat space."]
    "dingtalk" => ["Post agent results into a DingTalk group."]
    "openconnector" => [
      "Reach the long tail of SaaS actions through your own OpenConnector runtime.",
      "Give agents one policy-governed tool for thousands of provider actions.",
    ]
    "wecom" => ["Post agent results into a WeCom group."]
    _ => []
  }
}

///|
fn connector_group_rank(
  status : String,
  conn_status : String?,
) -> Int {
  match conn_status {
    Some("error") => 0
    Some("configured") => 1
    Some(s) if s.length() > 0 => 2
    _ => if status == "available" { 3 } else { 4 }
  }
}

///|
fn compare_name_ci(a : String, b : String) -> Int {
  let la = to_lower_ascii(a)
  let lb = to_lower_ascii(b)
  let min_len = if la.length() < lb.length() { la.length() } else { lb.length() }
  for i in 0..<min_len {
    let ca = la.code_unit_at(i).to_int()
    let cb = lb.code_unit_at(i).to_int()
    if ca != cb {
      return ca - cb
    }
  }
  la.length() - lb.length()
}

///|
fn build_status_map(
  connections : FixedArray[MbtConnectionStatus],
) -> Map[String, String] {
  let map : Map[String, String] = Map([])
  for conn in connections {
    map.set(conn.providerId, conn.status)
  }
  map
}

///|
fn order_indices_internal(
  connectors : FixedArray[MbtConnectorListItem],
  status_by_provider : Map[String, String],
) -> Array[Int] {
  let count = connectors.length()
  let indices : Array[Int] = []
  for i in 0..<count {
    indices.push(i)
  }
  indices.sort_by(fn(left_idx, right_idx) {
    let left = connectors[left_idx]
    let right = connectors[right_idx]
    let g_diff = connector_group_rank(
        left.status,
        status_by_provider.get(left.id),
      ) -
      connector_group_rank(right.status, status_by_provider.get(right.id))
    if g_diff != 0 {
      g_diff
    } else {
      let name_diff = compare_name_ci(left.name, right.name)
      if name_diff != 0 {
        name_diff
      } else {
        left_idx - right_idx
      }
    }
  })
  indices
}

///|
#export_name("orderConnectorIndices")
pub fn order_connector_indices(
  connectors : FixedArray[MbtConnectorListItem],
  connections : FixedArray[MbtConnectionStatus],
) -> FixedArray[Int] {
  let status_by_provider = build_status_map(connections)
  FixedArray::from_array(order_indices_internal(connectors, status_by_provider))
}

///|
fn category_matches_kind(category_idx : Int, kind : String) -> Bool {
  match category_idx {
    0 => kind == "code-host" || kind == "ci"
    1 => kind == "chat"
    2 => kind == "issue-tracker" || kind == "incident"
    3 => kind == "deploy"
    4 => kind == "observability"
    5 => kind == "docs"
    _ => kind == "billing" || kind == "gateway" || kind == "webhook"
  }
}

///|
fn category_title(category_idx : Int) -> String {
  match category_idx {
    0 => "Code & CI"
    1 => "Chat"
    2 => "Issues & incidents"
    3 => "Ship & deploy"
    4 => "Analytics & monitoring"
    5 => "Docs & mail"
    _ => "More"
  }
}

///|
#export_name("groupConnectorIndices")
pub fn group_connector_indices(
  connectors : FixedArray[MbtConnectorListItem],
  connections : FixedArray[MbtConnectionStatus],
) -> FixedArray[MbtConnectorGroupIndices] {
  let status_by_provider = build_status_map(connections)
  let ordered = order_indices_internal(connectors, status_by_provider)
  let needs_attention : Array[Int] = []
  let connected : Array[Int] = []
  let disconnected : Array[Int] = []
  let unconnected : Array[Int] = []
  let coming_soon : Array[Int] = []
  for idx in ordered {
    let c = connectors[idx]
    match status_by_provider.get(c.id) {
      Some("error") => needs_attention.push(idx)
      Some("configured") => connected.push(idx)
      Some(s) if s.length() > 0 => disconnected.push(idx)
      _ =>
        if c.status == "available" {
          unconnected.push(idx)
        } else {
          coming_soon.push(idx)
        }
    }
  }
  let groups : Array[MbtConnectorGroupIndices] = []
  let empty_cats : FixedArray[MbtConnectorCategoryIndices] = []
  if needs_attention.length() > 0 {
    groups.push({
      title: "Needs attention",
      indices: FixedArray::from_array(needs_attention),
      hasCategories: false,
      categories: empty_cats,
    })
  }
  if connected.length() > 0 {
    groups.push({
      title: "Connected",
      indices: FixedArray::from_array(connected),
      hasCategories: false,
      categories: empty_cats,
    })
  }
  if disconnected.length() > 0 {
    groups.push({
      title: "Disconnected",
      indices: FixedArray::from_array(disconnected),
      hasCategories: false,
      categories: empty_cats,
    })
  }
  if unconnected.length() > 0 {
    let cats : Array[MbtConnectorCategoryIndices] = []
    for cat_idx in 0..<7 {
      let bucket : Array[Int] = []
      for idx in unconnected {
        if category_matches_kind(cat_idx, connectors[idx].kind) {
          bucket.push(idx)
        }
      }
      if bucket.length() > 0 {
        cats.push({
          title: category_title(cat_idx),
          indices: FixedArray::from_array(bucket),
        })
      }
    }
    groups.push({
      title: "Not connected",
      indices: FixedArray::from_array(unconnected),
      hasCategories: true,
      categories: FixedArray::from_array(cats),
    })
  }
  if coming_soon.length() > 0 {
    groups.push({
      title: "Coming soon",
      indices: FixedArray::from_array(coming_soon),
      hasCategories: false,
      categories: empty_cats,
    })
  }
  FixedArray::from_array(groups)
}
