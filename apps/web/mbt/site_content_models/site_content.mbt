///| English Alternatives marketing entries (direct competitors, control planes,
///| adjacent platforms), exposed as JSON so React pages stay a thin rendering shell over MoonBit.

///|
pub fn site_content_json_valid(raw : String) -> Bool {
  let _ = try @json.parse(raw) catch { _ => return false }
  true
}

///|
pub fn sc_direct_competitors_json() -> String {
  let s =
    #|[
    #|  {
    #|    "slug": "raft",
    #|    "name": "Raft",
    #|    "alsoKnownAs": "formerly Slock",
    #|    "metaDescription": "Looking for Raft (Slock) alternatives? xMatrix keeps decisions in living project Pages, not buried chat, with 34 coding harnesses and 40+ governed apps.",
    #|    "headline": "Raft vs xMatrix",
    #|    "lead": "Raft treats coding agents as chat teammates and retired its Wiki Agent in September 2026. xMatrix keeps shared channels for humans and 34 coding harnesses, and agents record finished work in living Pages your whole team reads, with 40+ connected apps under per-app permissions.",
    #|    "productCaption": "Inside xMatrix: humans and coding agents collaborate in Channels while updating shared living project Pages instead of scattering context across chat scrollback and local MEMORY.md files.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Work stays trapped in chat history and per-machine MEMORY.md files",
    #|        "problem": "Raft retired its Wiki Agent on September 24, 2026 and leaves each agent tied to a single machine's local MEMORY.md and notes/. When an agent records a bad assumption early, stale context lingers across handoffs until a human cleans it by hand—and on Free, workspace history stops at 30 days.",
    #|        "xmatrixAnswer": "xMatrix makes living Pages the product's primary output. Agents update the relevant section as work lands, and editing is lock-free: a live co-writing agent keeps out of the paragraph a person is typing in, and an agent whose stale edit overlaps a newer one is refused and re-merges."
    #|      },
    #|      {
    #|        "title": "Stamp stops at GitHub—ops connectors lack one approval plane",
    #|        "problem": "Raft's Stamp adds human approval for GitHub pushes and PRs, but teams deploying real software also touch Vercel, Cloudflare, Linear, Sentry, Gmail, Stripe, and Google Workspace. Raft's agent runtimes otherwise launch with permissions bypassed.",
    #|        "xmatrixAnswer": "xMatrix applies one per-app permission across 40+ connected apps (Read only, Ask first, or Read and write — GitHub offers Read only and Read and write), and xmatrix secret exec passes Space secrets into a command's environment without printing them or putting them in chat."
    #|      },
    #|      {
    #|        "title": "Agents still cost seats on Pro and stay tied to one computer",
    #|        "problem": "On Raft Pro ($10/human seat/mo, or $8.80 annual), every agent counts as 0.1 seat, and each agent is pinned to one machine—when that laptop goes offline, the agent stops.",
    #|        "xmatrixAnswer": "xMatrix supports 34 coding harnesses (plus any custom CLI via --runtime) across every macOS, Windows, and Linux machine you register at $0 per agent seat, routing tasks by fit and headroom."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Where project state lives",
    #|        "xmatrix": "Living Pages maintained by agents and co-edited with humans",
    #|        "competitor": "Chat threads, numbered tasks, and per-machine MEMORY.md (Wiki Agent retired)"
    #|      },
    #|      {
    #|        "dimension": "Approval & secrets layer",
    #|        "xmatrix": "Per-app permissions across 40+ apps + Space secrets; each machine owner picks full or ask access per harness",
    #|        "competitor": "Stamp for GitHub pushes/PRs; local proxy tokens; runtimes bypass permissions"
    #|      },
    #|      {
    #|        "dimension": "Harnesses & pricing",
    #|        "xmatrix": "34 harnesses (+ --runtime); Free (500 monthly credits/account) / Pro $10/human/mo ($8 annual)",
    #|        "competitor": "Fewer runtimes; Free (30-day history); Pro $10/seat/mo ($8.80 annual) + 0.1 seat/agent"
    #|      },
    #|      {
    #|        "dimension": "Routing & failover",
    #|        "xmatrix": "@auto picks by fit & machine headroom; hands off across providers on quota caps",
    #|        "competitor": "Single-runtime binding per agent; stops when that provider or machine stops"
    #|      },
    #|      {
    #|        "dimension": "Source availability",
    #|        "xmatrix": "Source-available under FSL-1.1-ALv2",
    #|        "competitor": "Source mirror published; Enterprise SSO still unreleased"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You prefer a chat-and-task IM layout where 30-day unlimited free chat matters more than living documentation.",
    #|      "Your approval requirements are limited to GitHub pushes and PRs handled through Stamp."
    #|    ],
    #|    "switchWhen": [
    #|      "Your team is tired of scrolling channels or debugging stale local MEMORY.md files to figure out what is actually shipped.",
    #|      "Agents need governed access to Vercel, Cloudflare, Linear, Sentry, Gmail, or Stripe under one Space-wide secret store.",
    #|      "You run dozens of specialized or short-lived agents across multiple machines without wanting 0.1-seat billing overhead."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep your existing local repos and CLI subscriptions",
    #|        "detail": "Install the xMatrix CLI on the same macOS, Windows, or Linux hosts running Raft Computer—your Claude Code, Codex, or Cursor logins stay local."
    #|      },
    #|      {
    #|        "title": "Promote pinned channel context into living Pages",
    #|        "detail": "Create one Page per active project or product line so every agent reads the current decisions once instead of maintaining diverging MEMORY.md files."
    #|      },
    #|      {
    #|        "title": "Move API tokens into Space Secrets and connect apps",
    #|        "detail": "Connect GitHub (Read-only or Read & write) alongside Linear, Vercel, Cloudflare, or Sentry with Ask-first rules, and store remaining credentials in Space Secrets."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "How is xMatrix different from Raft if both have channels for humans and agents?",
    #|        "answer": "In Raft, chat messages and tasks are the final record—its Wiki Agent was retired. In xMatrix, conversations are where work runs, and living Pages are the maintained record of decisions, current status, and open work."
    #|      },
    #|      {
    #|        "question": "Does xMatrix charge 0.1 seats per agent like Raft Pro?",
    #|        "answer": "No. Agents never consume seats on Free or Pro. Pro is $10 per human seat/month ($96/seat/year) and includes 5,000 agent credits per seat each month, while human edits and messages are free."
    #|      },
    #|      {
    #|        "question": "Does xMatrix support private channels like Raft?",
    #|        "answer": "Yes. Spaces support both public and private channels, alongside Space-level secrets and per-app approval policies."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "lody",
    #|      "cumora",
    #|      "multica",
    #|      "slack-code"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "lody",
    #|    "name": "Lody",
    #|    "metaDescription": "Comparing Lody alternatives? Move from single-session worktrees and daemon sync drops to shared Channels, living Pages, Space secrets and webhook routines.",
    #|    "headline": "Lody vs xMatrix",
    #|    "lead": "Lody organizes work around isolated one-session-per-worktree threads synced through a closed-source cloud relay. xMatrix brings teammates and 34 coding harnesses into one shared Channel, keeps living Pages current as work lands, and adds Space secrets plus event-driven Norn programs.",
    #|    "productCaption": "Inside xMatrix: instead of passing isolated coding sessions one by one, teammates and 34 coding harnesses work in one shared Channel and roll finished work into living Pages.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Session-centric UX leaves out shared team channels and living docs",
    #|        "problem": "Lody centers on individual coding sessions and child session trees; teammates can hand over a session, but multi-human + multi-agent channels, member @mentions, and shared project docs remain roadmap items rather than the core workflow.",
    #|        "xmatrixAnswer": "xMatrix puts multiple people and multiple agents in the same Channel from day one, and agents write completed work back to the shared Pages that track project truth."
    #|      },
    #|      {
    #|        "title": "Daemon heartbeat drops and worktree lock contention across devices",
    #|        "problem": "Community feedback and GitHub tracker activity (334 open issues on LodyAI/Lody, including ongoing daily E2E desktop tracking #507) point to remote npx lody daemon disconnections, sign-in link timeouts, concurrent git worktree lock errors, and frozen ACP transcripts.",
    #|        "xmatrixAnswer": "xMatrix separates Hub authority from local daemon execution with bounded result outboxes and explicit run lifecycle transitions, so reconnects recover cleanly without stranding state."
    #|      },
    #|      {
    #|        "title": "No Workspace-level secrets, app approval policies, or webhook automation",
    #|        "problem": "Lody scopes permissions per session without a Workspace secret vault, lacks per-app connector governance for ops tools, and supports cron jobs without inbound webhook triggers.",
    #|        "xmatrixAnswer": "xMatrix provides Space-level secrets injected at runtime, per-app approval controls across 40+ connectors, and Norn programs embedded inside Pages triggered by schedules or external events like GitHub or Sentry."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Primary collaboration unit",
    #|        "xmatrix": "Living Pages backed by multi-human, multi-agent Channels",
    #|        "competitor": "Individual sessions and child session trees (one worktree per session)"
    #|      },
    #|      {
    #|        "dimension": "Secrets & external ops tools",
    #|        "xmatrix": "Space-level secrets (xmatrix secret exec) + 40+ governed app connectors",
    #|        "competitor": "Per-session permissions only; no workspace secret store"
    #|      },
    #|      {
    #|        "dimension": "Automation triggers",
    #|        "xmatrix": "Scheduled and event-driven Norn programs embedded inside Pages",
    #|        "competitor": "Scheduled cron tasks and quota-reset resume; no webhook triggers"
    #|      },
    #|      {
    #|        "dimension": "Harness & routing breadth",
    #|        "xmatrix": "34 coding harnesses (+ --runtime) routed by fit, headroom, and quota handoff",
    #|        "competitor": "Waits and resumes after the same provider's quota resets"
    #|      },
    #|      {
    #|        "dimension": "Pricing",
    #|        "xmatrix": "Free (up to 3 people/Space, 500 monthly credits/account) / Pro $10/seat/mo ($8 annual)",
    #|        "competitor": "Free (3 people, 2 workspaces) / Plus $8/seat/mo (annual) / Enterprise"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You want an iOS Dynamic Island lock-screen approval workflow around a session-tree model.",
    #|      "Your team only coordinates coding sessions and does not need living documentation or non-git ops connectors."
    #|    ],
    #|    "switchWhen": [
    #|      "You want several teammates and different harnesses collaborating in one live Channel rather than passing single sessions back and forth.",
    #|      "You need project status maintained in readable Pages plus webhook-driven routines and Space secrets.",
    #|      "Daemon sync hiccups or worktree lock contention are slowing down remote multi-machine work."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Register the same machines with the xMatrix daemon",
    #|        "detail": "Keep your existing Claude Code, Codex, Kimi, or ACP-compatible CLIs; xMatrix detects and registers them without replacing your subscriptions."
    #|      },
    #|      {
    #|        "title": "Replace session hopping with project Pages and Channels",
    #|        "detail": "Link each active repo to a Space Page so humans and agents coordinate in one thread and write durable outcomes back to the Page."
    #|      },
    #|      {
    #|        "title": "Add GitHub, Sentry, and deploy connectors",
    #|        "detail": "Attach external event sources so routines wake agents automatically instead of waiting on manual session starts."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Does xMatrix also let me run coding agents on my own machines like Lody?",
    #|        "answer": "Yes. Agents run directly on your own macOS, Windows, and Linux computers (or your own servers) in the folders and repositories you register."
    #|      },
    #|      {
    #|        "question": "How does xMatrix handle provider rate limits compared to Lody?",
    #|        "answer": "Instead of pausing a session until one provider's window resets, xMatrix can hand the conversation off to another available harness—such as moving from Claude Code to Codex or Gemini."
    #|      },
    #|      {
    #|        "question": "Is xMatrix's sync server closed-source like Lody's?",
    #|        "answer": "xMatrix publishes its full Hub, Web, CLI, and client source under FSL-1.1-ALv2, though it is offered as a self-serve hosted service rather than a self-hosted package."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "raft",
    #|      "t3-code",
    #|      "paradev",
    #|      "herdr"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "multica",
    #|    "name": "Multica",
    #|    "metaDescription": "Evaluating Multica alternatives? Replace headless ticket runs, silent bypassPermissions drops and plaintext env vars with live Channels and Space secrets.",
    #|    "headline": "Multica vs xMatrix",
    #|    "lead": "Multica forces every agent task into a headless Kanban issue with bypassPermissions defaults and no living documentation layer. xMatrix lets humans and 34 coding harnesses collaborate live in Channels (or start Claude Code in your own terminal as a Channel member with xmatrix claude), has agents keep living Pages current, and governs 40+ external apps with Space secrets.",
    #|    "productCaption": "Inside xMatrix: steer Claude Code, Codex, and 32 other harnesses live alongside teammates in shared Channels—with explicit app approvals and living Pages instead of blind headless board runs.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Forced bypassPermissions defaults, silent restriction drops, and plaintext server env vars",
    #|        "problem": "Multica launches Claude Code with --permission-mode bypassPermissions and Codex in full-auto mode, and stores server env vars in plaintext. Community bug #9559 revealed custom_args silently dropping user-supplied --permission-mode restrictions.",
    #|        "xmatrixAnswer": "xMatrix governs external actions across 40+ connected apps with per-app Read only, Ask first, or Read and write permissions, and xmatrix secret exec passes Space secrets into a command's environment so they never appear in chat transcripts. Each machine's owner chooses full or ask-first access for every harness when adding it."
    #|      },
    #|      {
    #|        "title": "Everything must become a headless ticket—no shared channels or interactive session attach",
    #|        "problem": "Multica's in-app chat is strictly private 1:1, and its workflow requires turning work into headless board tickets. Steering an agent mid-flight or bringing an active local terminal session into a team conversation isn't supported.",
    #|        "xmatrixAnswer": "xMatrix lets teammates and 34 harnesses work live in shared Channels—and xmatrix claude starts Claude Code in your terminal as a live member of the Channel, while agents write outcomes back to the living Pages."
    #|      },
    #|      {
    #|        "title": "No living pages or built-in project memory",
    #|        "problem": "Multica tracks issues and skills, not evolving project truth—its community memory request (#838) has sat unanswered since April 2026, leaving decisions scattered across closed tickets.",
    #|        "xmatrixAnswer": "Living Pages are built into every xMatrix Space. Every decision is written once, co-editable with humans (with suggestion mode and per-paragraph attribution), and kept current by the working agents."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Collaboration model",
    #|        "xmatrix": "Shared multi-human + multi-agent Channels + xmatrix claude in your terminal + living Pages",
    #|        "competitor": "Kanban issue board + headless runs only + private 1:1 chat"
    #|      },
    #|      {
    #|        "dimension": "External actions & secrets",
    #|        "xmatrix": "40+ apps with per-app permissions + Space secrets passed to commands, never shown in chat",
    #|        "competitor": "bypassPermissions default (#9559); plaintext server env vars; MCP schema approval"
    #|      },
    #|      {
    #|        "dimension": "Living documentation",
    #|        "xmatrix": "Native Pages updated by agents; suggestion mode, attribution, lock-free co-editing",
    #|        "competitor": "None (memory feature request #838 unresolved)"
    #|      },
    #|      {
    #|        "dimension": "Supported coding harnesses",
    #|        "xmatrix": "34 built-in harnesses (+ any custom CLI via --runtime)",
    #|        "competitor": "28 CLI runtimes"
    #|      },
    #|      {
    #|        "dimension": "External ops connectors",
    #|        "xmatrix": "40+ native connectors (GitHub, Linear, Vercel, Cloudflare, Sentry, Gmail, Stripe, etc.)",
    #|        "competitor": "Chat bridges (Slack, Lark, DingTalk, WeCom, Telegram) + MCP plugins"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Your organization strictly wants self-hosted Go + PostgreSQL issue-board automation inside an internal network.",
    #|      "You already run every unit of work as a standalone Kanban ticket and rely heavily on DingTalk, WeCom, or Lark triggers."
    #|    ],
    #|    "switchWhen": [
    #|      "You want live, steerable collaboration with teammates and multiple coding agents rather than blind headless ticket runs.",
    #|      "Plaintext server env vars and bypassPermissions defaults are unacceptable for production deploys or operational tools.",
    #|      "You want project decisions and open work maintained by your agents in living Pages instead of buried in closed issues."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Connect your existing developer machines",
    #|        "detail": "Install the xMatrix CLI on the same machines running Multica daemons; add your local Claude Code, Codex, and Cursor setups with xmatrix agent add."
    #|      },
    #|      {
    #|        "title": "Move recurring Autopilot jobs into Page Norn routines",
    #|        "detail": "Put scheduled and event-driven routines directly inside the project Page they keep accurate, so every run updates the status where everyone reads it."
    #|      },
    #|      {
    #|        "title": "Replace plaintext env vars with Space Secrets",
    #|        "detail": "Store tokens in xMatrix Space Secrets and connect GitHub, Linear, Sentry, or Vercel with explicit approval policies."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Can xMatrix still work alongside Linear or GitHub Issues if we move off Multica's board?",
    #|        "answer": "Yes. xMatrix connects directly to GitHub and Linear so agents read issues, open PRs, and update project Pages without forcing you to abandon your existing tracker."
    #|      },
    #|      {
    #|        "question": "Does xMatrix force Claude Code into bypassPermissions?",
    #|        "answer": "No. When a harness is added, its machine's owner chooses its access: full (for Claude Code, xMatrix adds --dangerously-skip-permissions) or ask, where each permission request is asked in the Channel. Connected apps separately support Read only, Ask first, and Read and write, and Space secret values never appear in chat."
    #|      },
    #|      {
    #|        "question": "Can multiple humans watch and steer the same agent in xMatrix?",
    #|        "answer": "Yes. Humans and agents share the same Channel, see live traces and approvals, and edit the linked Page together."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "linear",
    #|      "raft",
    #|      "paradev",
    #|      "cumora"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "paradev",
    #|    "name": "Paradev",
    #|    "alsoKnownAs": "formerly Superset",
    #|    "metaTitle": "Paradev & Superset Alternatives (2026): vs xMatrix",
    #|    "metaDescription": "Looking for Paradev (Superset) alternatives? Run coding teams on macOS, Windows, Linux and Android with shared Channels, living Pages and $10/seat pricing.",
    #|    "eyebrow": "Paradev (Superset) Alternative · Paradev vs xMatrix",
    #|    "headline": "Paradev vs xMatrix",
    #|    "lead": "Paradev (rebranded from Superset in October 2026) is macOS-first, jumps to $60/user/month for Team collaboration, and exposes the whole machine when opening a remote host. xMatrix works across macOS, Windows, Linux, Android, and Web with shared Channels, living Pages, and 40+ governed app connectors at $10/human seat/month.",
    #|    "productCaption": "Inside xMatrix: supervise dozens of parallel agent conversations through clean Channels and living Pages instead of juggling 20 terminal panes.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Terminal and worktree sprawl shifts the bottleneck onto your attention",
    #|        "problem": "Developers on Product Hunt and Reddit praise Paradev's parallel worktrees, yet consistently report visual clutter and review fatigue when juggling dozens of independent terminals, diff panes, and overlapping branches—plus runaway underlying LLM bills with no built-in cloud automation spend cap.",
    #|        "xmatrixAnswer": "xMatrix flips the interface from watching every terminal to reading the project's living Pages. Conversations run in the background; you inspect the Page and step into a thread only for decisions or exceptions."
    #|      },
    #|      {
    #|        "title": "Steep $20–$60/seat paywalls for remote and team collaboration",
    #|        "problem": "While Paradev's local client is free (MIT), remote features require Pro ($20/user/mo, $192/yr) and Team collaboration jumps to $60/user/mo—on top of your existing Anthropic and OpenAI subscriptions.",
    #|        "xmatrixAnswer": "xMatrix Pro is $10/human seat/month ($8/mo billed annually) with unlimited agents, 5,000 agent credits per seat, multi-machine channels, and no separate team tier surcharge."
    #|      },
    #|      {
    #|        "title": "Opening a relay exposes the whole machine, with no Space secrets or ops connectors",
    #|        "problem": "Paradev lacks Space-level secrets and a cross-app approval governance layer; granting remote relay access effectively opens the entire host machine to authorized teammates.",
    #|        "xmatrixAnswer": "xMatrix starts agents in the repositories and folders you register, lets each machine's owner choose full or ask-first access per harness, passes Space secrets into commands without printing them, and enforces per-app permissions across 40+ connectors."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Team pricing",
    #|        "xmatrix": "$10/human seat/mo ($8/mo annual); Free for up to 3 people/Space (500 monthly credits/account)",
    #|        "competitor": "Free (1 person local) / Pro $20/user/mo / Team $60/user/mo (150 cloud hrs)"
    #|      },
    #|      {
    #|        "dimension": "Core workflow",
    #|        "xmatrix": "Shared Channels + living Pages maintained by agents as work completes",
    #|        "competitor": "Parallel IDE/worktree workspace + published Pages with pinned comments"
    #|      },
    #|      {
    #|        "dimension": "Where agents run",
    #|        "xmatrix": "Your own macOS, Windows, and Linux machines (desktop, laptop, or your own server)",
    #|        "competitor": "macOS-first local IDE, remote SSH/relay hosts, or Vercel cloud sandboxes"
    #|      },
    #|      {
    #|        "dimension": "Secrets & operational apps",
    #|        "xmatrix": "Space-level secret vault + 40+ connectors with per-app approval policies",
    #|        "competitor": "Inline out-of-workspace approvals; no Space secrets; dev triggers only"
    #|      },
    #|      {
    #|        "dimension": "Multi-human real-time chat",
    #|        "xmatrix": "Native multi-human + multi-agent public and private Channels",
    #|        "competitor": "Workspace and page comments; no shared multi-agent team channel"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You specifically want Paradev's turnkey Vercel cloud sandboxes so workspaces keep running when your laptop is closed without provisioning your own VM.",
    #|      "You want an IDE-style desktop app centered on visual worktree diffs and element-pinned page review comments."
    #|    ],
    #|    "switchWhen": [
    #|      "Paying $20–$60 per seat on top of your Claude/Codex bills feels excessive for coordinating a small team across your own machines.",
    #|      "You want living Pages that agents in 20 parallel threads write their results to, instead of tabbing through 20 terminals.",
    #|      "Your agents need governed access to Cloudflare, Vercel, Gmail, Stripe, Sentry, or Google Workspace—not just git worktrees."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Register your macOS, Linux, or Windows hosts in xMatrix",
    #|        "detail": "Bring your existing workstations or your own always-on Linux servers into one Space—no macOS-only client constraint."
    #|      },
    #|      {
    #|        "title": "Replace multi-tab monitoring with a Project Page",
    #|        "detail": "Summon agents in Channels linked to the Page so they write each PR, test run, and decision back to it."
    #|      },
    #|      {
    #|        "title": "Centralize credentials and app permissions",
    #|        "detail": "Configure Read-only or Ask-first policies for connected apps and store shared tokens in Space Secrets."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Does xMatrix offer managed cloud sandboxes like Paradev Team?",
    #|        "answer": "Not today—xMatrix runs agents on computers and cloud VMs you control (macOS, Windows, Linux). If you already have an always-on VPS or build box, xMatrix connects it cleanly alongside your laptop."
    #|      },
    #|      {
    #|        "question": "How does xMatrix avoid Paradev's terminal clutter?",
    #|        "answer": "Instead of making you inspect dozens of raw terminal panes, agents write each conversation's outcome back to the linked living Pages so you scan current status there."
    #|      },
    #|      {
    #|        "question": "Did Superset become Paradev?",
    #|        "answer": "Yes. Superset rebranded to Paradev in October 2026 (ParadevAI/Paradev on GitHub). Everything on this page reflects Paradev's current pricing and architecture as of November 22, 2026."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "conductor",
    #|      "orca",
    #|      "jules",
    #|      "t3-code"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "conductor",
    #|    "name": "Conductor",
    #|    "statusNote": "Acquired by Meta in November 2026 — Conductor Cloud shut down on November 20, 2026.",
    #|    "metaTitle": "Conductor Alternatives After Meta Shutdown (2026)",
    #|    "metaDescription": "Meta acquired Conductor and shut down Conductor Cloud on Nov 20, 2026. Run Claude Code and Codex teams on macOS, Windows and Linux with xMatrix at $10/seat.",
    #|    "eyebrow": "Conductor Alternative · Post-Meta Migration",
    #|    "headline": "Leaving Conductor After Meta's Shutdown",
    #|    "lead": "Meta acquired Conductor in November 2026, stopped new signups, and shut down Conductor Cloud on November 20, 2026 while putting the macOS-only local app on maintenance support into early 2027. xMatrix is an active, independent home for your 34 coding harnesses on macOS, Windows, and Linux—with team context kept in living Pages.",
    #|    "productCaption": "Inside xMatrix: bring your exported Conductor repos and Claude Code / Codex logins into one cross-OS workspace across macOS, Windows, Linux, Android, and Web.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Conductor Cloud is gone and the roadmap is winding down",
    #|        "problem": "Following Meta's November 2026 acquisition, Conductor Cloud went read-only on November 13 and shut down permanently on November 20, 2026. New users can no longer join, and the local app is only receiving critical fixes into early 2027 as the team shifts to Meta Superintelligence Labs.",
    #|        "xmatrixAnswer": "xMatrix is actively developed, source-available (FSL-1.1-ALv2), and built for long-term independent teams—with self-serve pricing and zero dependence on a big-tech acquirer."
    #|      },
    #|      {
    #|        "title": "macOS-only lock-in excluded Windows and Linux teammates",
    #|        "problem": "Throughout its independent life, Conductor never shipped native Windows or Linux support, forcing mixed-OS engineering teams to split tools or buy Macs just to share workspaces.",
    #|        "xmatrixAnswer": "xMatrix runs across macOS, Windows, Linux, iPhone & iPad, Android, and Web. Connect Linux build servers, Windows dev boxes, and MacBooks inside the exact same Space."
    #|      },
    #|      {
    #|        "title": "No living project pages, and $50–$60/mo pricing before shutdown",
    #|        "problem": "Conductor charged $50/month for Pro and $60/user/month for Teams, suffered UI lag on massive conversation logs, and left knowledge inside isolated workspaces rather than a shared living document.",
    #|        "xmatrixAnswer": "xMatrix Pro is $10/human seat/month ($8/mo annual) with unlimited agents across 34 harnesses, has agents record completed work in living Pages, and adds 40+ governed app connectors plus Space secrets."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Product status (Nov 2026)",
    #|        "xmatrix": "Active, independent, open to new users, source-available",
    #|        "competitor": "Acquired by Meta; Cloud shut down Nov 20, 2026; closed to new users"
    #|      },
    #|      {
    #|        "dimension": "Operating systems",
    #|        "xmatrix": "macOS, Windows, Linux, iPhone & iPad, Android, and Web",
    #|        "competitor": "macOS and iOS only; no native Windows or Linux support"
    #|      },
    #|      {
    #|        "dimension": "Pricing",
    #|        "xmatrix": "Free tier (500 monthly credits/account) + Pro $10/human seat/mo ($8/mo annual)",
    #|        "competitor": "Previously Pro $50/mo, Teams $60/user/mo (refunded on shutdown)"
    #|      },
    #|      {
    #|        "dimension": "Multi-agent output",
    #|        "xmatrix": "Living Pages + shared multi-human Channels across 34 harnesses",
    #|        "competitor": "Parallel worktree sessions and diff views"
    #|      },
    #|      {
    #|        "dimension": "Governance & connectors",
    #|        "xmatrix": "Per-app policies across 40+ apps + Space secrets",
    #|        "competitor": "Local agents ran with full OS user permissions; no ops approval plane"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You already transferred your Conductor Cloud workspaces locally on a Mac and only need a temporary bridge before early 2027."
    #|    ],
    #|    "switchWhen": [
    #|      "You lost Conductor Cloud on November 20 and need an active cross-machine workspace for Claude Code and Codex right now.",
    #|      "Your team includes Windows or Linux machines alongside Macs.",
    #|      "You want $10/seat pricing, living project Pages, and governed connectors for GitHub, Linear, Vercel, and Cloudflare."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep the local repos you exported from Conductor",
    #|        "detail": "If you used Conductor's 'Transfer to local' export, your git repositories and branches are already on disk—xMatrix works directly against those folders."
    #|      },
    #|      {
    #|        "title": "Connect your machines and existing subscriptions",
    #|        "detail": "Install the xMatrix CLI on your Mac, Linux VPS, or Windows box and add your existing Claude Code, Codex, or Cursor harnesses with xmatrix agent add."
    #|      },
    #|      {
    #|        "title": "Create a Space for your team and connect GitHub",
    #|        "detail": "Invite teammates, set up a living Page per product area, and keep running parallel agents without macOS or vendor lock-in."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Can I migrate workspaces I exported from Conductor Cloud into xMatrix?",
    #|        "answer": "Yes. Any git repository transferred locally or hosted on GitHub can be registered in xMatrix immediately, using the same Claude Code and Codex subscriptions you already pay for."
    #|      },
    #|      {
    #|        "question": "Does xMatrix work on Windows and Linux as well as macOS?",
    #|        "answer": "Yes. Unlike Conductor's macOS-only desktop app, xMatrix supports macOS, Windows, and Linux machines in the same Space, plus Web and mobile clients."
    #|      },
    #|      {
    #|        "question": "Will xMatrix host cloud VMs like Conductor Cloud did?",
    #|        "answer": "xMatrix connects your own laptops, office servers, or cloud VMs (like Fly, AWS, or Hetzner) today rather than bundling proprietary cloud sandboxes—so an external cloud shutdown cannot wipe your work."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "paradev",
    #|      "jules",
    #|      "t3-code",
    #|      "orca"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "orca",
    #|    "name": "Orca",
    #|    "verifiedDate": "November 30, 2026",
    #|    "metaDescription": "Comparing Orca alternatives? Orca Bots share rooms across one owner's computers; xMatrix puts teammates, 34 agents, Space secrets and living Pages in a Channel.",
    #|    "headline": "Orca vs xMatrix",
    #|    "lead": "Orca is a popular open-source ADE for fanning prompts across parallel worktrees, and its Orca Bots beta lets one person's bots share group rooms across their paired computers. Sharing a bot with teammates is still in development, and each bot keeps its own private memory. xMatrix already puts teammates and 34 coding harnesses in one Channel, routes each task to the best-fit agent, and keeps living Pages current for the whole team.",
    #|    "productCaption": "Inside xMatrix: distribute parallel coding work across all your machines without embedded browser RAM spikes—and monitor outcomes cleanly from desktop or mobile.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Bots belong to one person—teammates can't join the room yet",
    #|        "problem": "Orca Bots group rooms hold one owner's bots across that owner's paired computers. Letting a teammate use a bot under their own identity is still in open pull requests, and credentials are stored per bot and per computer, with no Space-wide secret vault.",
    #|        "xmatrixAnswer": "xMatrix is natively multiplayer. Multiple teammates and agents share public or private Channels, approve external actions under per-app policies, and share Space secrets safely."
    #|      },
    #|      {
    #|        "title": "Local resource spikes, crash backlog, and UI-vs-agent state drift",
    #|        "problem": "With 10,700+ open issues (100+ referencing crashes) on stablyai/orca, users frequently report heavy RAM/CPU spikes from parallel xterm + embedded Chromium instances, dev helper permission errors (#26498), UI freezes that mark a task 'done' while the agent keeps editing files, and single prompts fanned across 4–5 agents burning through quotas.",
    #|        "xmatrixAnswer": "xMatrix doesn't embed browser fleets per pane or force fan-out redundancy. Agents run cleanly on whichever registered machine fits, stream explicit run states, and roll outcomes up to one readable Page."
    #|      },
    #|      {
    #|        "title": "Bot memory stays private; no living project Page",
    #|        "problem": "Each Orca bot journals the items it finished and keeps its own memory and skills, but there is no shared Page that shows everyone on the team where a project stands.",
    #|        "xmatrixAnswer": "In xMatrix, the Run that finishes the work writes the conclusion back to a living Page that anyone on the team can read and edit on Web, desktop, or mobile."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Multiplayer & permissions",
    #|        "xmatrix": "Multi-human + multi-agent Channels, roles, Space secrets, per-app approvals",
    #|        "competitor": "One owner's bots in group rooms; teammate sharing still in development; no shared secrets"
    #|      },
    #|      {
    #|        "dimension": "Living project state",
    #|        "xmatrix": "Pages updated by agents as work lands; lock-free co-editing with people",
    #|        "competitor": "Per-bot journal and memory; worktree diffs; no shared living Page"
    #|      },
    #|      {
    #|        "dimension": "Mobile & remote access",
    #|        "xmatrix": "Hub-relayed Web, desktop, iPhone & iPad, and Android apps across any VPN",
    #|        "competitor": "Phone app paired to your own computers"
    #|      },
    #|      {
    #|        "dimension": "Routing & token spend",
    #|        "xmatrix": "@auto picks one agent by task fit, CPU/memory, and quota headroom",
    #|        "competitor": "Fan-out prompts multiply token burn across N parallel worktrees"
    #|      },
    #|      {
    #|        "dimension": "Operational connectors",
    #|        "xmatrix": "40+ connectors with per-app policies + Space secrets",
    #|        "competitor": "Slack, Linear, GitHub, Google, Composio and more per bot; no Space secrets"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You are a solo developer who specifically wants to fan one prompt to four models side-by-side and compare visual diffs with an embedded browser.",
    #|      "You want a 100% MIT-licensed local desktop IDE with zero hosted Hub involvement."
    #|    ],
    #|    "switchWhen": [
    #|      "You collaborate with teammates who need their own identities, notifications, and approval controls in the same workspace.",
    #|      "Running local browser/worktree fleets is choking your laptop RAM or burning through your Claude/OpenAI caps.",
    #|      "You want a living Page that shows the whole team where every project stands."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Connect your workstation and any spare build servers",
    #|        "detail": "Spread agent runs across a MacBook and a Linux server in one xMatrix Space instead of overloading one laptop's RAM."
    #|      },
    #|      {
    #|        "title": "Keep your existing CLI harnesses",
    #|        "detail": "Register Claude Code, Codex, Kimi, or Cursor once via xmatrix agent add—no re-authentication into a proprietary runtime."
    #|      },
    #|      {
    #|        "title": "Link your repos to living Pages",
    #|        "detail": "Let agents report PRs, CI status, and decisions into shared Pages instead of comparing raw terminal tabs."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Why does Orca have so many GitHub stars compared to its issue count?",
    #|        "answer": "Stars measure attention, not fit for your team. Orca is a popular project with a large open-issue backlog; evaluate both tools on daily stability and whether you need multiplayer governance."
    #|      },
    #|      {
    #|        "question": "Does xMatrix work over corporate VPNs and mobile data?",
    #|        "answer": "Yes. Because your local daemon maintains an outbound connection to the xMatrix Hub, you can read Pages, message agents, and approve connector actions from your phone anywhere."
    #|      },
    #|      {
    #|        "question": "Can I still run multiple agents in parallel in xMatrix?",
    #|        "answer": "Yes. Dozens of conversations can run in parallel across one or many registered machines, each reporting its progress and final result back to the project Page."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "t3-code",
    #|      "paradev",
    #|      "herdr",
    #|      "seedmux"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "lobehub",
    #|    "name": "LobeHub",
    #|    "alsoKnownAs": "formerly LobeChat",
    #|    "metaTitle": "LobeHub (LobeChat) Alternatives (2026): vs xMatrix",
    #|    "metaDescription": "Looking for LobeHub or LobeChat alternatives? Skip credit resale markups and the 2.0 PostgreSQL/S3 migration with local coding agents and living Pages.",
    #|    "eyebrow": "LobeHub (LobeChat) Alternative · LobeHub vs xMatrix",
    #|    "headline": "LobeHub vs xMatrix",
    #|    "lead": "LobeHub (rebranded from LobeChat) is a general-purpose AI workspace monetized by reselling model credits, with a heavy 2.0 self-hosting stack and no shared multi-human + multi-agent channels. xMatrix runs 34 coding harnesses directly in your real repos on your existing subscriptions, with Goals for completion conditions and 40+ governed app connectors.",
    #|    "productCaption": "Inside xMatrix: coordinate your own Claude Code, Codex, and Cursor subscriptions in real-time team Channels with living Pages—zero token resale or Docker stack maintenance.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Credit-resale pricing burns unpredictably on long coding contexts",
    #|        "problem": "LobeHub Cloud's free tier (~500k credits) blocks many frontier models, and paid tiers ($12.9 / $24.9 / $49.9 monthly) meter every token through cloud credits. Developers report that long coding contexts and deep research agents drain credit pools far faster than expected.",
    #|        "xmatrixAnswer": "xMatrix never resells or marks up LLM tokens. Your agents run directly on the Claude Code, Codex, Cursor, or Gemini subscriptions and API keys you already own, while xMatrix Pro is $10 per person a month, with 5,000 credits per seat for Agent and app writes."
    #|      },
    #|      {
    #|        "title": "Heavy 2.0 architecture shift and broken self-hosting guides",
    #|        "problem": "The LobeChat-to-LobeHub 2.0 rewrite introduced mandatory PostgreSQL, S3-compatible object storage, new auth flows, and a shift to the LobeHub Community License—breaking older 1.x Docker Compose tutorials and triggering community friction over setup complexity.",
    #|        "xmatrixAnswer": "xMatrix needs zero self-hosted databases or S3 buckets to start. Sign in, install one lightweight CLI on your machine, and connect your existing repos in minutes."
    #|      },
    #|      {
    #|        "title": "No real-time multi-human + multi-agent coding channels, plus RAG pollution",
    #|        "problem": "LobeHub orchestrates agent groups and knowledge bases, yet users frequently struggle with vector retrieval pulling unrelated chunks into context—and there is no live room where several engineers and multiple local coding agents steer a release together.",
    #|        "xmatrixAnswer": "xMatrix replaces fuzzy RAG chunking with explicit, human-readable living Pages and live multi-human Channels—so agents read exact current decisions rather than stale vector fragments."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Model & token billing",
    #|        "xmatrix": "Bring your own subscriptions/keys; $0 token markup; $10/human seat Pro",
    #|        "competitor": "Cloud resells model credits ($12.9–$49.9/mo); free tier gates frontier models"
    #|      },
    #|      {
    #|        "dimension": "Multi-human + multi-agent rooms",
    #|        "xmatrix": "Native public and private Channels for teammates and multiple coding harnesses",
    #|        "competitor": "Agent Groups orchestrated by a leader; external bots via Discord/Slack/Lark"
    #|      },
    #|      {
    #|        "dimension": "Knowledge model",
    #|        "xmatrix": "Living Markdown Pages edited in place by agents and humans",
    #|        "competitor": "Vector knowledge bases (prone to chunk pollution) + Pages with edit locks"
    #|      },
    #|      {
    #|        "dimension": "Setup footprint",
    #|        "xmatrix": "Hosted Hub + single native CLI daemon on your machines",
    #|        "competitor": "Cloud SaaS or self-hosted PostgreSQL + S3 + auth stack (2.0 migration)"
    #|      },
    #|      {
    #|        "dimension": "Delivery verification & governance",
    #|        "xmatrix": "Goals on harnesses that support them + 40+ governed connectors",
    #|        "competitor": "Built-in delivery checks; external lh connect coding agents run outside governance"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You want one general-purpose AI portal bundling 40+ hosted chat models on a single credit invoice without holding separate Anthropic/OpenAI subscriptions.",
    #|      "You rely on LobeHub's built-in Discord, Telegram, WeChat, and Lark bot bindings or per-member/agent budget dashboards."
    #|    ],
    #|    "switchWhen": [
    #|      "You already pay for Claude Code, Codex, or Cursor and don't want to pay credit markups on top of long coding contexts.",
    #|      "You want engineers and 34 coding harnesses collaborating live in shared Channels and maintaining authoritative living Pages instead of debugging RAG retrieval.",
    #|      "You don't want to maintain a PostgreSQL + S3 self-hosting stack just to coordinate local coding agents."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep your native coding CLIs and subscriptions",
    #|        "detail": "Register any of 34 harnesses (Claude Code, Codex, Gemini, Cursor, etc.) directly with xMatrix so you stop paying double for hosted credit pools."
    #|      },
    #|      {
    #|        "title": "Turn static knowledge bases into living Pages and Goals",
    #|        "detail": "Import your key architecture notes and open work into xMatrix Pages that agents update as their work lands, and use xmatrix goal to set a completion condition a run keeps working toward."
    #|      },
    #|      {
    #|        "title": "Connect your operational apps with per-app governance",
    #|        "detail": "Attach GitHub (Read only or Read and write) alongside Linear, Vercel, Cloudflare, Sentry, or Gmail with Read only / Ask first / Read and write rules."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Does xMatrix resell AI model credits like LobeHub Cloud?",
    #|        "answer": "No. Your agents run with your own existing subscriptions or API keys. xMatrix Pro ($10 per person a month) includes 5,000 credits per seat, used by Agent and app messages, Agent page revisions and paid X API actions—never LLM token resale."
    #|      },
    #|      {
    #|        "question": "How does xMatrix avoid LobeHub's knowledge-base retrieval contamination?",
    #|        "answer": "Instead of slicing docs into opaque vector chunks, xMatrix organizes state into concise living Pages with outline and section-level reads, so agents read the exact current section."
    #|      },
    #|      {
    #|        "question": "Does xMatrix support per-tool approvals and secrets like LobeHub?",
    #|        "answer": "Yes. Connected apps support Read only, Ask first, and Read and write permissions (GitHub: Read only or Read and write), and Space secrets are passed into a command's environment at runtime without being printed or put in chat."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "raft",
    #|      "multica",
    #|      "nowledge-mem",
    #|      "youmind"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "cumora",
    #|    "name": "Cumora",
    #|    "metaDescription": "Comparing Cumora alternatives? Run coding agents in your real local repos, without offline sandbox blocks (#350), bwrap errors or invite-only previews.",
    #|    "headline": "Cumora vs xMatrix",
    #|    "lead": "Cumora puts persona-driven agents into team chat, but locks local BYOA runs inside offline sandboxes separated from your real sessions, hits Bubblewrap and CDN fetch breakages (#350), and remains an invite-only preview. xMatrix runs 34 coding harnesses directly in your repositories and ships through 40+ governed connectors and living Pages.",
    #|    "productCaption": "Inside xMatrix: no invite waitlist and no offline sandbox wall—your real local Claude Code and Codex harnesses collaborate with your team right inside your repositories.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Offline sandbox walls break real-world dev workflows and CDN assets",
    #|        "problem": "Cumora's BYOA mode runs local CLIs inside its own isolated sandbox workspace with outbound network denied by default—causing fetch failures on external packages, docs, and even its own chat attachments (issue #350), while keeping agents out of your real working directories.",
    #|        "xmatrixAnswer": "xMatrix runs agents directly in the repositories and folders you explicitly register on your machines, with full access to your local toolchains, git remotes, and test suites."
    #|      },
    #|      {
    #|        "title": "Bubblewrap failures, cloud-vs-local drift, and incomplete mobile clients",
    #|        "problem": "Users hit local bwrap startup failures, behavioral drift between Cumora Cloud's Kubernetes FUSE pods and local BYOA hosts, and mobile views showing 'coming soon' placeholders—while repository commits paused after November 1, 2026.",
    #|        "xmatrixAnswer": "xMatrix ships continuously across macOS, Windows, Linux, iPhone & iPad, Android, and Web with one consistent local-machine execution model and production-tested release trains."
    #|      },
    #|      {
    #|        "title": "Missing governed connectors for shipping and operations",
    #|        "problem": "Cumora includes chat, docs, kanban, and calendar primitives, but lacks a cross-app approval plane and Space secret vault for GitHub, Vercel, Cloudflare, Linear, Sentry, Gmail, and Stripe.",
    #|        "xmatrixAnswer": "xMatrix connects 40+ engineering and business apps with per-app policies and Space-level secrets."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Where local agents work",
    #|        "xmatrix": "Directly in your registered local repositories and toolchains across 34 harnesses",
    #|        "competitor": "Inside Cumora's own offline sandbox workspace (blocks outbound fetches, #350)"
    #|      },
    #|      {
    #|        "dimension": "Availability & momentum",
    #|        "xmatrix": "Open self-serve Free (500 monthly credits/account) & Pro plans; daily active releases",
    #|        "competitor": "Invite-only preview; no repo pushes since Nov 1, 2026"
    #|      },
    #|      {
    #|        "dimension": "External app governance",
    #|        "xmatrix": "40+ connectors with per-app policies + Space secrets",
    #|        "competitor": "Production deploy approvals; no comparable ops connector approval layer"
    #|      },
    #|      {
    #|        "dimension": "Living project documentation",
    #|        "xmatrix": "Pages co-edited with humans and updated by agents as their work lands",
    #|        "competitor": "Built-in docs, kanban, and calendar alongside persona chat"
    #|      },
    #|      {
    #|        "dimension": "Mobile & cross-OS clients",
    #|        "xmatrix": "macOS, Windows, Linux, iPhone & iPad, Android, and Web",
    #|        "competitor": "Desktop/web primary; mobile session gaps ('coming soon' states)"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You specifically want Cumora Cloud to pay for inference inside managed Kubernetes pods during its invite-only preview.",
    #|      "You prefer persona-based chat agents isolated in a zero-network sandbox away from your local repos."
    #|    ],
    #|    "switchWhen": [
    #|      "You want agents working directly in your real repositories, dependencies, and test environments without hitting offline sandbox errors.",
    #|      "You need an open, actively shipped workspace today—not an invite-only preview.",
    #|      "You want governed access to GitHub, Linear, Vercel, Cloudflare, Sentry, and Gmail under one Space."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Start immediately without a waitlist",
    #|        "detail": "Create a free xMatrix Space—up to 3 people and unlimited agents."
    #|      },
    #|      {
    #|        "title": "Register your existing local repos and harnesses",
    #|        "detail": "Run xmatrix agent add on your Mac, Linux, or Windows hosts so Claude Code, Codex, and Cursor operate right where your code lives."
    #|      },
    #|      {
    #|        "title": "Move active project context into living Pages",
    #|        "detail": "Keep decisions, releases, and open work current in Pages instead of splitting context across chat personas and kanban boards."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Does xMatrix block outbound network access for local coding agents like Cumora?",
    #|        "answer": "No. Agents run in your registered local environments with your normal dev network access, so package installs, API docs, and test suites work normally, while writes through connected apps follow each app's permission."
    #|      },
    #|      {
    #|        "question": "Do I need an invite code to try xMatrix?",
    #|        "answer": "No. xMatrix is open and self-serve, with a Free plan for up to 3 people and unlimited agents."
    #|      },
    #|      {
    #|        "question": "Is xMatrix only for code, or does it also keep docs and operations updated?",
    #|        "answer": "Both. Agents ship code in your repos and keep living Pages updated for launches, research, hiring, incidents, and operations."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "raft",
    #|      "lody",
    #|      "multica",
    #|      "slack-code"
    #|    ]
    #|  }
    #|]
  s
}

///|
pub fn sc_control_planes_json() -> String {
  let s =
    #|[
    #|  {
    #|    "slug": "t3-code",
    #|    "name": "T3 Code",
    #|    "metaDescription": "Looking for T3 Code alternatives? Give your team real user identities, shared Channels, living project Pages, Space secrets and cross-provider handoff.",
    #|    "headline": "T3 Code vs xMatrix",
    #|    "lead": "T3 Code is an impressive free single-player coding workbench, but it binds each environment to one account, has no shared living project pages, and waits at 'Limited' until the quota resets or you switch providers by hand. xMatrix gives your team shared Channels, living Pages, Space secrets, and 34 coding harnesses across your machines.",
    #|    "productCaption": "Inside xMatrix: real multiplayer Channels where 34 coding harnesses work across all your machines and keep living Pages current for the whole team.",
    #|    "painPoints": [
    #|      {
    #|        "title": "No real multiplayer identity or shared team channels",
    #|        "problem": "T3 Code binds each environment to a single T3 Connect account—everyone in logs is just 'user', and guest links expire in 24 hours with every guest message requiring host approval. Repeated GitHub Discussion requests (#27974, #12283, #27708) have gone unanswered, pushing teams onto third-party forks.",
    #|        "xmatrixAnswer": "xMatrix is built for multi-human + multi-agent Spaces from the ground up: real user identities, public and private Channels, attributed Page edits, and notifications routed to the person who asked."
    #|      },
    #|      {
    #|        "title": "Hits 'Limited' and stops—no automatic cross-provider quota handoff",
    #|        "problem": "When Claude or Codex hits a usage cap in T3 Code, the thread freezes at Limited until reset or manual switching. GitHub Discussion requests for automatic cross-provider failover (#15846, #24453, #18949) remain unbuilt, and users also report wrapper sub-task overhead draining limits faster or showing false 'Limited' states.",
    #|        "xmatrixAnswer": "xMatrix monitors provider quota windows across your registered harnesses and automatically hands work from a capped provider (like Claude Code) to another available provider (like Codex or Gemini) so work keeps moving."
    #|      },
    #|      {
    #|        "title": "No living project pages, Space secrets, or ops connectors",
    #|        "problem": "T3 Code excels at local diffs and emulators, but has no shared project memory or living documentation (GitHub Discussion #15858), defaults new threads to Full access, caps free T3 Connect tunnels at 3 machines, and focuses strictly on code rather than governed ops apps.",
    #|        "xmatrixAnswer": "In xMatrix, agents record completed work in living Pages; you connect as many machines as you like across 34 harnesses, store Space-level secrets, and govern 40+ connected apps like Vercel, Cloudflare, Sentry, Gmail, and Stripe."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Multiplayer & attribution",
    #|        "xmatrix": "Full team Spaces, per-person identity, public/private Channels, attributed edits",
    #|        "competitor": "Single-user environment; 24-hour guest link beta; no team identity"
    #|      },
    #|      {
    #|        "dimension": "When a provider hits its quota limit",
    #|        "xmatrix": "Automatic cross-provider handoff with uncommitted changes intact",
    #|        "competitor": "Pauses at Limited; manual switch or wait for reset only"
    #|      },
    #|      {
    #|        "dimension": "Project status & living docs",
    #|        "xmatrix": "Living Pages kept current by agents and co-edited with humans",
    #|        "competitor": "Thread-by-thread history; no project memory or living docs (Discussion #15858)"
    #|      },
    #|      {
    #|        "dimension": "Default safety & ops governance",
    #|        "xmatrix": "Machine owner picks full or ask access per harness; per-app policies across 40+ apps + Space secrets",
    #|        "competitor": "New threads default to Full access; machine-local secrets; dev issues only"
    #|      },
    #|      {
    #|        "dimension": "Harnesses & remote machines",
    #|        "xmatrix": "34 coding harnesses (+ --runtime) across all your macOS, Windows, and Linux machines",
    #|        "competitor": "10 harnesses + ACP; T3 Connect free tier caps at 3 machines"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You work strictly solo and want a free local IDE workbench with built-in diff review, checkpoint rollback, browser preview, and iOS/Android simulators.",
    #|      "You want zero-account local setup on 1–3 machines and don't need teammates, living docs, or non-code connectors."
    #|    ],
    #|    "switchWhen": [
    #|      "Two or more people need to work with coding agents in the same workspace with real attribution and shared context.",
    #|      "You're tired of watching threads stall at 'Limited' when Claude hits its 5-hour or weekly cap while your Codex or Gemini quota sits unused.",
    #|      "You want work across dozens of threads distilled into living Pages plus governed access to Vercel, Cloudflare, Linear, Sentry, and Gmail."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep your local CLIs—or even pair xMatrix via MCP",
    #|        "detail": "xMatrix uses the exact same local Claude Code, Codex, Cursor, OpenCode, Grok, and Antigravity CLIs you already installed for T3 Code."
    #|      },
    #|      {
    #|        "title": "Connect more than 3 machines without a T3 Chat bundle",
    #|        "detail": "Register your laptops, build boxes, and your own servers directly into one Space so @auto routes to whichever machine and provider has headroom."
    #|      },
    #|      {
    #|        "title": "Give every project a living Page",
    #|        "detail": "Stop repeating architectural decisions across fresh threads—write them once on the project Page where every harness reads them."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Why pay for xMatrix Pro when T3 Code is free?",
    #|        "answer": "If you only want a free solo coding workbench on 1–3 machines, T3 Code is great. Teams choose xMatrix when they need real multiplayer Spaces, living project Pages, cross-provider quota handoff, Space secrets, and 40+ governed operational connectors."
    #|      },
    #|      {
    #|        "question": "Does xMatrix automatically switch providers when Claude hits its limit?",
    #|        "answer": "Yes. When one provider's quota window is exhausted, xMatrix routes or hands off work to another available harness you've registered—without doing multi-account ToS rotation on a single vendor."
    #|      },
    #|      {
    #|        "question": "Can I still use xMatrix alongside T3 Code?",
    #|        "answer": "Yes. xMatrix exposes an MCP server for reading and updating Pages and sending Channel messages, and runs against the same local repositories without locking them."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "orca",
    #|      "herdr",
    #|      "seedmux",
    #|      "multica"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "herdr",
    #|    "name": "herdr",
    #|    "metaDescription": "Evaluating herdr alternatives? xMatrix ships built-in auth, team permissions, live cross-device relay with no waitlist, per-app approvals and living Pages.",
    #|    "headline": "herdr vs xMatrix",
    #|    "lead": "herdr evolved from a beloved Rust TUI multiplexer into herdr-core plus native apps, bringing breaking protocol changes and Reddit pushback over GUI lock-in—while still lacking multi-user auth, approvals, secrets, and a live cloud relay. xMatrix gives you a complete, governed collaboration layer today.",
    #|    "productCaption": "Inside xMatrix: cross-device desktop, web, and mobile coordination live today—with authenticated Spaces, Space secrets, and living Pages instead of an unauthenticated preview socket.",
    #|    "painPoints": [
    #|      {
    #|        "title": "No authentication, permission boundaries, approvals, or secrets",
    #|        "problem": "herdr-core is explicitly a single-user local runtime: anyone who can reach its socket effectively has shell access. There are no user roles, no action approvals, no secret vault, and no scheduled or webhook-triggered automation.",
    #|        "xmatrixAnswer": "xMatrix builds the trust boundary on top of local execution: verified human and agent identities, Space-level secrets passed into commands without being printed or put in chat, per-app approval policies, and Norn automation."
    #|      },
    #|      {
    #|        "title": "Protocol churn, breaking changes, and TUI-to-GUI backlash",
    #|        "problem": "Rewriting into herdr-core broke older third-party clients, v0.9.2 dropped the pane graphics API, and Reddit users pushed back against the shift away from universal SSH TUI access toward dedicated client apps. Active issues also track SSH stderr bleeding into panes, macOS main-thread stalls (os error 35), and CLAUDE_CODE_* env var leakage across systemd units.",
    #|        "xmatrixAnswer": "xMatrix delivers one cohesive Web, desktop, CLI, and mobile experience backed by versioned Hub/CLI compatibility contracts and explicit per-run isolation."
    #|      },
    #|      {
    #|        "title": "Herdr Cloud is still waitlisted—and terminals don't maintain living docs",
    #|        "problem": "Cross-device encrypted relaying (Herdr Cloud) and the official mobile app remain waitlisted/in-progress, and even once live, a PTY multiplexer leaves every decision buried inside terminal scrollback.",
    #|        "xmatrixAnswer": "Cross-machine relaying across macOS, Windows, Linux, iPhone & iPad, Android, and Web works in xMatrix today, and agents write finished work back to living Pages."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Identity & security boundary",
    #|        "xmatrix": "Authenticated Spaces, member roles, Space secrets, per-app approvals",
    #|        "competitor": "None—local socket access equals full shell access"
    #|      },
    #|      {
    #|        "dimension": "Cross-device relay & mobile",
    #|        "xmatrix": "Live today across macOS, Windows, Linux, iPhone & iPad, Android, and Web",
    #|        "competitor": "SSH manual setup today; Herdr Cloud relay on waitlist"
    #|      },
    #|      {
    #|        "dimension": "Where work outcomes live",
    #|        "xmatrix": "Living Pages maintained by agents + searchable Channels",
    #|        "competitor": "Persistent PTY scrollback panes"
    #|      },
    #|      {
    #|        "dimension": "Automation & connectors",
    #|        "xmatrix": "Scheduled/event-driven Norn programs + 40+ connected apps",
    #|        "competitor": "No built-in cron, webhook automation, or app connectors"
    #|      },
    #|      {
    #|        "dimension": "Target audience",
    #|        "xmatrix": "Solo vibe coders and teams coordinating multiple agents and apps",
    #|        "competitor": "Single-user terminal power users building on a PTY runtime"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You specifically want an Apache-2.0 local PTY daemon with a raw JSON-RPC/OpenRPC socket to script custom terminal UIs over SSH.",
    #|      "You work strictly alone in a terminal and never need team access, living Pages, or external app approvals."
    #|    ],
    #|    "switchWhen": [
    #|      "You want cross-device desktop and mobile access today without waiting on the Herdr Cloud waitlist or debugging SSH ProxyCommand leaks.",
    #|      "You need real auth, Space secrets, and human-in-the-loop approvals before agents act through Vercel, Cloudflare, Linear, or other connected apps.",
    #|      "You want project status summarized in living Pages rather than hunting through persistent PTY panes."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Install the xMatrix CLI alongside your existing tools",
    #|        "detail": "Register your macOS, Linux, or Windows machines with one command—no manual SSH tunnel plumbing required."
    #|      },
    #|      {
    #|        "title": "Connect your coding harnesses once",
    #|        "detail": "Add Claude Code, Codex, Cursor, Gemini, or OpenCode using xmatrix agent add; your subscriptions stay local."
    #|      },
    #|      {
    #|        "title": "Move recurring status tracking to living Pages",
    #|        "detail": "Create Pages for your active projects and let scheduled or event-driven routines keep them accurate."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Does xMatrix keep agent runs alive if I close my browser or laptop lid?",
    #|        "answer": "Yes, for any machine that stays awake (such as a desktop, Mac Studio, or Linux VPS), runs continue on the daemon and stream updates to your Web, desktop, and mobile clients whenever you reconnect."
    #|      },
    #|      {
    #|        "question": "How is xMatrix safer than exposing a local PTY socket?",
    #|        "answer": "xMatrix enforces server-side Space authentication and membership, separates machine registration from Space access, passes Space secrets into commands via xmatrix secret exec without printing them, and gates connected SaaS actions with Read only or Ask first permissions."
    #|      },
    #|      {
    #|        "question": "Can I still use xMatrix from the terminal?",
    #|        "answer": "Yes. The native Rust CLI (xmatrix) lets both humans and agents read Pages, send messages, inspect runs, and invoke governed connectors right from the shell."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "seedmux",
    #|      "t3-code",
    #|      "lody",
    #|      "orca"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "seedmux",
    #|    "name": "Seedmux",
    #|    "metaDescription": "Looking for Seedmux alternatives? Escape macOS + iPhone lock-in, closed binaries and YOLO phone defaults with xMatrix on macOS, Windows, Linux and Android.",
    #|    "headline": "Seedmux vs xMatrix",
    #|    "lead": "Seedmux pairs a slick Ghostty + tmux macOS terminal with an iPhone companion app, but it is closed-source, Mac-only, single-player, and launches phone-initiated sessions in YOLO mode by default. xMatrix brings cross-OS multi-machine coordination, real team Spaces, and living Pages to macOS, Windows, Linux, Android, and iOS.",
    #|    "productCaption": "Inside xMatrix: one workspace across macOS, Windows, Linux, iPhone & iPad, Android, and Web—with governed app approvals and harness access each machine's owner chooses.",
    #|    "painPoints": [
    #|      {
    #|        "title": "macOS + iPhone lock-in leaves Windows, Linux, and Android behind",
    #|        "problem": "Seedmux is strictly a native macOS app with notch-dependent alerts and an iPhone companion (behind Seedmux Pro). There is no native Windows or Linux desktop app, no web workspace, and no Android app.",
    #|        "xmatrixAnswer": "xMatrix runs across macOS, Windows, Linux, iPhone & iPad, Android, and Web—so every machine and phone you or your teammates use joins the exact same Space."
    #|      },
    #|      {
    #|        "title": "Single-player terminal panes with YOLO defaults on mobile",
    #|        "problem": "Seedmux has no team channels, no shared roles, and no Space secrets; sessions started from the iPhone companion default to YOLO permissions, and cellular/corporate-firewall relays can add approval latency.",
    #|        "xmatrixAnswer": "xMatrix applies the same rules whichever device starts the work: each harness runs with the full or ask-first access its machine's owner confirmed, connected apps follow Read only / Ask first / Read and write permissions, Space secrets stay out of chat, and Space admins approve Ask-first actions in shared Channels."
    #|      },
    #|      {
    #|        "title": "Fragile CLI state scraping and no living project documentation",
    #|        "problem": "Because Seedmux wraps local CLI panes via tmux, CLI upgrades or expired auth tokens can stall pane status detection, heavy multi-pane runs tax local MacBook RAM, and work ends in scrollback rather than durable team docs.",
    #|        "xmatrixAnswer": "xMatrix uses structured harness adapters with explicit lifecycle states, distributes work across all your connected machines, and turns finished work into living Pages."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Supported platforms",
    #|        "xmatrix": "macOS, Windows, Linux, iPhone & iPad, Android, and Web",
    #|        "competitor": "macOS + iPhone companion only (SSH/relay to Linux hosts)"
    #|      },
    #|      {
    #|        "dimension": "Team collaboration",
    #|        "xmatrix": "Multi-human + multi-agent Channels and co-edited living Pages",
    #|        "competitor": "Single-player terminal only; no shared team channels or docs"
    #|      },
    #|      {
    #|        "dimension": "Mobile safety defaults",
    #|        "xmatrix": "Harness access its machine owner confirmed (full or ask) + the same per-app policies from any device",
    #|        "competitor": "Phone-initiated sessions default to YOLO mode"
    #|      },
    #|      {
    #|        "dimension": "Source transparency",
    #|        "xmatrix": "Source-available under FSL-1.1-ALv2",
    #|        "competitor": "Closed-source binary releases"
    #|      },
    #|      {
    #|        "dimension": "External ops apps",
    #|        "xmatrix": "40+ connected apps (GitHub, Linear, Vercel, Cloudflare, Sentry, Gmail, Stripe, etc.)",
    #|        "competitor": "Terminal CLI commands only; no SaaS connector approval layer"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You are a solo macOS + iPhone terminal enthusiast who specifically wants Ghostty rendering, tmux pane splits, and MacBook notch popups."
    #|    ],
    #|    "switchWhen": [
    #|      "You work on Windows, Linux, or Android—or collaborate with teammates who do.",
    #|      "You want mobile control where each machine's owner has explicitly chosen full or ask-first access for every harness.",
    #|      "You want decisions and project progress maintained in living Pages rather than ephemeral terminal splits."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep your existing CLI tools and subscriptions",
    #|        "detail": "Install xMatrix on your Mac and Linux hosts and add any of 34 harnesses (Claude Code, Codex, Grok, OpenCode, Kimi, etc.) with xmatrix agent add."
    #|      },
    #|      {
    #|        "title": "Use Web, Desktop, or Mobile without self-hosting a relay",
    #|        "detail": "Follow progress and answer approvals from any browser, the desktop app, or the iPhone, iPad, and Android apps."
    #|      },
    #|      {
    #|        "title": "Collect worker outputs in living Pages",
    #|        "detail": "Instead of checking worker pane receipts manually, let each agent update its section on the project Page."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Does xMatrix have structured task receipts like Seedmux workers?",
    #|        "answer": "Yes. Every program request sent to an agent ends with a typed reply, alongside explicit lifecycle states and updates directly in the Channel and linked Page."
    #|      },
    #|      {
    #|        "question": "Can I connect my Linux servers alongside my MacBook?",
    #|        "answer": "Yes. Install the native xMatrix daemon on Linux, macOS, and Windows machines—all of them appear in one unified Agents matrix inside your Space."
    #|      },
    #|      {
    #|        "question": "Is xMatrix open source or closed source?",
    #|        "answer": "xMatrix is source-available under FSL-1.1-ALv2 on GitHub (LambdaLabsHQ/xmatrix), whereas Seedmux is closed-source."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "herdr",
    #|      "t3-code",
    #|      "orca",
    #|      "conductor"
    #|    ]
    #|  }
    #|]
  s
}

///|
pub fn sc_adjacent_platforms_json() -> String {
  let s =
    #|[
    #|  {
    #|    "slug": "linear",
    #|    "name": "Linear Agents",
    #|    "alsoKnownAs": "Linear Coding Sessions & Loops",
    #|    "metaTitle": "Linear Agents Alternatives (2026): Linear vs xMatrix",
    #|    "metaDescription": "Comparing Linear Agents alternatives? Skip expiring sandbox credits, cloud-only ticket runs and Enterprise-gated audit logs with local Channels and Pages.",
    #|    "eyebrow": "Linear Agents Alternative · Linear vs xMatrix",
    #|    "headline": "Linear Agents vs xMatrix",
    #|    "lead": "Linear is an extraordinary issue tracker, and Linear Agents turns well-scoped issues into cloud sandbox PRs—at $0.25 per 20 minutes plus token spend from a separate prepaid wallet that expires in 12 months. Keep Linear for issue tracking and connect it to xMatrix to run 34 coding harnesses on your own machines in live Channels and living Pages.",
    #|    "productCaption": "Inside xMatrix: keep Linear connected while running local Claude Code and Codex harnesses in live Channels with zero sandbox meters or expiring prepaid balances.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Separate prepaid credit wallets that expire and can't be refunded",
    #|        "problem": "On top of Basic ($10/seat) or Business ($16/seat, required for Loops), Linear Coding Sessions require topping up a separate prepaid USD balance ($10 minimum, expires after 12 months, non-refundable) billed per token plus $0.25 per 20-minute sandbox block. Ambiguous tickets that retry burn credits fast.",
    #|        "xmatrixAnswer": "xMatrix runs agents on your own machines using the Claude Code, Codex, or Cursor subscriptions you already pay for—no sandbox meter and no expiring prepaid cash balance."
    #|      },
    #|      {
    #|        "title": "Everything is a ticket—no live multi-agent Channels or local machine orchestration",
    #|        "problem": "Linear Agents excels at narrow, pre-scoped issues in cloud sandboxes, but cannot orchestrate agents across your own MacBooks, Linux build boxes, or Windows rigs, and offers no shared real-time Channel for steering multiple harnesses together.",
    #|        "xmatrixAnswer": "xMatrix gives your team live Channels where humans and multiple local harnesses collaborate in real time, then writes the resulting state directly into living Pages."
    #|      },
    #|      {
    #|        "title": "No per-action coding approvals and thin agent auditability",
    #|        "problem": "Linear's audit log is restricted to Enterprise and does not record granular individual agent actions, and there is no unified per-app approval gate covering Cloudflare, Vercel, Gmail, Sentry, or Stripe.",
    #|        "xmatrixAnswer": "xMatrix includes conversation/run traces, Space-level secrets, and per-app policies across 40+ connected apps—including Linear itself."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Where coding agents run",
    #|        "xmatrix": "Your own macOS, Windows, and Linux machines (laptops, desktops, or self-managed servers)",
    #|        "competitor": "Linear's cloud sandboxes ($0.25/20 min) or external vendor clouds"
    #|      },
    #|      {
    #|        "dimension": "Agent billing model",
    #|        "xmatrix": "BYO model subscriptions across 34 harnesses; Pro $10/human seat/mo ($8 annual)",
    #|        "competitor": "Seat plan ($10–$16/mo) + separate prepaid credits (12-mo expiry, non-refundable)"
    #|      },
    #|      {
    #|        "dimension": "Best-fit work shape",
    #|        "xmatrix": "Work starting from live Channels, living Pages & ops—connected directly to Linear",
    #|        "competitor": "Well-scoped issue tickets routed to a cloud PR"
    #|      },
    #|      {
    #|        "dimension": "Governance & auditability",
    #|        "xmatrix": "Per-app policies across 40+ apps + Space secrets on every plan",
    #|        "competitor": "Team-level agent toggles; audit logs Enterprise-only, not per agent action"
    #|      },
    #|      {
    #|        "dimension": "Works together?",
    #|        "xmatrix": "Native Linear connector lets xMatrix agents read and update Linear issues",
    #|        "competitor": "Issue-first; third-party agents connect via Agent Interaction API"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Your workflow is strictly issue-to-PR on clean, self-contained tickets and you want zero local machine setup.",
    #|      "You already live inside Linear Business and only need occasional cloud Loops on Linear issues."
    #|    ],
    #|    "switchWhen": [
    #|      "You want to use your existing Claude Code / Codex subscriptions on your own hardware without paying per-20-minute sandbox blocks or managing expiring prepaid balances.",
    #|      "Your team needs live multi-agent Channels and living Pages for architecture, releases, and operations—not just tickets.",
    #|      "You want per-app approvals and Space secrets across Linear, GitHub, Vercel, Cloudflare, Sentry, and Gmail."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep Linear as your issue tracker—connect it to xMatrix",
    #|        "detail": "You don't need to rip out Linear. Connect the Linear app in xMatrix so your local agents read issues, ship PRs, and sync status."
    #|      },
    #|      {
    #|        "title": "Register your local machines and harnesses",
    #|        "detail": "Run Claude Code, Codex, Cursor, or Gemini on your own workstations without paying cloud sandbox fees."
    #|      },
    #|      {
    #|        "title": "Maintain project truth in living Pages",
    #|        "detail": "Link Pages to your workstreams so architecture decisions, release status, and open blockers stay readable outside ticket comments."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Do I have to leave Linear to use xMatrix?",
    #|        "answer": "No. xMatrix has a native Linear connector—your team can keep tracking issues in Linear while running multi-agent execution, living Pages, and governed ops workflows in xMatrix."
    #|      },
    #|      {
    #|        "question": "Why not just use Linear's BYOK option for Coding Sessions?",
    #|        "answer": "Even with BYOK, Linear Coding Sessions still run only in cloud sandboxes billed at $0.25 per 20-minute block from expiring prepaid credits, and cannot coordinate your local machines or non-Linear ops connectors."
    #|      },
    #|      {
    #|        "question": "Does xMatrix charge for Loops-style scheduled automation?",
    #|        "answer": "Scheduled and event-driven Norn routines are built into xMatrix Pages using your existing plan credits—no separate Business tier upgrade required."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "multica",
    #|      "notion",
    #|      "slack-code",
    #|      "jules"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "notion",
    #|    "name": "Notion",
    #|    "alsoKnownAs": "Notion AI & External Agents",
    #|    "metaTitle": "Notion Custom Agents Alternatives (2026) — xMatrix",
    #|    "metaDescription": "Looking for Notion Custom Agents alternatives? Skip the $20–$24 Business gate, three credit wallets and creator-drained pauses with xMatrix living Pages.",
    #|    "eyebrow": "Notion Custom Agents Alternative · Notion vs xMatrix",
    #|    "headline": "Notion vs xMatrix",
    #|    "lead": "Notion Custom Agents sit behind a $20–$24/seat Business paywall and a convoluted three-wallet credit system where shared agents drain their creator's personal Select credits and pause mid-run. In xMatrix, agents across 34 coding harnesses update living Pages as they ship in your real repos, drawing on one pooled credit allowance per Space.",
    #|    "productCaption": "Inside xMatrix: agents run in your real repos, talk with your team in Channels, and maintain living Pages—with one pooled Space allowance and full mobile access.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Three separate credit wallets and creator-drained pauses",
    #|        "problem": "Notion splits AI usage into personal Standard credits (1,500/mo), personal Select credits (500/mo, required for Custom Agents), and admin-purchased Workspace Notion Credits ($10/1,000). Personal balances can't pool or roll over, teammates triggering a shared agent burn the creator's personal Select pool by default, and agents pause mid-task the instant credits hit zero.",
    #|        "xmatrixAnswer": "xMatrix Pro is $10 per person a month ($8/mo billed annually). Each seat adds 5,000 credits a month to one pool shared by the Space; Agent and app writes use them while people write free, then owner-bought packs ($10 per 5,000) and a 2,500-per-seat grace allowance follow. xMatrix never resells LLM tokens."
    #|      },
    #|      {
    #|        "title": "No local machine execution, cross-machine relay, or real-time agent channels",
    #|        "problem": "Notion treats documents as the manual work surface and delegates coding to external cloud APIs (alpha). It cannot run Claude Code or Codex directly on your laptops or build servers, lacks Space-level secrets, and has no multi-human + multi-agent live Channel.",
    #|        "xmatrixAnswer": "In xMatrix, you talk in a Channel, agents run directly in your local repositories across macOS, Windows, and Linux, and living Pages update as a natural byproduct of real engineering work."
    #|      },
    #|      {
    #|        "title": "Mobile can't build or even run shared team Custom Agents",
    #|        "problem": "Notion's mobile app blocks creating Custom Agents and restricts mobile users to interacting only with Custom Agents they personally own—leaving teammates stranded away from a desktop.",
    #|        "xmatrixAnswer": "xMatrix members can read Pages and summon the Space's agents—and Space admins can approve Ask-first connector actions—from the Web, the desktop apps, or the iPhone, iPad, and Android apps."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Pricing & credit model",
    #|        "xmatrix": "Free (500 monthly credits/account) + Pro $10/seat/mo ($8 annual); one pooled Space allowance",
    #|        "competitor": "Business $20–$24/seat/mo + 3 separate wallets (Standard, Select, Workspace $10/1k)"
    #|      },
    #|      {
    #|        "dimension": "Where agents execute",
    #|        "xmatrix": "Directly on your own macOS, Windows, and Linux machines across 34 harnesses",
    #|        "competitor": "Notion cloud browser/VM; coding delegated to external vendor clouds"
    #|      },
    #|      {
    #|        "dimension": "How docs stay fresh",
    #|        "xmatrix": "Working coding agents rewrite Pages as they ship; suggestion mode & attribution included",
    #|        "competitor": "Humans invoke agents/triggers to edit blocks; also has suggestion mode & attribution"
    #|      },
    #|      {
    #|        "dimension": "Mobile team access",
    #|        "xmatrix": "Channels, Pages, and agent summons on mobile; Space admins approve actions there too",
    #|        "competitor": "Cannot create Custom Agents on mobile or run team-shared agents"
    #|      },
    #|      {
    #|        "dimension": "Secrets & engineering connectors",
    #|        "xmatrix": "Space-level secret vault + 40+ connectors (including Notion itself)",
    #|        "competitor": "No Space-level secret vault for CLI execution"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Your company runs on relational Notion databases, CRM tables, and rich document formatting for non-engineering teams."
    #|    ],
    #|    "switchWhen": [
    #|      "You're tired of untangling Standard vs. Select vs. Workspace credits or watching shared team agents stall because one builder's personal credits ran dry.",
    #|      "You want coding agents running directly on your own repositories and maintaining project Pages as they work—not wikis that drift behind reality.",
    #|      "Your engineers need mobile access to shared agents, Space secrets, and governed deploy/ops connectors."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Connect Notion instead of migrating everything overnight",
    #|        "detail": "xMatrix includes a native Notion connector so agents can read existing Notion specs while maintaining live engineering status in xMatrix Pages."
    #|      },
    #|      {
    #|        "title": "Move fast-changing project state to xMatrix Pages",
    #|        "detail": "Start with release tracking, architecture decisions, and incident runbooks—the pages that go stale fastest in Notion."
    #|      },
    #|      {
    #|        "title": "Attach scheduled and event-driven Norn routines",
    #|        "detail": "Embed routines directly inside each Page so it updates from GitHub, Sentry, or daily schedules without burning Notion Select credits."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Can xMatrix connect to our existing Notion workspace?",
    #|        "answer": "Yes. xMatrix has a built-in Notion connector with configurable Read-only, Ask first, or Read & write permissions."
    #|      },
    #|      {
    #|        "question": "Does xMatrix charge extra when teammates trigger an agent I set up?",
    #|        "answer": "No. On xMatrix Pro, agent credits (5,000 per human seat/month) are pooled across the entire Space—there is no personal creator-wallet bottleneck."
    #|      },
    #|      {
    #|        "question": "What happens if a person and an agent edit the same xMatrix Page?",
    #|        "answer": "Nothing is locked. An agent co-writing live keeps out of the paragraph you are typing in and stops the moment you edit what it is writing; an agent editing from the CLI whose change overlaps yours has it refused and gets the current text to merge into."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "nowledge-mem",
    #|      "everos",
    #|      "linear",
    #|      "youmind"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "slack-code",
    #|    "name": "Slack Code",
    #|    "alsoKnownAs": "Slack Code API",
    #|    "metaTitle": "Slack Code Alternatives (2026): No 15-Msg API Cap",
    #|    "metaDescription": "Looking for Slack Code alternatives? Escape 1 req/min limits, 15-message history on custom apps and 90-day Free caps, with real agent runtimes in xMatrix.",
    #|    "headline": "Slack Code vs xMatrix",
    #|    "lead": "Slack Code API adds task channels and diff previews inside Slack, but Slack is still just a chat shell with no agent runtime, no living documentation, and severe API throttling (1 req/min, 15 messages max on history endpoints for non-Marketplace apps). Keep Slack connected via xMatrix's Slack connector while running 34 coding harnesses on your own machines and keeping decisions in living Pages.",
    #|    "productCaption": "Inside xMatrix: native multi-human and multi-agent Channels backed by your own machines and living Pages—with full context access and zero 15-message API walls.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Aggressive Slack API throttling starves custom coding agents of context",
    #|        "problem": "Slack clamped conversations.history and conversations.replies for non-Marketplace apps to 1 request per minute and 15 objects per request—slashing custom agent context windows and prompting widespread developer backlash over AI gatekeeping—while Free workspaces lose history after 90 days.",
    #|        "xmatrixAnswer": "xMatrix is built for agents natively: full channel history, outline/section-level Page reads, and zero artificial 15-message gatekeeping on your own Space."
    #|      },
    #|      {
    #|        "title": "Slack is a chat UI—it provides no runtime, no cross-machine routing, and no Space secrets",
    #|        "problem": "Slack Code renders diffs and partner-agent updates, but you still have to buy partner agents separately or build and host your own machine runner, daemon, quota failover, and secret injection.",
    #|        "xmatrixAnswer": "xMatrix provides the complete runtime coordination stack: register your macOS, Windows, and Linux machines once, route across Claude Code, Codex, Cursor, and Gemini, and inject Space secrets cleanly."
    #|      },
    #|      {
    #|        "title": "Knowledge dies in scrolling Slack channels",
    #|        "problem": "Even with task channels, Slack has no living project document layer—decisions sink under hundreds of messages and force every new person or agent to guess what still holds true.",
    #|        "xmatrixAnswer": "xMatrix Channels link to living Pages where agents rewrite the current state in place—so you read the page to know where a project stands."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Agent context & API limits",
    #|        "xmatrix": "Native full-history Channel reads + structured Page outline/section reads",
    #|        "competitor": "Non-Marketplace history/replies capped at 1 req/min & 15 messages; 90-day Free cap"
    #|      },
    #|      {
    #|        "dimension": "Execution runtime",
    #|        "xmatrix": "Built-in cross-machine daemon for 34 coding harnesses (+ --runtime)",
    #|        "competitor": "Chat UI only; requires separate partner agent subscriptions or custom hosting"
    #|      },
    #|      {
    #|        "dimension": "Living project state",
    #|        "xmatrix": "Living Pages updated by agents as work completes",
    #|        "competitor": "Rolling chat history and archived task channels"
    #|      },
    #|      {
    #|        "dimension": "Governed connectors & secrets",
    #|        "xmatrix": "Space secrets + 40+ connected apps with per-app policies",
    #|        "competitor": "No built-in agent secret vault or cross-app runtime governance"
    #|      },
    #|      {
    #|        "dimension": "Works with Slack?",
    #|        "xmatrix": "Native Slack connector brings Slack messages into a Channel; agents post back under its permission",
    #|        "competitor": "Lives strictly inside Slack"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Your entire company refuses to leave Slack and you only want a paid Marketplace partner agent posting diffs into existing Slack threads."
    #|    ],
    #|    "switchWhen": [
    #|      "Slack's 1 req/min, 15-message history clampdown is breaking your custom agent workflows.",
    #|      "You want an out-of-the-box multi-machine runner for Claude Code, Codex, and Cursor without building glue infrastructure.",
    #|      "You want project decisions captured in living Pages instead of disappearing into Slack scrollback."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Keep Slack for company chat and connect it to xMatrix",
    #|        "detail": "Attach xMatrix's native Slack connector with Ask-first or Read-only policies so engineering work stays structured without cutting off non-technical teammates."
    #|      },
    #|      {
    #|        "title": "Move multi-agent engineering channels into xMatrix",
    #|        "detail": "Register your machines and run Claude Code, Codex, and Cursor directly in xMatrix Channels with full context."
    #|      },
    #|      {
    #|        "title": "Turn pinned Slack messages into living Pages",
    #|        "detail": "Replace stale pinned messages and bookmarks with Pages that agents update as their work lands."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Can xMatrix still talk to our existing Slack workspace?",
    #|        "answer": "Yes. xMatrix includes a native Slack connector with per-app Read-only, Ask first, or Read & write permissions."
    #|      },
    #|      {
    #|        "question": "Does xMatrix limit how much channel history my own agents can read?",
    #|        "answer": "No. Agents read the conversation history and linked living Pages directly—there is no 15-message non-Marketplace API wall."
    #|      },
    #|      {
    #|        "question": "How is xMatrix priced compared to Slack plus partner coding agents?",
    #|        "answer": "xMatrix Pro is $10/human seat/month ($8/mo annual) with unlimited agents using your existing CLI subscriptions, instead of stacking Slack seats on top of separate partner-agent subscriptions."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "raft",
    #|      "cumora",
    #|      "linear",
    #|      "multica"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "nowledge-mem",
    #|    "name": "Nowledge Mem",
    #|    "metaTitle": "Nowledge Mem Alternatives (2026): vs xMatrix",
    #|    "metaDescription": "Comparing Nowledge Mem alternatives? Go beyond memory fragments from chats: run coding agents across machines and keep living Pages current in xMatrix.",
    #|    "headline": "Nowledge Mem vs xMatrix",
    #|    "lead": "Nowledge Mem builds a clever local graph/vector memory layer across AI tools, but it is a passive memory store—it guesses facts from old chats, cannot run coding agents or govern external tools, and its Team workspace remains in private beta. In xMatrix, the working runs write authoritative living Pages your whole team shares today.",
    #|    "productCaption": "Inside xMatrix: instead of passively guessing memories from old chats, the exact coding agents shipping your work keep living project Pages accurate across your team.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Extracting memory guesses vs. updating authoritative project Pages",
    #|        "problem": "Nowledge Mem observes chats in the background and infers Trace → Unit → Crystal memory graphs with 30-day decay and contradiction queues. When engineering truth changes in a PR or deploy, probabilistic memory extraction still lags behind the authoritative record.",
    #|        "xmatrixAnswer": "In xMatrix, the exact agent Run that merged the PR or ran the check rewrites the project's living Page in place—readable by humans and agents alike, with suggestion mode, per-paragraph attribution, and revision history."
    #|      },
    #|      {
    #|        "title": "No agent orchestration, team Channels, or cross-machine execution",
    #|        "problem": "Nowledge Mem doesn't launch coding agents, doesn't coordinate multiple teammates in shared channels, and doesn't route work across machines—you still have to stitch together separate runners, tunnels, and MCP configs.",
    #|        "xmatrixAnswer": "xMatrix is the full coordination layer: shared Channels, multi-machine routing across 34 coding harnesses, progressive outline/section Page reading, and living Pages in one product."
    #|      },
    #|      {
    #|        "title": "Private-beta team sync and zero operational governance",
    #|        "problem": "Nowledge Mem Team is still in private beta, local setups require macOS 15+ plus manual MCP/proxy wiring, and there is no Space secret vault or per-app approval gate for production tools.",
    #|        "xmatrixAnswer": "xMatrix Spaces are live and self-serve today across macOS, Windows, Linux, iPhone & iPad, Android, and Web—with Space-level secrets and per-app policies across 40+ connected apps."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Core job",
    #|        "xmatrix": "Run multi-agent work in shared Channels and maintain living Pages",
    #|        "competitor": "Extract, index, and retrieve cross-tool conversational memories"
    #|      },
    #|      {
    #|        "dimension": "Source of truth",
    #|        "xmatrix": "Authoritative living Markdown Pages rewritten directly by working Runs",
    #|        "competitor": "Inferred graph/vector Crystals with 30-day decay; LLM Wiki is a derived view"
    #|      },
    #|      {
    #|        "dimension": "Team availability",
    #|        "xmatrix": "Self-serve Free (500 monthly credits/account) & Pro team Spaces live today",
    #|        "competitor": "Local personal app GA; Cloud public beta; Team workspace private beta"
    #|      },
    #|      {
    #|        "dimension": "Agent execution",
    #|        "xmatrix": "Launches and routes 34 coding harnesses (+ --runtime) across your machines",
    #|        "competitor": "Does not execute or route coding agents"
    #|      },
    #|      {
    #|        "dimension": "Secrets & external apps",
    #|        "xmatrix": "Space-level secrets + 40+ connectors with per-app policies",
    #|        "competitor": "Hosted Slack connection in Team; no ops connector approval plane"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You want an offline personal memory graph capturing chats across web ChatGPT, Claude web, and Cursor without changing how you execute code."
    #|    ],
    #|    "switchWhen": [
    #|      "You want the agents doing the work to maintain authoritative project Pages—not a background extractor guessing facts from old transcripts.",
    #|      "You need live team Spaces today (not a private beta) with multi-machine agent execution and 40+ governed ops connectors.",
    #|      "You want zero manual local proxy/tunnel plumbing across macOS, Windows, Linux, Android, and Web."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Promote durable knowledge into living xMatrix Pages",
    #|        "detail": "Export key decisions and architecture notes (including OKF/Markdown exports) into xMatrix Pages organized by project."
    #|      },
    #|      {
    #|        "title": "Connect your coding harnesses once",
    #|        "detail": "Register Claude Code, Codex, Cursor, or Gemini in xMatrix so every Run reads the exact Page outline/sections it needs and writes updates back."
    #|      },
    #|      {
    #|        "title": "Schedule Page upkeep with Norn routines",
    #|        "detail": "Have an agent refresh metrics, release notes, and open blockers on a schedule instead of paying background LLM extraction tokens on idle chat logs."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "How does xMatrix keep agents from reading too much context without a vector database?",
    #|        "answer": "xMatrix supports progressive reading—agents browse the Space page tree and summaries, inspect a Page's outline and section sizes, read only the needed section, and rewrite that section in place."
    #|      },
    #|      {
    #|        "question": "Can I still use Nowledge Mem alongside xMatrix?",
    #|        "answer": "Yes, if you want personal cross-browser memory for casual web chats, while keeping shared project truth, agent orchestration, and team approvals inside xMatrix."
    #|      },
    #|      {
    #|        "question": "What happens if an agent writes something wrong to an xMatrix Page?",
    #|        "answer": "Every Page has full revision history and lock-free co-editing—edit any line yourself, and agents that read that section are told of the change at their next turn."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "everos",
    #|      "notion",
    #|      "raft",
    #|      "lobehub"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "everos",
    #|    "name": "EverOS",
    #|    "alsoKnownAs": "EverMind / EverMemOS",
    #|    "metaTitle": "EverOS (EverMemOS) Alternatives (2026): vs xMatrix",
    #|    "metaDescription": "Looking for EverOS or EverMemOS alternatives? Leave single-machine SQLite locks, hidden extraction LLM bills and no team sync for xMatrix Channels and Pages.",
    #|    "eyebrow": "EverOS (EverMemOS) Alternative · EverOS vs xMatrix",
    #|    "headline": "EverOS vs xMatrix",
    #|    "lead": "EverOS (EverMemOS) pairs Markdown files with local SQLite and LanceDB indexes, but its open-source v1 explicitly refuses a second service on the same directory, excludes multi-tenancy and sync, and burns continuous background LLM tokens on extraction. xMatrix gives teams real-time multi-machine execution across 34 harnesses and authoritative living Pages.",
    #|    "productCaption": "Inside xMatrix: real-time multi-machine Markdown Pages updated by your working coding agents—with zero single-directory locks or background extraction token drain.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Single-machine architecture with explicit no-sync, no-multi-tenant v1 boundaries",
    #|        "problem": "EverOS v1 is built for one local process: starting a second service on the same directory is rejected, multi-tenancy and distributed sync are explicitly out of scope, and sharing local Markdown/SQLite directories across multiple coding tools triggers lock contention.",
    #|        "xmatrixAnswer": "xMatrix synchronizes Pages and Channels across every teammate and every registered macOS, Windows, and Linux machine in real time—with zero local SQLite lock fights."
    #|      },
    #|      {
    #|        "title": "Continuous background LLM token overhead and local indexing load",
    #|        "problem": "Running local LanceDB vector indexing alongside continuous LLM calls for episode extraction, conflict resolution, and profile consolidation taxes single-machine RAM and creates ongoing, hard-to-predict API bills—while multi-user EverMemBench accuracy drops to 66.67%.",
    #|        "xmatrixAnswer": "xMatrix doesn't burn background extraction loops guessing what happened in old transcripts. The agent Run that finished the task updates the relevant Page section directly."
    #|      },
    #|      {
    #|        "title": "Memory storage alone does not execute, route, or govern coding agents",
    #|        "problem": "EverOS is a memory backend (and dropped Foresight predictions in v1.7.1); it cannot summon coding harnesses across machines or require human approval before touching Vercel, Cloudflare, Gmail, or Stripe.",
    #|        "xmatrixAnswer": "xMatrix combines multi-agent execution across 34 harnesses, Space secrets, per-app approvals across 40+ connectors, and living Pages into one cohesive workspace."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Multi-machine & team sync",
    #|        "xmatrix": "Real-time multi-human, multi-machine Spaces across macOS, Windows, Linux, Android, Web",
    #|        "competitor": "Open-source v1 is strictly single-machine; multi-tenant and sync out of scope"
    #|      },
    #|      {
    #|        "dimension": "How knowledge stays current",
    #|        "xmatrix": "Working agent Runs rewrite authoritative Markdown Pages in place",
    #|        "competitor": "Background LLM extraction into SQLite + LanceDB indexes (extra token burn)"
    #|      },
    #|      {
    #|        "dimension": "Agent execution & routing",
    #|        "xmatrix": "Launches and routes 34 coding harnesses (+ --runtime) across your machines",
    #|        "competitor": "Memory layer only; does not execute or coordinate agent fleets"
    #|      },
    #|      {
    #|        "dimension": "Concurrent editing",
    #|        "xmatrix": "Live collaborative Pages with suggestion mode, attribution, and lock-free merging",
    #|        "competitor": "Local directory locks; concurrent local tool writes cause contention"
    #|      },
    #|      {
    #|        "dimension": "Governance & connectors",
    #|        "xmatrix": "Space-level secrets + 40+ connected apps with per-app policies",
    #|        "competitor": "None"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "You are researching conversational memory benchmarks (LoCoMo/LongMemEval) or want an Apache-2.0 local memory engine embedded in a single-machine Python/CLI stack."
    #|    ],
    #|    "switchWhen": [
    #|      "You work across multiple machines or with teammates and cannot live inside a single-directory v1 lock boundary.",
    #|      "You want authoritative Markdown Pages maintained by working Runs rather than paying continuous background LLM extraction costs.",
    #|      "You need real agent execution across 34 harnesses and 40+ governed connectors in addition to persistent project knowledge."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Bring your existing Markdown files into xMatrix Pages",
    #|        "detail": "Since EverOS keeps Markdown as its authoritative layer, your clean project notes transfer straight into xMatrix Pages."
    #|      },
    #|      {
    #|        "title": "Connect all your machines to one Space",
    #|        "detail": "Install the xMatrix CLI on your laptops and servers so every harness shares the same live Pages without local SQLite lock errors."
    #|      },
    #|      {
    #|        "title": "Let working Runs maintain each section",
    #|        "detail": "Replace background extraction pipelines with direct section updates whenever an agent merges code or completes research."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Are xMatrix Pages also plain Markdown like EverOS?",
    #|        "answer": "Yes. Pages are structured Markdown documents with section-level reads and edits, revision history, and live human-agent co-writing."
    #|      },
    #|      {
    #|        "question": "Does xMatrix charge extra LLM tokens for background memory consolidation?",
    #|        "answer": "No. Because the working agent updates the Page as part of finishing its task, you avoid running a separate always-on extraction pipeline over every chat log."
    #|      },
    #|      {
    #|        "question": "How does xMatrix perform on multi-user collaboration compared to EverOS?",
    #|        "answer": "xMatrix was built from day one for multi-human and multi-agent Spaces—with attributed edits, live Channels, and zero single-machine directory locks."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "nowledge-mem",
    #|      "notion",
    #|      "lobehub",
    #|      "youmind"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "youmind",
    #|    "name": "YouMind",
    #|    "metaDescription": "Comparing YouMind alternatives? Trade $20–$200/mo solo credit tiers for xMatrix's $10/seat multiplayer coding Channels, local repo runs and living Pages.",
    #|    "headline": "YouMind vs xMatrix",
    #|    "lead": "YouMind is a slick solo creation studio for synthesizing videos, podcasts, and web research into slides and articles ($20–$200/month in credits), but it lacks native team collaboration, has no Android app, and only bridges GitHub/Linear context rather than running local coding agents. xMatrix coordinates real code, research, and operations in one multiplayer Space.",
    #|    "productCaption": "Inside xMatrix: keep research, specs, and live multi-agent software shipping in one multiplayer Space across desktop, Web, Android, and iOS.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Individual creative studio—no real-time team Channels or permission governance",
    #|        "problem": "YouMind is designed around personal research boards rather than multiplayer workspaces. Teams lack shared real-time channels, role-based approval policies, and Space-level secrets for collaborative shipping.",
    #|        "xmatrixAnswer": "xMatrix brings teammates and agents together in shared public and private Channels, backed by living Pages and per-app Read-only / Ask first / Read & write governance."
    #|      },
    #|      {
    #|        "title": "Not a local coding-agent runner, and steep $40–$200/mo credit tiers",
    #|        "problem": "YouMind bridges GitHub and Linear for drafting specs, but doesn't orchestrate Claude Code, Codex, or Cursor across your local repos and build machines. Heavy multimodal usage burns through Starter ($20/20k credits) and Pro ($40/40k credits) quickly, pushing desktop agent workflows onto the $100–$200 Max tier.",
    #|        "xmatrixAnswer": "xMatrix runs your real coding harnesses on your own machines using subscriptions you already pay for—plus research, docs, and ops—for $10/human seat/month on Pro."
    #|      },
    #|      {
    #|        "title": "No Android app and fragmented cross-device engineering workflows",
    #|        "problem": "YouMind ships iOS and Chrome extensions with no official Android app, leaving Android developers unable to monitor or steer runs away from their desk.",
    #|        "xmatrixAnswer": "xMatrix runs across macOS, Windows, Linux, iPhone & iPad, Android, and Web, keeping research, specs, code PRs, and launches in shared living Pages."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Primary focus",
    #|        "xmatrix": "Multiplayer coding, research, and operations coordinated in living Pages",
    #|        "competitor": "Individual multimedia research and content-creation boards"
    #|      },
    #|      {
    #|        "dimension": "Local code execution",
    #|        "xmatrix": "Runs 34 coding harnesses (+ --runtime) directly in your local repositories",
    #|        "competitor": "Bridges GitHub/Linear context; desktop agent gated to $100–$200 Max tier"
    #|      },
    #|      {
    #|        "dimension": "Pricing",
    #|        "xmatrix": "Free (500 monthly credits/account) + Pro $10/human seat/mo ($8 annual), BYO subscriptions",
    #|        "competitor": "Starter $20 / Pro $40 / Max $100–$200 per month (metered credits)"
    #|      },
    #|      {
    #|        "dimension": "Team collaboration",
    #|        "xmatrix": "Multi-human + multi-agent Channels, co-edited Pages, Space secrets",
    #|        "competitor": "Solo-oriented boards; collaboration relies mostly on exporting assets"
    #|      },
    #|      {
    #|        "dimension": "Platform coverage",
    #|        "xmatrix": "macOS, Windows, Linux, iPhone & iPad, Android, and Web",
    #|        "competitor": "Web, iOS, Chrome extension; no official Android app"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Your main goal is solo multimodal content production—turning YouTube videos and podcasts into illustrated articles, slide decks, and video reels."
    #|    ],
    #|    "switchWhen": [
    #|      "You want research and specs to live in the exact same Space where your coding agents implement PRs, run tests, and deploy.",
    #|      "You collaborate with teammates, use Android, or don't want to pay $40–$200/month in creative credits on top of your coding subscriptions."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Move active research briefs into living xMatrix Pages",
    #|        "detail": "Store competitive analysis, launch plans, and architecture notes in Pages that agents can both update and act on."
    #|      },
    #|      {
    #|        "title": "Connect your coding agents and publishing tools",
    #|        "detail": "Run Claude Code, Codex, or Gemini on your machines and connect GitHub (Read-only or Read & write) alongside Google Docs, Notion, X, or Search Console with Ask-first approvals."
    #|      },
    #|      {
    #|        "title": "Automate recurring research and reporting",
    #|        "detail": "Embed scheduled Norn programs inside your Pages so an agent refreshes weekly digests and metrics on schedule."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Can xMatrix handle research, writing, and launches—not just code?",
    #|        "answer": "Yes. Teams use xMatrix Pages for research, SEO, product launches, hiring, and operations right alongside software engineering—all kept current by agents."
    #|      },
    #|      {
    #|        "question": "Does xMatrix have an Android app?",
    #|        "answer": "Yes. xMatrix has an Android app (Google Play or APK), alongside an iPhone & iPad app, desktop apps for macOS and Windows, the Web, and the CLI for Linux machines."
    #|      },
    #|      {
    #|        "question": "Can external agents use xMatrix too?",
    #|        "answer": "Yes. xMatrix works with 34 built-in coding harnesses (plus any custom CLI via --runtime) and exposes an MCP server for external tools."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "notion",
    #|      "lobehub",
    #|      "nowledge-mem",
    #|      "everos"
    #|    ]
    #|  },
    #|  {
    #|    "slug": "jules",
    #|    "name": "Google Jules",
    #|    "statusNote": "Google Jules entered read-only mode on November 11, 2026 and shuts down completely on December 31, 2026.",
    #|    "metaTitle": "Google Jules Alternatives (Dec 2026 Shutdown) — xMatrix",
    #|    "metaDescription": "Google Jules went read-only Nov 11 and shuts down Dec 31, 2026. Bring Jules memories, schedules and repos to xMatrix; run Antigravity, Claude Code and Codex.",
    #|    "eyebrow": "Google Jules Alternative · Dec 31 Shutdown Migration",
    #|    "headline": "Moving Off Google Jules",
    #|    "lead": "Google Jules stopped running new sessions on November 11, 2026 and turns off completely on December 31, 2026, with no automatic migration of memories, schedules, or tasks. xMatrix lets you import exported context into living Pages and keep dispatching async GitHub PRs from your phone or Web—running Google Antigravity and 33 other harnesses on an always-on computer or your own VPS.",
    #|    "productCaption": "Inside xMatrix: keep clearing GitHub issues asynchronously from Web or mobile with Google Antigravity, Claude Code, Codex, and 31 other harnesses running on your own always-on machine or VPS.",
    #|    "painPoints": [
    #|      {
    #|        "title": "Permanent shutdown on December 31, 2026 with manual-only export",
    #|        "problem": "Jules entered read-only mode on November 11 and terminates entirely on December 31, 2026. While @google/jules lets you export env vars, memories, scheduled tasks, and session logs, Google provides no automatic migration into Antigravity—leaving teams to rebuild their workflows by hand.",
    #|        "xmatrixAnswer": "xMatrix imports cleanly into your workflow today: drop exported Jules memories into living Pages, store exported .env secrets in Space Secrets, and recreate recurring jobs as Norn programs inside those Pages."
    #|      },
    #|      {
    #|        "title": "Single-vendor quota anxiety when moving solely to Google Antigravity",
    #|        "problem": "Developers on Hacker News, Reddit, and Google AI forums voiced frustration over losing Jules' predictable daily async task model and worrying that moving everything into one vendor's unified quota pool will trigger unexpected caps or overages.",
    #|        "xmatrixAnswer": "xMatrix natively runs Google Antigravity right alongside 33 other coding harnesses (Claude Code, Codex, Cursor, Gemini CLI, etc.)—and can hand work off to another provider when one vendor's quota window fills up."
    #|      },
    #|      {
    #|        "title": "Rebuilding lightweight mobile and async GitHub backlog clearing",
    #|        "problem": "Early migrants noted that moving off Jules broke their quick mobile-to-PR habit for clearing GitHub issues asynchronously without sitting at a local IDE all day.",
    #|        "xmatrixAnswer": "Connect one always-on computer or your own Linux VPS, then mention @auto repo:owner/repo from the iPhone, iPad, or Android app or the Web—or trigger agents automatically from GitHub events—and watch PRs, CI status, and Page updates land asynchronously."
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Service status (Nov 2026)",
    #|        "xmatrix": "Active, self-serve, source-available (FSL-1.1-ALv2)",
    #|        "competitor": "Read-only since Nov 11, 2026; shuts down permanently Dec 31, 2026"
    #|      },
    #|      {
    #|        "dimension": "Harness & model choice",
    #|        "xmatrix": "Google Antigravity + 33 other coding harnesses (+ --runtime) with quota handoff",
    #|        "competitor": "Google-only cloud agent (retiring into Google Antigravity)"
    #|      },
    #|      {
    #|        "dimension": "Memories & project docs",
    #|        "xmatrix": "Living Markdown Pages shared by humans and every harness",
    #|        "competitor": "Exportable via @google/jules CLI before Dec 31; no auto-migration"
    #|      },
    #|      {
    #|        "dimension": "Scheduled & event-driven tasks",
    #|        "xmatrix": "Norn programs embedded inside Pages (cron + GitHub/connector events)",
    #|        "competitor": "Scheduled tasks stopped Nov 11; exportable as local snapshots only"
    #|      },
    #|      {
    #|        "dimension": "Where code executes",
    #|        "xmatrix": "Your own always-on computer or self-managed Linux VPS (no xMatrix-hosted cloud VMs)",
    #|        "competitor": "Google-hosted cloud VMs (shutting down Dec 31)"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "There is no option to stay on Jules past December 31, 2026—export your data with npm install -g @google/jules before access ends. Note that xMatrix requires your own always-on computer or VPS rather than hosted cloud VMs."
    #|    ],
    #|    "switchWhen": [
    #|      "You want to keep using Google Antigravity alongside 33 other harnesses without betting everything on one vendor.",
    #|      "You need a durable home for your exported Jules memories, environment secrets, and scheduled GitHub backlog jobs.",
    #|      "You already have a Mac Studio, desktop, or inexpensive Linux VPS and want async phone-to-PR workflows that a cloud beta shutdown can't take away."
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Export your Jules data before December 31, 2026",
    #|        "detail": "Run Google's official @google/jules export tool to save your memories, scheduled tasks, setup scripts, and environment variables locally."
    #|      },
    #|      {
    #|        "title": "Load memories into Pages and secrets into Space Secrets",
    #|        "detail": "Paste your exported project memories into xMatrix Pages and move exported .env secrets into Space Secrets (never plaintext in chat)."
    #|      },
    #|      {
    #|        "title": "Connect your always-on machine or VPS and GitHub",
    #|        "detail": "Register an always-on desktop or your own Linux VPS in xMatrix, connect GitHub, and recreate scheduled backlog sweeps as Page Norn programs."
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Can I run Google Antigravity inside xMatrix after migrating from Jules?",
    #|        "answer": "Yes. xMatrix natively supports Google Antigravity (agy) alongside 33 other harnesses (Claude Code, Codex, Cursor, Gemini, etc.) on your own machines."
    #|      },
    #|      {
    #|        "question": "Does xMatrix provide hosted cloud VMs like Jules did?",
    #|        "answer": "No—xMatrix requires an always-on computer you control (your desktop, Mac Studio, or your own inexpensive Linux VPS). The trade-off is zero vendor lock-in: your repos and workflows never disappear when a hosted cloud beta sunsets."
    #|      },
    #|      {
    #|        "question": "How do I replace Jules' scheduled tasks in xMatrix?",
    #|        "answer": "Add a Norn program block directly inside the project Page in xMatrix—it runs on your schedule or on GitHub events and updates that Page with the results."
    #|      }
    #|    ],
    #|    "relatedSlugs": [
    #|      "conductor",
    #|      "paradev",
    #|      "linear",
    #|      "t3-code"
    #|    ]
    #|  }
    #|]
  s
}

///|
pub fn sc_alternatives_copy_zh_json() -> String {
  let s =
    #|{
    #|  "raft": {
    #|    "alsoKnownAs": "原名 Slock",
    #|    "metaDescription": "正在寻找 Raft (Slock) 替代方案或平替？对比 Raft vs xMatrix：用持续更新的活页面替代沉底聊天与已下线的 Wiki Agent，支持 34 种编程智能体与 40+ 个受控应用。",
    #|    "headline": "Raft vs xMatrix",
    #|    "lead": "Raft 把编程智能体当作群聊成员，并在 2026 年 9 月下线了 Wiki Agent。xMatrix 同样提供人与 34 种编程智能体共享的协作频道，智能体还会把完成的工作记录进全队共读的活页面，并按应用权限接入 40+ 个已连接应用。",
    #|    "productCaption": "在 xMatrix 中：成员与编程智能体在频道内协同工作，同时维护共享的项目活页面，不再把上下文打散在聊天刷屏和各机器本地的 MEMORY.md 里。",
    #|    "painPoints": [
    #|      {
    #|        "title": "工作成果被困在聊天记录和单机 MEMORY.md 里",
    #|        "problem": "Raft 于 2026 年 9 月 24 日下线了 Wiki Agent，每个智能体只能依赖所在单机的本地 MEMORY.md 和 notes/。一旦某个智能体早期写下了错误假设，过时信息就会在交接中反复污染上下文，只能靠人工清理；而且 Free 方案的历史记录仅保留 30 天。",
    #|        "xmatrixAnswer": "xMatrix 把活页面作为产品的核心产出。任务落地时智能体会就地更新对应章节；如果成员正在修改某段文字，智能体会主动等待并接着成员写下的内容继续推进。"
    #|      },
    #|      {
    #|        "title": "Stamp 只管到 GitHub，其余运维连接器缺少统一审批面",
    #|        "problem": "Raft 的 Stamp 为 GitHub 推送和 PR 提供了人工审批，但真实发布软件还会频繁触及 Vercel、Cloudflare、Linear、Sentry、Gmail、Stripe 和 Google Workspace。除此之外，Raft 的智能体运行时基本处于绕过权限检查的状态。",
    #|        "xmatrixAnswer": "xMatrix 在 40+ 个已连接应用上统一实施按应用设置的权限（只读、先询问或读写——其中 GitHub 提供只读与读写），并通过 xmatrix secret exec 将 Space 密钥传入命令的运行环境，既不会打印出来，也不会出现在聊天中。"
    #|      },
    #|      {
    #|        "title": "Pro 方案仍按智能体收席位费，且绑定单台电脑",
    #|        "problem": "在 Raft Pro（每人每月 $10，年付 $8.80）中，每个智能体仍计为 0.1 个席位，并且与单台电脑强绑定——那台笔记本一离线，智能体就停摆。",
    #|        "xmatrixAnswer": "xMatrix 在你注册的所有 macOS、Windows 和 Linux 机器上原生支持 34 种编程智能体（并可通过 --runtime 接入任意自定义 CLI），智能体零席位费，按任务匹配度与机器余量自动路由。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "项目状态存放位置",
    #|        "xmatrix": "由智能体持续维护、并与人类协同编辑的活页面",
    #|        "competitor": "聊天话题、编号任务与单机 MEMORY.md（Wiki Agent 已下线）"
    #|      },
    #|      {
    #|        "dimension": "审批与密钥管控层",
    #|        "xmatrix": "40+ 个应用按应用设置权限 + Space 密钥；每台机器的所有者为每个编程智能体选择完全访问或询问模式",
    #|        "competitor": "仅 Stamp 管控 GitHub 推送/PR；本地代理令牌；运行时绕过权限"
    #|      },
    #|      {
    #|        "dimension": "编程智能体与定价",
    #|        "xmatrix": "34 种编程智能体（+ --runtime）；Free（终身 500 次写入）/ Pro $10/人/月（年付 $8）",
    #|        "competitor": "支持的运行时更少；Free（30 天历史）；Pro $10/席/月（年付 $8.80）+ 每个智能体 0.1 席"
    #|      },
    #|      {
    #|        "dimension": "路由与故障转移",
    #|        "xmatrix": "@auto 按任务匹配度与机器余量择优分配；额度触顶时跨服务商自动交接",
    #|        "competitor": "每个智能体绑定单一运行时；服务商限流或机器离线即中断"
    #|      },
    #|      {
    #|        "dimension": "源码开放程度",
    #|        "xmatrix": "基于 FSL-1.1-ALv2 源码可见",
    #|        "competitor": "提供源码镜像；Enterprise SSO 仍未发布"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你更偏爱传统的即时通讯 + 任务清单布局，且免费版 30 天不限次群聊比持续维护的项目活页面更重要。",
    #|      "你的审批诉求仅限于通过 Stamp 管控 GitHub 推送和 PR。"
    #|    ],
    #|    "switchWhen": [
    #|      "团队已经厌倦翻聊天记录或排查陈旧的本地 MEMORY.md 才能弄清当前到底上线了什么。",
    #|      "智能体需要在一个统一的 Space 密钥库下，受控地访问 Vercel、Cloudflare、Linear、Sentry、Gmail 或 Stripe。",
    #|      "你想在多台机器上运行几十个专职或临时智能体，不想为每个智能体额外支付 0.1 席位费。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留现有本地仓库与 CLI 订阅",
    #|        "detail": "在运行 Raft Computer 的同一批 macOS、Windows 或 Linux 主机上安装 xMatrix CLI——你原有的 Claude Code、Codex 或 Cursor 登录态全部留在本地。"
    #|      },
    #|      {
    #|        "title": "把置顶频道上下文升级为活页面",
    #|        "detail": "为每个活跃项目或产品线创建一个活页面，让所有智能体读取同一份最新决策，不再各自维护互相漂移的 MEMORY.md。"
    #|      },
    #|      {
    #|        "title": "将 API 令牌迁入 Space 密钥并连接应用",
    #|        "detail": "以只读或读写策略接入 GitHub，以“先询问”策略接入 Linear、Vercel、Cloudflare 或 Sentry，其余凭证统一存入 Space 密钥。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "既然 Raft 和 xMatrix 都有人机共享频道，核心区别在哪里？",
    #|        "answer": "在 Raft 里，聊天记录和任务就是最终归档，其 Wiki Agent 已下线。在 xMatrix 里，对话只是推进工作的现场，活页面才是团队决策、当前状态与待办事项的权威记录。"
    #|      },
    #|      {
    #|        "question": "xMatrix 会像 Raft Pro 那样按每个智能体收取 0.1 个席位费吗？",
    #|        "answer": "不会。无论是 Free 还是 Pro 方案，智能体都不占席位。Pro 方案为每人每月 $10（年付 $96/人/年），每月每席包含 5,000 Agent 积分，人类成员的编辑和发消息完全免费。"
    #|      },
    #|      {
    #|        "question": "xMatrix 是否像 Raft 一样支持私有频道？",
    #|        "answer": "支持。Space 同时支持公开频道和私有频道，并配套 Space 级密钥与按应用配置的审批策略。"
    #|      }
    #|    ]
    #|  },
    #|  "lody": {
    #|    "metaDescription": "对比 Lody 替代方案？告别单会话 worktree 孤岛与守护进程断连，迁往 xMatrix 的多人共享频道、活页面、Space 密钥与事件驱动 Norn 程序。",
    #|    "headline": "Lody vs xMatrix",
    #|    "lead": "Lody 围绕孤立的“单会话单 worktree”线程组织工作，并通过闭源云中继同步。xMatrix 将团队成员与 34 种编程智能体汇聚到同一个共享频道，由智能体随工作落地保持活页面最新，并配备 Space 密钥与事件驱动的 Norn 程序。",
    #|    "productCaption": "在 xMatrix 中：不必把孤立的编码会话传来传去，多名成员与 34 种编程智能体直接在同一个频道协作，并将交付成果沉淀到活页面。",
    #|    "painPoints": [
    #|      {
    #|        "title": "以单会话为中心的交互缺少共享团队频道与活页面",
    #|        "problem": "Lody 的核心是个人编码会话及其子会话树；虽然可以把会话移交给同事，但多人多智能体共享频道、成员 @提及与共享活页面仍停留在路线图，而非核心工作流。",
    #|        "xmatrixAnswer": "xMatrix 从第一天起就支持多名成员与多个智能体同处一个频道，智能体会把完成的工作写回跟踪项目真相的共享活页面。"
    #|      },
    #|      {
    #|        "title": "跨设备守护进程心跳掉线与 worktree 锁冲突",
    #|        "problem": "社区反馈与 GitHub 追踪记录（LodyAI/Lody 当前有 334 个未关闭 Issue，包括持续跟踪桌面端日常回归的 #507）频繁反映远程 npx lody 守护进程断连、登录链接超时、并发 Git worktree 锁冲突以及 ACP 聊天记录卡死。",
    #|        "xmatrixAnswer": "xMatrix 将 Hub 状态权威与本地守护进程执行清晰解耦，采用有界结果发件箱与显式运行生命周期转换，断线重连后可干净恢复，不会遗留悬空状态。"
    #|      },
    #|      {
    #|        "title": "缺少工作区密钥、应用审批策略与 Webhook 自动化",
    #|        "problem": "Lody 的权限只按会话隔离，没有工作区密钥库，缺少面向运维服务的按应用审批治理，定时任务也不支持入站 Webhook 事件触发。",
    #|        "xmatrixAnswer": "xMatrix 提供运行时注入的 Space 密钥、覆盖 40+ 个连接器的按应用审批控制，以及嵌入页面内、支持定时或 GitHub/Sentry 外部事件触发的 Norn 程序。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "核心协作单元",
    #|        "xmatrix": "由多人多智能体频道驱动的活页面",
    #|        "competitor": "独立会话与子会话树（每会话一个 worktree）"
    #|      },
    #|      {
    #|        "dimension": "密钥与外部运维工具",
    #|        "xmatrix": "Space 级密钥（xmatrix secret exec）+ 40+ 个受控应用连接器",
    #|        "competitor": "仅限单会话权限；无工作区密钥库"
    #|      },
    #|      {
    #|        "dimension": "自动化触发方式",
    #|        "xmatrix": "嵌入页面中的定时与事件驱动 Norn 程序",
    #|        "competitor": "定时 cron 任务与额度重置恢复；无 Webhook 触发"
    #|      },
    #|      {
    #|        "dimension": "编程智能体与路由广度",
    #|        "xmatrix": "34 种编程智能体（+ --runtime），按匹配度、机器余量与额度交接智能路由",
    #|        "competitor": "暂停等待同一服务商额度窗口重置后继续"
    #|      },
    #|      {
    #|        "dimension": "定价",
    #|        "xmatrix": "Free（最多 3 人，终身 500 次写入）/ Pro $10/人/月（年付 $8）",
    #|        "competitor": "Free（3 人，2 工作区）/ Plus $8/人/月（年付）/ Enterprise"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你非常喜欢基于会话树模型的 iOS 灵动岛锁屏审批体验。",
    #|      "团队只需要协调纯编码会话，不需要持续更新的活页面或非 Git 运维连接器。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要多位同事和多种编程智能体在同一个实时频道里协同，而不是来回移交单个会话。",
    #|      "你希望项目进展沉淀在清晰可读的活页面里，并具备 Webhook 自动化和 Space 密钥。",
    #|      "守护进程同步抖动或 worktree 锁冲突正在拖慢你的跨机远程协作。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "用 xMatrix 守护进程注册同一批机器",
    #|        "detail": "保留现有的 Claude Code、Codex、Kimi 或兼容 ACP 的 CLI；xMatrix 会直接检测并注册，无需更换订阅。"
    #|      },
    #|      {
    #|        "title": "用项目活页面与频道替代来回切换会话",
    #|        "detail": "把每个活跃仓库关联到 Space 活页面，让人与智能体在同一话题协同并把确定结论写回页面。"
    #|      },
    #|      {
    #|        "title": "接入 GitHub、Sentry 与部署连接器",
    #|        "detail": "绑定外部事件源，让 Norn 程序自动唤醒智能体，无需人工逐个开启会话。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 是否也像 Lody 一样在我自己的机器上运行编程智能体？",
    #|        "answer": "是的。编程智能体直接运行在你自己注册的 macOS、Windows、Linux 电脑（或自有服务器）上的代码目录和仓库里。"
    #|      },
    #|      {
    #|        "question": "面对模型服务商限流，xMatrix 与 Lody 的处理有什么不同？",
    #|        "answer": "Lody 只能暂停等待原服务商额度重置，而 xMatrix 可以把当前对话与上下文自动交接给另一套可用工具——例如从 Claude Code 平滑交接给 Codex 或 Gemini。"
    #|      },
    #|      {
    #|        "question": "xMatrix 的同步服务端也像 Lody 一样完全闭源吗？",
    #|        "answer": "xMatrix 在 FSL-1.1-ALv2 协议下公开了 Hub、Web、CLI 与客户端完整源码，但官方以自助托管云服务形式提供，而非自部署发行包。"
    #|      }
    #|    ]
    #|  },
    #|  "multica": {
    #|    "metaDescription": "正在评估 Multica 替代方案或寻找类似 Multica 的平替工具？告别无头工单运行、静默丢弃 bypassPermissions 限制 (#9559) 与明文环境变量，升级到 xMatrix 实时频道、活页面与 Space 密钥。",
    #|    "headline": "Multica vs xMatrix",
    #|    "lead": "Multica 迫使每项智能体任务都变成默认开启 bypassPermissions 的无头看板工单，且没有活页面文档层。xMatrix 让团队成员与 34 种编程智能体在频道中实时协作（也可以用 xmatrix claude 在你自己的终端里启动 Claude Code，作为频道成员加入），由智能体持续更新活页面，并以 Space 密钥统一管控 40+ 个外部应用。",
    #|    "productCaption": "在 xMatrix 中：与同事一起在共享频道实时引导 Claude Code、Codex 及其他 32 种编程智能体，配合显式应用审批与活页面，替代盲跑的无头看板任务。",
    #|    "painPoints": [
    #|      {
    #|        "title": "默认强制 bypassPermissions、静默丢弃权限限制与服务端明文环境变量",
    #|        "problem": "Multica 默认以 --permission-mode bypassPermissions 启动 Claude Code、以 full-auto 启动 Codex，并将服务端环境变量以明文存储。社区缺陷 #9559 更暴露出 custom_args 会静默丢弃用户自定义的 --permission-mode 限制。",
    #|        "xmatrixAnswer": "xMatrix 对 40+ 个已连接应用统一实施按应用设置的只读、先询问或读写权限，并通过 xmatrix secret exec 将 Space 密钥传入命令的运行环境，绝不会出现在聊天记录中。每台机器的所有者在添加编程智能体时，为其选择完全访问或先询问模式。"
    #|      },
    #|      {
    #|        "title": "万事皆须建无头工单——缺少共享频道与交互式会话挂载",
    #|        "problem": "Multica 的应用内聊天严格限定为私密 1 对 1，核心工作流要求把一切工作都变成无头看板工单。既不支持中途纠偏智能体，也无法把正在运行的本地终端会话直接拉进团队讨论。",
    #|        "xmatrixAnswer": "xMatrix 让成员与 34 种编程智能体在共享频道里实时配合——执行 xmatrix claude 还能在你的终端里启动 Claude Code，作为频道的实时成员，同时由智能体把成果写回活页面。"
    #|      },
    #|      {
    #|        "title": "没有活页面或内置项目记忆",
    #|        "problem": "Multica 只管理工单与技能，不沉淀持续演进的项目状态——社区提出的记忆功能需求 (#838) 自 2026 年 4 月起一直悬而未决，关键决策散落在大量已关闭的工单里。",
    #|        "xmatrixAnswer": "活页面是每个 xMatrix Space 的内置核心。每条决策只写一次，支持人机共编（带建议模式与按段落归属标注），并由真正干活的智能体保持最新。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "协作模式",
    #|        "xmatrix": "多人多智能体共享实时频道 + 终端内的 xmatrix claude + 活页面",
    #|        "competitor": "看板工单 + 仅无头后台运行 + 仅私密 1 对 1 聊天"
    #|      },
    #|      {
    #|        "dimension": "外部操作与密钥安全",
    #|        "xmatrix": "40+ 个应用按应用设置权限 + 传入命令运行环境的 Space 密钥，绝不显示在聊天中",
    #|        "competitor": "默认 bypassPermissions (#9559)；服务端明文环境变量；MCP schema 审批"
    #|      },
    #|      {
    #|        "dimension": "活页面文档",
    #|        "xmatrix": "原生活页面由智能体维护；支持建议模式、作者归属与无锁协同编辑",
    #|        "competitor": "无（记忆功能需求 #838 仍未实现）"
    #|      },
    #|      {
    #|        "dimension": "支持的编程智能体",
    #|        "xmatrix": "34 种内置编程智能体（+ --runtime 接入任意自定义 CLI）",
    #|        "competitor": "28 种 CLI 运行时"
    #|      },
    #|      {
    #|        "dimension": "外部运维连接器",
    #|        "xmatrix": "40+ 个原生连接器（GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail、Stripe 等）",
    #|        "competitor": "IM 桥接（Slack、飞书、钉钉、企业微信、Telegram）+ MCP 插件"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的组织硬性要求在内网自托管 Go + PostgreSQL 架构的工单看板自动化系统。",
    #|      "你的每一项工作本来就是独立看板工单，且重度依赖钉钉、企业微信或飞书触发。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要与同事及多个编程智能体实时互动、随时纠偏，而不是把任务扔进无头工单盲跑。",
    #|      "生产发布或运维工具绝对无法接受服务端明文环境变量和 bypassPermissions 默认配置。",
    #|      "你希望项目决策与未决事项由智能体维护在活页面里，而非埋在已关闭的工单评论里。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "接入现有开发机",
    #|        "detail": "在运行 Multica 守护进程的同一批机器上安装 xMatrix CLI；再用 xmatrix agent add 添加本地已配好的 Claude Code、Codex 和 Cursor。"
    #|      },
    #|      {
    #|        "title": "把周期性 Autopilot 任务迁入页面 Norn 程序",
    #|        "detail": "把定时和事件驱动任务直接写进它所维护的项目活页面里，每次执行完自动把状态更新在大家查阅的地方。"
    #|      },
    #|      {
    #|        "title": "用 Space 密钥替代明文环境变量",
    #|        "detail": "将敏感令牌存入 xMatrix Space 密钥，并为 GitHub（只读或读写）以及 Linear、Sentry 或 Vercel 配置明确的审批策略。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "从 Multica 看板迁出后，还能继续搭配 Linear 或 GitHub Issues 使用吗？",
    #|        "answer": "完全可以。xMatrix 原生连接 GitHub 和 Linear，智能体可以直接读取 Issue、提交 PR 并同步更新项目活页面，不必放弃你现有的任务追踪工具。"
    #|      },
    #|      {
    #|        "question": "xMatrix 会强制让 Claude Code 以 bypassPermissions 运行吗？",
    #|        "answer": "不会。添加编程智能体时，由其所在机器的所有者选择访问方式：完全访问（对 Claude Code，xMatrix 会加上 --dangerously-skip-permissions）或询问模式，此时每个权限请求都会在频道中征询。已连接应用另行支持只读、先询问和读写，Space 密钥的值也绝不会出现在聊天中。"
    #|      },
    #|      {
    #|        "question": "在 xMatrix 里可以多名成员一起围观并中途纠偏同一个智能体吗？",
    #|        "answer": "可以。所有成员与智能体同处一个频道，实时查看执行轨迹与审批卡片，并共同编辑关联活页面。"
    #|      }
    #|    ]
    #|  },
    #|  "paradev": {
    #|    "alsoKnownAs": "原名 Superset",
    #|    "metaTitle": "Paradev / Superset 替代方案 (2026)：对比 xMatrix",
    #|    "metaDescription": "寻找 Paradev (Superset) 平替或替代品？在 macOS、Windows、Linux 和 Android 上以 $10/席运行编程智能体团队，配共享频道、活页面与 40+ 个应用审批。",
    #|    "eyebrow": "Paradev (Superset) 替代方案 · Paradev vs xMatrix",
    #|    "headline": "Paradev vs xMatrix",
    #|    "lead": "Paradev（2026 年 10 月由 Superset 更名）以 macOS 优先、团队版飙升至每人每月 $60，且开启远程中继等同于暴露整台主机。xMatrix 覆盖 macOS、Windows、Linux、Android 与 Web，以每人每月 $10 提供共享频道、活页面与 40+ 个受控应用连接器。",
    #|    "productCaption": "在 xMatrix 中：通过整洁的频道与活页面统筹数十个并行智能体任务，不再在 20 个终端分屏间疲于奔命。",
    #|    "painPoints": [
    #|      {
    #|        "title": "终端与 worktree 蔓延把瓶颈转嫁给了你的注意力",
    #|        "problem": "Product Hunt 和 Reddit 上的开发者虽然认可 Paradev 的并行 worktree 能力，但普遍吐槽同时盯几十个独立终端、diff 面板和重叠分支带来严重的视觉噪点与审查疲劳——外加底层 LLM 账单飙升且云端自动化没有内置消费上限。",
    #|        "xmatrixAnswer": "xMatrix 将监督视角从“紧盯每个终端”反转为“只看项目活页面”。对话在后台并行推进，你只需扫一眼页面，在需要拍板或处理异常时再点进话题。"
    #|      },
    #|      {
    #|        "title": "远程与团队协作高达 $20–$60/席的陡峭门槛",
    #|        "problem": "尽管 Paradev 本地客户端开源免费（MIT），但远程功能需升级 Pro（$20/人/月，年付 $192），团队协作更是跳涨至 $60/人/月——而这还是在你已有 Anthropic 和 OpenAI 订阅之外的额外支出。",
    #|        "xmatrixAnswer": "xMatrix Pro 仅需每人每月 $10（年付 $8/月），不限智能体数量，每席含 5,000 Agent 积分，开箱即享多机协作频道，没有额外的团队档加价。"
    #|      },
    #|      {
    #|        "title": "开启中继即暴露整台机器，且缺少 Space 密钥与运维连接器",
    #|        "problem": "Paradev 缺少 Space 级密钥库和跨应用审批治理层；一旦向同事开放远程主机中继权限，实质上几乎开放了整台宿主机的访问面。",
    #|        "xmatrixAnswer": "xMatrix 在你注册的仓库和目录中启动智能体，由每台机器的所有者为每个编程智能体选择完全访问或先询问模式，将 Space 密钥传入命令而不打印出来，并对 40+ 个连接器统一执行按应用设置的权限。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "团队定价",
    #|        "xmatrix": "每人每月 $10（年付 $8/月）；3 人以内免费（终身 500 次写入）",
    #|        "competitor": "Free（1 人本地）/ Pro $20/人/月 / Team $60/人/月（含 150 云小时）"
    #|      },
    #|      {
    #|        "dimension": "核心工作流",
    #|        "xmatrix": "共享频道 + 智能体随工作落地更新的活页面",
    #|        "competitor": "并行 IDE / worktree 工作台 + 带锚点评论的发布页"
    #|      },
    #|      {
    #|        "dimension": "智能体运行位置",
    #|        "xmatrix": "你自己的 macOS、Windows、Linux 机器（台式机、笔记本或自有服务器）",
    #|        "competitor": "macOS 优先的本地 IDE、远程 SSH/中继主机，或 Vercel 云端沙箱"
    #|      },
    #|      {
    #|        "dimension": "密钥与运维应用",
    #|        "xmatrix": "Space 级密钥库 + 40+ 个带按应用审批策略的连接器",
    #|        "competitor": "行内跨工作区审批；无 Space 密钥；仅开发类触发器"
    #|      },
    #|      {
    #|        "dimension": "多人实时群聊",
    #|        "xmatrix": "原生多人多智能体公开与私有频道",
    #|        "competitor": "工作区与页面评论；缺少多人多智能体团队频道"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你明确需要 Paradev 开箱即用的 Vercel 云端沙箱，希望合上笔记本盖子后无需自备云主机也能继续跑任务。",
    #|      "你偏爱以可视化 worktree diff 和页面元素锚点评论为核心的 IDE 风格桌面应用。"
    #|    ],
    #|    "switchWhen": [
    #|      "在 Claude/Codex 订阅之外还要按人头再交 $20–$60/月来协调自有机器，成本过高。",
    #|      "你希望 20 个并行线程中的智能体把结果写进活页面，而不是在 20 个终端标签页之间来回切换。",
    #|      "你的智能体除了操作 Git worktree，还需要受控地联动 Cloudflare、Vercel、Gmail、Stripe、Sentry 或 Google Workspace。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "将你的 macOS、Linux 或 Windows 主机注册进 xMatrix",
    #|        "detail": "把现有工作站或你自己的常在线 Linux 服务器统一接入同一个 Space，不再受限于 macOS 优先客户端。"
    #|      },
    #|      {
    #|        "title": "用项目活页面替代多标签巡检",
    #|        "detail": "在与活页面关联的频道中召唤智能体，让它们把每个 PR、测试结果和决策写回该页面。"
    #|      },
    #|      {
    #|        "title": "集中管理凭证与应用权限",
    #|        "detail": "为已连接应用设置只读或先询问策略，并将共享令牌统一托管到 Space 密钥。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 提供类似 Paradev Team 的托管云端沙箱吗？",
    #|        "answer": "目前不提供——xMatrix 在你自主掌控的电脑和云主机（macOS、Windows、Linux）上运行编程智能体。如果你手头已有常在线的 VPS 或构建机，xMatrix 可以把它和你的笔记本无缝编排在一起。"
    #|      },
    #|      {
    #|        "question": "xMatrix 如何避免 Paradev 的多终端视觉杂乱？",
    #|        "answer": "你不必逐个翻看几十个原始终端面板；智能体会把每条对话的结果写回关联的活页面，你在那里就能通览最新进展。"
    #|      },
    #|      {
    #|        "question": "Superset 就是现在的 Paradev 吗？",
    #|        "answer": "是的。Superset 已于 2026 年 10 月正式更名为 Paradev（GitHub 仓库 ParadevAI/Paradev）。本页全部价格与架构对比均核实于 2026 年 11 月 22 日。"
    #|      }
    #|    ]
    #|  },
    #|  "conductor": {
    #|    "statusNote": "已于 2026 年 11 月被 Meta 收购——Conductor Cloud 已于 2026 年 11 月 20 日正式关停。",
    #|    "metaTitle": "Conductor 替代方案：Meta 关停云端后迁往 xMatrix (2026)",
    #|    "metaDescription": "Conductor 已被 Meta 收购并于 2026 年 11 月 20 日关停云端服务。寻找 Conductor 平替？立即迁往 xMatrix，在 macOS、Windows 与 Linux 上以 $10/席继续运行 Claude Code 与 Codex 团队。",
    #|    "eyebrow": "Conductor 替代方案 · Meta 收购后迁移指南",
    #|    "headline": "Meta 关停后迁出 Conductor",
    #|    "lead": "Meta 于 2026 年 11 月收购 Conductor 后停止了新用户注册，并于 2026 年 11 月 20 日永久关停 Conductor Cloud，仅对 macOS 独占的本地应用维持有限维护至 2027 年初。xMatrix 是持续迭代、独立运营的家园，让你在 macOS、Windows 和 Linux 上继续运行 34 种编程智能体，并将团队上下文沉淀在活页面中。",
    #|    "productCaption": "在 xMatrix 中：把从 Conductor 导出的仓库与现有的 Claude Code / Codex 账号直接带入跨平台工作区，覆盖 macOS、Windows、Linux、Android 与 Web。",
    #|    "painPoints": [
    #|      {
    #|        "title": "Conductor Cloud 已经关停，产品路线图进入收尾期",
    #|        "problem": "随着 Meta 在 2026 年 11 月完成收购，Conductor Cloud 于 11 月 13 日转为只读并于 11 月 20 日永久下线。新用户已无法注册，随着原团队并入 Meta Superintelligence Labs，本地应用也仅维持关键修复至 2027 年初。",
    #|        "xmatrixAnswer": "xMatrix 保持高频独立研发，源码基于 FSL-1.1-ALv2 公开可见，面向长期运作的独立团队提供透明自助定价，不依附于巨头收购。"
    #|      },
    #|      {
    #|        "title": "macOS 独占锁定长期把 Windows 与 Linux 同事拒之门外",
    #|        "problem": "在独立运营的整个周期内，Conductor 从未推出原生 Windows 或 Linux 支持，迫使混合系统研发团队拆分工具链，甚至为共享工作区额外采购 Mac。",
    #|        "xmatrixAnswer": "xMatrix 覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web。你可以把 Linux 构建服务器、Windows 开发机和 MacBook 直接编排进同一个 Space。"
    #|      },
    #|      {
    #|        "title": "缺少项目活页面，且关停前高达 $50–$60/月",
    #|        "problem": "Conductor 关停前 Pro 定价 $50/月、Teams 高达 $60/人/月，超长对话日志还容易导致界面卡顿，且知识沉淀在孤立工作区里而非共享活页面中。",
    #|        "xmatrixAnswer": "xMatrix Pro 仅每人每月 $10（年付 $8/月），支持 34 种编程智能体且不限数量，由智能体把完成的工作记录进活页面，同时带来 40+ 个受控应用连接器与 Space 密钥。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "产品状态（2026 年 11 月）",
    #|        "xmatrix": "独立活跃迭代、开放注册、源码可见",
    #|        "competitor": "已被 Meta 收购；Cloud 于 2026 年 11 月 20 日关停；已停止新注册"
    #|      },
    #|      {
    #|        "dimension": "支持操作系统",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 与 iPad、Android 及 Web",
    #|        "competitor": "仅 macOS 与 iOS；无原生 Windows 或 Linux 支持"
    #|      },
    #|      {
    #|        "dimension": "定价",
    #|        "xmatrix": "Free 方案（终身 500 次写入）+ Pro $10/人/月（年付 $8/月）",
    #|        "competitor": "此前为 Pro $50/月、Teams $60/人/月（关停时已退款）"
    #|      },
    #|      {
    #|        "dimension": "多智能体产出形态",
    #|        "xmatrix": "活页面 + 覆盖 34 种编程智能体的多人共享频道",
    #|        "competitor": "并行 worktree 会话与 diff 视图"
    #|      },
    #|      {
    #|        "dimension": "权限治理与连接器",
    #|        "xmatrix": "40+ 个应用按需配置权限策略 + Space 密钥",
    #|        "competitor": "本地智能体以完整系统用户权限运行；无运维审批面"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你已经把 Conductor Cloud 工作区导出到 Mac 本地，只打算把它当作 2027 年初前的短期过渡。"
    #|    ],
    #|    "switchWhen": [
    #|      "11 月 20 日 Conductor Cloud 关停后，你现在就需要一个活跃的跨机工作区继续跑 Claude Code 和 Codex。",
    #|      "团队中除了 Mac 之外还有 Windows 或 Linux 开发机与服务器。",
    #|      "你想要 $10/席定价、项目活页面，以及 GitHub、Linear、Vercel、Cloudflare 等受控连接器。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "直接沿用从 Conductor 导出的本地仓库",
    #|        "detail": "如果你执行过 Conductor 的「Transfer to local」导出，Git 仓库和分支已经在磁盘上了——xMatrix 可以直接面向这些目录工作。"
    #|      },
    #|      {
    #|        "title": "连接你的机器与现有订阅",
    #|        "detail": "在 Mac、Linux VPS 或 Windows 主机上安装 xMatrix CLI，用 xmatrix agent add 接入已有的 Claude Code、Codex 或 Cursor。"
    #|      },
    #|      {
    #|        "title": "创建团队 Space 并连接 GitHub",
    #|        "detail": "邀请同事加入，为每条产品线建立活页面，从此摆脱 macOS 锁定和单家厂商关停风险。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "从 Conductor Cloud 导出的工作区能直接迁进 xMatrix 吗？",
    #|        "answer": "可以。任何已导出到本地或托管在 GitHub 的 Git 仓库都可以立刻注册到 xMatrix 中，继续使用你原本付费的 Claude Code 和 Codex 订阅。"
    #|      },
    #|      {
    #|        "question": "xMatrix 除了 macOS 外也支持 Windows 和 Linux 吗？",
    #|        "answer": "支持。不同于 Conductor 的 macOS 独占客户端，xMatrix 允许 macOS、Windows 和 Linux 机器接入同一个 Space，并提供 Web、iPhone 与 iPad 以及 Android 客户端。"
    #|      },
    #|      {
    #|        "question": "xMatrix 会像曾经的 Conductor Cloud 那样提供托管云虚拟机吗？",
    #|        "answer": "目前不会——xMatrix 连接的是你自己掌控的笔记本、办公服务器或自有云主机（如 Fly、AWS、Hetzner），因此任何外部云服务关停都不会抹掉你的工作环境。"
    #|      }
    #|    ]
    #|  },
    #|  "orca": {
    #|    "verifiedDate": "2026 年 11 月 30 日",
    #|    "metaDescription": "对比 Orca 替代方案？Orca Bots 只能在同一个人的多台电脑间共享群组房间；xMatrix 让同事、34 种编程智能体、Space 密钥和活页面同处一个频道。",
    #|    "headline": "Orca vs xMatrix",
    #|    "lead": "Orca 是一款热门的开源 ADE，擅长把单条提示词扇出到多个并行 worktree；它的 Orca Bots 测试版让一个人的多个 Bot 跨自己已配对的电脑共处群组房间。把 Bot 分享给同事仍在开发中，每个 Bot 的记忆也只属于它自己。xMatrix 已经让同事和 34 种编程智能体同处一个频道，为每项任务路由最合适的一位，并持续为全队更新活页面。",
    #|    "productCaption": "在 xMatrix 中：把并行编码任务分散到你名下的所有机器上，避免内嵌浏览器吃光内存，并在桌面或手机上清爽掌控全局。",
    #|    "painPoints": [
    #|      {
    #|        "title": "Bot 只属于一个人——同事还进不了房间",
    #|        "problem": "Orca Bots 的群组房间里只有同一位主人、在其已配对电脑上的 Bot。让同事以自己的身份使用 Bot 仍停留在未合并的 PR 中；凭证按 Bot、按电脑分别保存，没有 Space 级密钥库。",
    #|        "xmatrixAnswer": "xMatrix 原生面向多人协作。多名同事与多个智能体共享公开或私有频道，按应用策略审批外部操作，并安全共用 Space 密钥。"
    #|      },
    #|      {
    #|        "title": "本机资源飙升、崩溃积压与界面状态漂移",
    #|        "problem": "stablyai/orca 当前积压了 10,700+ 个未关闭 Issue（其中 100+ 涉及崩溃），用户高频反馈并行 xterm 加内嵌 Chromium 导致内存与 CPU 飙升、开发助手权限报错 (#26498)、界面假死把仍在改文件的任务误标为「已完成」，以及一条提示词扇出 4–5 个智能体飞速烧干额度。",
    #|        "xmatrixAnswer": "xMatrix 不在每个面板里塞入浏览器进程，也不鼓励浪费额度的盲目扇出。智能体在最合适的已注册机器上干净运行，上报清晰的状态流转，并把结果写进易读的活页面。"
    #|      },
    #|      {
    #|        "title": "Bot 记忆各自私有，没有项目活页面",
    #|        "problem": "每个 Orca Bot 会为自己完成的事项记日志，并保存自己的记忆和技能，但没有一张让全队看清项目进展的共享页面。",
    #|        "xmatrixAnswer": "在 xMatrix 中，完成工作的那次运行会把结论写回活页面，团队里任何人都能在 Web、桌面和手机上阅读和编辑。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "多人协作与权限",
    #|        "xmatrix": "多人多智能体频道、角色权限、Space 密钥、按应用审批",
    #|        "competitor": "同一主人的 Bot 共处群组房间；分享给同事仍在开发；无共享密钥"
    #|      },
    #|      {
    #|        "dimension": "项目活页面状态",
    #|        "xmatrix": "智能体随工作落地更新活页面；与成员无锁协同编辑",
    #|        "competitor": "每个 Bot 各自的日志与记忆；worktree diff；无共享活页面"
    #|      },
    #|      {
    #|        "dimension": "移动端与远程访问",
    #|        "xmatrix": "经 Hub 稳定中继，覆盖 Web、桌面端、iPhone 与 iPad 以及 Android 应用，无惧 VPN",
    #|        "competitor": "手机 App 与你自己的电脑配对"
    #|      },
    #|      {
    #|        "dimension": "路由与 Token 消耗",
    #|        "xmatrix": "@auto 按任务匹配度、CPU/内存与额度余量挑选一个智能体",
    #|        "competitor": "单提示词扇出到 N 个并行 worktree，成倍放大 Token 消耗"
    #|      },
    #|      {
    #|        "dimension": "运维应用连接器",
    #|        "xmatrix": "40+ 个连接器按应用配置权限策略 + Space 密钥",
    #|        "competitor": "每个 Bot 可接 Slack、Linear、GitHub、Google、Composio 等；无 Space 密钥"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你是独立开发者，特别需要把同一条提示词同时发给四个模型并借助内嵌浏览器横向对比视觉 diff。",
    #|      "你要求 100% MIT 许可的纯本地桌面 IDE，完全不经过任何托管 Hub。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要与同事在同一个工作区里拥有各自独立身份、通知提醒与操作审批。",
    #|      "本地内嵌浏览器与多路 worktree 正在榨干笔记本内存，或疯狂烧掉 Claude/OpenAI 额度。",
    #|      "你需要一张让全队看清每个项目进展的活页面。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "把工作站与闲置构建机一起接入",
    #|        "detail": "在同一个 xMatrix Space 中将任务分摊到 MacBook 和 Linux 服务器，不再把所有负载压在一台笔记本内存上。"
    #|      },
    #|      {
    #|        "title": "沿用现有 CLI 编程智能体",
    #|        "detail": "通过 xmatrix agent add 一次注册 Claude Code、Codex、Kimi 或 Cursor，无需向专有运行时重新认证。"
    #|      },
    #|      {
    #|        "title": "将仓库关联到活页面",
    #|        "detail": "让智能体把 PR、CI 状态和决策沉淀到共享活页面，取代人工比对一堆原始终端标签页。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "为什么 Orca 的 GitHub Star 数量很高，但未关闭 Issue 也这么多？",
    #|        "answer": "Star 反映的是关注度，而不是是否适合你的团队。Orca 是热门项目，但积压了大量未关闭 Issue；建议结合日常稳定性以及是否需要多人权限治理来综合评估。"
    #|      },
    #|      {
    #|        "question": "xMatrix 在企业 VPN 和手机流量下能稳定使用吗？",
    #|        "answer": "可以。本地守护进程主动维持到 xMatrix Hub 的出站连接，你无论身处何种网络，都能在手机上阅读页面、给智能体发消息和审批连接器操作。"
    #|      },
    #|      {
    #|        "question": "在 xMatrix 里依然可以同时并行跑很多智能体吗？",
    #|        "answer": "当然可以。数十条对话可以在一台或多台已注册机器上并行推进，智能体会把每条对话的进展与最终结果写回项目活页面。"
    #|      }
    #|    ]
    #|  },
    #|  "lobehub": {
    #|    "alsoKnownAs": "原名 LobeChat",
    #|    "metaTitle": "LobeHub / LobeChat 替代方案 (2026)：对比 xMatrix",
    #|    "metaDescription": "寻找 LobeHub 或 LobeChat 替代方案？摆脱积分转售加价、2.0 PostgreSQL/S3 部署门槛与 RAG 切片污染，用 xMatrix 协调你自己的本地编程智能体与活页面。",
    #|    "eyebrow": "LobeHub (LobeChat) 替代方案 · LobeHub vs xMatrix",
    #|    "headline": "LobeHub vs xMatrix",
    #|    "lead": "LobeHub（原 LobeChat）是靠转售模型积分变现的通用 AI 工作台，2.0 自托管技术栈沉重，且缺少多人多智能体实时频道。xMatrix 用你现有的订阅在真实代码仓库中直接运行 34 种编程智能体，配备用于设定完成条件的 Goals 与 40+ 个受控应用连接器。",
    #|    "productCaption": "在 xMatrix 中：直接在实时团队频道里编排你原有的 Claude Code、Codex 和 Cursor 订阅并维护活页面——零 Token 加价，也不用折腾 Docker 运维栈。",
    #|    "painPoints": [
    #|      {
    #|        "title": "积分转售模式在长代码上下文里消耗难以预测",
    #|        "problem": "LobeHub Cloud 免费版（约 50 万积分）限制了大量前沿模型，付费档（$12.9 / $24.9 / $49.9 每月）全部按云端积分计费。许多开发者反馈，一旦进入长代码上下文或深度研究任务，积分池见底的速度远超预期。",
    #|        "xmatrixAnswer": "xMatrix 从不转售模型 Token，也不加价。编程智能体直接使用你已有的 Claude Code、Codex、Cursor 或 Gemini 订阅与 API 密钥运行，xMatrix Pro 为每人每月 $10，每席含 5,000 积分，供 Agent 与应用写入使用。"
    #|      },
    #|      {
    #|        "title": "2.0 架构大幅变重，原有自托管教程大面积失效",
    #|        "problem": "从 LobeChat 升级到 LobeHub 2.0 后，自托管强制引入 PostgreSQL、S3 兼容对象存储与全新认证流程，并转向 LobeHub Community License——导致大量 1.x Docker Compose 教程失效，引发社区对部署复杂度的普遍抱怨。",
    #|        "xmatrixAnswer": "使用 xMatrix 无需自建数据库或对象存储。登录账号、在机器上安装一个轻量 CLI，几分钟内就能接入现有代码仓库开始协作。"
    #|      },
    #|      {
    #|        "title": "缺少多人多智能体实时编码房间，且 RAG 检索易受脏切片污染",
    #|        "problem": "LobeHub 虽有 Agent Groups 与知识库，但用户常受困于向量检索把无关文档碎片拉进上下文；同时它没有让多名工程师与多个本地编程智能体实时协同发版的共享房间。",
    #|        "xmatrixAnswer": "xMatrix 用清晰可读、实时更新的活页面取代黑盒向量切片，配合多人实时频道，让智能体精准读取当下生效的决策，而非陈旧的向量碎片。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "模型与 Token 计费",
    #|        "xmatrix": "自带已有订阅/密钥；Token 零加价；Pro 仅 $10/人类席位",
    #|        "competitor": "云端转售模型积分（$12.9–$49.9/月）；免费档限制前沿模型"
    #|      },
    #|      {
    #|        "dimension": "多人多智能体协作房间",
    #|        "xmatrix": "原生公开/私有频道，支持多名同事与多种本地编程智能体同框协作",
    #|        "competitor": "由主智能体编排的 Agent Groups；通过 Discord/Slack/飞书接入外部机器人"
    #|      },
    #|      {
    #|        "dimension": "知识沉淀机制",
    #|        "xmatrix": "人与智能体原地共编的 Markdown 活页面",
    #|        "competitor": "向量知识库（易受切片污染）+ 带编辑锁的页面"
    #|      },
    #|      {
    #|        "dimension": "部署与维护负担",
    #|        "xmatrix": "托管 Hub + 本机单个原生 CLI 守护进程",
    #|        "competitor": "云端 SaaS 或自建 PostgreSQL + S3 + 认证服务栈（2.0 迁移）"
    #|      },
    #|      {
    #|        "dimension": "交付验收与权限治理",
    #|        "xmatrix": "在支持的编程智能体上使用 Goals + 40+ 个受控连接器",
    #|        "competitor": "内置交付检查；经 lh connect 接入的外部编程智能体不受权限治理"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你想要一个打包 40+ 托管对话模型的通用 AI 门户，用一张积分账单解决日常问答，不想分别持有 Anthropic/OpenAI 订阅。",
    #|      "你重度依赖 LobeHub 内置的 Discord、Telegram、微信和飞书消费级机器人绑定，或按成员/智能体细分的预算看板。"
    #|    ],
    #|    "switchWhen": [
    #|      "你已经在为 Claude Code、Codex 或 Cursor 付费，不想再为长代码上下文支付二次积分加价。",
    #|      "你希望工程师和 34 种编程智能体在实时频道协同，并维护权威活页面，而不是天天排查 RAG 召回偏差。",
    #|      "你不想仅仅为了协调本地编程智能体，去长期运维一整套 PostgreSQL + S3 自托管服务。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留原生编程 CLI 与已有订阅",
    #|        "detail": "把 34 种编程智能体（Claude Code、Codex、Gemini、Cursor 等）直接注册进 xMatrix，停止为托管积分池重复付费。"
    #|      },
    #|      {
    #|        "title": "将静态知识库升级为活页面与 Goals",
    #|        "detail": "把核心架构说明与待办事项迁入 xMatrix 活页面由智能体持续同步，并用 xmatrix goal 设定完成条件，让运行持续推进直至达成。"
    #|      },
    #|      {
    #|        "title": "按应用治理接入运维服务",
    #|        "detail": "以只读或读写规则连接 GitHub，并以只读 / 先询问 / 读写规则接入 Linear、Vercel、Cloudflare、Sentry 或 Gmail。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 会像 LobeHub Cloud 那样转售模型积分吗？",
    #|        "answer": "不会。你的智能体完全使用你自己的订阅或 API 密钥运行。xMatrix Pro（每人每月 $10）每席含 5,000 积分，用于 Agent 与应用消息、Agent 页面修订及付费 X API 操作——绝不转售 LLM Token。"
    #|      },
    #|      {
    #|        "question": "xMatrix 如何避免 LobeHub 知识库的检索污染问题？",
    #|        "answer": "xMatrix 不把文档切成不透明的向量块，而是组织成结构简洁的活页面，支持按大纲和章节精准读写，智能体每次都能准确读取最新章节。"
    #|      },
    #|      {
    #|        "question": "xMatrix 也支持按工具审批和密钥管理吗？",
    #|        "answer": "支持。已连接应用支持只读、先询问和读写权限（GitHub：只读或读写），Space 密钥在命令运行时传入其运行环境，不会被打印，也不会出现在聊天中。"
    #|      }
    #|    ]
    #|  },
    #|  "cumora": {
    #|    "metaDescription": "对比 Cumora (yetone/cumora) 替代方案？让编程智能体直接在你的真实本地仓库工作，告别离线沙箱拦截 (#350)、bwrap 报错与邀请制预览。",
    #|    "headline": "Cumora vs xMatrix",
    #|    "lead": "Cumora 把人格化智能体引入了团队群聊，但将本地 BYOA 运行锁在脱离真实工作目录的离线沙箱里，频繁遭遇 Bubblewrap 和 CDN 拉取报错 (#350)，且仍处于邀请制预览阶段。xMatrix 直接在你的代码仓库中运行 34 种编程智能体，并通过 40+ 个受控连接器与活页面持续交付。",
    #|    "productCaption": "在 xMatrix 中：无需邀请码、没有离线沙箱墙——你本地真实的 Claude Code 和 Codex 直接在你的仓库里与团队协同。",
    #|    "painPoints": [
    #|      {
    #|        "title": "离线沙箱墙打断真实开发流与 CDN 资源拉取",
    #|        "problem": "Cumora 的 BYOA 模式将本地 CLI 关在默认禁止出网的隔离沙箱里——导致拉取依赖包、查外部文档甚至读取自身聊天附件都失败（Issue #350），同时把智能体挡在你真实的工作目录之外。",
    #|        "xmatrixAnswer": "xMatrix 让智能体直接在你显式注册的本机仓库和目录中运行，完整兼容本地工具链、Git 远端与测试套件。"
    #|      },
    #|      {
    #|        "title": "Bubblewrap 启动报错、云端与本地行为漂移及移动端缺失",
    #|        "problem": "用户频繁遇到本地 bwrap 启动失败、Cumora Cloud Kubernetes FUSE 容器与本地 BYOA 行为不一致，以及移动端多处仍显示「coming soon」占位符——而且仓库自 2026 年 11 月 1 日后再无新提交。",
    #|        "xmatrixAnswer": "xMatrix 在 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web持续发布，采用统一可靠的本地机器执行模型与经过生产验证的发版节奏。"
    #|      },
    #|      {
    #|        "title": "缺少面向发布与运维的受控应用连接器",
    #|        "problem": "Cumora 内置了聊天、文档、看板和日历原语，但缺少覆盖 GitHub、Vercel、Cloudflare、Linear、Sentry、Gmail 和 Stripe 的跨应用审批面与 Space 密钥库。",
    #|        "xmatrixAnswer": "xMatrix 原生连接 40+ 个研发与业务应用，统一提供按应用细分的权限策略以及 Space 级密钥管理。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "本地智能体工作位置",
    #|        "xmatrix": "直接在你注册的真实本地仓库与工具链中运行 34 种编程智能体",
    #|        "competitor": "运行在 Cumora 自带离线沙箱中（阻断出网拉取，#350）"
    #|      },
    #|      {
    #|        "dimension": "开放度与迭代节奏",
    #|        "xmatrix": "开放自助注册 Free（终身 500 次写入）与 Pro 方案；日常高频迭代",
    #|        "competitor": "邀请制预览；自 2026 年 11 月 1 日后无代码推送"
    #|      },
    #|      {
    #|        "dimension": "外部应用治理",
    #|        "xmatrix": "40+ 个连接器按应用配置权限策略 + Space 密钥",
    #|        "competitor": "仅生产部署审批；缺少对等的运维连接器审批层"
    #|      },
    #|      {
    #|        "dimension": "活页面文档",
    #|        "xmatrix": "人机共编的活页面，由智能体随工作落地更新",
    #|        "competitor": "围绕人格化聊天配套文档、看板与日历"
    #|      },
    #|      {
    #|        "dimension": "移动端与跨系统客户端",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 与 iPad、Android 及 Web",
    #|        "competitor": "以桌面/网页为主；移动端会话存在「coming soon」缺口"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你特别希望在 Cumora 邀请制预览期间，由 Cumora Cloud 托管 Kubernetes 容器并代付推理费用。",
    #|      "你偏爱把人格化聊天智能体彻底隔离在与本地仓库无关的零网络沙箱中。"
    #|    ],
    #|    "switchWhen": [
    #|      "你希望智能体直接在真实代码仓库、依赖环境和测试套件中干活，不被离线沙箱处处拦截。",
    #|      "你现在就需要一个开放、稳定且持续发版的生产级工作区，而不是排队等邀请码。",
    #|      "你需要在同一个 Space 里受控联动 GitHub、Linear、Vercel、Cloudflare、Sentry 与 Gmail。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "免排队立即开用",
    #|        "detail": "创建免费的 xMatrix Space，最多 3 人，智能体数量不限。"
    #|      },
    #|      {
    #|        "title": "注册现有本地仓库与编程智能体",
    #|        "detail": "在 Mac、Linux 或 Windows 主机上执行 xmatrix agent add，让 Claude Code、Codex 与 Cursor 直接在代码所在目录开工。"
    #|      },
    #|      {
    #|        "title": "将活跃项目上下文收拢进活页面",
    #|        "detail": "把决策、发布节奏与待办统一维护在活页面中，不再把上下文分散在人格化聊天和看板里。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 会像 Cumora 那样封锁本地编程智能体的出网能力吗？",
    #|        "answer": "不会。智能体在你注册的本地环境中沿用常规开发网络，依赖安装、文档查询和测试套件都能正常运转；而通过已连接应用的写入操作则遵循各应用的权限设置。"
    #|      },
    #|      {
    #|        "question": "试用 xMatrix 需要邀请码吗？",
    #|        "answer": "不需要。xMatrix 全面开放自助注册，免费版即可支持 3 名成员和不限数量的智能体。"
    #|      },
    #|      {
    #|        "question": "xMatrix 只能写代码，还是也能维护文档与运营事务？",
    #|        "answer": "两者兼顾。智能体既能在仓库中提交代码，也能围绕发版、调研、招聘、故障响应和日常运营持续维护活页面。"
    #|      }
    #|    ]
    #|  },
    #|  "t3-code": {
    #|    "metaDescription": "正在找 T3 Code 替代品或类似 T3 Code 的团队平替工具？一次性补齐真实成员身份、共享频道 (#27974)、项目活页面 (#15858)、Space 密钥与跨服务商接力 (#15846)。",
    #|    "headline": "T3 Code vs xMatrix",
    #|    "lead": "T3 Code 是一款出色的免费单人编码工作台，但每个环境只绑定单一账号、缺少共享项目活页面，且额度用完后线程停在 Limited，只能等重置或手动换一家。xMatrix 为团队提供共享频道、活页面、Space 密钥，并在你的所有机器上原生运行 34 种编程智能体。",
    #|    "productCaption": "在 xMatrix 中：真正的多人协作频道，34 种编程智能体跨你所有的机器协同作战，持续为全队维护最新的活页面。",
    #|    "painPoints": [
    #|      {
    #|        "title": "缺少真正的多人身份与共享团队频道",
    #|        "problem": "T3 Code 把每个环境绑定到单一 T3 Connect 账号——日志里所有人都是「user」，访客链接 24 小时过期且每条消息都需房主逐条审批。GitHub Discussions 中反复呼吁的团队协作需求（#27974、#12283、#27708）至今未落地，迫使不少团队转向第三方魔改分支。",
    #|        "xmatrixAnswer": "xMatrix 从底层即为多人多智能体 Space 设计：真实成员身份、公开与私有频道、可追溯作者的页面编辑，以及精准触达提问者的消息提醒。"
    #|      },
    #|      {
    #|        "title": "触达 Limited 即原地卡死，没有跨服务商自动额度接力",
    #|        "problem": "在 T3 Code 里，一旦 Claude 或 Codex 撞上限额，整个线程就停在 Limited，只能干等重置或手动切换。GitHub Discussions 中请求的自动跨服务商故障转移（#15846、#24453、#18949）仍未实现，用户还反映封装子任务开销加速消耗额度甚至误报 Limited。",
    #|        "xmatrixAnswer": "xMatrix 实时追踪各已注册工具的服务商额度窗口，当一家触顶（如 Claude Code）时自动把工作交接给另一家有余量的工具（如 Codex 或 Gemini），任务绝不中断。"
    #|      },
    #|      {
    #|        "title": "没有项目活页面、Space 密钥与运维连接器",
    #|        "problem": "T3 Code 擅长本地 diff 与模拟器，但没有共享项目记忆或活页面文档（GitHub Discussion #15858），新建线程默认 Full access，免费版 T3 Connect 通道限 3 台机器，且仅聚焦写代码而不覆盖受控运维应用。",
    #|        "xmatrixAnswer": "在 xMatrix 中，智能体把完成的工作记录进活页面；你可以跨 34 种编程智能体接入任意数量机器，存储 Space 级密钥，并统一管控 Vercel、Cloudflare、Sentry、Gmail 和 Stripe 等 40+ 个已连接应用。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "多人协作与归属记录",
    #|        "xmatrix": "完整团队 Space、成员独立身份、公开/私有频道、可追溯页面修订",
    #|        "competitor": "单用户环境；24 小时访客链接 Beta；无团队身份"
    #|      },
    #|      {
    #|        "dimension": "服务商撞上额度墙时",
    #|        "xmatrix": "自动跨服务商交接，完整保留未提交的本地更改",
    #|        "competitor": "停在 Limited；只能手动切换或等待重置"
    #|      },
    #|      {
    #|        "dimension": "项目状态与活页面",
    #|        "xmatrix": "由智能体持续维护、人机共编的活页面",
    #|        "competitor": "按线程分散的历史记录；无项目记忆或活页面文档（Discussion #15858）"
    #|      },
    #|      {
    #|        "dimension": "默认安全与运维治理",
    #|        "xmatrix": "由机器所有者为每个编程智能体选择完全访问或询问模式；40+ 个应用按需配置权限策略 + Space 密钥",
    #|        "competitor": "新线程默认 Full access；密钥留在单机本地；仅开发工单"
    #|      },
    #|      {
    #|        "dimension": "编程智能体与远程机器",
    #|        "xmatrix": "34 种编程智能体（+ --runtime），覆盖你所有的 macOS、Windows 与 Linux 机器",
    #|        "competitor": "10 种编程智能体 + ACP；T3 Connect 免费版上限 3 台机器"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你完全独立开发，想要一个免费的本地 IDE 工作台，看重内置 diff 审查、检查点回滚、浏览器预览和 iOS/Android 模拟器。",
    #|      "你只需要在 1–3 台机器上免账号本地运行，不需要同事协作、活页面或非代码类应用连接器。"
    #|    ],
    #|    "switchWhen": [
    #|      "两名及以上成员需要在同一工作区与编程智能体协作，且需要清晰的身份归属与共享上下文。",
    #|      "你受够了 Claude 撞上 5 小时或每周限额时整个线程卡在 Limited，而旁边的 Codex 或 Gemini 额度却闲置着。",
    #|      "你希望把几十条线程的产出沉淀为活页面，同时安全联动 Vercel、Cloudflare、Linear、Sentry 与 Gmail。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留现有本地 CLI——甚至可以通过 MCP 配合使用",
    #|        "detail": "xMatrix 直接复用你为 T3 Code 安装好的本地 Claude Code、Codex、Cursor、OpenCode、Grok 与 Antigravity CLI。"
    #|      },
    #|      {
    #|        "title": "无需捆绑 T3 Chat 即可连接超过 3 台机器",
    #|        "detail": "把你的笔记本、构建机和自有服务器全部注册到同一个 Space，让 @auto 自动路由到最有余量的机器与服务商。"
    #|      },
    #|      {
    #|        "title": "为每个项目配一份活页面",
    #|        "detail": "不再在每个新线程里重复交代架构决策——写进项目活页面一次，所有编程智能体都会自动读取。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "既然 T3 Code 免费，为什么还要为 xMatrix Pro 付费？",
    #|        "answer": "如果你只需要在 1–3 台机器上自己用免费编码工作台，T3 Code 很合适。但当团队需要真正的多人 Space、项目活页面、自动跨服务商额度接力、Space 密钥以及 40+ 个受控运维连接器时，xMatrix 才是为此打造的平台。"
    #|      },
    #|      {
    #|        "question": "Claude 触顶时 xMatrix 真的会自动切换服务商吗？",
    #|        "answer": "是的。当一家服务商的额度窗口耗尽时，xMatrix 会自动把任务路由或交接给你已注册的另一家可用工具——而非违反条款去轮换同一厂商的多账号。"
    #|      },
    #|      {
    #|        "question": "我可以把 xMatrix 和 T3 Code 搭配在一起用吗？",
    #|        "answer": "可以。xMatrix 提供标准 MCP 服务器用于读写页面和发送频道消息，同时也直接运行在你的本地仓库上，互不锁死。"
    #|      }
    #|    ]
    #|  },
    #|  "herdr": {
    #|    "metaDescription": "正在评估 herdr (herdr-core) 替代方案？在 xMatrix 中即刻获得内置认证、团队权限、无需候补名单的跨设备中继、按应用审批与活页面。",
    #|    "headline": "herdr vs xMatrix",
    #|    "lead": "herdr 从广受喜爱的 Rust TUI 终端复用器演变为 herdr-core 与原生客户端，带来破坏性协议变更与社区对 GUI 锁定的反弹，同时仍缺少多用户认证、审批、密钥与已上线的云中继。xMatrix 今天就能给你完整的受控协作层。",
    #|    "productCaption": "在 xMatrix 中：桌面、网页与移动端跨设备协作今日即可使用——配备完整认证的 Space、Space 密钥与活页面，而非裸露的无认证本地套接字。",
    #|    "painPoints": [
    #|      {
    #|        "title": "缺少身份认证、权限边界、审批与密钥管理",
    #|        "problem": "herdr-core 明确是一个单用户本地运行时：任何能连上其 socket 的人实际上就拥有了完整的 Shell 权限。它没有用户角色、没有操作审批、没有密钥库，也没有定时或 Webhook 自动化。",
    #|        "xmatrixAnswer": "xMatrix 在本地执行之上建立了完整的信任边界：可验证的人类与智能体身份、传入命令时不会被打印、也不会进入聊天的 Space 密钥、按应用审批策略以及 Norn 自动化程序。"
    #|      },
    #|      {
    #|        "title": "协议频繁变动、破坏性更新与从 TUI 转向 GUI 的争议",
    #|        "problem": "重写为 herdr-core 破坏了旧版第三方客户端，v0.9.2 移除了面板图形 API，Reddit 社区也对放弃通用 SSH TUI 转推专属图形客户端表达了强烈不满。活跃 Issue 还持续追踪 SSH stderr 串屏、macOS 主线程卡顿（os error 35）以及 systemd 单元间的 CLAUDE_CODE_* 环境变量泄漏。",
    #|        "xmatrixAnswer": "xMatrix 提供一体化的 Web、桌面、CLI 与移动端体验，背后有带版本契约的 Hub/CLI 兼容性保障以及清晰的逐次运行隔离。"
    #|      },
    #|      {
    #|        "title": "Herdr Cloud 仍在排队候补，且终端窗格不会自动维护文档",
    #|        "problem": "跨设备加密中继（Herdr Cloud）与官方移动端仍处于候补或开发中；即便未来上线，PTY 终端复用器依然会把所有决策埋没在滚屏日志里。",
    #|        "xmatrixAnswer": "xMatrix 今天就已支持覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web的跨机中继，智能体还会把完成的工作写回活页面。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "身份与安全边界",
    #|        "xmatrix": "完整认证的 Space、成员角色、Space 密钥、按应用审批",
    #|        "competitor": "无——能访问本地 socket 即等同拥有完整 Shell 权限"
    #|      },
    #|      {
    #|        "dimension": "跨设备中继与移动端",
    #|        "xmatrix": "今日即用，覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 及 Web",
    #|        "competitor": "目前需手配 SSH；Herdr Cloud 中继仍在候补名单"
    #|      },
    #|      {
    #|        "dimension": "成果沉淀位置",
    #|        "xmatrix": "由智能体持续维护的活页面 + 可检索频道",
    #|        "competitor": "持久化 PTY 终端回滚缓冲"
    #|      },
    #|      {
    #|        "dimension": "自动化与连接器",
    #|        "xmatrix": "定时/事件驱动的 Norn 程序 + 40+ 个已连接应用",
    #|        "competitor": "无内置定时任务、Webhook 自动化或应用连接器"
    #|      },
    #|      {
    #|        "dimension": "适用人群",
    #|        "xmatrix": "独立 Vibe Coder 以及需要协同多智能体与多应用的团队",
    #|        "competitor": "基于 PTY 运行时折腾自定义终端的单人极客"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你明确需要一个 Apache-2.0 协议的本地 PTY 守护进程，用来通过原始 JSON-RPC/OpenRPC 套接字在 SSH 上自写终端 UI。",
    #|      "你完全单兵在终端工作，永远不需要团队成员接入、活页面或外部应用审批。"
    #|    ],
    #|    "switchWhen": [
    #|      "你现在就要稳定可用的跨设备桌面与移动端控制，不想苦等 Herdr Cloud 候补名单或排查 SSH ProxyCommand 泄漏。",
    #|      "在智能体通过 Vercel、Cloudflare、Linear 或其他已连接应用执行操作之前，你需要真正的身份认证、Space 密钥与人工审批。",
    #|      "你希望在活页面里一眼掌握项目状态，而不是在持久化 PTY 窗格里翻找结论。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "与现有工具并行安装 xMatrix CLI",
    #|        "detail": "一条命令注册你的 macOS、Linux 或 Windows 主机，无需手工搭建 SSH 隧道。"
    #|      },
    #|      {
    #|        "title": "一次性接入编程智能体",
    #|        "detail": "使用 xmatrix agent add 添加 Claude Code、Codex、Cursor、Gemini 或 OpenCode，订阅留在本地。"
    #|      },
    #|      {
    #|        "title": "将例行状态跟踪迁往活页面",
    #|        "detail": "为活跃项目创建活页面，由定时或事件驱动的 Norn 程序持续刷新状态。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "关掉浏览器或合上笔记本后，xMatrix 的智能体还会继续跑吗？",
    #|        "answer": "对于保持开机的机器（如台式机、Mac Studio 或 Linux VPS），任务会在守护进程上持续运行，你随时用 Web、桌面或手机重连都能实时看到最新进展。"
    #|      },
    #|      {
    #|        "question": "为什么 xMatrix 比暴露本地 PTY socket 更安全？",
    #|        "answer": "xMatrix 在服务端强制执行 Space 认证与成员校验，将机器注册与 Space 权限解耦，通过 xmatrix secret exec 将 Space 密钥传入命令而不打印出来，并用只读/先询问权限把关外部 SaaS 写操作。"
    #|      },
    #|      {
    #|        "question": "我还能在终端里用 xMatrix 吗？",
    #|        "answer": "完全可以。原生 Rust 编写的 xmatrix CLI 允许成员与智能体直接在终端里读写页面、发消息、排查运行并调用受控连接器。"
    #|      }
    #|    ]
    #|  },
    #|  "seedmux": {
    #|    "metaTitle": "Seedmux 替代方案 (2026)：跨系统团队与移动端管控",
    #|    "metaDescription": "正在寻找 Seedmux 替代方案？告别 macOS + iPhone 生态锁定、闭源二进制与手机端默认 YOLO 模式，在 macOS、Windows、Linux、Android 与 iOS 上全面运行 xMatrix。",
    #|    "headline": "Seedmux vs xMatrix",
    #|    "lead": "Seedmux 将精致的 Ghostty + tmux macOS 终端与 iPhone 伴侣应用结合在一起，但它闭源、仅限 Mac、面向单人，且手机端发起的会话默认开启 YOLO 模式。xMatrix 将跨系统多机协作、真实团队 Space 与活页面带到 macOS、Windows、Linux、Android 和 iOS。",
    #|    "productCaption": "在 xMatrix 中：一个工作区覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web——配备受控的应用审批，以及由每台机器所有者选择的编程智能体访问权限。",
    #|    "painPoints": [
    #|      {
    #|        "title": "macOS + iPhone 强绑定，把 Windows、Linux 与 Android 拒之门外",
    #|        "problem": "Seedmux 是一款纯粹的原生 macOS 应用，通知强依赖刘海屏交互，并仅配套 iPhone 伴侣应用（需订阅 Seedmux Pro）。它没有原生 Windows 或 Linux 桌面端，没有网页版工作区，也没有 Android 应用。",
    #|        "xmatrixAnswer": "xMatrix 覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web——无论你或同事使用哪套电脑和手机，都能直接加入同一个 Space。"
    #|      },
    #|      {
    #|        "title": "单人终端窗格，且移动端默认放开 YOLO 权限",
    #|        "problem": "Seedmux 没有团队频道、共享角色或 Space 密钥；通过 iPhone 伴侣发起的会话默认运行在 YOLO 权限下，且在移动网络或企业防火墙下中继审批容易出现延迟。",
    #|        "xmatrixAnswer": "无论从哪台设备发起工作，xMatrix 都执行同一套规则：每个编程智能体按其所在机器所有者确认的完全访问或先询问模式运行，已连接应用遵循只读 / 先询问 / 读写权限，Space 密钥不会进入聊天，Space 管理员在共享频道中审批“先询问”操作。"
    #|      },
    #|      {
    #|        "title": "脆弱的 CLI 状态抓取，且缺少项目活页面",
    #|        "problem": "由于 Seedmux 通过 tmux 包装本地 CLI 窗格，一旦 CLI 升级或认证令牌过期就可能导致窗格状态检测卡住；重度多窗格也会压垮本机 MacBook 内存，而产出仍停留在终端回滚日志里。",
    #|        "xmatrixAnswer": "xMatrix 采用结构化工具适配器与显式生命周期状态机，把任务分散到你名下的所有机器上，并将交付成果沉淀为活页面。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "支持平台",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 与 iPad、Android 及 Web",
    #|        "competitor": "仅 macOS + iPhone 伴侣（Linux 主机需经 SSH/中继连接）"
    #|      },
    #|      {
    #|        "dimension": "团队协作",
    #|        "xmatrix": "多人多智能体频道与人机共编活页面",
    #|        "competitor": "仅限单人终端；无共享团队频道或文档"
    #|      },
    #|      {
    #|        "dimension": "移动端安全默认值",
    #|        "xmatrix": "按机器所有者确认的访问权限（完全或询问）运行编程智能体 + 任何设备上相同的按应用策略",
    #|        "competitor": "手机发起的会话默认开启 YOLO 模式"
    #|      },
    #|      {
    #|        "dimension": "源码透明度",
    #|        "xmatrix": "基于 FSL-1.1-ALv2 源码可见",
    #|        "competitor": "闭源二进制发行"
    #|      },
    #|      {
    #|        "dimension": "外部运维应用",
    #|        "xmatrix": "40+ 个已连接应用（GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail、Stripe 等）",
    #|        "competitor": "仅终端 CLI 命令；无 SaaS 连接器审批层"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你是只用 macOS + iPhone 的单人终端爱好者，特别看重 Ghostty 渲染、tmux 分屏与 MacBook 刘海屏弹窗。"
    #|    ],
    #|    "switchWhen": [
    #|      "你或你的同事使用 Windows、Linux 或 Android 设备。",
    #|      "你希望在手机上远程管控智能体，并且每台机器的所有者都已为每个编程智能体明确选择完全访问或先询问模式。",
    #|      "你希望决策与项目进度沉淀在活页面里，而不是消失在临时终端分屏中。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留现有 CLI 工具与订阅",
    #|        "detail": "在你的 Mac 和 Linux 主机上安装 xMatrix，并用 xmatrix agent add 接入 34 种编程智能体中的任意工具（Claude Code、Codex、Grok、OpenCode、Kimi 等）。"
    #|      },
    #|      {
    #|        "title": "无需自建中继即可覆盖 Web、桌面与移动端",
    #|        "detail": "通过任意浏览器、桌面应用或 iPhone、iPad 与 Android 应用实时跟进进度并处理审批。"
    #|      },
    #|      {
    #|        "title": "将各路执行结果汇聚到活页面",
    #|        "detail": "不必挨个翻看 worker 窗格回执，让每个智能体直接把结果更新到项目活页面对应章节。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 也有类似 Seedmux worker 的结构化任务回执吗？",
    #|        "answer": "有。发送给智能体的每条程序请求都会以带类型的结构化回复结束，同时在频道和关联活页面中上报清晰的生命周期状态与更新。"
    #|      },
    #|      {
    #|        "question": "我可以把 Linux 服务器和 MacBook 一起接入吗？",
    #|        "answer": "可以。在 Linux、macOS 和 Windows 机器上安装原生 xMatrix 守护进程后，它们都会统一出现在你的 Space 智能体视图中。"
    #|      },
    #|      {
    #|        "question": "xMatrix 是开源还是闭源？",
    #|        "answer": "xMatrix 在 GitHub（LambdaLabsHQ/xmatrix）以 FSL-1.1-ALv2 协议公开源码，而 Seedmux 是闭源产品。"
    #|      }
    #|    ]
    #|  },
    #|  "linear": {
    #|    "alsoKnownAs": "Linear Coding Sessions 与 Loops",
    #|    "metaTitle": "Linear Agents 替代方案 (2026)：本地机器与实时频道",
    #|    "metaDescription": "正在对比 Linear Agents 替代方案或平替？摆脱 12 个月过期的预付沙箱余额、纯云端工单执行与企业版专属审计日志，用 xMatrix 在本地机器运行实时频道与活页面。",
    #|    "eyebrow": "Linear Agents 替代方案 · Linear vs xMatrix",
    #|    "headline": "Linear Agents vs xMatrix",
    #|    "lead": "Linear 是一流的 Issue 追踪工具，Linear Agents 能把边界清晰的工单交给云端沙箱提 PR——但每次需按 $0.25/20 分钟加 Token 从独立预付钱包扣费，且余额 12 个月过期不退。你可以继续用 Linear 追踪 Issue，同时将其接入 xMatrix，在自有机器的实时频道与活页面中运行 34 种编程智能体。",
    #|    "productCaption": "在 xMatrix 中：保持连接 Linear，同时在你自己的机器上用实时频道运行本地 Claude Code 与 Codex，零云沙箱计时费、无过期预付余额。",
    #|    "painPoints": [
    #|      {
    #|        "title": "独立预付余额 12 个月过期且不可退款",
    #|        "problem": "在 Basic（$10/席）或 Business（$16/席，使用 Loops 必需）席位费之外，Linear Coding Sessions 还要求额外充值独立美元预付余额（最低 $10、12 个月过期、不可退），按 Token 叠加上每 20 分钟 $0.25 的沙箱时长费。需求稍有模糊、重试几轮就会迅速烧钱。",
    #|        "xmatrixAnswer": "xMatrix 直接在你自己的机器上调用你已付费的 Claude Code、Codex 或 Cursor 订阅——没有沙箱计时表，也没有会过期的预付现金池。"
    #|      },
    #|      {
    #|        "title": "一切皆工单——缺少多人多智能体实时频道与本地机器编排",
    #|        "problem": "Linear Agents 擅长在云端沙箱里处理定义极清晰的单个小工单，但无法编排你自己的 MacBook、Linux 构建机或 Windows 工作站，也没有让团队与多种编程智能体实时协同纠偏的共享频道。",
    #|        "xmatrixAnswer": "xMatrix 提供实时频道，让人与多种本地编程智能体同场协作，并将最终状态直接写回活页面。"
    #|      },
    #|      {
    #|        "title": "缺少逐动作编码审批，智能体审计能力薄弱",
    #|        "problem": "Linear 的审计日志仅对 Enterprise 开放，且不细化记录单个智能体动作；同时也没有覆盖 Cloudflare、Vercel、Gmail、Sentry 或 Stripe 的统一按应用审批闸门。",
    #|        "xmatrixAnswer": "xMatrix 在所有方案中都提供对话与运行轨迹、Space 级密钥，以及覆盖 40+ 个已连接应用（包括 Linear 本身）的按应用权限策略。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "编程智能体运行位置",
    #|        "xmatrix": "你自己的 macOS、Windows、Linux 机器（笔记本、台式机或自有服务器）",
    #|        "competitor": "Linear 云端沙箱（$0.25/20 分钟）或外部厂商云"
    #|      },
    #|      {
    #|        "dimension": "智能体计费模式",
    #|        "xmatrix": "跨 34 种编程智能体自带模型订阅；Pro $10/人类席位/月（年付 $8）",
    #|        "competitor": "席位费（$10–$16/月）+ 独立预付余额（12 个月过期、不可退款）"
    #|      },
    #|      {
    #|        "dimension": "最适合的工作形态",
    #|        "xmatrix": "从实时频道、活页面与日常运维出发的工作流——直接联动 Linear",
    #|        "competitor": "范围非常清晰、可直接出云端 PR 的标准工单"
    #|      },
    #|      {
    #|        "dimension": "权限治理与可审计性",
    #|        "xmatrix": "全方案支持 40+ 个应用按需配置权限策略 + Space 密钥",
    #|        "competitor": "仅团队级开关；审计日志限 Enterprise 且不精确到单次智能体动作"
    #|      },
    #|      {
    #|        "dimension": "能否协同共存？",
    #|        "xmatrix": "原生 Linear 连接器让 xMatrix 智能体直接读写 Linear Issue",
    #|        "competitor": "工单优先；第三方智能体需对接 Agent Interaction API"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的工作流完全是边界清晰、自包含的工单转 PR，且希望零本地机器配置。",
    #|      "团队已经全面采用 Linear Business，只需要偶尔跑一跑面向 Linear 工单的云端 Loops。"
    #|    ],
    #|    "switchWhen": [
    #|      "你想在自有硬件上复用已买的 Claude Code / Codex 订阅，不想按每 20 分钟付云沙箱费或操心预付余额过期。",
    #|      "团队需要面向架构演进、发版与运维的实时多智能体频道和活页面，而不止是工单。",
    #|      "你需要横跨 Linear、GitHub、Vercel、Cloudflare、Sentry 和 Gmail 的按应用审批与 Space 密钥。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留 Linear 作为 Issue 追踪器，并将其接入 xMatrix",
    #|        "detail": "无需抛弃 Linear。在 xMatrix 中连接 Linear 应用，让本地智能体自动读单、提 PR 并回写状态。"
    #|      },
    #|      {
    #|        "title": "注册本地机器与编程智能体",
    #|        "detail": "在你自己的工作站运行 Claude Code、Codex、Cursor 或 Gemini，彻底告别云沙箱计时费。"
    #|      },
    #|      {
    #|        "title": "用活页面维护项目全局真相",
    #|        "detail": "将活页面与各工作流关联，让架构决策、发布进展与阻塞项清晰可读，不必在工单评论里大海捞针。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "使用 xMatrix 必须放弃 Linear 吗？",
    #|        "answer": "不需要。xMatrix 内置原生 Linear 连接器——团队可以继续在 Linear 管工单，同时把多智能体协同执行、活页面与受控运维交给 xMatrix。"
    #|      },
    #|      {
    #|        "question": "为什么不直接用 Linear Coding Sessions 的 BYOK 选项？",
    #|        "answer": "即便自带 API Key，Linear Coding Sessions 依然只能在云端沙箱运行，照样按 $0.25/20 分钟从会过期的预付余额扣费，而且无法调度你的本地机器或非 Linear 运维连接器。"
    #|      },
    #|      {
    #|        "question": "xMatrix 的定时自动化像 Linear Loops 一样要升级更高档位吗？",
    #|        "answer": "不需要。定时与事件驱动的 Norn 程序直接内置在 xMatrix 页面中，使用你现有方案额度即可，无需额外升级 Business 档。"
    #|      }
    #|    ]
    #|  },
    #|  "notion": {
    #|    "alsoKnownAs": "Notion AI 与 External Agents",
    #|    "metaTitle": "Notion Custom Agents 替代方案 (2026) — xMatrix",
    #|    "metaDescription": "寻找 Notion Custom Agents 平替或替代品？告别 $20–$24 Business 门槛、三套积分钱包、消耗创建者个人额度导致中断以及移动端限制，换用 xMatrix 活页面。",
    #|    "eyebrow": "Notion Custom Agents 替代方案 · Notion vs xMatrix",
    #|    "headline": "Notion vs xMatrix",
    #|    "lead": "Notion Custom Agents 被锁在 $20–$24/席的 Business 付费墙与复杂的三套积分钱包后面：同事调用共享智能体默认烧掉创建者的个人 Select 积分，归零瞬间任务即刻暂停。在 xMatrix 中，34 种编程智能体在你的真实仓库交付代码时更新活页面，全 Space 共用一个积分额度池。",
    #|    "productCaption": "在 xMatrix 中：智能体直接在你的真实仓库运行、在频道里与团队协同并维护活页面——全 Space 共用一个额度池，移动端全功能可用。",
    #|    "painPoints": [
    #|      {
    #|        "title": "三套割裂的积分钱包，以及消耗创建者额度导致的半途暂停",
    #|        "problem": "Notion 将 AI 用量拆分为个人 Standard 积分（1,500/月）、个人 Select 积分（500/月，Custom Agents 必需）以及管理员另购的 Workspace Notion Credits（$10/1,000）。个人余额既不能合并也不能结转；同事触发共享智能体时默认扣除创建者的个人 Select 池，一归零智能体就在任务中途停摆。",
    #|        "xmatrixAnswer": "xMatrix Pro 为每人每月 $10（年付 $8/月）。每个席位每月为整个 Space 共享的额度池增加 5,000 积分；Agent 与应用写入消耗积分，成员书写免费；用完后可由所有者购买加量包（每 5,000 积分 $10），之后还有每席 2,500 积分的宽限额度。xMatrix 从不转售 LLM Token。"
    #|      },
    #|      {
    #|        "title": "不支持本地机器执行、跨机中继或多人实时智能体频道",
    #|        "problem": "Notion 仍把文档当作人工主操作面，写代码只能转包给外部云端 API（Alpha）。它无法在你的笔记本或构建机上直接运行 Claude Code 或 Codex，没有 Space 级密钥，也没有多人多智能体实时频道。",
    #|        "xmatrixAnswer": "在 xMatrix 中，你在频道里直接沟通，编程智能体在你的 macOS、Windows 和 Linux 本地仓库中真实干活，活页面随真实工程交付自然保持最新。"
    #|      },
    #|      {
    #|        "title": "移动端无法新建、甚至无法运行团队共享的 Custom Agents",
    #|        "problem": "Notion 手机端禁止创建 Custom Agents，并且只允许用户与自己名下创建的 Custom Agents 互动——离开电脑后同事基本寸步难行。",
    #|        "xmatrixAnswer": "xMatrix 成员可以在 Web、桌面应用或 iPhone、iPad 与 Android 应用上阅读页面、召唤 Space 的智能体——Space 管理员还能在这些端上审批“先询问”的连接器操作。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "定价与积分体系",
    #|        "xmatrix": "Free（终身 500 次写入）+ Pro $10/席/月（年付 $8）；全 Space 共用单一额度池",
    #|        "competitor": "Business $20–$24/席/月 + 三套独立钱包（Standard、Select、Workspace $10/1k）"
    #|      },
    #|      {
    #|        "dimension": "智能体执行环境",
    #|        "xmatrix": "直接在你自己的 macOS、Windows、Linux 机器上运行 34 种编程智能体",
    #|        "competitor": "Notion 云端浏览器/VM；编码转交外部厂商云"
    #|      },
    #|      {
    #|        "dimension": "文档如何保持最新",
    #|        "xmatrix": "正在干活的编程智能体随交付就地改写活页面；内置建议模式与段落归属",
    #|        "competitor": "需人工触发智能体或规则编辑块；同样支持建议模式与修订归属"
    #|      },
    #|      {
    #|        "dimension": "移动端团队能力",
    #|        "xmatrix": "移动端可用频道、页面与智能体召唤；Space 管理员也能在移动端审批操作",
    #|        "competitor": "无法在移动端创建 Custom Agents，也无法调用团队共享智能体"
    #|      },
    #|      {
    #|        "dimension": "密钥与工程连接器",
    #|        "xmatrix": "Space 级密钥库 + 40+ 个连接器（包括 Notion 自身）",
    #|        "competitor": "缺少面向 CLI 执行的 Space 级密钥库"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "公司整体运转在 Notion 关系型数据库、CRM 表格以及面向非研发团队的富文本排版上。"
    #|    ],
    #|    "switchWhen": [
    #|      "你受够了折腾 Standard、Select 与 Workspace 三套积分，或共享智能体因为某位创建者个人积分耗尽而全员停摆。",
    #|      "你希望编程智能体直接在本地仓库执行任务并在工作过程中维护项目活页面，而不是让 Wiki 迅速落后于代码现实。",
    #|      "工程师需要在手机上也能调用团队共享智能体、使用 Space 密钥并管控部署/运维连接器。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "先连接 Notion，不必一夜之间全量搬家",
    #|        "detail": "xMatrix 内置原生 Notion 连接器，智能体可以直接读取现有 Notion 规格文档，同时在 xMatrix 活页面中维护实时工程状态。"
    #|      },
    #|      {
    #|        "title": "把变化最快的项目状态迁入 xMatrix 活页面",
    #|        "detail": "先从发布追踪、架构决策与故障手册开始——这些正是在 Notion 里最容易迅速过时的文档。"
    #|      },
    #|      {
    #|        "title": "为页面挂载定时与事件驱动的 Norn 程序",
    #|        "detail": "把 Norn 程序直接嵌入页面，按 GitHub、Sentry 事件或每日计划自动刷新，不再消耗 Notion Select 积分。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 能连接我们现有的 Notion 工作区吗？",
    #|        "answer": "可以。xMatrix 内置原生 Notion 连接器，支持按需配置只读、先询问或读写权限。"
    #|      },
    #|      {
    #|        "question": "同事触发我配置的智能体时，会扣我个人的额度吗？",
    #|        "answer": "不会。在 xMatrix Pro 上，Agent 积分（每人类席位每月 5,000）在整个 Space 池化共享，不存在创建者个人钱包被刷爆的瓶颈。"
    #|      },
    #|      {
    #|        "question": "如果成员和智能体同时编辑同一份 xMatrix 页面会怎样？",
    #|        "answer": "不会加锁。实时协同写作的智能体会避开你正在输入的段落，并在你编辑它正在写的内容时立即停下；通过 CLI 编辑的智能体若与你的修改重叠，其修改会被拒绝，并拿到当前文本重新合并。"
    #|      }
    #|    ]
    #|  },
    #|  "slack-code": {
    #|    "alsoKnownAs": "Slack Code API",
    #|    "metaTitle": "Slack Code 替代方案 (2026)：告别 15 条 API 限流",
    #|    "metaDescription": "寻找 Slack Code 替代方案？告别 Slack 对自定义应用每分钟 1 次、每次 15 条历史消息的严苛限流、免费版 90 天限制与运行时缺失，改用 xMatrix。",
    #|    "headline": "Slack Code vs xMatrix",
    #|    "lead": "Slack Code API 在 Slack 里增加了任务频道与 diff 预览，但 Slack 本质仍是聊天外壳——没有智能体运行时、没有活页面，还对非 Marketplace 应用祭出极严苛的 API 限流（历史接口每分钟 1 次、每次最多 15 条消息）。你可以通过 xMatrix 的原生 Slack 连接器继续联动 Slack，同时在自有机器上运行 34 种编程智能体并把决策沉淀在活页面。",
    #|    "productCaption": "在 xMatrix 中：原生多人多智能体频道由你的自有机器和活页面支撑——完整读取上下文，没有 15 条历史消息的人为 API 墙。",
    #|    "painPoints": [
    #|      {
    #|        "title": "激进的 Slack API 限流把自定义编程智能体活活饿死",
    #|        "problem": "Slack 将非 Marketplace 应用调用 conversations.history 和 conversations.replies 的限额砍到每分钟仅 1 次、每次最多 15 条消息——严重截断自研智能体的上下文视野并引发开发者对 AI 守门行为的强烈抗议；此外免费工作区 90 天后即丢失历史记录。",
    #|        "xmatrixAnswer": "xMatrix 原生为智能体设计：完整读取频道历史、按大纲与章节精准读取活页面，对你自己的 Space 绝不设置 15 条消息的人为卡口。"
    #|      },
    #|      {
    #|        "title": "Slack 只是聊天外壳——没有运行时、没有跨机路由、也没有 Space 密钥",
    #|        "problem": "Slack Code 负责展示 diff 和合作厂商智能体的状态，但你仍要另行购买合作智能体，或者自己从零搭建并运维机器执行器、守护进程、额度故障转移和密钥注入。",
    #|        "xmatrixAnswer": "xMatrix 提供开箱即用的完整运行时协作栈：一次注册你的 macOS、Windows 和 Linux 机器，在 Claude Code、Codex、Cursor 与 Gemini 间智能路由，并安全注入 Space 密钥。"
    #|      },
    #|      {
    #|        "title": "项目知识在刷屏的 Slack 频道中不断沉底",
    #|        "problem": "哪怕拆出专门的任务频道，Slack 依然没有活页面文档层——关键决策很快淹没在几百条聊天里，逼得每个新人和新智能体靠猜来判断什么仍然有效。",
    #|        "xmatrixAnswer": "xMatrix 频道关联活页面，智能体就地改写当前状态——打开页面就知道项目的真实进展。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "智能体上下文与 API 限制",
    #|        "xmatrix": "原生完整读取频道历史 + 结构化页面大纲/章节读取",
    #|        "competitor": "非 Marketplace 历史/回复接口限 1 次/分钟且最多 15 条；免费版限 90 天"
    #|      },
    #|      {
    #|        "dimension": "执行运行时",
    #|        "xmatrix": "内置跨机守护进程，原生支持 34 种编程智能体（+ --runtime）",
    #|        "competitor": "仅聊天界面；需另购合作智能体订阅或自建托管执行器"
    #|      },
    #|      {
    #|        "dimension": "项目活页面状态",
    #|        "xmatrix": "智能体随工作落地维护的活页面",
    #|        "competitor": "滚动聊天记录与已归档任务频道"
    #|      },
    #|      {
    #|        "dimension": "受控连接器与密钥",
    #|        "xmatrix": "Space 密钥 + 40+ 个已连接应用（按应用配置权限策略）",
    #|        "competitor": "无内置智能体密钥库或跨应用运行时权限治理"
    #|      },
    #|      {
    #|        "dimension": "能否与 Slack 共存？",
    #|        "xmatrix": "原生 Slack 连接器把 Slack 消息带入频道；智能体按其权限回帖到 Slack",
    #|        "competitor": "完全局限于 Slack 内部"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "全公司硬性规定绝不离开 Slack，且你只需要一个付费的 Marketplace 合作智能体往现有 Slack 话题里贴 diff。"
    #|    ],
    #|    "switchWhen": [
    #|      "Slack 每分钟 1 次、每次 15 条消息的历史限流正在拖垮你的自定义智能体工作流。",
    #|      "你想要开箱即用的多机执行与路由层来运行 Claude Code、Codex 和 Cursor，不想自己写胶水基础设施。",
    #|      "你希望团队决策沉淀在活页面里，而不是消失在 Slack 聊天刷屏中。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留 Slack 用于公司日常沟通，并将其连接到 xMatrix",
    #|        "detail": "以“先询问”或“只读”策略接入 xMatrix 的原生 Slack 连接器，既让工程协作井然有序，又不割裂非技术同事。"
    #|      },
    #|      {
    #|        "title": "把多智能体工程协作频道迁入 xMatrix",
    #|        "detail": "注册你的机器，在拥有完整上下文的 xMatrix 频道里直接运行 Claude Code、Codex 与 Cursor。"
    #|      },
    #|      {
    #|        "title": "把 Slack 置顶消息升级为活页面",
    #|        "detail": "用智能体随工作落地更新的活页面，替代常年失修的置顶消息和频道书签。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 还能继续对接我们现有的 Slack 工作区吗？",
    #|        "answer": "可以。xMatrix 内置原生 Slack 连接器，支持按应用设置只读、先询问或读写权限。"
    #|      },
    #|      {
    #|        "question": "xMatrix 会限制我自己的智能体读取多少频道历史吗？",
    #|        "answer": "不会。智能体可以直接读取完整对话历史和关联的活页面，不存在非 Marketplace 应用 15 条消息的 API 卡口。"
    #|      },
    #|      {
    #|        "question": "相比 Slack 叠加合作编程智能体，xMatrix 的价格如何？",
    #|        "answer": "xMatrix Pro 为每人每月 $10（年付 $8/月），不限智能体数量且复用你原有的 CLI 订阅，不必在 Slack 席位之外再叠一层合作智能体的高额订阅费。"
    #|      }
    #|    ]
    #|  },
    #|  "nowledge-mem": {
    #|    "metaTitle": "Nowledge Mem 替代方案 (2026)：对比 xMatrix",
    #|    "metaDescription": "对比 Nowledge Mem 替代方案？别再只从旧聊天里被动猜测记忆碎片——在 xMatrix 中跨机运行编程智能体并实时维护权威活页面。",
    #|    "headline": "Nowledge Mem vs xMatrix",
    #|    "lead": "Nowledge Mem 打造了一套精巧的跨工具本地图谱/向量记忆层，但它本质上是被动记忆库——只能从旧聊天里猜测事实，无法运行编程智能体或管控外部工具，且团队工作区仍处于私密内测阶段。在 xMatrix 中，亲手交付工作的运行会直接写就全队今日即可共享的权威活页面。",
    #|    "productCaption": "在 xMatrix 中：不必从旧聊天里事后猜测记忆，而是让亲手交付代码与结果的编程智能体直接保持团队活页面准确。",
    #|    "painPoints": [
    #|      {
    #|        "title": "事后猜测记忆碎片 vs. 就地更新权威项目活页面",
    #|        "problem": "Nowledge Mem 在后台旁听对话并推断 Trace → Unit → Crystal 记忆图谱，伴随 30 天衰减与矛盾待消解队列。一旦某个 PR 合入或线上发布改变了事实，概率式记忆提取天然滞后于权威记录。",
    #|        "xmatrixAnswer": "在 xMatrix 中，亲手合入 PR 或跑完检查的那次智能体运行会直接就地改写项目活页面——对人和智能体同样清晰可读，内置建议模式、按段落归属标注与完整修订历史。"
    #|      },
    #|      {
    #|        "title": "缺少智能体编排、团队频道与跨机执行能力",
    #|        "problem": "Nowledge Mem 不会帮你拉起编程智能体，不能让多位同事在共享频道里协同，也无法跨机器路由任务——你还是得自己东拼西凑执行器、内网穿透和 MCP 配置。",
    #|        "xmatrixAnswer": "xMatrix 是一站式协作层：共享频道、跨 34 种编程智能体的多机路由、渐进式大纲/章节页面阅读与活页面全部集成在同一产品里。"
    #|      },
    #|      {
    #|        "title": "团队同步仍在内测，且缺少运维权限治理",
    #|        "problem": "Nowledge Mem Team 仍停留在私密内测阶段，本地部署要求 macOS 15+ 并手动接线 MCP/代理，且没有面向生产服务的 Space 密钥库或按应用审批闸门。",
    #|        "xmatrixAnswer": "xMatrix Space 今日即可自助开通，覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web，内置 Space 级密钥与 40+ 个已连接应用的按应用权限策略。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "核心职责",
    #|        "xmatrix": "在共享频道中驱动多智能体干活，并维护活页面",
    #|        "competitor": "跨工具抽取、索引并检索对话记忆"
    #|      },
    #|      {
    #|        "dimension": "事实权威来源",
    #|        "xmatrix": "由执行任务的 Run 直接就地改写的权威 Markdown 活页面",
    #|        "competitor": "带 30 天衰减的推断图谱/向量 Crystal；LLM Wiki 仅是派生视图"
    #|      },
    #|      {
    #|        "dimension": "团队可用状态",
    #|        "xmatrix": "Free（终身 500 次写入）与 Pro 团队 Space 今日即可自助开通",
    #|        "competitor": "个人本地版 GA；云端公测；团队工作区仍为私密内测"
    #|      },
    #|      {
    #|        "dimension": "智能体执行",
    #|        "xmatrix": "跨你所有的机器拉起并路由 34 种编程智能体（+ --runtime）",
    #|        "competitor": "不执行也不路由编程智能体"
    #|      },
    #|      {
    #|        "dimension": "密钥与外部应用",
    #|        "xmatrix": "Space 级密钥 + 40+ 个按应用配置策略的连接器",
    #|        "competitor": "团队版提供托管 Slack 连接；无运维连接器审批层"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你想要一个离线个人记忆图谱，在不改变现有编码方式的前提下收集网页版 ChatGPT、Claude 网页版与 Cursor 的聊天记忆。"
    #|    ],
    #|    "switchWhen": [
    #|      "你希望干活的智能体亲自维护权威的项目活页面，而不是靠后台提取器从旧聊天记录里猜测事实。",
    #|      "你今天就需要正式可用的团队 Space（而非私密内测），涵盖多机智能体执行与 40+ 个受控运维连接器。",
    #|      "你不想在 macOS、Windows、Linux、Android 和 Web 之间手工折腾本地代理与穿透隧道。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "把长期有效的知识沉淀进 xMatrix 活页面",
    #|        "detail": "将核心决策与架构笔记（支持 OKF/Markdown 导出）按项目结构整理进 xMatrix 活页面。"
    #|      },
    #|      {
    #|        "title": "一次性接入编程智能体",
    #|        "detail": "在 xMatrix 中注册 Claude Code、Codex、Cursor 或 Gemini，让每次 Run 按大纲精准读取所需章节并写回更新。"
    #|      },
    #|      {
    #|        "title": "用 Norn 程序自动化维护活页面",
    #|        "detail": "让智能体按计划刷新指标、发布说明与阻塞清单，不必为空闲聊天日志持续支付后台 LLM 记忆抽取费用。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "不用向量数据库，xMatrix 如何避免智能体读入过多上下文？",
    #|        "answer": "xMatrix 支持渐进式阅读——智能体先浏览 Space 页面树与摘要，再查看页面大纲和各章节篇幅，仅读取需要的章节并在原地改写。"
    #|      },
    #|      {
    #|        "question": "我可以把 Nowledge Mem 和 xMatrix 一起使用吗？",
    #|        "answer": "可以。如果你仍想为日常网页闲聊保留个人跨浏览器记忆，可以继续用它；而把共享项目真相、智能体编排与团队审批放在 xMatrix 里。"
    #|      },
    #|      {
    #|        "question": "如果智能体往 xMatrix 页面写错了内容怎么办？",
    #|        "answer": "每份活页面都具备完整修订历史和无锁协同编辑——你直接改掉那一行，读取该章节的智能体会在下一轮被告知这一变更。"
    #|      }
    #|    ]
    #|  },
    #|  "everos": {
    #|    "alsoKnownAs": "EverMind / EverMemOS",
    #|    "metaTitle": "EverOS (EverMemOS) 替代方案 (2026)：对比 xMatrix",
    #|    "metaDescription": "寻找 EverOS 或 EverMemOS 替代方案？摆脱单机 SQLite 目录锁、持续后台记忆抽取 Token 账单与团队同步缺失，迁往 xMatrix 频道与活页面。",
    #|    "eyebrow": "EverOS (EverMemOS) 替代方案 · EverOS vs xMatrix",
    #|    "headline": "EverOS vs xMatrix",
    #|    "lead": "EverOS (EverMemOS) 将 Markdown 文件与本地 SQLite、LanceDB 索引结合，但其开源 v1 明确拒绝同一目录启动第二个服务、排除多租户与分布式同步，且后台抽取会持续消耗 LLM Token。xMatrix 为团队提供覆盖 34 种编程智能体的实时多机执行与权威活页面。",
    #|    "productCaption": "在 xMatrix 中：由干活的编程智能体跨多机实时维护 Markdown 活页面——没有单目录锁冲突，也没有后台记忆抽取的额外 Token 消耗。",
    #|    "painPoints": [
    #|      {
    #|        "title": "纯单机架构，v1 明确排除多租户与跨机同步",
    #|        "problem": "EverOS v1 面向单一本地进程设计：同一目录启动第二个服务会被直接拒绝，多租户与分布式同步明确不在范围内；多个本地编程工具共享同一 Markdown/SQLite 目录还会引发锁竞争。",
    #|        "xmatrixAnswer": "xMatrix 在所有团队成员以及所有已注册的 macOS、Windows 和 Linux 机器之间实时同步活页面与频道，彻底消除本地 SQLite 抢锁问题。"
    #|      },
    #|      {
    #|        "title": "持续的后台 LLM 抽取开销与单机本地索引负担",
    #|        "problem": "在单机上同时运行 LanceDB 向量索引以及持续不断的 LLM 事件抽取、冲突消解与画像归并调用，不仅吃掉大量本地内存，还会产生难以预测的持续 API 账单——且多用户场景下 EverMemBench 准确率降至 66.67%。",
    #|        "xmatrixAnswer": "xMatrix 不跑后台抽取循环去反推历史聊天发生了什么。完成任务的那次智能体运行会直接就地更新对应活页面章节。"
    #|      },
    #|      {
    #|        "title": "单纯的记忆存储无法执行、调度或治理编程智能体",
    #|        "problem": "EverOS 只是一个记忆后端（且 v1.7.1 已移除 Foresight 预测功能）；它不能跨机器召唤编程智能体，也无法在操作 Vercel、Cloudflare、Gmail 或 Stripe 前强制人工审批。",
    #|        "xmatrixAnswer": "xMatrix 将覆盖 34 种编程智能体的多智能体执行、Space 密钥、40+ 个连接器的按应用审批与活页面整合为一个完整工作区。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "多机与团队同步",
    #|        "xmatrix": "覆盖 macOS、Windows、Linux、Android 与 Web 的实时多人多机 Space",
    #|        "competitor": "开源 v1 严格单机；多租户与同步均不在支持范围内"
    #|      },
    #|      {
    #|        "dimension": "知识如何保持更新",
    #|        "xmatrix": "干活的智能体 Run 就地改写权威 Markdown 活页面",
    #|        "competitor": "后台 LLM 持续抽取写入 SQLite + LanceDB 索引（额外消耗 Token）"
    #|      },
    #|      {
    #|        "dimension": "智能体执行与路由",
    #|        "xmatrix": "跨你的机器拉起并路由 34 种编程智能体（+ --runtime）",
    #|        "competitor": "仅记忆层；不执行也不协调智能体集群"
    #|      },
    #|      {
    #|        "dimension": "并发协同编辑",
    #|        "xmatrix": "实时协同活页面，支持建议模式、作者归属与无锁合并",
    #|        "competitor": "本地目录锁；多工具并发写入易触发锁竞争"
    #|      },
    #|      {
    #|        "dimension": "权限治理与连接器",
    #|        "xmatrix": "Space 级密钥 + 40+ 个按应用配置权限策略的已连接应用",
    #|        "competitor": "无"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你在做对话记忆学术基准研究（如 LoCoMo / LongMemEval），或需要一个 Apache-2.0 许可的本地记忆引擎嵌入到单机 Python/CLI 技术栈中。"
    #|    ],
    #|    "switchWhen": [
    #|      "你在多台机器上工作或需要与同事协同，无法接受单机单目录 v1 的锁边界。",
    #|      "你希望由真正完成任务的 Run 直接维护权威 Markdown 活页面，而不是为后台持续抽取循环烧 API 费用。",
    #|      "除了持久化项目知识外，你还需要覆盖 34 种编程智能体的真正执行能力与 40+ 个受控连接器。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "将现有 Markdown 文件直接迁入 xMatrix 活页面",
    #|        "detail": "既然 EverOS 也以 Markdown 作为权威层，你整理好的项目笔记可以直接无缝迁移进 xMatrix 活页面。"
    #|      },
    #|      {
    #|        "title": "把所有机器接入同一个 Space",
    #|        "detail": "在你的笔记本和服务器上安装 xMatrix CLI，让所有编程智能体实时共享同一套活页面，告别本地 SQLite 锁报错。"
    #|      },
    #|      {
    #|        "title": "让执行任务的 Run 维护各自章节",
    #|        "detail": "每当智能体合入代码或完成调研时直接更新对应章节，取代笨重的后台抽取管线。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 活页面也像 EverOS 一样是纯 Markdown 吗？",
    #|        "answer": "是的。xMatrix 活页面本质上是结构化 Markdown 文档，支持章节级读写、完整修订历史和人机实时共编。"
    #|      },
    #|      {
    #|        "question": "xMatrix 会为后台记忆归并收取额外的 LLM Token 费吗？",
    #|        "answer": "不会。因为由干活的智能体在收尾时直接更新页面，你无需针对全部聊天日志常年运行一套额外的后台抽取模型管线。"
    #|      },
    #|      {
    #|        "question": "相比 EverOS，xMatrix 在多人协作方面表现如何？",
    #|        "answer": "xMatrix 从立项起就面向多人多智能体 Space 构建，提供精确到人的修订归属、实时频道，彻底没有单机目录锁限制。"
    #|      }
    #|    ]
    #|  },
    #|  "youmind": {
    #|    "metaDescription": "对比 YouMind 替代方案？告别 $20–$200/月单人积分档以及 Android 与团队协作缺口，用 $10/席的 xMatrix 实现多人编码频道、本地仓库运行与活页面。",
    #|    "headline": "YouMind vs xMatrix",
    #|    "lead": "YouMind 是一款精致的单人创作工作室，擅长把视频、播客和网页资料提炼成幻灯片与文章（$20–$200/月积分档），但它缺少原生团队协作、没有 Android 应用，对 GitHub/Linear 也仅限于桥接上下文而非运行本地编程智能体。xMatrix 在一个多人 Space 里打通代码、研究与运营。",
    #|    "productCaption": "在 xMatrix 中：把调研笔记、需求规格与多智能体真实编码交付收拢到同一个多人 Space，全面支持桌面、Web、Android 与 iOS。",
    #|    "painPoints": [
    #|      {
    #|        "title": "个人创作定位——缺少实时团队频道与权限治理",
    #|        "problem": "YouMind 围绕个人研究白板设计，而非多人工作空间。团队在协同交付时缺少实时共享频道、基于角色的审批策略与 Space 级密钥。",
    #|        "xmatrixAnswer": "xMatrix 让成员与智能体在公开/私有频道中实时配合，背后由活页面以及按应用细分的只读 / 先询问 / 读写治理体系兜底。"
    #|      },
    #|      {
    #|        "title": "不是本地编程智能体运行器，且 $40–$200/月积分档门槛陡峭",
    #|        "problem": "YouMind 虽可桥接 GitHub 和 Linear 辅助起草文档，但无法在你的本地仓库和构建机上调度 Claude Code、Codex 或 Cursor。重度多模态任务会迅速耗尽 Starter（$20 / 2 万积分）和 Pro（$40 / 4 万积分），把桌面智能体工作流推向 $100–$200 的 Max 档。",
    #|        "xmatrixAnswer": "xMatrix Pro 仅每人每月 $10，复用你已有的订阅在自有机器上驱动真实编程智能体，一并覆盖调研、文档与运营工作。"
    #|      },
    #|      {
    #|        "title": "缺少 Android 客户端，跨设备工程流割裂",
    #|        "problem": "YouMind 仅提供 iOS 应用与 Chrome 插件，没有官方 Android 应用，导致 Android 开发者离开工位后无法查看进展或远程指挥。",
    #|        "xmatrixAnswer": "xMatrix 覆盖 macOS、Windows、Linux、iPhone 与 iPad、Android 与 Web，让调研、规格、代码 PR 与上线动作汇聚到共享的活页面中。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "核心聚焦",
    #|        "xmatrix": "围绕活页面协同推进的多人编码、研究与运营",
    #|        "competitor": "面向个人的多媒体研究与内容创作画板"
    #|      },
    #|      {
    #|        "dimension": "本地代码执行",
    #|        "xmatrix": "直接在你的本地仓库运行 34 种编程智能体（+ --runtime）",
    #|        "competitor": "仅桥接 GitHub/Linear 上下文；桌面智能体锁在 $100–$200 Max 档"
    #|      },
    #|      {
    #|        "dimension": "定价",
    #|        "xmatrix": "Free（终身 500 次写入）+ Pro $10/人类席位/月（年付 $8），自带订阅",
    #|        "competitor": "Starter $20 / Pro $40 / Max $100–$200 每月（按积分计量）"
    #|      },
    #|      {
    #|        "dimension": "团队协作",
    #|        "xmatrix": "多人多智能体频道、共编活页面、Space 密钥",
    #|        "competitor": "偏个人画板；对外协作主要依赖导出成品"
    #|      },
    #|      {
    #|        "dimension": "平台覆盖",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 与 iPad、Android 及 Web",
    #|        "competitor": "Web、iOS、Chrome 插件；无官方 Android 应用"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的核心目标是个人多模态内容生产——把 YouTube 视频和播客转化为图文长文、幻灯片与短视频脚本。"
    #|    ],
    #|    "switchWhen": [
    #|      "你希望研究结论和产品规格直接留在同一个 Space 里，让编程智能体据此实现 PR、跑测试并推进发布。",
    #|      "你需要与同事协同、使用 Android 手机，或不想在编码订阅之外再花 $40–$200/月买创作积分。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "将进行中的调研简报迁入 xMatrix 活页面",
    #|        "detail": "把竞品分析、发布计划和架构笔记放进活页面，让智能体既能持续更新它们，又能直接照着落地执行。"
    #|      },
    #|      {
    #|        "title": "连接编程智能体与发布工具",
    #|        "detail": "在自有机器上运行 Claude Code、Codex 或 Gemini，以只读或读写策略接入 GitHub，并以“先询问”审批策略接入 Google Docs、Notion、X 或 Search Console。"
    #|      },
    #|      {
    #|        "title": "自动化周期性研究与汇报",
    #|        "detail": "在页面内嵌入定时 Norn 程序，让智能体按计划刷新周报摘要与关键指标。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 除了写代码，也能处理调研、写作和产品发布吗？",
    #|        "answer": "可以。很多团队把 xMatrix 活页面用于市场调研、SEO、产品发版、招聘与日常运营，与软件工程并肩运转，并全部由智能体持续更新。"
    #|      },
    #|      {
    #|        "question": "xMatrix 有 Android 应用吗？",
    #|        "answer": "有。xMatrix 提供 Android 应用（Google Play 或 APK），另有 iPhone 与 iPad 应用、macOS 与 Windows 桌面应用、Web，以及用于 Linux 机器的 CLI。"
    #|      },
    #|      {
    #|        "question": "外部智能体工具也能接入 xMatrix 吗？",
    #|        "answer": "可以。xMatrix 原生内置 34 种编程智能体（并可通过 --runtime 接入任意自定义 CLI），同时对外提供标准 MCP 服务器。"
    #|      }
    #|    ]
    #|  },
    #|  "jules": {
    #|    "statusNote": "Google Jules 已于 2026 年 11 月 11 日进入只读模式，并将于 2026 年 12 月 31 日彻底关停。",
    #|    "metaTitle": "Google Jules 替代方案 (2026 年底关停迁移) — xMatrix",
    #|    "metaDescription": "Google Jules 已于 11 月 11 日只读并将于 2026 年 12 月 31 日关停，正在寻找 Google Jules 替代品或平替？将导出的记忆、定时任务与 GitHub 仓库迁入 xMatrix，联合运行 Antigravity、Claude Code 与 Codex。",
    #|    "eyebrow": "Google Jules 替代方案 · 12 月 31 日关停迁移指南",
    #|    "headline": "迁出 Google Jules",
    #|    "lead": "Google Jules 已于 2026 年 11 月 11 日停止创建新会话，并将于 2026 年 12 月 31 日彻底关闭，且不提供记忆、定时任务或会话的自动迁移。xMatrix 让你把导出的上下文装入活页面，在自有常在线电脑或个人 VPS 上运行 Google Antigravity 及其他 33 种编程智能体，继续随时通过手机或 Web 异步派发 GitHub PR。",
    #|    "productCaption": "在 xMatrix 中：通过自有常在线机器或 VPS 运行 Google Antigravity、Claude Code、Codex 及其他 31 种编程智能体，继续从网页或手机异步清空 GitHub Issues。",
    #|    "painPoints": [
    #|      {
    #|        "title": "2026 年 12 月 31 日永久关停，且仅提供手工导出",
    #|        "problem": "Jules 自 11 月 11 日起转为只读并将于 2026 年 12 月 31 日彻底终止服务。尽管官方 @google/jules 工具允许导出环境变量、记忆、定时任务和会话日志，但 Google 并未提供向 Antigravity 的自动迁移通道——团队只能手工重建全部工作流。",
    #|        "xmatrixAnswer": "xMatrix 今天就能承接你的导出资产：把导出的 Jules 记忆放入活页面，将 .env 密钥存入 Space 密钥，并把周期任务重建为嵌入页面的 Norn 程序。"
    #|      },
    #|      {
    #|        "title": "全部押注 Google Antigravity 带来的单厂商额度焦虑",
    #|        "problem": "Hacker News、Reddit 与 Google AI 论坛上的开发者普遍表达了不满：不仅失去了 Jules 稳定可预期的每日异步任务模式，更担心把所有工作并入单一厂商的统一额度池后频繁撞上意外限流或超额。",
    #|        "xmatrixAnswer": "xMatrix 原生将 Google Antigravity 与其他 33 种编程智能体（Claude Code、Codex、Cursor、Gemini CLI 等）编排在同一空间，一旦某家服务商额度窗口打满，还能将任务交接给另一家继续执行。"
    #|      },
    #|      {
    #|        "title": "重建轻量级手机端与异步 GitHub 积压清理习惯",
    #|        "problem": "早期迁移用户反馈，离开 Jules 后最怀念的就是不必整天坐在本地 IDE 前、随时在手机上触发异步清理 GitHub Issue 并自动提 PR 的轻快体验。",
    #|        "xmatrixAnswer": "接入一台常在线电脑或你自己的 Linux VPS，即可随时通过 iPhone、iPad、Android 应用或 Web 发送 @auto repo:owner/repo——或配置由 GitHub 事件自动触发的 Norn 程序——看着 PR、CI 状态与活页面更新异步落地。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "服务状态（2026 年 11 月）",
    #|        "xmatrix": "持续活跃、自助注册、源码可见（FSL-1.1-ALv2）",
    #|        "competitor": "2026 年 11 月 11 日起只读；2026 年 12 月 31 日永久关停"
    #|      },
    #|      {
    #|        "dimension": "编程智能体与模型选择",
    #|        "xmatrix": "Google Antigravity + 33 种其他编程智能体（+ --runtime），支持额度交接",
    #|        "competitor": "仅限 Google 云端智能体（正退役合并至 Google Antigravity）"
    #|      },
    #|      {
    #|        "dimension": "记忆与项目文档",
    #|        "xmatrix": "人与所有编程智能体共享的 Markdown 活页面",
    #|        "competitor": "需在 12 月 31 日前用 @google/jules CLI 导出；无自动迁移"
    #|      },
    #|      {
    #|        "dimension": "定时与事件驱动任务",
    #|        "xmatrix": "嵌入页面中的 Norn 程序（定时 + GitHub/连接器事件）",
    #|        "competitor": "定时任务已于 11 月 11 日停摆；仅支持导出本地快照"
    #|      },
    #|      {
    #|        "dimension": "代码执行位置",
    #|        "xmatrix": "你自己的常在线电脑或自管 Linux VPS（xMatrix 不提供托管云虚拟机）",
    #|        "competitor": "Google 托管云端虚拟机（将于 12 月 31 日关停）"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "2026 年 12 月 31 日之后已无法继续留在 Jules——请务必在停服前通过 npm install -g @google/jules 导出你的全部数据。请注意，xMatrix 需要你自己的常在线电脑或 VPS，而非平台托管的云虚拟机。"
    #|    ],
    #|    "switchWhen": [
    #|      "你希望继续使用 Google Antigravity，并与其余 33 种编程智能体协同工作，不再把全部工作押注于单一厂商。",
    #|      "你需要一个长期稳固的家，用来安放导出的 Jules 记忆、环境密钥与定时 GitHub 巡检任务。",
    #|      "你手头已有 Mac Studio、台式机或低成本 Linux VPS，想要不会因某项云端测试版关停而被夺走的手机异步提 PR 工作流。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "在 2026 年 12 月 31 日前导出全部 Jules 数据",
    #|        "detail": "运行 Google 官方 @google/jules 导出工具，将记忆、定时任务、初始化脚本和环境变量保存到本地。"
    #|      },
    #|      {
    #|        "title": "将记忆导入活页面、将密钥存入 Space 密钥",
    #|        "detail": "把导出的项目记忆整理进 xMatrix 活页面，把导出的 .env 凭证迁入 Space 密钥（切勿以明文发进聊天）。"
    #|      },
    #|      {
    #|        "title": "接入你的常在线机器或 VPS 与 GitHub",
    #|        "detail": "将一台常在线台式机或你自己的 Linux VPS 注册进 xMatrix，连接 GitHub，并把周期性积压清理任务重建为页面 Norn 程序。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "从 Jules 迁出后，还能在 xMatrix 里继续运行 Google Antigravity 吗？",
    #|        "answer": "可以。xMatrix 在你自己的机器上原生支持 Google Antigravity (agy)，并可与其他 33 种编程智能体（Claude Code、Codex、Cursor、Gemini 等）并肩运行。"
    #|      },
    #|      {
    #|        "question": "xMatrix 会像曾经的 Jules 一样提供托管云虚拟机吗？",
    #|        "answer": "不会——xMatrix 需要一台由你自主掌控的常在线电脑（台式机、Mac Studio 或你自己租用的低成本 Linux VPS）。换来的是彻底告别厂商锁定：你的代码仓库和工作流绝不会因为某项托管云测试版关停而凭空消失。"
    #|      },
    #|      {
    #|        "question": "如何在 xMatrix 中替代 Jules 的定时任务？",
    #|        "answer": "直接在对应的 xMatrix 项目活页面里插入一段 Norn 程序代码块即可——它既能按计划定时触发，也能响应 GitHub 事件，并把执行结果直接更新回该页面。"
    #|      }
    #|    ]
    #|  }
    #|}
  s
}

///|
pub fn sc_alternatives_copy_zh_tw_json() -> String {
  let s =
    #|{
    #|  "raft": {
    #|    "alsoKnownAs": "原名 Slock",
    #|    "metaDescription": "正在尋找 Raft（Slock）替代方案？比較 Raft vs xMatrix：用即時更新的即時頁面取代沉在聊天紀錄裡的決策與已下線的 Wiki Agent、支援 34 種程式設計代理，以及 40 多個受控管應用。",
    #|    "headline": "Raft vs xMatrix",
    #|    "lead": "Raft 將開發 Agent 視為聊天室隊友，並於 2026 年 9 月下線了 Wiki Agent。xMatrix 保留了人與 34 種程式設計代理共享的頻道，Agent 會把完成的工作記錄在全隊共讀的即時頁面（Pages）中，並以個別應用權限控管 40 多個整合工具。",
    #|    "productCaption": "xMatrix 實景：團隊成員與開發 Agent 在頻道（Channels）中即時協作，同步更新共享的動態專案頁面，不再讓脈絡散落在聊天捲軸與本機 MEMORY.md 檔案中。",
    #|    "painPoints": [
    #|      {
    #|        "title": "工作成果困在聊天紀錄與單機 MEMORY.md 檔案裡",
    #|        "problem": "Raft 於 2026 年 9 月 24 日下線了 Wiki Agent，讓每個 Agent 仍綁定在單一電腦的本機 MEMORY.md 與 notes/ 目錄。一旦 Agent 早期寫下錯誤假設，過時脈絡便會在交接間持續殘留，直到人工手動清理；且 Free 方案的工作區歷史紀錄僅保留 30 天。",
    #|        "xmatrixAnswer": "xMatrix 將即時頁面設為產品的核心產出。工作落地時 Agent 會更新對應章節；若成員正在編輯某個段落，Agent 會先等待並接續成員寫下的內容。"
    #|      },
    #|      {
    #|        "title": "Stamp 僅涵蓋 GitHub——維運連接器缺少統一的核准層",
    #|        "problem": "Raft 的 Stamp 僅針對 GitHub push 與 PR 提供人工核准，但實際交付軟體的團隊還得操作 Vercel、Cloudflare、Linear、Sentry、Gmail、Stripe 與 Google Workspace。除此之外，Raft 的 Agent 執行環境啟動時會直接略過權限檢查。",
    #|        "xmatrixAnswer": "xMatrix 在 40 多個整合應用上套用統一的個別應用權限（唯讀、先詢問或讀寫，其中 GitHub 提供唯讀與讀寫），而 xmatrix secret exec 會將 Space 機密傳入指令的執行環境，不會將其印出或放進聊天中。"
    #|      },
    #|      {
    #|        "title": "Pro 方案仍對 Agent 收取席位費，且綁定單一電腦",
    #|        "problem": "在 Raft Pro（每位人類成員 US$10／月，年繳 US$8.80）中，每個 Agent 會占用 0.1 個席位，且每個 Agent 都固定綁定在一台電腦上——只要該筆電離線，Agent 就跟著停擺。",
    #|        "xmatrixAnswer": "xMatrix 以 Agent 零席位費在所有註冊的 macOS、Windows 與 Linux 主機上支援 34 種程式設計代理（並可透過 --runtime 接入任何自訂 CLI），依適配度與可用餘裕自動路由任務。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "專案狀態保存位置",
    #|        "xmatrix": "由 Agent 持續維護、與人共同編輯的即時頁面（Pages）",
    #|        "competitor": "聊天討論串、編號任務與單機 MEMORY.md（Wiki Agent 已下線）"
    #|      },
    #|      {
    #|        "dimension": "核准機制與機密管理",
    #|        "xmatrix": "40 多個應用的個別權限 + Space 機密；各主機擁有者為每個代理工具選擇完全存取或先詢問",
    #|        "competitor": "僅針對 GitHub push/PR 提供 Stamp；本機代理權杖；執行環境略過權限檢查"
    #|      },
    #|      {
    #|        "dimension": "代理數量與定價",
    #|        "xmatrix": "34 種程式設計代理（含 --runtime）；Free（500 次終身寫入）／Pro US$10／人類席位／月（年繳 US$8）",
    #|        "competitor": "支援執行環境較少；Free（30 天歷史）；Pro US$10／席位／月（年繳 US$8.80）+ 每個 Agent 0.1 席位"
    #|      },
    #|      {
    #|        "dimension": "路由與故障轉移",
    #|        "xmatrix": "@auto 依適配度與主機餘裕挑選代理；達配額上限時跨供應商自動交接",
    #|        "competitor": "每個 Agent 綁定單一執行環境；供應商或主機中斷即停止"
    #|      },
    #|      {
    #|        "dimension": "原始碼公開程度",
    #|        "xmatrix": "採 FSL-1.1-ALv2 授權公開原始碼（Source-available）",
    #|        "competitor": "公開原始碼鏡像；Enterprise SSO 尚未推出"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你偏好即時通訊搭配任務清單的介面，且 30 天免費無限聊天比持續更新的專案文件更重要。",
    #|      "你的核准需求僅限於透過 Stamp 控管的 GitHub push 與 Pull Request。"
    #|    ],
    #|    "switchWhen": [
    #|      "你的團隊受夠了翻找聊天紀錄或排查過時的本機 MEMORY.md，只為確認目前到底上線了什麼。",
    #|      "Agent 需要在單一 Space 機密庫保護下，安全存取 Vercel、Cloudflare、Linear、Sentry、Gmail 或 Stripe。",
    #|      "你需要跨多台主機執行數十個專職或短期 Agent，不想承擔每個 Agent 0.1 席位的額外費用。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留現有的本機儲存庫與 CLI 訂閱",
    #|        "detail": "在原本執行 Raft Computer 的同一批 macOS、Windows 或 Linux 主機上安裝 xMatrix CLI，原本的 Claude Code、Codex 或 Cursor 登入狀態全數留在本機。"
    #|      },
    #|      {
    #|        "title": "將釘選的頻道脈絡升級為即時頁面",
    #|        "detail": "為每個進行中的專案或產品線建立專屬頁面，讓所有 Agent 統一讀取最新決策，不再維護各自發散的 MEMORY.md 檔案。"
    #|      },
    #|      {
    #|        "title": "將 API 權杖移入 Space 機密並連結外部應用",
    #|        "detail": "連結 GitHub（唯讀或讀寫）以及套用「先詢問」原則的 Linear、Vercel、Cloudflare 或 Sentry，其餘憑證則集中存放於 Space 機密。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "既然兩者都有人與 Agent 共用的頻道，xMatrix 與 Raft 的核心差異是什麼？",
    #|        "answer": "在 Raft 中，聊天訊息與任務就是最終紀錄，其 Wiki Agent 也已經下線。在 xMatrix 中，對話只是推動工作的場所，真正保存決策、現況與待辦事項的是持續更新的即時頁面。"
    #|      },
    #|      {
    #|        "question": "xMatrix 會像 Raft Pro 一樣對每個 Agent 收取 0.1 個席位費嗎？",
    #|        "answer": "不會。無論 Free 或 Pro 方案，Agent 都完全不占席位。Pro 方案為每位人類成員 US$10／月（年繳 US$96／席位／年），每月每席位包含 5,000 點 Agent 額度，而人類成員的編輯與訊息皆免費。"
    #|      },
    #|      {
    #|        "question": "xMatrix 是否也支援像 Raft 一樣的私人頻道？",
    #|        "answer": "支援。每個 Space 都同時提供公開與私人頻道，並搭配 Space 層級機密與個別應用程式核准原則。"
    #|      }
    #|    ]
    #|  },
    #|  "lody": {
    #|    "metaDescription": "正在比較 Lody 替代方案？告別單一工作階段 worktree 與背景服務斷線問題，改用 xMatrix 的多人共享頻道、即時頁面、Space 機密與 Webhook 自動化。",
    #|    "headline": "Lody vs xMatrix",
    #|    "lead": "Lody 以「一個 worktree 對應一個獨立工作階段」為核心，並透過閉源雲端中繼同步。xMatrix 讓隊友與 34 種程式設計代理齊聚同一個共享頻道、隨工作落地持續更新即時頁面，並加上 Space 機密與事件驅動的 Norn 程式。",
    #|    "productCaption": "xMatrix 實景：不再逐一轉交孤立的開發工作階段，而是讓隊友與 34 種程式設計代理在同一個頻道即時協作，並將成果沉澱到即時頁面中。",
    #|    "painPoints": [
    #|      {
    #|        "title": "以單一工作階段為中心的體驗，缺乏共享團隊頻道與動態文件",
    #|        "problem": "Lody 圍繞個人開發工作階段與子工作階段樹設計；雖然隊友間可以移交工作階段，但多人多 Agent 共享頻道、成員 @提及與共享專案文件仍停留在路線圖，並非核心工作流程。",
    #|        "xmatrixAnswer": "xMatrix 從第一天起就讓多位成員與多個 Agent 同處一個頻道，且 Agent 會將完成的工作寫回追蹤專案現況的共享頁面。"
    #|      },
    #|      {
    #|        "title": "跨裝置背景服務心跳斷線與 worktree 鎖定衝突",
    #|        "problem": "社群回饋與 GitHub Issue 追蹤（LodyAI/Lody 目前有 334 個未解決 Issue，包含持續追蹤每日桌面端 E2E 測試的 #507）都指出遠端 npx lody daemon 斷線、登入連結逾時、並行 git worktree 鎖定錯誤與 ACP 紀錄凍結等問題。",
    #|        "xmatrixAnswer": "xMatrix 將 Hub 權限控管與本機 daemon 執行清楚分離，搭配有界結果佇列與明確的執行生命週期轉換，重連時能乾淨恢復狀態而不遺失進度。"
    #|      },
    #|      {
    #|        "title": "缺乏工作區層級機密、應用核准原則與 Webhook 自動化",
    #|        "problem": "Lody 僅依單一工作階段設定權限，沒有工作區機密庫，也缺少維運工具的個別應用治理，且自動化僅支援定時 cron 而無法接收外部 Webhook 事件觸發。",
    #|        "xmatrixAnswer": "xMatrix 提供執行時注入的 Space 層級機密、涵蓋 40 多個整合工具的個別應用核准控管，以及內嵌於頁面、可由排程或 GitHub、Sentry 等外部事件觸發的 Norn 程式。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "核心協作單位",
    #|        "xmatrix": "由多人多 Agent 頻道支撐的即時頁面（Pages）",
    #|        "competitor": "個人工作階段與子工作階段樹（每個工作階段對應一個 worktree）"
    #|      },
    #|      {
    #|        "dimension": "機密與外部維運工具",
    #|        "xmatrix": "Space 層級機密（xmatrix secret exec）+ 40 多個受控管應用整合",
    #|        "competitor": "僅限單一工作階段權限；無工作區機密庫"
    #|      },
    #|      {
    #|        "dimension": "自動化觸發方式",
    #|        "xmatrix": "內嵌於頁面的排程與事件驅動 Norn 程式",
    #|        "competitor": "定時 cron 任務與配額重置恢復；無 Webhook 觸發"
    #|      },
    #|      {
    #|        "dimension": "代理廣度與路由能力",
    #|        "xmatrix": "34 種程式設計代理（含 --runtime），依適配度、餘裕與配額交接自動路由",
    #|        "competitor": "原地等待同一供應商的配額重置後再恢復"
    #|      },
    #|      {
    #|        "dimension": "定價方案",
    #|        "xmatrix": "Free（最多 3 人、500 次終身寫入）／Pro US$10／席位／月（年繳 US$8）",
    #|        "competitor": "Free（3 人、2 個工作區）／Plus US$8／席位／月（年繳）／Enterprise"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你特別偏好搭配工作階段樹模型的 iOS 動態島（Dynamic Island）鎖定畫面核准流程。",
    #|      "你的團隊只需要協調寫程式工作階段，不需要動態文件或非 Git 類的維運連接器。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要多位隊友與不同執行工具在同一個即時頻道協作，而不是來回轉交單一工作階段。",
    #|      "你需要透過易讀的即時頁面維護專案狀態，同時整合 Webhook 例行任務與 Space 機密。",
    #|      "背景服務同步異常或 worktree 鎖定衝突正在拖慢你的遠端跨主機開發節奏。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "在相同主機上註冊 xMatrix 背景服務",
    #|        "detail": "保留你原本的 Claude Code、Codex、Kimi 或相容 ACP 的 CLI；xMatrix 會自動偵測並註冊，完全不需更換原有訂閱。"
    #|      },
    #|      {
    #|        "title": "以專案頁面與頻道取代跳躍式工作階段管理",
    #|        "detail": "將每個活躍儲存庫連結到 Space 頁面，讓人與 Agent 在同一討論串協作並把長期有效的結論寫回頁面。"
    #|      },
    #|      {
    #|        "title": "接入 GitHub、Sentry 與部署連接器",
    #|        "detail": "掛接外部事件來源，讓例行任務能自動喚醒 Agent 處理，不再只能手動啟動工作階段。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 是否也能像 Lody 一樣在自己的電腦上執行開發 Agent？",
    #|        "answer": "可以。Agent 會直接在你註冊的 macOS、Windows、Linux 電腦（或你自管的伺服器）上，於你指定的資料夾與儲存庫中運行。"
    #|      },
    #|      {
    #|        "question": "面對供應商速率限制時，xMatrix 與 Lody 的處理方式有何不同？",
    #|        "answer": "xMatrix 不會卡住等待單一供應商的配額重置，而是能將對話直接交接給另一款可用的執行工具——例如從 Claude Code 交接給 Codex 或 Gemini。"
    #|      },
    #|      {
    #|        "question": "xMatrix 的同步伺服器是否像 Lody 一樣是閉源的？",
    #|        "answer": "xMatrix 採用 FSL-1.1-ALv2 授權完整公開 Hub、Web、CLI 與用戶端原始碼，目前則以自助式託管服務提供，而非自架套件。"
    #|      }
    #|    ]
    #|  },
    #|  "multica": {
    #|    "metaDescription": "評估 Multica 替代方案？擺脫無頭工單執行、#9559 靜默丟失 bypassPermissions 限制與明文環境變數，改用 xMatrix 的即時頻道、即時頁面與 Space 機密。",
    #|    "headline": "Multica vs xMatrix",
    #|    "lead": "Multica 強制把每項 Agent 任務都塞進預設 bypassPermissions 的無頭看板工單，且缺乏動態文件層。xMatrix 讓團隊與 34 種程式設計代理在頻道即時協作（或透過 xmatrix claude 在你自己的終端機中啟動 Claude Code，並以頻道成員身分加入）、由 Agent 保持即時頁面最新，並以 Space 機密治理 40 多個整合工具。",
    #|    "productCaption": "xMatrix 實景：在共享頻道與隊友一同即時引導 Claude Code、Codex 與其餘 32 種程式設計代理，搭配明確的應用核准與即時頁面，取代盲跑的無頭看板工單。",
    #|    "painPoints": [
    #|      {
    #|        "title": "預設強制啟用 bypassPermissions、權限限制曾靜默失效，且伺服器以明文存放環境變數",
    #|        "problem": "Multica 啟動 Claude Code 時預設加上 --permission-mode bypassPermissions、啟動 Codex 時採 full-auto 模式，且以明文在伺服器存放環境變數。社群回報的漏洞 #9559 更揭露 custom_args 會靜默丟棄使用者設定的 --permission-mode 限制。",
    #|        "xmatrixAnswer": "xMatrix 透過個別應用的「唯讀」、「先詢問」或「讀寫」權限治理 40 多個整合應用的外部操作，並由 xmatrix secret exec 將 Space 機密傳入指令的執行環境，讓機密永遠不會出現在對話紀錄裡。每台主機的擁有者在新增代理工具時，都會為其選擇完全存取或先詢問。"
    #|      },
    #|      {
    #|        "title": "所有工作都得開成無頭工單——沒有共享頻道，也不能掛接互動工作階段",
    #|        "problem": "Multica 內建聊天僅限私人一對一對話，整個流程要求把工作轉成無頭看板工單，並不支援在中途即時微調方向，或把進行中的本機終端機工作階段拉進團隊對話裡。",
    #|        "xmatrixAnswer": "xMatrix 讓隊友與 34 種程式設計代理在共享頻道中即時協作——執行 xmatrix claude 即可在你的終端機中啟動 Claude Code，並以即時成員身分加入頻道，同時由 Agent 將成果寫回即時頁面。"
    #|      },
    #|      {
    #|        "title": "缺乏即時頁面與內建專案記憶",
    #|        "problem": "Multica 只追蹤工單與技能，不維護持續演進的專案現況——社群提出的記憶功能請求（#838）自 2026 年 4 月以來一直未獲回應，導致決策散落在已關閉的工單中。",
    #|        "xmatrixAnswer": "每個 xMatrix Space 都原生內建即時頁面。每項決策只寫一次，支援人機共同編輯（具備建議模式與逐段署名），並由實際動手做的 Agent 保持最新。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "協作模式",
    #|        "xmatrix": "多人多 Agent 共享頻道 + 在你終端機中執行的 xmatrix claude + 即時頁面（Pages）",
    #|        "competitor": "看板工單 + 僅限無頭背景執行 + 私人 1 對 1 聊天"
    #|      },
    #|      {
    #|        "dimension": "外部操作與機密管理",
    #|        "xmatrix": "40 多個應用的個別權限 + 傳入指令、絕不顯示於聊天中的 Space 機密",
    #|        "competitor": "預設 bypassPermissions（#9559）；伺服器明文環境變數；MCP schema 核准"
    #|      },
    #|      {
    #|        "dimension": "動態文件",
    #|        "xmatrix": "原生即時頁面由 Agent 更新；支援建議模式、逐段署名與無鎖定共同編輯",
    #|        "competitor": "無（記憶功能請求 #838 尚未解決）"
    #|      },
    #|      {
    #|        "dimension": "支援的程式設計代理",
    #|        "xmatrix": "內建 34 種程式設計代理（另可透過 --runtime 接入任何自訂 CLI）",
    #|        "competitor": "28 種 CLI 執行環境"
    #|      },
    #|      {
    #|        "dimension": "外部維運連接器",
    #|        "xmatrix": "40 多個原生整合工具（GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail、Stripe 等）",
    #|        "competitor": "聊天橋接（Slack、Lark、DingTalk、WeCom、Telegram）+ MCP 外掛"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的組織明確要求在內網自架 Go + PostgreSQL 的工單看板自動化系統。",
    #|      "你的團隊本來就習慣把每個工作單位都拆成獨立看板工單，且高度依賴 DingTalk、WeCom 或 Lark 觸發。"
    #|    ],
    #|    "switchWhen": [
    #|      "你想要與隊友及多個開發 Agent 即時互動並隨時微調方向，而不是盲跑的無頭工單。",
    #|      "伺服器明文環境變數與 bypassPermissions 預設設定無法通過你的正式部署或維運安全要求。",
    #|      "你希望專案決策與待辦事項由你的 Agent 整理在即時頁面裡，而不是深埋在已關閉的工單紀錄中。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "連接現有的開發主機",
    #|        "detail": "在原本跑 Multica 背景服務的主機安裝 xMatrix CLI，再以 xmatrix agent add 加入你本機的 Claude Code、Codex 與 Cursor 設定。"
    #|      },
    #|      {
    #|        "title": "將重複性 Autopilot 任務搬進頁面的 Norn 例行任務",
    #|        "detail": "把排程與事件觸發的例行任務直接寫在對應的專案頁面裡，讓每次執行完畢都同步更新大家閱讀的現況。"
    #|      },
    #|      {
    #|        "title": "用 Space 機密取代明文環境變數",
    #|        "detail": "把權杖存入 xMatrix Space 機密，並為 GitHub（唯讀或讀寫）以及 Linear、Sentry 或 Vercel 設定明確的權限原則。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "離開 Multica 的看板後，xMatrix 可以繼續搭配 Linear 或 GitHub Issues 使用嗎？",
    #|        "answer": "完全可以。xMatrix 原生整合 GitHub 與 Linear，讓 Agent 直接讀取 Issue、開 PR 並更新專案頁面，不必放棄你原本的追蹤系統。"
    #|      },
    #|      {
    #|        "question": "xMatrix 會強制 Claude Code 以 bypassPermissions 模式執行嗎？",
    #|        "answer": "不會。新增代理工具時，由該主機的擁有者選擇其存取方式：完全存取（對 Claude Code，xMatrix 會加上 --dangerously-skip-permissions）或先詢問，此時每個權限請求都會在頻道中詢問。已連結應用另外支援唯讀、先詢問與讀寫模式，Space 機密的值也絕不會出現在聊天中。"
    #|      },
    #|      {
    #|        "question": "在 xMatrix 中可以由多位成員同時監看並引導同一個 Agent 嗎？",
    #|        "answer": "可以。成員與 Agent 共用同一個頻道，可即時檢視執行軌跡與核准卡片，並共同編輯連結的頁面。"
    #|      }
    #|    ]
    #|  },
    #|  "paradev": {
    #|    "alsoKnownAs": "原名 Superset",
    #|    "metaTitle": "Paradev / Superset 替代方案 (2026)：vs xMatrix",
    #|    "metaDescription": "正在找 Paradev（Superset）替代方案？在 macOS、Windows、Linux 與 Android 上以 US$10／席位執行開發團隊，享有共享頻道、即時頁面與 40 多個應用權限控管。",
    #|    "eyebrow": "Paradev (Superset) 替代方案 · Paradev vs xMatrix",
    #|    "headline": "Paradev vs xMatrix",
    #|    "lead": "Paradev（2026 年 10 月由 Superset 更名）以 macOS 為主、團隊版價格直跳 US$60／人／月，且開啟遠端主機即暴露整台電腦。xMatrix 橫跨 macOS、Windows、Linux、Android 與 Web，以每位人類成員 US$10／月提供共享頻道、即時頁面與 40 多個受控管整合工具。",
    #|    "productCaption": "xMatrix 實景：透過清爽的頻道與即時頁面統籌數十個並行 Agent 對話，不必在 20 個終端機分割視窗之間疲於奔命。",
    #|    "painPoints": [
    #|      {
    #|        "title": "滿螢幕終端機與 worktree 氾濫，把瓶頸轉嫁到你的注意力上",
    #|        "problem": "Product Hunt 與 Reddit 開發者雖然肯定 Paradev 的並行 worktree 能力，卻普遍反映同時盯著數十個獨立終端機、diff 面板與重疊分支會造成嚴重的視覺雜亂與審查疲勞，而且缺乏內建的雲端自動化支出上限，底層 LLM 帳單很容易失控。",
    #|        "xmatrixAnswer": "xMatrix 把操作重心從「盯緊每個終端機」翻轉為「讀專案的即時頁面」。對話在背景推進，你只需瀏覽頁面，有決策或例外狀況時再切入討論串。"
    #|      },
    #|      {
    #|        "title": "遠端與團隊協作需跨過 US$20–$60／席位的高額付費牆",
    #|        "problem": "Paradev 本機用戶端雖然免費（MIT），但遠端功能需要 Pro（US$20／人／月，年繳 US$192），團隊協作更跳升至 US$60／人／月——這還不包含你原本要付的 Anthropic 與 OpenAI 訂閱費用。",
    #|        "xmatrixAnswer": "xMatrix Pro 僅需每位人類成員 US$10／月（年繳 US$8／月），不限 Agent 數量、每席位含 5,000 點 Agent 額度與跨主機頻道，沒有額外的團隊版加價。"
    #|      },
    #|      {
    #|        "title": "開啟中繼即暴露整台主機，且缺少 Space 機密與維運連接器",
    #|        "problem": "Paradev 沒有 Space 層級機密與跨應用的核准治理層；一旦開放遠端中繼存取，實質上等於將整台主機暴露給已授權的隊友。",
    #|        "xmatrixAnswer": "xMatrix 會在你註冊的儲存庫與目錄中啟動 Agent，讓每台主機的擁有者為每個代理工具選擇完全存取或先詢問，將 Space 機密傳入指令而不印出，並在 40 多個整合工具上強制執行個別應用權限。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "團隊方案定價",
    #|        "xmatrix": "US$10／人類席位／月（年繳 US$8／月）；3 人以下免費（500 次終身寫入）",
    #|        "competitor": "Free（本機單人）／Pro US$20／人／月／Team US$60／人／月（含 150 雲端小時）"
    #|      },
    #|      {
    #|        "dimension": "核心工作流程",
    #|        "xmatrix": "共享頻道 + 由 Agent 隨工作完成更新的即時頁面（Pages）",
    #|        "competitor": "並行 IDE／worktree 工作區 + 可釘選留言的已發布頁面"
    #|      },
    #|      {
    #|        "dimension": "Agent 執行位置",
    #|        "xmatrix": "你自有的 macOS、Windows、Linux 主機（筆電、桌機或自管伺服器）",
    #|        "competitor": "macOS 優先本機 IDE、遠端 SSH／中繼主機，或 Vercel 雲端沙盒"
    #|      },
    #|      {
    #|        "dimension": "機密與維運應用",
    #|        "xmatrix": "Space 層級機密庫 + 40 多個具個別核准原則的整合工具",
    #|        "competitor": "行內工作區外核准；無 Space 機密；僅支援開發類觸發"
    #|      },
    #|      {
    #|        "dimension": "多人即時聊天協作",
    #|        "xmatrix": "原生多人多 Agent 公開與私人頻道",
    #|        "competitor": "工作區與頁面留言；無共享多 Agent 團隊頻道"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你明確需要 Paradev 開箱即用的 Vercel 雲端沙盒，希望筆電闔蓋時不必自建 VM 也能持續跑工作區。",
    #|      "你偏好以視覺化 worktree diff 與元素釘選審查留言為核心的 IDE 式桌面應用。"
    #|    ],
    #|    "switchWhen": [
    #|      "在 Claude／Codex 訂閱之外再付 US$20–$60／席位，對協調自有主機的小團隊來說負擔過重。",
    #|      "你希望 20 個並行討論串中的 Agent 把成果寫進即時頁面，而不是在 20 個終端機分頁間來回切換。",
    #|      "你的 Agent 需要受控管地存取 Cloudflare、Vercel、Gmail、Stripe、Sentry 或 Google Workspace，而不只限於 git worktree。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "在 xMatrix 註冊你的 macOS、Linux 或 Windows 主機",
    #|        "detail": "把現有的工作站或你自管的常駐 Linux 伺服器納入同一個 Space，不受限於 macOS 專用用戶端。"
    #|      },
    #|      {
    #|        "title": "用專案頁面取代多分頁監看",
    #|        "detail": "在連結至該頁面的頻道裡召喚 Agent，讓它們把每個 PR、測試結果與決策寫回頁面。"
    #|      },
    #|      {
    #|        "title": "集中管理憑證與應用權限",
    #|        "detail": "為已連結應用程式設定「唯讀」或「先詢問」原則，並將共用權杖存入 Space 機密。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 是否像 Paradev Team 一樣提供託管雲端沙盒？",
    #|        "answer": "目前不提供——xMatrix 會在你掌控的電腦與自管雲端 VM（macOS、Windows、Linux）上執行 Agent。如果你已經有常駐 VPS 或建置伺服器，xMatrix 可以把它與你的筆電順暢整合在同一個 Space 中。"
    #|      },
    #|      {
    #|        "question": "xMatrix 如何避免 Paradev 的終端機雜亂問題？",
    #|        "answer": "你不必逐一檢查數十個原始終端機視窗，xMatrix 的 Agent 會把每個對話的成果寫回連結的即時頁面，讓你直接在那裡掃描目前現況。"
    #|      },
    #|      {
    #|        "question": "Superset 真的更名為 Paradev 了嗎？",
    #|        "answer": "是的。Superset 於 2026 年 10 月正式更名為 Paradev（GitHub 為 ParadevAI/Paradev）。本頁所有資訊均反映截至 2026 年 11 月 22 日的 Paradev 最新定價與架構。"
    #|      }
    #|    ]
    #|  },
    #|  "conductor": {
    #|    "statusNote": "已於 2026 年 11 月被 Meta 收購——Conductor Cloud 已於 2026 年 11 月 20 日正式關閉。",
    #|    "metaTitle": "Conductor 替代方案 (2026)：Meta 關閉雲端後首選 xMatrix",
    #|    "metaDescription": "Conductor 已被 Meta 收購並於 2026 年 11 月 20 日關閉 Conductor Cloud。立即遷移至 xMatrix，以 US$10／席位跨 macOS、Windows 與 Linux 執行 Claude Code 與 Codex 團隊。",
    #|    "eyebrow": "Conductor 替代方案 · Meta 收購後遷移指南",
    #|    "headline": "在 Meta 關閉後告別 Conductor",
    #|    "lead": "Meta 於 2026 年 11 月收購 Conductor、停止新用戶註冊，並在 2026 年 11 月 20 日關閉 Conductor Cloud，僅 macOS 專屬本機版維持維護至 2027 年初。xMatrix 是持續活躍且獨立營運的新家，讓你的 34 種程式設計代理橫跨 macOS、Windows 與 Linux 運行，並把團隊脈絡保存在即時頁面中。",
    #|    "productCaption": "xMatrix 實景：將從 Conductor 匯出的儲存庫與 Claude Code／Codex 登入無縫帶入跨作業系統工作區，涵蓋 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web。",
    #|    "painPoints": [
    #|      {
    #|        "title": "Conductor Cloud 已走入歷史，產品路線圖逐步收尾",
    #|        "problem": "在 Meta 2026 年 11 月收購之後，Conductor Cloud 於 11 月 13 日轉為唯讀，並於 2026 年 11 月 20 日永久關閉。新使用者無法加入，隨著團隊轉入 Meta Superintelligence Labs，本機版也僅提供關鍵修復至 2027 年初。",
    #|        "xmatrixAnswer": "xMatrix 維持高頻活躍開發、採 FSL-1.1-ALv2 公開原始碼，專為長期獨立運作的團隊打造，提供自助式定價且不依附任何科技巨頭收購方。"
    #|      },
    #|      {
    #|        "title": "僅支援 macOS 的平台綁定，將 Windows 與 Linux 隊友拒於門外",
    #|        "problem": "Conductor 獨立營運期間始終未推出原生 Windows 或 Linux 支援，迫使混合平台工程團隊必須拆分工具，或為了共用工作區而額外添購 Mac。",
    #|        "xmatrixAnswer": "xMatrix 支援 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web，讓 Linux 建置伺服器、Windows 開發機與 MacBook 共處同一個 Space。"
    #|      },
    #|      {
    #|        "title": "關閉前定價高達 US$50–$60／月，且缺乏動態專案頁面",
    #|        "problem": "Conductor 過往 Pro 方案收費 US$50／月、Teams 為 US$60／人／月，長對話紀錄容易造成介面卡頓，且知識分散在獨立工作區中，沒有共享的動態文件。",
    #|        "xmatrixAnswer": "xMatrix Pro 為每位人類成員 US$10／月（年繳 US$8／月），在 34 種程式設計代理下不限 Agent 數量，由 Agent 將完成的工作記錄在即時頁面中，並附帶 40 多個受控管整合工具與 Space 機密。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "產品狀態（2026 年 11 月）",
    #|        "xmatrix": "活躍開發、獨立營運、開放註冊、公開原始碼",
    #|        "competitor": "已被 Meta 收購；Cloud 於 2026 年 11 月 20 日關閉；停止新用戶註冊"
    #|      },
    #|      {
    #|        "dimension": "支援作業系統",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web",
    #|        "competitor": "僅支援 macOS 與 iOS；無原生 Windows 或 Linux 支援"
    #|      },
    #|      {
    #|        "dimension": "定價方案",
    #|        "xmatrix": "免費方案（500 次終身寫入）+ Pro US$10／人類席位／月（年繳 US$8／月）",
    #|        "competitor": "原為 Pro US$50／月、Teams US$60／人／月（關閉時已退款）"
    #|      },
    #|      {
    #|        "dimension": "多 Agent 產出形式",
    #|        "xmatrix": "即時頁面（Pages）+ 支援 34 種程式設計代理的多人共享頻道",
    #|        "competitor": "並行 worktree 工作階段與 diff 檢視"
    #|      },
    #|      {
    #|        "dimension": "治理與外部連接器",
    #|        "xmatrix": "40 多個應用個別權限原則 + Space 機密",
    #|        "competitor": "本機 Agent 以完整作業系統使用者權限運行；無維運核准層"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你已經將 Conductor Cloud 工作區匯出至本機 Mac，且僅需要撐到 2027 年初前的短期過渡方案。"
    #|    ],
    #|    "switchWhen": [
    #|      "你在 11 月 20 日失去了 Conductor Cloud，現在就需要一個活躍且支援跨主機的 Claude Code 與 Codex 工作區。",
    #|      "你的團隊除了 Mac 之外，還同時使用 Windows 或 Linux 主機。",
    #|      "你希望享有 US$10／席位定價、動態專案頁面，以及 GitHub、Linear、Vercel 與 Cloudflare 的受控管連接器。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "直接沿用從 Conductor 匯出的本機儲存庫",
    #|        "detail": "若你使用了 Conductor 的「Transfer to local」匯出功能，Git 儲存庫與分支都已經在硬碟上——xMatrix 可直接對接這些資料夾。"
    #|      },
    #|      {
    #|        "title": "連接你的主機與現有訂閱",
    #|        "detail": "在 Mac、Linux VPS 或 Windows 主機安裝 xMatrix CLI，透過 xmatrix agent add 加入既有的 Claude Code、Codex 或 Cursor 工具。"
    #|      },
    #|      {
    #|        "title": "建立團隊 Space 並連接 GitHub",
    #|        "detail": "邀請隊友加入、為各個產品線建立即時頁面，擺脫 macOS 與單一廠商綁定，持續執行並行 Agent。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "我可以將從 Conductor Cloud 匯出的工作區遷移至 xMatrix 嗎？",
    #|        "answer": "可以。任何已轉移至本機或託管於 GitHub 的 Git 儲存庫都能立即註冊進 xMatrix，並繼續使用你原本已訂閱的 Claude Code 與 Codex。"
    #|      },
    #|      {
    #|        "question": "xMatrix 除了 macOS 之外，也支援 Windows 與 Linux 嗎？",
    #|        "answer": "是的。與僅限 macOS 的 Conductor 桌面版不同，xMatrix 在同一個 Space 內同時支援 macOS、Windows 與 Linux 主機，並提供網頁與行動端。"
    #|      },
    #|      {
    #|        "question": "xMatrix 會像 Conductor Cloud 一樣提供託管雲端 VM 嗎？",
    #|        "answer": "xMatrix 目前著重連接你自有掌控的筆電、辦公室主機或自管雲端 VM（如 Fly、AWS 或 Hetzner），而不綁定封閉的專屬雲端沙盒——這樣即使外部雲端服務關閉，你的工作成果也不會跟著蒸發。"
    #|      }
    #|    ]
    #|  },
    #|  "orca": {
    #|    "verifiedDate": "2026 年 11 月 30 日",
    #|    "metaDescription": "比較 Orca 替代方案？Orca Bots 只能在同一個人的多台電腦間共享群組房間；xMatrix 讓同事、34 種程式設計代理、Space 機密與即時頁面同處一個頻道。",
    #|    "headline": "Orca vs xMatrix",
    #|    "lead": "Orca 是一款熱門的開源 ADE，擅長將單一提示詞扇出（fan-out）到多個並行 worktree；它的 Orca Bots 測試版讓同一個人的多個 Bot 跨自己已配對的電腦共處群組房間。把 Bot 分享給同事仍在開發中，每個 Bot 的記憶也只屬於它自己。xMatrix 已讓同事與 34 種程式設計代理同處一個頻道，將每項任務路由給最合適的 Agent，並為整個團隊持續維護即時頁面。",
    #|    "productCaption": "xMatrix 實景：將並行開發任務分散到你所有的主機上，不再因內嵌瀏覽器而吃爆記憶體，無論桌面或手機都能清爽掌握進度。",
    #|    "painPoints": [
    #|      {
    #|        "title": "Bot 只屬於一個人——同事還進不了房間",
    #|        "problem": "Orca Bots 的群組房間裡只有同一位擁有者、在其已配對電腦上的 Bot。讓同事以自己的身分使用 Bot 仍停留在尚未合併的 PR；憑證按 Bot、按電腦分別儲存，沒有 Space 層級的機密庫。",
    #|        "xmatrixAnswer": "xMatrix 原生即為多人設計。多位隊友與 Agent 共享公開或私人頻道、依據個別應用原則核准外部操作，並安全共用 Space 機密。"
    #|      },
    #|      {
    #|        "title": "本機資源暴衝、當機積壓與介面／Agent 狀態脫節",
    #|        "problem": "stablyai/orca 目前累積 10,700+ 個未關閉 Issue（其中逾 100 則提及當機），使用者常回報並行 xterm 加上內嵌 Chromium 導致 RAM／CPU 飆升、dev helper 權限錯誤（#26498）、介面凍結並誤將任務標示為「完成」但 Agent 其實還在改檔，以及單一提示同時扇出給 4–5 個 Agent 瞬間燒光配額。",
    #|        "xmatrixAnswer": "xMatrix 不在每個窗格塞入瀏覽器艦隊，也不強制冗餘扇出。Agent 會在最合適的註冊主機上乾淨運行、回報明確的執行狀態，並將最終結果收斂到一份易讀的頁面。"
    #|      },
    #|      {
    #|        "title": "Bot 記憶各自私有，沒有專案即時頁面",
    #|        "problem": "每個 Orca Bot 會為自己完成的項目寫日誌，並保存自己的記憶與技能，但沒有一張讓全隊看清專案進度的共用頁面。",
    #|        "xmatrixAnswer": "在 xMatrix 中，完成工作的那次執行會把結論寫回即時頁面，團隊裡任何人都能在 Web、桌面與手機上閱讀與編輯。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "多人協作與權限",
    #|        "xmatrix": "多人多 Agent 頻道、角色權限、Space 機密、個別應用核准",
    #|        "competitor": "同一擁有者的 Bot 共處群組房間；分享給同事仍在開發；無共用機密"
    #|      },
    #|      {
    #|        "dimension": "動態專案狀態",
    #|        "xmatrix": "隨工作落地由 Agent 更新的頁面；與成員無鎖定共同編輯",
    #|        "competitor": "每個 Bot 各自的日誌與記憶；worktree diff；無共用即時頁面"
    #|      },
    #|      {
    #|        "dimension": "行動端與遠端存取",
    #|        "xmatrix": "透過 Hub 中繼的 Web、桌面端、iPhone 與 iPad 及 Android 應用程式，跨任何網路與 VPN",
    #|        "competitor": "手機 App 與你自己的電腦配對"
    #|      },
    #|      {
    #|        "dimension": "路由與 Token 消耗",
    #|        "xmatrix": "@auto 依任務適配度、CPU／記憶體與配額餘裕挑選單一 Agent",
    #|        "competitor": "扇出提示會在 N 個並行 worktree 上倍增 Token 消耗"
    #|      },
    #|      {
    #|        "dimension": "維運連接器",
    #|        "xmatrix": "40 多個具個別應用原則的整合工具 + Space 機密",
    #|        "competitor": "每個 Bot 可接 Slack、Linear、GitHub、Google、Composio 等；無 Space 機密"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你是獨立開發者，明確需要把同一則提示詞同時發給四個模型，並搭配內嵌瀏覽器並列比對視覺差異。",
    #|      "你堅持使用 100% MIT 授權的純本機桌面 IDE，完全不經由任何託管 Hub。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要與隊友協作，讓每個人在同一個工作區擁有獨立身分、通知與核准權限。",
    #|      "本機瀏覽器與 worktree 艦隊正在拖垮你的筆電記憶體，或加速燒乾 Claude／OpenAI 配額。",
    #|      "你需要一張讓全隊看清每個專案進度的即時頁面。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "同時連接你的工作站與閒置建置伺服器",
    #|        "detail": "在同一個 xMatrix Space 裡把任務分散到 MacBook 與 Linux 伺服器，別再讓單一筆電記憶體過載。"
    #|      },
    #|      {
    #|        "title": "沿用既有的 CLI 執行工具",
    #|        "detail": "透過 xmatrix agent add 一次註冊 Claude Code、Codex、Kimi 或 Cursor，無需重新登入專屬執行環境。"
    #|      },
    #|      {
    #|        "title": "將儲存庫連結至即時頁面",
    #|        "detail": "讓 Agent 直接把 PR、CI 狀態與決策更新到共享頁面，取代逐一比對原始終端機分頁。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "為什麼 Orca 的 GitHub 星數這麼高，未解決 Issue 卻也這麼多？",
    #|        "answer": "星數衡量的是關注度，而非是否適合你的團隊。Orca 是熱門專案，同時累積了大量未關閉 Issue；建議依日常穩定度以及是否需要多人治理來評估兩款工具。"
    #|      },
    #|      {
    #|        "question": "xMatrix 在企業 VPN 與手機行動網路下能正常運作嗎？",
    #|        "answer": "可以。因為本機背景服務主動向外與 xMatrix Hub 維持連線，你隨時隨地都能用手機閱讀頁面、傳訊給 Agent 與核准連接器操作。"
    #|      },
    #|      {
    #|        "question": "在 xMatrix 中依然可以同時並行執行多個 Agent 嗎？",
    #|        "answer": "可以。數十個對話可同時在一台或多台已註冊主機上並行運作，並各自將進度與最終成果回報至專案頁面。"
    #|      }
    #|    ]
    #|  },
    #|  "lobehub": {
    #|    "alsoKnownAs": "原名 LobeChat",
    #|    "metaTitle": "LobeHub (LobeChat) 替代方案 (2026)：vs xMatrix",
    #|    "metaDescription": "正在找 LobeHub 或 LobeChat 替代方案？告別點數轉售加價、2.0 PostgreSQL／S3 自架門檻與 RAG 片段汙染，改用 xMatrix 本機開發 Agent 與即時頁面。",
    #|    "eyebrow": "LobeHub (LobeChat) 替代方案 · LobeHub vs xMatrix",
    #|    "headline": "LobeHub vs xMatrix",
    #|    "lead": "LobeHub（由 LobeChat 更名）是主打轉售模型點數的通用型 AI 工作區，2.0 自架架構沉重，且缺乏多人多 Agent 共享頻道。xMatrix 直接沿用你的現有訂閱，在真實儲存庫中執行 34 種程式設計代理，並內建用於設定完成條件的 Goals 與 40 多個受控管整合工具。",
    #|    "productCaption": "xMatrix 實景：在即時團隊頻道與即時頁面中協調你既有的 Claude Code、Codex 與 Cursor 訂閱，零 Token 轉售加價、零 Docker 維運負擔。",
    #|    "painPoints": [
    #|      {
    #|        "title": "點數轉售計費在長程式碼脈絡下消耗難以預測",
    #|        "problem": "LobeHub Cloud 免費方案（約 50 萬點）封鎖了許多旗艦模型，付費方案（每月 US$12.9／US$24.9／US$49.9）則透過雲端點數對每個 Token 計費。開發者普遍反映長程式碼脈絡與深度研究 Agent 消耗點數的速度遠超預期。",
    #|        "xmatrixAnswer": "xMatrix 絕不轉售或加價 LLM Token。你的 Agent 直接使用你原本擁有的 Claude Code、Codex、Cursor 或 Gemini 訂閱與 API 金鑰，xMatrix Pro 則為每人每月 US$10，每席位含 5,000 點額度，供 Agent 與應用寫入使用。"
    #|      },
    #|      {
    #|        "title": "沉重的 2.0 架構改寫與失效的舊版自架教學",
    #|        "problem": "從 LobeChat 改版為 LobeHub 2.0 時導入了強制性的 PostgreSQL、S3 相容物件儲存、新版驗證流程，並轉為 LobeHub Community License——導致大量 1.x Docker Compose 教學失效，引發社群對部署複雜度的強烈反彈。",
    #|        "xmatrixAnswer": "xMatrix 不需要自己架設任何資料庫或 S3 儲存桶就能開始使用。登入帳號、在電腦安裝輕量單一 CLI，幾分鐘內即可接上現有儲存庫。"
    #|      },
    #|      {
    #|        "title": "缺乏即時多人多 Agent 開發頻道，且知識庫易受 RAG 片段汙染",
    #|        "problem": "LobeHub 雖支援 Agent 群組與知識庫，但使用者經常遇到向量檢索抓進無關片段汙染脈絡的問題，且缺少一個讓多位工程師與多個本機開發 Agent 共同推進發布的即時房間。",
    #|        "xmatrixAnswer": "xMatrix 用明確、人類可直接閱讀的即時頁面與即時多人頻道取代模糊的 RAG 切塊檢索——Agent 讀到的是準確的當下決策，而不是過時的向量碎片。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "模型與 Token 計費",
    #|        "xmatrix": "自備訂閱／金鑰；Token 零加價；Pro US$10／人類席位",
    #|        "competitor": "Cloud 轉售模型點數（US$12.9–$49.9／月）；免費方案限制旗艦模型"
    #|      },
    #|      {
    #|        "dimension": "多人多 Agent 協作空間",
    #|        "xmatrix": "原生公開與私人頻道，支援隊友與多款開發工具共處",
    #|        "competitor": "由單一領隊編排的 Agent 群組；透過 Discord／Slack／Lark 接入外部機器人"
    #|      },
    #|      {
    #|        "dimension": "知識維護模型",
    #|        "xmatrix": "由人與 Agent 原地維護的動態 Markdown 頁面",
    #|        "competitor": "向量知識庫（易受片段汙染）+ 具編輯鎖定的頁面"
    #|      },
    #|      {
    #|        "dimension": "部署與維護負擔",
    #|        "xmatrix": "託管 Hub + 主機安裝單一原生 CLI 背景服務",
    #|        "competitor": "雲端 SaaS 或自架 PostgreSQL + S3 + 驗證整套架構（2.0 遷移）"
    #|      },
    #|      {
    #|        "dimension": "交付驗證與權限治理",
    #|        "xmatrix": "在支援 Goals 的代理工具上使用 Goals + 40 多個受控管整合工具",
    #|        "competitor": "內建交付檢查；透過 lh connect 連接的外部開發 Agent 未受治理"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你想要一個整合 40+ 託管聊天模型、統一由單一點數帳單結算的通用 AI 入口，而不打算分別訂閱 Anthropic／OpenAI。",
    #|      "你高度依賴 LobeHub 內建的 Discord、Telegram、WeChat 與 Lark 機器人綁定，或依成員／Agent 追蹤的預算儀表板。"
    #|    ],
    #|    "switchWhen": [
    #|      "你原本就已經訂閱 Claude Code、Codex 或 Cursor，不想在長程式碼脈絡上再被剝一層點數轉售費。",
    #|      "你希望工程師與 34 種程式設計代理在共享頻道即時協作並維護權威即時頁面，而非反覆除錯 RAG 檢索品質。",
    #|      "你不想只是為了協調本機開發 Agent，還得自己維護一整套 PostgreSQL + S3 自架基礎設施。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留原生的開發 CLI 與既有訂閱",
    #|        "detail": "將 34 種程式設計代理中的任何一款（Claude Code、Codex、Gemini、Cursor 等）直接註冊至 xMatrix，停止為託管點數池重複付費。"
    #|      },
    #|      {
    #|        "title": "將靜態知識庫轉換為即時頁面與 Goals",
    #|        "detail": "把關鍵架構筆記與待辦工作匯入 xMatrix 頁面，由 Agent 隨工作落地持續更新，並用 xmatrix goal 設定一個讓執行持續努力達成的完成條件。"
    #|      },
    #|      {
    #|        "title": "以個別應用治理連結維運服務",
    #|        "detail": "掛接 GitHub（唯讀或讀寫）以及 Linear、Vercel、Cloudflare、Sentry 或 Gmail（支援唯讀／先詢問／讀寫原則）。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 會像 LobeHub Cloud 一樣轉售 AI 模型點數嗎？",
    #|        "answer": "不會。Agent 一律使用你自有的訂閱或 API 金鑰。xMatrix Pro（每人每月 US$10）每席位含 5,000 點額度，用於 Agent 與應用訊息、Agent 頁面修訂及付費 X API 操作——絕不轉售 LLM Token。"
    #|      },
    #|      {
    #|        "question": "xMatrix 如何避免 LobeHub 的知識庫檢索汙染問題？",
    #|        "answer": "xMatrix 不將文件切成不透明的向量碎片，而是把狀態整理為精簡的即時頁面，支援大綱與章節層級讀取，確保 Agent 只讀到當下精確的章節。"
    #|      },
    #|      {
    #|        "question": "xMatrix 也支援個別工具核准與機密管理嗎？",
    #|        "answer": "支援。已連結應用支援唯讀、先詢問與讀寫權限（GitHub：唯讀或讀寫），Space 機密則在執行時傳入指令的執行環境，不會被印出或放進聊天中。"
    #|      }
    #|    ]
    #|  },
    #|  "cumora": {
    #|    "metaDescription": "正在比較 Cumora（yetone/cumora）替代方案？直接在你真實的本機儲存庫中執行開發 Agent，告別離線沙盒阻斷（#350）、bwrap 錯誤與邀請制預覽。",
    #|    "headline": "Cumora vs xMatrix",
    #|    "lead": "Cumora 將人設驅動的 Agent 放進團隊聊天室，卻將本機 BYOA 鎖在與真實工作區隔離的離線沙盒裡，屢遇 Bubblewrap 與 CDN 擷取失敗（#350），且仍處於邀請制預覽。xMatrix 直接在你的儲存庫執行 34 種程式設計代理，透過 40 多個受控管整合工具與即時頁面交付成果。",
    #|    "productCaption": "xMatrix 實景：無需等待邀請碼，也沒有離線沙盒高牆——你真實的本機 Claude Code 與 Codex 工具直接在你的儲存庫裡與團隊並肩作戰。",
    #|    "painPoints": [
    #|      {
    #|        "title": "離線沙盒高牆阻斷真實開發流程與 CDN 資源存取",
    #|        "problem": "Cumora 的 BYOA 模式預設將本機 CLI 關在獨立沙盒工作區並封鎖對外網路，導致外部套件、技術文件甚至自家聊天附件都無法擷取（Issue #350），同時也讓 Agent 無法直接進入你的真實工作目錄。",
    #|        "xmatrixAnswer": "xMatrix 直接在你明確註冊的本機儲存庫與資料夾中執行 Agent，完整銜接你原有的開發工具鏈、Git remote 與測試套件。"
    #|      },
    #|      {
    #|        "title": "Bubblewrap 啟動失敗、雲端與本機行為落差，以及殘缺的行動端",
    #|        "problem": "使用者頻頻遭遇本機 bwrap 啟動失敗、Cumora Cloud Kubernetes FUSE pod 與本機 BYOA 主機行為不一致，以及手機端顯示「coming soon」佔位畫面；且儲存庫自 2026 年 11 月 1 日後便未再推送新 commit。",
    #|        "xmatrixAnswer": "xMatrix 持續穩定發布 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web 版本，採單一且一致的本機主機執行模型，經由正式環境持續驗證。"
    #|      },
    #|      {
    #|        "title": "缺乏用於交付與維運的受控管連接器",
    #|        "problem": "Cumora 雖內建聊天、文件、看板與行事曆元件，卻缺少針對 GitHub、Vercel、Cloudflare、Linear、Sentry、Gmail 與 Stripe 的跨應用核准層與 Space 機密庫。",
    #|        "xmatrixAnswer": "xMatrix 原生連接 40 多個工程與商務應用，提供個別應用權限原則與 Space 層級機密。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "本機 Agent 工作位置",
    #|        "xmatrix": "在 34 種程式設計代理下，直接於你已註冊的本機儲存庫與工具鏈運作",
    #|        "competitor": "限制在 Cumora 自家離線沙盒工作區（封鎖對外擷取，#350）"
    #|      },
    #|      {
    #|        "dimension": "開放程度與開發動能",
    #|        "xmatrix": "開放自助註冊 Free（500 次終身寫入）與 Pro 方案；每日持續更新發布",
    #|        "competitor": "邀請制預覽；自 2026 年 11 月 1 日後無儲存庫推送"
    #|      },
    #|      {
    #|        "dimension": "外部應用治理",
    #|        "xmatrix": "40 多個具個別應用原則的整合工具 + Space 機密",
    #|        "competitor": "僅有正式部署核准；缺乏同等維運連接器核准層"
    #|      },
    #|      {
    #|        "dimension": "動態專案文件",
    #|        "xmatrix": "與人共同編輯、並由 Agent 隨工作落地更新的頁面（Pages）",
    #|        "competitor": "搭配人設聊天的內建文件、看板與行事曆"
    #|      },
    #|      {
    #|        "dimension": "行動端與跨平台支援",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web",
    #|        "competitor": "以桌面／網頁為主；行動端工作階段尚有缺口（顯示 coming soon）"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你明確希望在 Cumora Cloud 邀請制預覽期間，由官方託管 Kubernetes pod 代付推論費用。",
    #|      "你偏好讓具人設的聊天 Agent 隔離在完全無網路的沙盒裡，遠離你的本機儲存庫。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要 Agent 直接在真實儲存庫、相依套件與測試環境中運作，不要一直撞上離線沙盒錯誤。",
    #|      "你今天就需要一套開放、穩定迭代的正式工作區，而不是苦等邀請碼的預覽版。",
    #|      "你需要在單一 Space 下安全控管 GitHub、Linear、Vercel、Cloudflare、Sentry 與 Gmail 存取。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "免等候補名單，立即開始使用",
    #|        "detail": "建立免費 xMatrix Space——支援最多 3 人與不限數量的 Agent。"
    #|      },
    #|      {
    #|        "title": "註冊現有的本機儲存庫與執行工具",
    #|        "detail": "在你的 Mac、Linux 或 Windows 主機執行 xmatrix agent add，讓 Claude Code、Codex 與 Cursor 直接在程式碼所在處運作。"
    #|      },
    #|      {
    #|        "title": "將進行中的專案脈絡搬入即時頁面",
    #|        "detail": "把決策、版本狀態與待辦事項統一維護在頁面中，不必在聊天人設與看板之間東拼西湊。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 會像 Cumora 一樣封鎖本機開發 Agent 的對外網路嗎？",
    #|        "answer": "不會。Agent 會在你註冊的本機開發環境中沿用正常網路存取，套件安裝、查閱 API 文件與測試套件都能順利運作；而透過已連結應用進行的寫入則遵循各應用的權限設定。"
    #|      },
    #|      {
    #|        "question": "試用 xMatrix 需要邀請碼嗎？",
    #|        "answer": "不需要。xMatrix 全面開放自助註冊，並提供支援最多 3 人、不限 Agent 數量的免費方案。"
    #|      },
    #|      {
    #|        "question": "xMatrix 只適合寫程式，還是也能維護文件與日常維運？",
    #|        "answer": "兩者兼具。Agent 既能在儲存庫中交付程式碼，也能為產品發布、研究分析、招募、事故應變與維運持續更新即時頁面。"
    #|      }
    #|    ]
    #|  },
    #|  "t3-code": {
    #|    "metaDescription": "正在找 T3 Code 替代方案？為團隊帶來真實成員身分、共享頻道（GitHub Discussion #27974）、動態專案頁面（#15858）、Space 機密與跨供應商交接（#15846）。",
    #|    "headline": "T3 Code vs xMatrix",
    #|    "lead": "T3 Code 是一款出色的免費單人開發工作台，但每個環境都綁死單一帳號、缺少共享動態專案頁面，且配額用完後討論串停在「Limited」，只能等重置或手動換一家。xMatrix 為你的團隊帶來共享頻道、即時頁面、Space 機密，以及跨主機運行的 34 種程式設計代理。",
    #|    "productCaption": "xMatrix 實景：在真正的多人頻道裡讓 34 種程式設計代理跨主機協作，為整個團隊持續保持即時頁面最新。",
    #|    "painPoints": [
    #|      {
    #|        "title": "缺乏真正的多人身分與共享團隊頻道",
    #|        "problem": "T3 Code 將每個環境綁定於單一 T3 Connect 帳號——紀錄裡每個人都只顯示為「user」，訪客連結 24 小時就會過期，且訪客每發一則訊息都得由主持人核准。社群在 GitHub Discussions 反覆提出的團隊需求（GitHub Discussions #27974、#12283、#27708）始終未獲回應，迫使許多團隊轉向第三方分支。",
    #|        "xmatrixAnswer": "xMatrix 從底層即為多人多 Agent 的 Space 而建：具備真實成員身分、公開與私人頻道、具名頁面編輯紀錄，以及精準送達提問者的通知。"
    #|      },
    #|      {
    #|        "title": "撞到「Limited」就原地停擺——缺乏跨供應商自動配額交接",
    #|        "problem": "當 Claude 或 Codex 在 T3 Code 觸及用量上限時，討論串只會停在 Limited 等候重置或人工切換。社群在 GitHub Discussions 對跨供應商自動備援的請求（GitHub Discussions #15846、#24453、#18949）仍未實作，使用者也回報包裝子任務額外消耗配額或誤報 Limited 狀態。",
    #|        "xmatrixAnswer": "xMatrix 會即時監控你已註冊工具的供應商配額視窗，當某家供應商觸頂（例如 Claude Code）時，自動將工作交接給其他尚有額度的供應商（如 Codex 或 Gemini），讓開發不中斷。"
    #|      },
    #|      {
    #|        "title": "缺少動態專案頁面、Space 機密與維運連接器",
    #|        "problem": "T3 Code 擅長本機 diff 與模擬器，卻沒有共享專案記憶或動態文件（GitHub Discussion #15858），新討論串預設即採 Full access，免費 T3 Connect 通道僅限 3 台主機，且範疇侷限於寫程式而缺乏受控管的維運應用。",
    #|        "xmatrixAnswer": "在 xMatrix 中，Agent 會將完成的工作記錄在即時頁面裡；你可以跨 34 種程式設計代理連接任意數量的主機、保存 Space 層級機密，並治理 Vercel、Cloudflare、Sentry、Gmail 與 Stripe 等 40 多個整合應用。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "多人協作與署名歸屬",
    #|        "xmatrix": "完整團隊 Space、個人真實身分、公開／私人頻道、具名編輯紀錄",
    #|        "competitor": "單人環境；24 小時訪客連結測試版；無團隊身分"
    #|      },
    #|      {
    #|        "dimension": "供應商達配額上限時",
    #|        "xmatrix": "保留未提交變更的跨供應商自動交接",
    #|        "competitor": "停在 Limited；只能手動切換或乾等重置"
    #|      },
    #|      {
    #|        "dimension": "專案狀態與動態文件",
    #|        "xmatrix": "由 Agent 持續維持最新、與人共同編輯的即時頁面",
    #|        "competitor": "各自獨立的討論串紀錄；無專案記憶或動態文件（GitHub Discussion #15858）"
    #|      },
    #|      {
    #|        "dimension": "預設安全與維運治理",
    #|        "xmatrix": "各主機擁有者為每個代理工具選擇完全存取或先詢問；40 多個應用個別權限原則 + Space 機密",
    #|        "competitor": "新討論串預設 Full access；單機本機機密；僅限開發議題"
    #|      },
    #|      {
    #|        "dimension": "代理數量與遠端主機",
    #|        "xmatrix": "34 種程式設計代理（含 --runtime），跨所有 macOS、Windows 與 Linux 主機",
    #|        "competitor": "10 種代理 + ACP；T3 Connect 免費方案上限 3 台主機"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你完全獨立作業，只需要一款免費的本機 IDE 工作台，內建 diff 審查、checkpoint 回溯、瀏覽器預覽與 iOS／Android 模擬器。",
    #|      "你只想在 1–3 台電腦上免帳號本機運行，不需要隊友協作、動態文件或非程式碼連接器。"
    #|    ],
    #|    "switchWhen": [
    #|      "兩位以上成員需要在同一工作區與開發 Agent 協作，並保有清楚的署名與共享脈絡。",
    #|      "你受夠了 Claude 觸及 5 小時或每週上限時討論串卡死在「Limited」，而手邊的 Codex 或 Gemini 配額卻閒置不用。",
    #|      "你希望將數十個討論串的成果濃縮為即時頁面，並加上 Vercel、Cloudflare、Linear、Sentry 與 Gmail 的受控管存取。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留原有本機 CLI——甚至可透過 MCP 與 xMatrix 並用",
    #|        "detail": "xMatrix 直接驅動你原本為 T3 Code 安裝的 Claude Code、Codex、Cursor、OpenCode、Grok 與 Antigravity CLI。"
    #|      },
    #|      {
    #|        "title": "免綁 T3 Chat 方案，直接連接超過 3 台主機",
    #|        "detail": "把你的筆電、建置主機與自管伺服器全數註冊到同一 Space，讓 @auto 自動路由至最有餘裕的主機與供應商。"
    #|      },
    #|      {
    #|        "title": "用即時頁面記錄專案",
    #|        "detail": "不必再在每個新討論串重複交代架構決策——在專案頁面寫一次，所有工具都會自動讀取。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "既然 T3 Code 免費，為什麼團隊願意付費升級 xMatrix Pro？",
    #|        "answer": "如果你只需要在 1–3 台電腦使用的免費單人工作台，T3 Code 非常棒。當團隊需要真正的多人 Space、動態專案頁面、跨供應商自動配額交接、Space 機密以及 40 多個受控管整合工具時，就會選擇 xMatrix。"
    #|      },
    #|      {
    #|        "question": "Claude 達到上限時，xMatrix 真的會自動切換供應商嗎？",
    #|        "answer": "是的。當某家供應商的配額視窗耗盡時，xMatrix 會將工作路由或交接給你已註冊的另一款可用工具，且不會對單一供應商進行違反服務條款的多帳號輪換。"
    #|      },
    #|      {
    #|        "question": "我可以同時搭配 T3 Code 使用 xMatrix 嗎？",
    #|        "answer": "可以。xMatrix 提供 MCP 伺服器來讀取、更新頁面與發送頻道訊息，並直接對接相同本機儲存庫而不鎖定檔案。"
    #|      }
    #|    ]
    #|  },
    #|  "herdr": {
    #|    "metaDescription": "評估 herdr（herdr-core）替代方案？立即在 xMatrix 獲得內建身分驗證、團隊權限、免候補名單的跨裝置中繼、個別應用核准與即時頁面。",
    #|    "headline": "herdr vs xMatrix",
    #|    "lead": "herdr 從受歡迎的 Rust TUI 多工器演進為 herdr-core 搭配原生應用程式，帶來破壞性協定變動並引發 Reddit 對 GUI 綁定的反彈，同時仍缺乏多使用者驗證、核准機制、機密庫與正式上線的雲端中繼。xMatrix 今天就提供完整受控管的協作層。",
    #|    "productCaption": "xMatrix 實景：今日即可在桌面、網頁與手機跨裝置協作——搭配經驗證的 Space、Space 機密與即時頁面，取代未驗證的預覽 socket。",
    #|    "painPoints": [
    #|      {
    #|        "title": "沒有身分驗證、權限邊界、核准機制或機密管理",
    #|        "problem": "herdr-core 明確定位為單一使用者本機執行環境：任何連上其 socket 的人實質上就擁有完整 shell 權限。它沒有使用者角色、沒有操作核准、沒有機密庫，也沒有排程或 Webhook 觸發自動化。",
    #|        "xmatrixAnswer": "xMatrix 在本機執行之上建立明確的信任邊界：經查驗的人類與 Agent 身分、傳入指令時不會被印出或放進聊天中的 Space 層級機密、個別應用核准原則，以及 Norn 自動化程式。"
    #|      },
    #|      {
    #|        "title": "協定頻繁異動、破壞性變更與從 TUI 轉向 GUI 的社群反彈",
    #|        "problem": "重寫為 herdr-core 破壞了舊版第三方用戶端，v0.9.2 移除了窗格圖形 API，Reddit 開發者也對背離通用 SSH TUI 存取、轉向專屬用戶端感到不滿。現有 Issue 也持續追蹤 SSH stderr 滲入窗格、macOS 主執行緒卡頓（os error 35）以及 CLAUDE_CODE_* 環境變數跨 systemd 單元外洩等問題。",
    #|        "xmatrixAnswer": "xMatrix 提供一致整合的網頁、桌面、CLI 與行動端體驗，背後以版本化的 Hub／CLI 相容性契約與明確的單次執行隔離把關。"
    #|      },
    #|      {
    #|        "title": "Herdr Cloud 仍在候補名單——而且終端機不會維護動態文件",
    #|        "problem": "跨裝置加密中繼（Herdr Cloud）與官方行動 App 仍處於候補名單或開發中；即便未來上線，PTY 多工器仍會把所有決策埋沒在終端機捲軸紀錄裡。",
    #|        "xmatrixAnswer": "xMatrix 今天就能在 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web 之間穩定跨機中繼，並由 Agent 將完成的工作寫回即時頁面。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "身分驗證與安全邊界",
    #|        "xmatrix": "經驗證的 Space、成員角色、Space 機密、個別應用核准",
    #|        "competitor": "無——連上本機 socket 即等同擁有完整 shell 權限"
    #|      },
    #|      {
    #|        "dimension": "跨裝置中繼與行動端",
    #|        "xmatrix": "今日即上線，支援 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web",
    #|        "competitor": "目前需手動設定 SSH；Herdr Cloud 中繼仍在候補名單"
    #|      },
    #|      {
    #|        "dimension": "工作成果保存位置",
    #|        "xmatrix": "由 Agent 持續維護的即時頁面 + 可搜尋頻道",
    #|        "competitor": "常駐 PTY 捲軸窗格"
    #|      },
    #|      {
    #|        "dimension": "自動化與外部連接器",
    #|        "xmatrix": "排程與事件驅動 Norn 程式 + 40 多個整合工具",
    #|        "competitor": "無內建 cron、Webhook 自動化或應用連接器"
    #|      },
    #|      {
    #|        "dimension": "目標族群",
    #|        "xmatrix": "需要協調多位 Agent 與外部應用的個人開發者與團隊",
    #|        "competitor": "想基於 PTY 執行環境自行打造工具的單人終端機進階玩家"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你明確需要一個 Apache-2.0 授權的本機 PTY 背景服務，透過原始 JSON-RPC／OpenRPC socket 在 SSH 上自訂終端機介面。",
    #|      "你完全獨自在終端機作業，永遠不需要團隊權限、即時頁面或外部應用核准。"
    #|    ],
    #|    "switchWhen": [
    #|      "你今天就想要跨裝置的桌面與手機存取，不想繼續苦等 Herdr Cloud 候補名單或排查 SSH ProxyCommand 外洩問題。",
    #|      "在 Agent 透過 Vercel、Cloudflare、Linear 或其他已連結應用採取行動之前，你需要真正的身分驗證、Space 機密與人工核准。",
    #|      "你希望在即時頁面一目了然掌握專案現況，而不是在常駐 PTY 窗格裡大海撈針。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "在現有工具旁安裝 xMatrix CLI",
    #|        "detail": "一行指令即可註冊你的 macOS、Linux 或 Windows 主機，無需手動架設 SSH 通道。"
    #|      },
    #|      {
    #|        "title": "一次連接所有開發工具",
    #|        "detail": "以 xmatrix agent add 加入 Claude Code、Codex、Cursor、Gemini 或 OpenCode，原有訂閱全數留在本機。"
    #|      },
    #|      {
    #|        "title": "將例行狀態追蹤移至即時頁面",
    #|        "detail": "為進行中的專案建立頁面，交給排程或事件驅動的例行任務維持準確。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "關掉瀏覽器或闔上筆電時，xMatrix 的 Agent 執行會繼續跑嗎？",
    #|        "answer": "只要執行該任務的主機保持喚醒連線（例如桌機、Mac Studio 或自管 Linux VPS），背景服務就會持續執行，等你重新開啟網頁、桌面或手機端時立即同步最新進度。"
    #|      },
    #|      {
    #|        "question": "相較於直接暴露本機 PTY socket，xMatrix 為什麼更安全？",
    #|        "answer": "xMatrix 在伺服器端強制執行 Space 驗證與成員控管、將主機註冊與 Space 存取權分離、以 xmatrix secret exec 將 Space 機密傳入指令而不印出，並透過唯讀或先詢問權限把關已連結 SaaS 操作。"
    #|      },
    #|      {
    #|        "question": "我還是可以從終端機操作 xMatrix 嗎？",
    #|        "answer": "可以。原生 Rust CLI（xmatrix）讓人與 Agent 都能直接在 shell 中讀取頁面、傳送訊息、檢視執行狀態並呼叫受控管連接器。"
    #|      }
    #|    ]
    #|  },
    #|  "seedmux": {
    #|    "metaDescription": "尋找 Seedmux 替代方案？擺脫 macOS + iPhone 平台綁定、閉源執行檔與手機端預設 YOLO 模式，在 macOS、Windows、Linux、Android 與 iOS 使用 xMatrix。",
    #|    "headline": "Seedmux vs xMatrix",
    #|    "lead": "Seedmux 結合了精緻的 Ghostty + tmux macOS 終端機與 iPhone 配套 App，但它是閉源軟體、僅限 Mac 與單人使用，且手機端啟動的工作階段預設進入 YOLO 模式。xMatrix 為 macOS、Windows、Linux、Android 與 iOS 帶來跨主機協作、真實團隊 Space 與即時頁面。",
    #|    "productCaption": "xMatrix 實景：橫跨 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web 的單一工作區，搭配受控管的應用核准，以及由各主機擁有者選定的代理工具存取權限。",
    #|    "painPoints": [
    #|      {
    #|        "title": "macOS + iPhone 平台綁定，將 Windows、Linux 與 Android 排除在外",
    #|        "problem": "Seedmux 嚴格限定為原生 macOS 應用程式，仰賴瀏海區域通知並搭配 iPhone 配套 App（需 Seedmux Pro）。沒有原生 Windows 或 Linux 桌面版、沒有網頁工作區，也沒有 Android App。",
    #|        "xmatrixAnswer": "xMatrix 涵蓋 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web，你與隊友手邊的每台電腦與手機都能加入同一個 Space。"
    #|      },
    #|      {
    #|        "title": "單人終端機窗格，且行動端預設開啟 YOLO 模式",
    #|        "problem": "Seedmux 沒有團隊頻道、沒有共享角色，也沒有 Space 機密；從 iPhone 配套 App 發起的工作階段預設採 YOLO 權限，且經過行動網路或企業防火牆中繼時容易增加核准延遲。",
    #|        "xmatrixAnswer": "無論從哪個裝置發起工作，xMatrix 都套用相同規則：每個代理工具都以其主機擁有者確認過的完全存取或先詢問權限運行，已連結應用遵循「唯讀／先詢問／讀寫」權限，Space 機密不會出現在聊天中，而 Space 管理員會在共享頻道中核准「先詢問」操作。"
    #|      },
    #|      {
    #|        "title": "脆弱的 CLI 狀態擷取，且缺乏動態專案文件",
    #|        "problem": "由於 Seedmux 透過 tmux 包裝本機 CLI 窗格，CLI 改版或登入權杖過期常會讓窗格狀態偵測卡住，多窗格同時運行容易吃重本機 MacBook 記憶體，且成果只留在捲軸裡，無法沉澱成團隊文件。",
    #|        "xmatrixAnswer": "xMatrix 採用結構化工具轉接器與明確的生命週期狀態，將任務分散至所有已連接主機，並把完成的工作轉化為即時頁面。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "支援平台",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web",
    #|        "competitor": "僅限 macOS + iPhone 配套 App（Linux 主機僅靠 SSH／中繼）"
    #|      },
    #|      {
    #|        "dimension": "團隊協作",
    #|        "xmatrix": "多人多 Agent 頻道與共同編輯的即時頁面",
    #|        "competitor": "僅限單人終端機；無共享團隊頻道或文件"
    #|      },
    #|      {
    #|        "dimension": "行動端安全預設",
    #|        "xmatrix": "主機擁有者確認過的代理工具存取權限（完全存取或先詢問）+ 任何裝置皆適用相同的個別應用原則",
    #|        "competitor": "手機發起的工作階段預設啟用 YOLO 模式"
    #|      },
    #|      {
    #|        "dimension": "原始碼透明度",
    #|        "xmatrix": "採 FSL-1.1-ALv2 授權公開原始碼",
    #|        "competitor": "閉源二進位執行檔"
    #|      },
    #|      {
    #|        "dimension": "外部維運應用",
    #|        "xmatrix": "40 多個整合工具（GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail、Stripe 等）",
    #|        "competitor": "僅限終端機 CLI 指令；無 SaaS 連接器核准層"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你是獨立作業的 macOS + iPhone 終端機愛好者，特別偏好 Ghostty 渲染、tmux 窗格分割與 MacBook 瀏海彈出通知。"
    #|    ],
    #|    "switchWhen": [
    #|      "你或你的隊友使用 Windows、Linux 或 Android 裝置。",
    #|      "你需要行動端控制，且每台主機的擁有者都已為每個代理工具明確選擇完全存取或先詢問。",
    #|      "你希望將決策與專案進度持續整理在即時頁面中，而非稍縱即逝的終端機分割視窗。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留現有的 CLI 工具與訂閱",
    #|        "detail": "在你的 Mac 與 Linux 主機安裝 xMatrix，透過 xmatrix agent add 加入 34 種程式設計代理中的任何一款（Claude Code、Codex、Grok、OpenCode、Kimi 等）。"
    #|      },
    #|      {
    #|        "title": "免自架中繼，直接跨網頁、桌面與行動端操作",
    #|        "detail": "從任何瀏覽器、桌面應用程式，或 iPhone、iPad 與 Android App 追蹤進度並回覆核准。"
    #|      },
    #|      {
    #|        "title": "將所有工作成果收斂到即時頁面",
    #|        "detail": "不必手動巡檢每個 worker 窗格的回執，讓各 Agent 直接更新專案頁面的對應章節。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 是否也像 Seedmux worker 一樣提供結構化任務回執？",
    #|        "answer": "是的。每項發送給 Agent 的程式請求都會以具型別（typed）的回覆收尾，同時搭配明確的生命週期狀態，並直接將更新寫入頻道與連結頁面。"
    #|      },
    #|      {
    #|        "question": "我可以把 Linux 伺服器跟 MacBook 接在一起嗎？",
    #|        "answer": "可以。在 Linux、macOS 與 Windows 主機上安裝原生 xMatrix 背景服務，所有主機都會出現在 Space 內統一的 Agents 矩陣中。"
    #|      },
    #|      {
    #|        "question": "xMatrix 是開源還是閉源？",
    #|        "answer": "xMatrix 採 FSL-1.1-ALv2 授權在 GitHub（LambdaLabsHQ/xmatrix）公開原始碼，而 Seedmux 為閉源軟體。"
    #|      }
    #|    ]
    #|  },
    #|  "linear": {
    #|    "alsoKnownAs": "Linear Coding Sessions 與 Loops",
    #|    "metaTitle": "Linear Agents 替代方案 (2026)：Linear vs xMatrix",
    #|    "metaDescription": "比較 Linear Agents 替代方案？擺脫會過期的預付沙盒點數、僅限雲端工單執行與 Enterprise 才有的稽核日誌，改用 xMatrix 本機頻道與即時頁面。",
    #|    "eyebrow": "Linear Agents 替代方案 · Linear vs xMatrix",
    #|    "headline": "Linear Agents vs xMatrix",
    #|    "lead": "Linear 是極為出色的議題追蹤工具，Linear Agents 也能將界定清楚的 Issue 轉成雲端沙盒 PR——但每 20 分鐘要價 US$0.25 另計 Token 費用，且必須從 12 個月過期的獨立預付錢包扣款。你可以繼續用 Linear 追蹤議題，並將它連接至 xMatrix，在自有主機的即時頻道與即時頁面中執行 34 種程式設計代理。",
    #|    "productCaption": "xMatrix 實景：保留 Linear 連線的同時，在本機以 Claude Code 與 Codex 於即時頻道協作，免付沙盒計時費、沒有過期預付餘額。",
    #|    "painPoints": [
    #|      {
    #|        "title": "獨立預付點數錢包會過期且無法退款",
    #|        "problem": "在 Basic（US$10／席位）或 Business（US$16／席位，使用 Loops 必備）之外，Linear Coding Sessions 還要求另行儲值獨立的美元預付餘額（最低 US$10、12 個月後過期、不可退款），依 Token 用量另加每 20 分鐘 US$0.25 的沙盒費。需求模糊的工單一旦反覆重試，點數很快就會燒光。",
    #|        "xmatrixAnswer": "xMatrix 直接在你的自有主機上使用你原本已付費的 Claude Code、Codex 或 Cursor 訂閱執行 Agent——沒有沙盒計時費，也沒有會過期的預付現金餘額。"
    #|      },
    #|      {
    #|        "title": "萬事皆須開成工單——沒有即時多 Agent 頻道或本機主機編排",
    #|        "problem": "Linear Agents 擅長在雲端沙盒處理範圍明確的單一 Issue，但無法跨你的 MacBook、Linux 建置主機或 Windows 開發機編排 Agent，也缺少即時頻道讓大家共同引導多個工具。",
    #|        "xmatrixAnswer": "xMatrix 為團隊提供即時頻道，讓人與多個本機工具同場協作，並將最終狀態直接寫入即時頁面。"
    #|      },
    #|      {
    #|        "title": "缺乏逐項開發操作核准，且 Agent 稽核能力薄弱",
    #|        "problem": "Linear 的稽核日誌僅限 Enterprise 方案，且不會細部記錄個別 Agent 操作，更缺乏涵蓋 Cloudflare、Vercel、Gmail、Sentry 與 Stripe 的統一應用核准閘門。",
    #|        "xmatrixAnswer": "xMatrix 內建對話與執行軌跡、Space 層級機密，以及涵蓋 40 多個整合應用（包含 Linear 本身）的個別應用權限原則。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "開發 Agent 執行位置",
    #|        "xmatrix": "你自有的 macOS、Windows、Linux 主機（筆電、桌機或自管伺服器）",
    #|        "competitor": "Linear 雲端沙盒（US$0.25／20 分鐘）或外部廠商雲端"
    #|      },
    #|      {
    #|        "dimension": "Agent 計費模式",
    #|        "xmatrix": "34 種程式設計代理皆自備模型訂閱；Pro US$10／人類席位／月（年繳 US$8）",
    #|        "competitor": "席位月費（US$10–$16／月）+ 獨立預付點數（12 個月過期、不退費）"
    #|      },
    #|      {
    #|        "dimension": "最適合的工作型態",
    #|        "xmatrix": "從即時頻道、即時頁面與維運展開的工作——直接與 Linear 串聯",
    #|        "competitor": "規格已清楚拆分的單一 Issue 轉雲端 PR"
    #|      },
    #|      {
    #|        "dimension": "治理與可稽核性",
    #|        "xmatrix": "全方案皆享 40 多個應用個別權限原則 + Space 機密",
    #|        "competitor": "團隊層級 Agent 開關；稽核日誌僅限 Enterprise 且不細分單一 Agent 操作"
    #|      },
    #|      {
    #|        "dimension": "能否搭配使用？",
    #|        "xmatrix": "原生 Linear 連接器讓 xMatrix Agent 直接讀寫 Linear Issue",
    #|        "competitor": "以 Issue 為主；第三方 Agent 需透過 Agent Interaction API 串接"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的流程完全是針對乾淨獨立的工單執行 Issue 轉 PR，且希望完全免除本機主機設定。",
    #|      "你已經重度使用 Linear Business，且偶爾只需要在 Linear Issue 上跑雲端 Loops。"
    #|    ],
    #|    "switchWhen": [
    #|      "你想在自有硬體上充分運用現有的 Claude Code／Codex 訂閱，不想另付每 20 分鐘沙盒費或管理會過期的預付餘額。",
    #|      "你的團隊在架構設計、版本發布與維運上需要即時多 Agent 頻道與即時頁面，而不只是一張張工單。",
    #|      "你需要跨 Linear、GitHub、Vercel、Cloudflare、Sentry 與 Gmail 的個別應用核准與 Space 機密。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "繼續把 Linear 當作議題追蹤器——直接連結到 xMatrix",
    #|        "detail": "完全不必捨棄 Linear。在 xMatrix 啟用 Linear 應用，讓本機 Agent 直接讀單、開 PR 並同步進度。"
    #|      },
    #|      {
    #|        "title": "註冊你的本機主機與執行工具",
    #|        "detail": "在自己的工作站上執行 Claude Code、Codex、Cursor 或 Gemini，免付雲端沙盒費用。"
    #|      },
    #|      {
    #|        "title": "用即時頁面維護專案真相",
    #|        "detail": "把頁面連結到各工作流，讓架構決策、發布進度與待解阻礙不必埋沒在工單留言裡。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "使用 xMatrix 就必須離開 Linear 嗎？",
    #|        "answer": "不用。xMatrix 內建原生 Linear 連接器——團隊可以繼續在 Linear 追蹤 Issue，同時在 xMatrix 進行多 Agent 執行、維護即時頁面與受控管維運流程。"
    #|      },
    #|      {
    #|        "question": "為什麼不直接使用 Linear Coding Sessions 的 BYOK 選項就好？",
    #|        "answer": "即使啟用 BYOK，Linear Coding Sessions 依然只能在雲端沙盒運行，仍須從會過期的預付點數扣除每 20 分鐘 US$0.25 的沙盒費，且無法協調你的本機主機或 Linear 以外的維運連接器。"
    #|      },
    #|      {
    #|        "question": "xMatrix 的類 Loops 排程自動化需要額外加價嗎？",
    #|        "answer": "不需要。排程與事件驅動的 Norn 例行任務直接內建於 xMatrix 頁面中並共用現有方案額度，無須額外升級 Business 方案。"
    #|      }
    #|    ]
    #|  },
    #|  "notion": {
    #|    "alsoKnownAs": "Notion AI 與 External Agents",
    #|    "metaTitle": "Notion Custom Agents 替代方案 (2026) — xMatrix",
    #|    "metaDescription": "正在尋找 Notion Custom Agents 替代方案？擺脫 US$20–$24 Business 門檻、三種點數錢包、建立者點數耗盡導致暫停與行動端限制，改用 xMatrix 即時頁面。",
    #|    "eyebrow": "Notion Custom Agents 替代方案 · Notion vs xMatrix",
    #|    "headline": "Notion vs xMatrix",
    #|    "lead": "Notion Custom Agents 被鎖在 US$20–$24／席位的 Business 方案與複雜的三錢包點數制度後，團隊共用 Agent 預設會扣光建立者的個人 Select 點數並在途中停擺。在 xMatrix 中，34 種程式設計代理會在你的真實儲存庫交付程式碼時更新即時頁面，並共用每個 Space 單一的點數額度池。",
    #|    "productCaption": "xMatrix 實景：Agent 在真實儲存庫執行、在頻道與團隊對話並持續維護即時頁面——單一 Space 共享額度池，完整支援行動端。",
    #|    "painPoints": [
    #|      {
    #|        "title": "三種獨立點數錢包，且共用 Agent 會扣乾建立者個人額度而停擺",
    #|        "problem": "Notion 將 AI 用量拆成個人 Standard 點數（1,500／月）、個人 Select 點數（500／月，使用 Custom Agents 必備）以及管理員加購的 Workspace Notion Credits（US$10／1,000 點）。個人餘額既不能合併也不能遞延，隊友觸發共用 Agent 預設會扣建立者的個人 Select 池，點數歸零當下任務就會中途暫停。",
    #|        "xmatrixAnswer": "xMatrix Pro 為每人每月 US$10（年繳 US$8／月）。每個席位每月為整個 Space 共享的額度池增加 5,000 點；Agent 與應用寫入會消耗點數，人類編輯則免費，用完後依序使用擁有者加購的點數包（每 5,000 點 US$10）與每席位 2,500 點的緩衝額度。xMatrix 絕不轉售 LLM Token。"
    #|      },
    #|      {
    #|        "title": "無法本機主機執行、無跨機中繼，也沒有即時 Agent 頻道",
    #|        "problem": "Notion 把文件當作人工操作介面，將寫程式外包給外部雲端 API（Alpha 階段），無法直接在你的筆電或建置伺服器上執行 Claude Code 或 Codex，缺少 Space 機密，也沒有多人多 Agent 即時頻道。",
    #|        "xmatrixAnswer": "在 xMatrix 中，你在頻道對話、Agent 直接在你的 macOS、Windows、Linux 本機儲存庫執行，即時頁面則隨真實工程進度自然更新。"
    #|      },
    #|      {
    #|        "title": "行動端無法建立、甚至無法執行團隊共用的 Custom Agents",
    #|        "problem": "Notion 手機 App 禁止建立 Custom Agents，且僅允許行動端使用者互動「自己個人擁有」的 Custom Agents，讓離開桌機的隊友束手無策。",
    #|        "xmatrixAnswer": "xMatrix 成員可以從 Web、桌面應用程式，或 iPhone、iPad 與 Android App 閱讀頁面並召喚 Space 的 Agent——Space 管理員也能在這些裝置上核准「先詢問」的連接器操作。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "定價與點數制度",
    #|        "xmatrix": "免費方案（500 次終身寫入）+ Pro US$10／席位／月（年繳 US$8）；單一 Space 共享額度池",
    #|        "competitor": "Business US$20–$24／席位／月 + 三種獨立錢包（Standard、Select、Workspace US$10／1k）"
    #|      },
    #|      {
    #|        "dimension": "Agent 執行位置",
    #|        "xmatrix": "直接在你自有的 macOS、Windows、Linux 主機上執行 34 種程式設計代理",
    #|        "competitor": "Notion 雲端瀏覽器／VM；寫程式委由外部廠商雲端執行"
    #|      },
    #|      {
    #|        "dimension": "文件維持最新方式",
    #|        "xmatrix": "實際交付程式碼的 Agent 隨進度改寫頁面；內建建議模式與逐段署名",
    #|        "competitor": "由人呼叫 Agent 或觸發器修改區塊；同樣具備建議模式與署名歸屬"
    #|      },
    #|      {
    #|        "dimension": "行動端團隊存取",
    #|        "xmatrix": "行動端可使用頻道、頁面與召喚 Agent；Space 管理員也能在行動端核准操作",
    #|        "competitor": "行動端無法建立 Custom Agents，也無法執行團隊共用 Agent"
    #|      },
    #|      {
    #|        "dimension": "機密與工程連接器",
    #|        "xmatrix": "Space 層級機密庫 + 40 多個整合工具（包含 Notion 本身）",
    #|        "competitor": "無可供 CLI 執行的 Space 層級機密庫"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的公司高度仰賴關聯式 Notion 資料庫、CRM 表格與面向非工程團隊的豐富文件排版。"
    #|    ],
    #|    "switchWhen": [
    #|      "你受夠了搞懂 Standard、Select 與 Workspace 三種點數，或看團隊共用 Agent 因為建立者個人點數用完而停擺。",
    #|      "你希望開發 Agent 直接在你的儲存庫工作並在工作時維護專案頁面，而不是任由 Wiki 與現實脫節。",
    #|      "你的工程師需要在手機上存取共享 Agent、Space 機密以及受控管的部署／維運連接器。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "先連結 Notion，不必一夜之間全部搬家",
    #|        "detail": "xMatrix 內建原生 Notion 連接器，讓 Agent 能讀取現有 Notion 規格書，同時在 xMatrix 頁面維護即時工程狀態。"
    #|      },
    #|      {
    #|        "title": "將變動最快的專案狀態移到 xMatrix 頁面",
    #|        "detail": "先從在 Notion 最容易過時的發行追蹤、架構決策與事故手冊著手。"
    #|      },
    #|      {
    #|        "title": "加上排程與事件驅動的 Norn 例行任務",
    #|        "detail": "把例行任務直接寫在各頁面裡，由 GitHub、Sentry 或每日排程自動更新，不再白燒 Notion Select 點數。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 可以連結我們現有的 Notion 工作區嗎？",
    #|        "answer": "可以。xMatrix 內建 Notion 連接器，支援依需求設定為「唯讀」、「先詢問」或「讀寫」權限。"
    #|      },
    #|      {
    #|        "question": "隊友觸發我設定的 Agent 時，會額外扣我個人額度嗎？",
    #|        "answer": "不會。在 xMatrix Pro 上，Agent 額度（每位人類成員每月 5,000 點）由整個 Space 共享，沒有個人建立者錢包瓶頸。"
    #|      },
    #|      {
    #|        "question": "如果人跟 Agent 同時編輯同一份 xMatrix 頁面會怎麼樣？",
    #|        "answer": "不會有任何鎖定。即時共同撰寫的 Agent 會避開你正在打字的段落，並在你編輯它正在撰寫的內容時立即停止；透過 CLI 編輯的 Agent 若變更與你的重疊，該變更會被拒絕，並取得目前內容以便重新合併。"
    #|      }
    #|    ]
    #|  },
    #|  "slack-code": {
    #|    "alsoKnownAs": "Slack Code API",
    #|    "metaTitle": "Slack Code 替代方案 (2026)：告別 15 則 API 限制",
    #|    "metaDescription": "尋找 Slack Code 替代方案？擺脫 Slack 對自訂應用設下的每分鐘 1 次、最多 15 則歷史訊息限流、90 天免費上限與缺少 Agent 執行環境的限制，改用 xMatrix。",
    #|    "headline": "Slack Code vs xMatrix",
    #|    "lead": "Slack Code API 在 Slack 內加入了任務頻道與 diff 預覽，但 Slack 本質仍是聊天外殼——沒有 Agent 執行環境、沒有動態文件，還對非 Marketplace 應用程式的歷史紀錄端點施加嚴苛限流（每分鐘 1 次、單次最多 15 則）。透過 xMatrix 原生 Slack 連接器維持與 Slack 的連動，同時在自有主機執行 34 種程式設計代理並把決策留在即時頁面中。",
    #|    "productCaption": "xMatrix 實景：由自有主機與即時頁面支撐的原生多人多 Agent 頻道，享有完整脈絡讀取權限，零 15 則 API 阻擋。",
    #|    "painPoints": [
    #|      {
    #|        "title": "嚴苛的 Slack API 限流，讓自訂開發 Agent 缺乏足夠脈絡",
    #|        "problem": "Slack 將非 Marketplace 應用的 conversations.history 與 conversations.replies 壓縮到每分鐘僅 1 次請求、每次最多 15 筆物件——大幅砍斷自訂 Agent 的上下文視窗，引發開發者對 AI 壟斷把關的強烈不滿；此外免費工作區超過 90 天即遺失歷史紀錄。",
    #|        "xmatrixAnswer": "xMatrix 原生為 Agent 設計：支援完整頻道歷史讀取、結構化頁面大綱與章節讀取，在你自己的 Space 中絕不設下人為的 15 則 API 高牆。"
    #|      },
    #|      {
    #|        "title": "Slack 只是聊天介面——沒有執行環境、跨機路由與 Space 機密",
    #|        "problem": "Slack Code 僅能顯示 diff 與合作夥伴 Agent 的更新，你仍須另行購買合作夥伴 Agent，或自己從零架設與維運主機執行器、背景服務、配額備援與機密注入。",
    #|        "xmatrixAnswer": "xMatrix 提供完整的執行協調堆疊：一次註冊你的 macOS、Windows 與 Linux 主機，自由路由 Claude Code、Codex、Cursor 與 Gemini，並安全注入 Space 機密。"
    #|      },
    #|      {
    #|        "title": "知識最終仍淹沒在不斷捲動的 Slack 頻道裡",
    #|        "problem": "即便有了任務頻道，Slack 依舊缺少動態專案文件層——決策很快沉沒在數百則訊息之下，迫使每位新進成員或 Agent 反覆猜測哪些結論依然有效。",
    #|        "xmatrixAnswer": "xMatrix 的頻道會連結至即時頁面，由 Agent 原地改寫最新狀態——只要讀頁面就能掌握專案現況。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "Agent 脈絡與 API 限制",
    #|        "xmatrix": "原生完整頻道歷史讀取 + 結構化頁面大綱／章節讀取",
    #|        "competitor": "非 Marketplace 歷史／回覆限每分鐘 1 次、最多 15 則；Free 版 90 天上限"
    #|      },
    #|      {
    #|        "dimension": "執行環境",
    #|        "xmatrix": "內建跨主機背景服務，支援 34 種程式設計代理（含 --runtime）",
    #|        "competitor": "純聊天介面；需另購合作夥伴 Agent 訂閱或自行架設"
    #|      },
    #|      {
    #|        "dimension": "動態專案狀態",
    #|        "xmatrix": "由 Agent 隨工作完成更新的即時頁面（Pages）",
    #|        "competitor": "線性捲動聊天紀錄與已封存的任務頻道"
    #|      },
    #|      {
    #|        "dimension": "受控管整合工具與機密",
    #|        "xmatrix": "Space 機密 + 40 多個具個別應用權限原則的整合工具",
    #|        "competitor": "無內建 Agent 機密庫或跨應用執行期治理"
    #|      },
    #|      {
    #|        "dimension": "能否與 Slack 整合？",
    #|        "xmatrix": "原生 Slack 連接器將 Slack 訊息帶入頻道；Agent 依其權限設定回覆至 Slack",
    #|        "competitor": "完全綁定在 Slack 內部"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "整個公司完全無法離開 Slack，且你只需要付費 Marketplace 合作夥伴 Agent 在既有 Slack 討論串貼出 diff。"
    #|    ],
    #|    "switchWhen": [
    #|      "Slack 每分鐘 1 次、最多 15 則歷史紀錄的限流已經打壞你的自訂 Agent 流程。",
    #|      "你想要開箱即用的 Claude Code、Codex 與 Cursor 跨主機執行器，不想自己寫一堆膠水基礎設施。",
    #|      "你希望專案決策沉澱在即時頁面裡，而不是消失在 Slack 聊天捲軸中。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "保留 Slack 處理公司溝通，並將它連結到 xMatrix",
    #|        "detail": "為 xMatrix 原生 Slack 連接器套用「先詢問」或「唯讀」原則，讓工程協作井然有序的同時仍與非技術隊友保持暢通。"
    #|      },
    #|      {
    #|        "title": "將多 Agent 工程頻道移入 xMatrix",
    #|        "detail": "註冊你的主機，直接在具備完整脈絡的 xMatrix 頻道執行 Claude Code、Codex 與 Cursor。"
    #|      },
    #|      {
    #|        "title": "把釘選的 Slack 訊息升級為即時頁面",
    #|        "detail": "用 Agent 隨工作落地更新的頁面，取代早就過時的釘選訊息與書籤。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 還能與我們現有的 Slack 工作區互動嗎？",
    #|        "answer": "可以。xMatrix 內建原生 Slack 連接器，並提供個別應用的唯讀、先詢問或讀寫權限。"
    #|      },
    #|      {
    #|        "question": "xMatrix 會限制我自己 Agent 能讀取多少頻道歷史嗎？",
    #|        "answer": "不會。Agent 可以直接讀取對話歷史與相連的即時頁面，沒有非 Marketplace 15 則 API 限制。"
    #|      },
    #|      {
    #|        "question": "xMatrix 的費用與 Slack 加上合作夥伴開發 Agent 相比如何？",
    #|        "answer": "xMatrix Pro 為每位人類成員 US$10／月（年繳 US$8／月），搭配你既有的 CLI 訂閱即可無限使用 Agent，不必在 Slack 席位費之上再層層疊加外部合作夥伴 Agent 訂閱。"
    #|      }
    #|    ]
    #|  },
    #|  "nowledge-mem": {
    #|    "metaTitle": "Nowledge Mem 替代方案 (2026)：vs xMatrix",
    #|    "metaDescription": "比較 Nowledge Mem 替代方案？別只從舊聊天抽取出推測的記憶碎片——在 xMatrix 跨主機執行開發 Agent，並直接維護權威的動態專案頁面。",
    #|    "headline": "Nowledge Mem vs xMatrix",
    #|    "lead": "Nowledge Mem 在各 AI 工具間建立了巧妙的本機圖譜／向量記憶層，但它只是被動的記憶庫——從舊對話推測事實、無法執行開發 Agent 或控管外部工具，且 Team 工作區仍在封測階段。在 xMatrix 中，實際執行的任務會直接寫下整個團隊今天就能共享的權威即時頁面。",
    #|    "productCaption": "xMatrix 實景：不再事後從舊對話裡被動推測記憶，而是讓實際交付程式碼的 Agent 直接維持整個團隊的動態專案頁面準確無誤。",
    #|    "painPoints": [
    #|      {
    #|        "title": "事後推測抽取記憶 vs. 即時更新權威專案頁面",
    #|        "problem": "Nowledge Mem 在背景觀察聊天紀錄並推斷 Trace → Unit → Crystal 記憶圖譜，附帶 30 天衰減與衝突佇列。當工程事實在一次 PR 或部署中改變時，機率式的記憶抽取始終落後於真實權威紀錄。",
    #|        "xmatrixAnswer": "在 xMatrix 中，合併 PR 或跑完檢查的那一次執行（Run）會直接原地改寫專案即時頁面——人與 Agent 讀的都是同一份權威文本，並內建建議模式、逐段署名與修訂歷史。"
    #|      },
    #|      {
    #|        "title": "沒有 Agent 編排、團隊頻道或跨主機執行",
    #|        "problem": "Nowledge Mem 不會啟動開發 Agent、無法在共享頻道協調多位隊友，也不能跨主機路由工作——你依然得自行拼裝執行器、通道與 MCP 設定。",
    #|        "xmatrixAnswer": "xMatrix 是完整的協作執行層：在同一產品中整合共享頻道、涵蓋 34 種程式設計代理的跨主機路由、漸進式頁面大綱／章節讀取與即時頁面。"
    #|      },
    #|      {
    #|        "title": "團隊同步仍在封測，且缺乏維運治理能力",
    #|        "problem": "Nowledge Mem Team 仍處於封閉測試（private beta），本機部署要求 macOS 15+ 與手動 MCP／代理設定，且沒有 Space 機密庫或正式環境工具的核准閘門。",
    #|        "xmatrixAnswer": "xMatrix Space 今天即可自助啟用，支援 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web，並內建 Space 層級機密與 40 多個整合工具的個別應用權限原則。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "核心任務",
    #|        "xmatrix": "在共享頻道執行多 Agent 工作，並維護即時頁面",
    #|        "competitor": "從跨工具對話紀錄中抽取、索引並檢索記憶"
    #|      },
    #|      {
    #|        "dimension": "事實權威來源",
    #|        "xmatrix": "由實際執行任務直接改寫的權威動態 Markdown 頁面",
    #|        "competitor": "帶 30 天衰減的推測圖譜／向量 Crystal；LLM Wiki 僅為衍生檢視"
    #|      },
    #|      {
    #|        "dimension": "團隊版本可用性",
    #|        "xmatrix": "今日即開放自助式 Free（500 次終身寫入）與 Pro 團隊 Space",
    #|        "competitor": "本機個人版正式推出；Cloud 公測中；Team 工作區封測中"
    #|      },
    #|      {
    #|        "dimension": "代理執行",
    #|        "xmatrix": "跨自有主機啟動並路由 34 種程式設計代理（含 --runtime）",
    #|        "competitor": "不執行也不路由開發 Agent"
    #|      },
    #|      {
    #|        "dimension": "機密與外部應用",
    #|        "xmatrix": "Space 層級機密 + 40 多個具個別應用原則的整合工具",
    #|        "competitor": "Team 版僅含託管 Slack 連線；無維運連接器核准層"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你需要一套離線個人記憶圖譜，用來跨網頁版 ChatGPT、Claude 網頁版與 Cursor 擷取對話，且不打算改變現有的程式執行方式。"
    #|    ],
    #|    "switchWhen": [
    #|      "你希望由實際做完工作的 Agent 直接維護權威專案頁面，而不是仰賴背景抽取器從舊對話猜測事實。",
    #|      "你今天就需要可用的團隊 Space（而非封測），包含跨主機 Agent 執行與 40 多個受控管維運整合工具。",
    #|      "你不想在 macOS、Windows、Linux、Android 與 Web 之間手動維護本機代理與通道設定。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "將長期有效的知識升級為 xMatrix 即時頁面",
    #|        "detail": "把關鍵決策與架構筆記（包含 OKF／Markdown 匯出檔）依專案結構匯入 xMatrix 頁面。"
    #|      },
    #|      {
    #|        "title": "一次連接所有開發工具",
    #|        "detail": "在 xMatrix 註冊 Claude Code、Codex、Cursor 或 Gemini，讓每次執行精準讀取所需頁面大綱／章節並寫回最新結果。"
    #|      },
    #|      {
    #|        "title": "用 Norn 例行任務維持頁面常新",
    #|        "detail": "讓 Agent 依排程更新指標、發行說明與待辦阻礙，不必再為了掃描閒置聊天紀錄而白付背景 LLM 抽取 Token。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "沒有向量資料庫的話，xMatrix 如何避免 Agent 一次讀入過多脈絡？",
    #|        "answer": "xMatrix 支援漸進式閱讀——Agent 先瀏覽 Space 頁面樹與摘要、檢查頁面大綱與各章節大小，只讀取必要章節並原地改寫該章節。"
    #|      },
    #|      {
    #|        "question": "我可以同時並用 Nowledge Mem 與 xMatrix 嗎？",
    #|        "answer": "可以。若你想用它保存日常網頁聊天的個人跨瀏覽器記憶，完全沒問題；同時把共享專案真相、Agent 編排與團隊核准交給 xMatrix。"
    #|      },
    #|      {
    #|        "question": "如果 Agent 在 xMatrix 頁面寫錯內容怎麼辦？",
    #|        "answer": "每份頁面都保存完整修訂歷史並支援無鎖定共同編輯——你直接改寫任何一行，讀取該章節的 Agent 會在下一回合收到變更通知。"
    #|      }
    #|    ]
    #|  },
    #|  "everos": {
    #|    "alsoKnownAs": "EverMind / EverMemOS",
    #|    "metaTitle": "EverOS (EverMemOS) 替代方案 (2026)：vs xMatrix",
    #|    "metaDescription": "正在尋找 EverOS 或 EverMemOS 替代方案？告別單機 SQLite 鎖定、隱藏的背景抽取 LLM 帳單與無團隊同步，改用 xMatrix 頻道與即時頁面。",
    #|    "eyebrow": "EverOS (EverMemOS) 替代方案 · EverOS vs xMatrix",
    #|    "headline": "EverOS vs xMatrix",
    #|    "lead": "EverOS（EverMemOS）以 Markdown 檔案搭配本機 SQLite 與 LanceDB 索引，但其開源 v1 明確禁止在同一目錄啟動第二個服務、將多租戶與同步排除在範疇外，且持續在背景消耗 LLM Token 進行抽取。xMatrix 為團隊帶來涵蓋 34 種程式設計代理的即時跨主機執行與權威即時頁面。",
    #|    "productCaption": "xMatrix 實景：由實際動手的開發 Agent 即時更新跨主機 Markdown 頁面，零單一目錄鎖定衝突，零背景抽取 Token 消耗。",
    #|    "painPoints": [
    #|      {
    #|        "title": "單機架構限制，v1 明確排除同步與多租戶支援",
    #|        "problem": "EverOS v1 是為單一本機程序設計：在同一目錄啟動第二個服務會被直接拒絕，多租戶與分散式同步明確不在範疇內，當多個開發工具共用本機 Markdown／SQLite 目錄時也容易發生鎖定衝突。",
    #|        "xmatrixAnswer": "xMatrix 在所有隊友與已註冊的 macOS、Windows、Linux 主機間即時同步頁面與頻道，徹底告別本機 SQLite 鎖定互搶。"
    #|      },
    #|      {
    #|        "title": "持續的背景 LLM Token 開銷與本機索引負載",
    #|        "problem": "同時運作本機 LanceDB 向量索引以及持續呼叫 LLM 執行事件抽取、衝突消解與輪廓整合，不僅吃重單機記憶體，也帶來難以預測的持續 API 帳單——而在多使用者情境下 EverMemBench 準確率更降至 66.67%。",
    #|        "xmatrixAnswer": "xMatrix 不跑背景抽取迴圈去猜測舊對話發生了什麼事，而是由完成任務的 Agent 執行回合直接更新對應頁面章節。"
    #|      },
    #|      {
    #|        "title": "單純的記憶儲存無法執行、路由或治理開發 Agent",
    #|        "problem": "EverOS 本質是記憶後端（且 v1.7.1 已移除 Foresight 預測功能）；它無法跨主機召喚程式設計代理，也無法在接觸 Vercel、Cloudflare、Gmail 或 Stripe 前要求人工核准。",
    #|        "xmatrixAnswer": "xMatrix 將涵蓋 34 種程式設計代理的多 Agent 執行、Space 機密、40 多個整合工具的個別應用核准與即時頁面整合在同一工作區中。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "跨主機與團隊同步",
    #|        "xmatrix": "跨 macOS、Windows、Linux、Android 與 Web 的即時多人多主機 Space",
    #|        "competitor": "開源 v1 嚴格限單機；多租戶與同步不在範疇內"
    #|      },
    #|      {
    #|        "dimension": "知識維持最新方式",
    #|        "xmatrix": "實際執行任務的 Agent 原地改寫權威 Markdown 頁面",
    #|        "competitor": "背景 LLM 抽取寫入 SQLite + LanceDB 索引（額外 Token 消耗）"
    #|      },
    #|      {
    #|        "dimension": "Agent 執行與路由",
    #|        "xmatrix": "跨自有主機啟動並路由 34 種程式設計代理（含 --runtime）",
    #|        "competitor": "僅為記憶層；不執行也不協調 Agent 艦隊"
    #|      },
    #|      {
    #|        "dimension": "並行編輯處理",
    #|        "xmatrix": "即時協作頁面，支援建議模式、逐段署名與無鎖定合併",
    #|        "competitor": "本機目錄鎖定；多工具同時寫入易引發競爭衝突"
    #|      },
    #|      {
    #|        "dimension": "治理與外部連接器",
    #|        "xmatrix": "Space 層級機密 + 40 多個具個別應用原則的整合工具",
    #|        "competitor": "無"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你正在研究對話記憶評測基準（LoCoMo／LongMemEval），或想在單機 Python／CLI 堆疊內嵌入一個 Apache-2.0 本機記憶引擎。"
    #|    ],
    #|    "switchWhen": [
    #|      "你需要跨多台主機或與隊友協作，無法接受 v1 單一目錄的鎖定限制。",
    #|      "你希望由實際執行任務的 Agent 直接維護權威 Markdown 頁面，而非長期支付背景 LLM 抽取成本。",
    #|      "除了持久化專案知識外，你還需要涵蓋 34 種程式設計代理的真實執行能力與 40 多個受控管整合工具。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "將既有的 Markdown 檔案直接帶入 xMatrix 頁面",
    #|        "detail": "因為 EverOS 同樣以 Markdown 作為權威層，你整理好的專案筆記可直接搬入 xMatrix 頁面。"
    #|      },
    #|      {
    #|        "title": "將所有主機連接到同一個 Space",
    #|        "detail": "在筆電與伺服器安裝 xMatrix CLI，讓每款工具共享同一份即時頁面，不再踩到本機 SQLite 鎖定錯誤。"
    #|      },
    #|      {
    #|        "title": "交由實際執行任務維護各個章節",
    #|        "detail": "每次 Agent 合併程式碼或完成研究時直接更新對應章節，取代背景抽取管線。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 頁面是否也像 EverOS 一樣採用純 Markdown？",
    #|        "answer": "是的。頁面是結構化的 Markdown 文件，支援章節層級讀寫、完整版本紀錄以及即時人機共寫。"
    #|      },
    #|      {
    #|        "question": "xMatrix 會為了背景記憶整合而額外消耗 LLM Token 嗎？",
    #|        "answer": "不會。因為實際動手的 Agent 在完成任務當下就會順手更新頁面，你不必再養一條常駐抽取管線反覆掃描每份聊天紀錄。"
    #|      },
    #|      {
    #|        "question": "相較於 EverOS，xMatrix 在多人協作上的表現如何？",
    #|        "answer": "xMatrix 從第一天就專為多人多 Agent 的 Space 設計，提供具名編輯、即時頻道，完全沒有單機目錄鎖定限制。"
    #|      }
    #|    ]
    #|  },
    #|  "youmind": {
    #|    "metaDescription": "比較 YouMind 替代方案？擺脫每月 US$20–$200 單人點數方案與缺少 Android／團隊支援的限制，改用 US$10／席位的 xMatrix 多人開發頻道、本機儲存庫執行與即時頁面。",
    #|    "headline": "YouMind vs xMatrix",
    #|    "lead": "YouMind 是一款精緻的個人創作工作室，擅長將影片、Podcast 與網頁研究彙整成簡報與文章（每月 US$20–$200 點數方案），但缺乏原生團隊協作、沒有 Android App，對 GitHub／Linear 也僅止於橋接脈絡而非執行本機開發 Agent。xMatrix 在同一個多人 Space 中整合程式碼交付、研究與維運。",
    #|    "productCaption": "xMatrix 實景：在涵蓋桌面、網頁、Android 與 iOS 的同一個多人 Space 裡，把研究筆記、規格與多 Agent 軟體交付一次串起。",
    #|    "painPoints": [
    #|      {
    #|        "title": "個人創作工作室定位——缺乏即時團隊頻道與權限治理",
    #|        "problem": "YouMind 圍繞個人研究看板設計，而非多人工作區。團隊缺少共享即時頻道、角色型核准原則，以及共同交付軟體所需的 Space 層級機密。",
    #|        "xmatrixAnswer": "xMatrix 將隊友與 Agent 聚在共享的公開與私人頻道中，搭配即時頁面與個別應用「唯讀／先詢問／讀寫」治理。"
    #|      },
    #|      {
    #|        "title": "並非本機開發 Agent 執行器，且點數方案高達 US$40–$200／月",
    #|        "problem": "YouMind 雖能橋接 GitHub 與 Linear 來草擬規格，卻無法在你的本機儲存庫與建置主機上編排 Claude Code、Codex 或 Cursor。重度多媒體任務會迅速消耗 Starter（US$20／2 萬點）與 Pro（US$40／4 萬點），把桌面 Agent 工作流推向 US$100–$200 的 Max 方案。",
    #|        "xmatrixAnswer": "xMatrix 以 Pro 每位人類成員 US$10／月，讓你在自有主機沿用原本訂閱執行真實開發工具，同時兼顧研究、文件與維運。"
    #|      },
    #|      {
    #|        "title": "沒有官方 Android App，跨裝置工程流程支離破碎",
    #|        "problem": "YouMind 僅提供 iOS 與 Chrome 擴充功能，沒有官方 Android App，讓 Android 開發者離開座位就無法監控或引導任務。",
    #|        "xmatrixAnswer": "xMatrix 橫跨 macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web，將研究、規格、程式碼 PR 與上線進度統一收斂在共享的即時頁面中。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "核心定位",
    #|        "xmatrix": "以即時頁面為核心的多人軟體開發、研究與維運協作",
    #|        "competitor": "個人多媒體研究與內容創作看板"
    #|      },
    #|      {
    #|        "dimension": "本機程式碼執行",
    #|        "xmatrix": "直接在你的本機儲存庫執行 34 種程式設計代理（含 --runtime）",
    #|        "competitor": "僅橋接 GitHub／Linear 脈絡；桌面 Agent 需 US$100–$200 Max 方案"
    #|      },
    #|      {
    #|        "dimension": "定價方案",
    #|        "xmatrix": "免費方案（500 次終身寫入）+ Pro US$10／人類席位／月（年繳 US$8），自備模型訂閱",
    #|        "competitor": "Starter US$20／Pro US$40／Max US$100–$200／月（按點數計量）"
    #|      },
    #|      {
    #|        "dimension": "團隊協作",
    #|        "xmatrix": "多人多 Agent 頻道、共編即時頁面、Space 機密",
    #|        "competitor": "以單人看板為主；協作多仰賴匯出成品"
    #|      },
    #|      {
    #|        "dimension": "平台覆蓋範圍",
    #|        "xmatrix": "macOS、Windows、Linux、iPhone 與 iPad、Android 以及 Web",
    #|        "competitor": "網頁、iOS、Chrome 擴充功能；無官方 Android App"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "你的主要目標是個人多媒體內容製作——把 YouTube 影片與 Podcast 轉化成圖文文章、簡報與短影音。"
    #|    ],
    #|    "switchWhen": [
    #|      "你希望研究資料與規格書就住在同一個 Space 裡，讓開發 Agent 直接據此開 PR、跑測試並部署上線。",
    #|      "你需要團隊協作、使用 Android，或不想在既有開發訂閱外再多付每月 US$40–$200 的創作點數費。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "將進行中的研究簡報移入 xMatrix 即時頁面",
    #|        "detail": "把競品分析、發布計畫與架構筆記存放在頁面裡，讓 Agent 既能更新也能直接動手執行。"
    #|      },
    #|      {
    #|        "title": "連接開發 Agent 與發佈工具",
    #|        "detail": "在自有主機執行 Claude Code、Codex 或 Gemini，連結 GitHub（唯讀或讀寫）以及套用「先詢問」核准的 Google Docs、Notion、X 或 Search Console。"
    #|      },
    #|      {
    #|        "title": "自動化定期研究與報表彙整",
    #|        "detail": "在頁面內嵌排程 Norn 程式，由 Agent 依排程更新每週摘要與關鍵指標。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix 除了寫程式，也能處理研究、撰文與產品發布嗎？",
    #|        "answer": "可以。許多團隊在軟體工程之外，同時用 xMatrix 頁面管理研究、SEO、產品發布、招募與日常維運，全都由 Agent 持續保持最新。"
    #|      },
    #|      {
    #|        "question": "xMatrix 有 Android App 嗎？",
    #|        "answer": "有的。xMatrix 提供 Android App（可從 Google Play 或 APK 安裝），另有 iPhone 與 iPad App、macOS 與 Windows 桌面應用程式、Web，以及供 Linux 主機使用的 CLI。"
    #|      },
    #|      {
    #|        "question": "外部 Agent 也能搭配 xMatrix 使用嗎？",
    #|        "answer": "可以。xMatrix 內建支援 34 種程式設計代理（並可透過 --runtime 接入任何自訂 CLI），同時對外部工具開放 MCP 伺服器。"
    #|      }
    #|    ]
    #|  },
    #|  "jules": {
    #|    "statusNote": "Google Jules 已於 2026 年 11 月 11 日進入唯讀模式，並將於 2026 年 12 月 31 日完全關閉。",
    #|    "metaTitle": "Google Jules 替代方案 (2026 年底關閉) — xMatrix",
    #|    "metaDescription": "Google Jules 已於 11 月 11 日轉為唯讀，並於 2026 年 12 月 31 日正式關閉。將匯出的 Jules 記憶、排程與 GitHub 儲存庫帶到 xMatrix，並肩執行 Antigravity、Claude Code 與 Codex。",
    #|    "eyebrow": "Google Jules 替代方案 · 12 月 31 日關閉遷移指南",
    #|    "headline": "遷出 Google Jules",
    #|    "lead": "Google Jules 已於 2026 年 11 月 11 日停止執行新工作階段，並將於 2026 年 12 月 31 日徹底下線，且未提供記憶、排程或任務的自動遷移。xMatrix 讓你將匯出的脈絡直接匯入即時頁面，並繼續從手機或 Web 非同步派發 GitHub PR——在你自有的常駐電腦或自管 VPS 上執行 Google Antigravity 與其餘 33 種程式設計代理。",
    #|    "productCaption": "xMatrix 實景：從 Web 或手機持續非同步推進 GitHub Issues，讓 Google Antigravity、Claude Code、Codex 與其餘 31 種程式設計代理在你自有的常駐主機或 VPS 上並肩合作。",
    #|    "painPoints": [
    #|      {
    #|        "title": "2026 年 12 月 31 日永久關閉，且僅支援手動匯出",
    #|        "problem": "Jules 已於 11 月 11 日進入唯讀模式，並於 2026 年 12 月 31 日完全終止服務。雖然透過 @google/jules 可以匯出環境變數、記憶、排程任務與工作階段紀錄，但 Google 並未提供自動遷移至 Antigravity 的機制，迫使團隊必須手工重建流程。",
    #|        "xmatrixAnswer": "xMatrix 今天就能乾淨承接你的資產：將匯出的 Jules 記憶放進即時頁面、把匯出的 .env 機密存入 Space 機密，並在頁面內用 Norn 程式重建定期排程。"
    #|      },
    #|      {
    #|        "title": "全數押注單一 Google Antigravity 的單廠商配額焦慮",
    #|        "problem": "Hacker News、Reddit 與 Google AI 論壇的開發者紛紛表達對失去 Jules 可預期每日非同步任務模式的無奈，並擔心把所有工作集中到單一廠商的統一配額池後，會更常撞上意外上限或超額費用。",
    #|        "xmatrixAnswer": "xMatrix 原生支援將 Google Antigravity 與其餘 33 種程式設計代理（Claude Code、Codex、Cursor、Gemini CLI 等）並列運行——當單一廠商配額視窗耗盡時，也能將工作交接給其他供應商。"
    #|      },
    #|      {
    #|        "title": "重建輕量行動端與非同步清理 GitHub 待辦的習慣",
    #|        "problem": "早期遷移者反映，離開 Jules 後中斷了原本在手機隨時開單、非同步清掉 GitHub Issues 並產出 PR 的輕快習慣，不必整天守在本機 IDE 前。",
    #|        "xmatrixAnswer": "只要連上一台常駐電腦或你自管的 Linux VPS，再從 iPhone、iPad 或 Android App 或 Web 輸入 @auto repo:owner/repo，或由 GitHub 事件自動觸發 Agent，就能非同步看著 PR、CI 狀態與頁面更新陸續到位。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "服務狀態（2026 年 11 月）",
    #|        "xmatrix": "持續活躍、自助啟用、公開原始碼（FSL-1.1-ALv2）",
    #|        "competitor": "自 2026 年 11 月 11 日轉為唯讀；2026 年 12 月 31 日永久關閉"
    #|      },
    #|      {
    #|        "dimension": "執行工具與模型選擇",
    #|        "xmatrix": "Google Antigravity + 其餘 33 種程式設計代理（含 --runtime）與配額交接",
    #|        "competitor": "僅限 Google 雲端 Agent（退場整合至 Google Antigravity）"
    #|      },
    #|      {
    #|        "dimension": "記憶與專案文件",
    #|        "xmatrix": "人與每款工具共享的動態 Markdown 頁面",
    #|        "competitor": "12 月 31 日前可透過 @google/jules CLI 匯出；無自動遷移"
    #|      },
    #|      {
    #|        "dimension": "排程與事件驅動任務",
    #|        "xmatrix": "內嵌於頁面的 Norn 程式（cron + GitHub／連接器事件）",
    #|        "competitor": "排程任務已於 11 月 11 日停跑；僅能匯出為本機快照"
    #|      },
    #|      {
    #|        "dimension": "程式碼執行位置",
    #|        "xmatrix": "你自有的常駐電腦或自管 Linux VPS（不提供 xMatrix 託管雲端 VM）",
    #|        "competitor": "Google 託管雲端 VM（12 月 31 日關閉）"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "2026 年 12 月 31 日之後將無法繼續留在 Jules——請務必在服務終止前透過 npm install -g @google/jules 完成資料匯出。另請留意：xMatrix 需要你自備常駐電腦或自管 VPS，不提供託管雲端 VM。"
    #|    ],
    #|    "switchWhen": [
    #|      "你想繼續使用 Google Antigravity，並與其餘 33 種程式設計代理並肩運作，不必把所有工作押注在單一廠商。",
    #|      "你需要一個長久穩定的家，承接匯出的 Jules 記憶、環境機密與 GitHub 排程巡檢任務。",
    #|      "你手邊已有 Mac Studio、桌機或平價 Linux VPS，想要一套不會因雲端測試服務關閉而被迫中斷的手機非同步開 PR 工作流。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "在 2026 年 12 月 31 日前匯出你的 Jules 資料",
    #|        "detail": "執行 Google 官方的 @google/jules 匯出工具，將記憶、排程任務、設定腳本與環境變數妥善備份至本機。"
    #|      },
    #|      {
    #|        "title": "將記憶載入即時頁面，將機密移入 Space 機密",
    #|        "detail": "把匯出的專案記憶貼進 xMatrix 頁面，並將匯出的 .env 機密存入 Space 機密（絕不貼進聊天室明文）。"
    #|      },
    #|      {
    #|        "title": "連接你的常駐主機或 VPS 與 GitHub",
    #|        "detail": "在 xMatrix 註冊一台常駐桌機或你自管的 Linux VPS、連結 GitHub，並以頁面內的 Norn 程式重建定期巡檢。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "從 Jules 遷移後，我還能在 xMatrix 裡執行 Google Antigravity 嗎？",
    #|        "answer": "可以。xMatrix 原生支援 Google Antigravity（agy），並可在你的自有主機上與其餘 33 種程式設計代理（Claude Code、Codex、Cursor、Gemini 等）並列運作。"
    #|      },
    #|      {
    #|        "question": "xMatrix 會像 Jules 一樣提供託管雲端 VM 嗎？",
    #|        "answer": "不提供——xMatrix 需要一台由你掌控的常駐電腦（你的桌機、Mac Studio 或自管的平價 Linux VPS）。換來的好處是零廠商綁定：即使某個託管雲端測試服務退場，你的儲存庫與工作流也不會跟著消失。"
    #|      },
    #|      {
    #|        "question": "如何在 xMatrix 取代 Jules 的排程任務？",
    #|        "answer": "只要在 xMatrix 專案頁面直接加入一段 Norn 程式區塊，它就會依你的排程或 GitHub 事件自動執行並把結果更新回頁面。"
    #|      }
    #|    ]
    #|  }
    #|}
  s
}

///|
pub fn sc_alternatives_copy_ja_json() -> String {
  let s =
    #|{
    #|  "raft": {
    #|    "alsoKnownAs": "旧 Slock",
    #|    "metaDescription": "Raft（旧 Slock）の代替ツールをお探しですか？埋もれるチャットや廃止された Wiki Agent の代わりに、生きたページ、34 種類のコーディングエージェント、40 以上の連携アプリを備える xMatrix と比較します。",
    #|    "headline": "Raft vs xMatrix",
    #|    "lead": "Raft はコーディングエージェントをチャットのチームメイトとして扱い、2026年9月に Wiki Agent を廃止しました。xMatrix は人と 34 種類のコーディングエージェントの共有チャンネルを残しつつ、エージェントが完了した作業をチーム全員が読める「生きたページ」に記録し、40 以上の連携アプリをアプリ別の権限で統制します。",
    #|    "productCaption": "xMatrix の画面：人とコーディングエージェントがチャンネルで協業しながら、チャット履歴やマシンごとの MEMORY.md に分散させず、共有の生きたプロジェクトページを最新に保ちます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "作業結果がチャット履歴とマシンごとの MEMORY.md に閉じ込められる",
    #|        "problem": "Raft は 2026年9月24日に Wiki Agent を廃止し、各エージェントの記憶は 1 台のマシンのローカルな MEMORY.md や notes/ に縛られています。初期に誤った前提が記録されると人が手で掃除するまで古い文脈が残り続け、Free プランではワークスペース履歴も 30 日で切れます。",
    #|        "xmatrixAnswer": "xMatrix では「生きたページ」がプロダクトの主成果物です。作業が完了するとエージェントが該当セクションを書き換え、人が段落を編集した場合、エージェントはその内容を踏まえて作業を続けます。"
    #|      },
    #|      {
    #|        "title": "Stamp は GitHub 止まり。運用系コネクタを横断する承認レイヤーがない",
    #|        "problem": "Raft の Stamp は GitHub のプッシュや PR への承認を追加しますが、実運用のソフトウェア開発では Vercel、Cloudflare、Linear、Sentry、Gmail、Stripe、Google Workspace も操作します。Raft のエージェントランタイムはそれ以外の権限チェックをバイパスして起動します。",
    #|        "xmatrixAnswer": "xMatrix は 40 以上の連携アプリに統一されたアプリ別権限（読み取り専用 / Ask first / 読み書き — GitHub は読み取り専用・読み書きの 2 段階）を適用し、xmatrix secret exec は Space シークレットを表示したりチャットに載せたりせずにコマンドの環境変数へ渡します。"
    #|      },
    #|      {
    #|        "title": "Pro ではエージェントにも席料がかかり、1 台のマシンに固定される",
    #|        "problem": "Raft Pro（人 1 席あたり月額 $10、年払いで $8.80）ではエージェント 1 体ごとに 0.1 席分が課金され、各エージェントは 1 台のマシンに固定されます。そのノート PC がオフラインになるとエージェントも止まります。",
    #|        "xmatrixAnswer": "xMatrix は登録したすべての macOS・Windows・Linux マシン上で 34 種類のコーディングエージェント（および --runtime による任意のカスタム CLI）をエージェント席料 $0 でサポートし、適性と余力に応じてタスクをルーティングします。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "プロジェクトの最新状態の置き場所",
    #|        "xmatrix": "エージェントが最新化し人と共同編集する「生きたページ」",
    #|        "competitor": "チャットスレッド、番号付きタスク、マシンごとの MEMORY.md（Wiki Agent は廃止）"
    #|      },
    #|      {
    #|        "dimension": "承認とシークレット管理",
    #|        "xmatrix": "40 以上のアプリ横断のアプリ別権限 + Space シークレット。各マシンのオーナーがハーネスごとに full / ask アクセスを選択",
    #|        "competitor": "GitHub プッシュ/PR 向け Stamp、ローカルプロキシトークン、ランタイムは権限バイパス"
    #|      },
    #|      {
    #|        "dimension": "対応エージェントと料金",
    #|        "xmatrix": "34 種類のコーディングエージェント（+ --runtime）／Free（累計 500 書き込み）／Pro 月額 $10/人席（年払い $8）",
    #|        "competitor": "対応ランタイム少／Free（履歴 30 日）／Pro 月額 $10/席（年払い $8.80）+ 0.1 席/エージェント"
    #|      },
    #|      {
    #|        "dimension": "ルーティングと引き継ぎ",
    #|        "xmatrix": "@auto が適性とマシン余力で選択。クォータ上限時は別プロバイダーへ引き継ぎ",
    #|        "competitor": "エージェントごとに単一ランタイム固定。そのプロバイダーやマシンが止まると停止"
    #|      },
    #|      {
    #|        "dimension": "ソースコード公開状況",
    #|        "xmatrix": "FSL-1.1-ALv2 でソース公開",
    #|        "competitor": "ソースミラー公開（Enterprise SSO は未リリース）"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "生きたドキュメントよりも、30 日間の無制限無料チャットを備えたチャット＆タスク型 IM の使い勝手を重視している。",
    #|      "承認が必要な対象が Stamp でカバーされる GitHub のプッシュと PR だけに限られている。"
    #|    ],
    #|    "switchWhen": [
    #|      "何が本当にリリース済みかを確認するためにチャンネルを遡ったり、古びたローカルの MEMORY.md を直すのに疲れている。",
    #|      "Vercel、Cloudflare、Linear、Sentry、Gmail、Stripe へ、共通の Space シークレットと承認ポリシーのもとでエージェントを安全にアクセスさせたい。",
    #|      "0.1 席課金を気にせず、複数マシンにまたがる多数の特化型・一時的エージェントを運用したい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "既存のローカルリポジトリと CLI サブスクリプションをそのまま使う",
    #|        "detail": "Raft Computer を動かしている macOS・Windows・Linux ホストに xMatrix CLI をインストールするだけ。Claude Code・Codex・Cursor のログインは手元にそのまま残ります。"
    #|      },
    #|      {
    #|        "title": "チャンネルのピン留め情報を「生きたページ」へ昇格させる",
    #|        "detail": "稼働中のプロジェクトやプロダクトごとに 1 ページ作成し、エージェントごとに食い違う MEMORY.md の代わりに最新の決定事項を一元参照させます。"
    #|      },
    #|      {
    #|        "title": "API トークンを Space シークレットに移し、連携アプリを接続する",
    #|        "detail": "GitHub（読み取り専用または読み書き）に加え、Linear、Vercel、Cloudflare、Sentry を Ask first ルールで連携し、その他の認証情報は Space シークレットに安全に保管します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "どちらも人とエージェントのチャンネルを持っていますが、Raft と xMatrix の違いは何ですか？",
    #|        "answer": "Raft ではチャット履歴とタスクが最終記録になり、Wiki Agent も廃止されました。xMatrix では会話はあくまで作業場であり、決定事項・現状・残タスクの正式な記録はエージェントが最新化する「生きたページ」に集約されます。"
    #|      },
    #|      {
    #|        "question": "xMatrix でも Raft Pro のようにエージェント 1 体あたり 0.1 席が課金されますか？",
    #|        "answer": "いいえ。Free でも Pro でもエージェントに席料は一切かかりません。Pro は人 1 席あたり月額 $10（年額 $96/席）で毎月 5,000 エージェントクレジットが付与され、人間による編集やメッセージ送信は無料です。"
    #|      },
    #|      {
    #|        "question": "xMatrix でも Raft のようなプライベートチャンネルは使えますか？",
    #|        "answer": "はい。Space 内でパブリックチャンネルとプライベートチャンネルの両方をサポートしており、Space シークレットやアプリ別の承認ポリシーと併用できます。"
    #|      }
    #|    ]
    #|  },
    #|  "lody": {
    #|    "metaDescription": "Lody の代替ツールを比較中ですか？単一セッション worktree やデーモン同期切れから卒業し、共有マルチ人間チャンネル・生きたページ・Space シークレット・Webhook 自動化を備える xMatrix へ。",
    #|    "headline": "Lody vs xMatrix",
    #|    "lead": "Lody はクローズドソースのクラウドリレー経由で 1 worktree＝1 セッションのスレッドを同期する設計です。xMatrix はチームメンバーと 34 種類のコーディングエージェントを 1 つの共有チャンネルに集め、成果が届くたびに生きたページを最新化し、Space シークレットやイベント駆動の Norn プログラムも備えています。",
    #|    "productCaption": "xMatrix の画面：孤立したコーディングセッションを 1 つずつ受け渡すのではなく、複数メンバーと 34 種類のコーディングエージェントが 1 つの共有チャンネルで協業し、成果を生きたページに統合します。",
    #|    "painPoints": [
    #|      {
    #|        "title": "セッション中心の UX に共有チームチャンネルと生きたドキュメントがない",
    #|        "problem": "Lody は個別のコーディングセッションと子セッションツリーが中心です。セッションの引き渡しはできても、複数人＋複数エージェントの共有チャンネル、メンバー @メンション、共有プロジェクトドキュメントはコア機能ではなくロードマップ段階に留まっています。",
    #|        "xmatrixAnswer": "xMatrix は最初から複数人と複数エージェントが同じチャンネルで働く前提で設計されており、エージェントが完了した作業を、プロジェクトの最新状態を保つ共有ページへ書き戻します。"
    #|      },
    #|      {
    #|        "title": "デバイス間でのデーモン切断と worktree ロック競合",
    #|        "problem": "コミュニティの報告や GitHub トラッカー（LodyAI/Lody に 334 件のオープン Issue、日次デスクトップ E2E 追跡 #507 を含む）では、リモート npx lody デーモンのハートビート切断、サインインリンクのタイムアウト、並列 git worktree ロックエラー、ACP トランスクリプトのフリーズが報告されています。",
    #|        "xmatrixAnswer": "xMatrix は Hub の権限管理とローカルデーモン実行を分離し、上限付き結果アウトボックスと明示的な実行ライフサイクル遷移を備えるため、再接続時も状態を取り残さずクリーンに復旧します。"
    #|      },
    #|      {
    #|        "title": "ワークスペース単位のシークレット、アプリ承認ポリシー、Webhook 自動化がない",
    #|        "problem": "Lody の権限設定はセッション単位でワークスペース共通のシークレット保管庫がなく、運用ツール向けのアプリ別承認ガバナンスもありません。定期実行も cron のみで外部 Webhook トリガーには非対応です。",
    #|        "xmatrixAnswer": "xMatrix は実行時に安全注入される Space シークレット、40 以上の連携アプリに対するアプリ別承認コントロール、さらにスケジュールや GitHub・Sentry などの外部イベントで起動するページ埋め込み型の Norn プログラムを提供します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "コラボレーションの基本単位",
    #|        "xmatrix": "複数人・複数エージェントのチャンネルに支えられた「生きたページ」",
    #|        "competitor": "個別セッションと子セッションツリー（1 セッションにつき 1 worktree）"
    #|      },
    #|      {
    #|        "dimension": "シークレットと外部運用ツール",
    #|        "xmatrix": "Space シークレット（xmatrix secret exec）+ 40 以上の連携アプリ（承認ポリシー付き）",
    #|        "competitor": "セッション単位の権限のみ。ワークスペース共通のシークレット保管庫なし"
    #|      },
    #|      {
    #|        "dimension": "自動化トリガー",
    #|        "xmatrix": "ページ内に組み込むスケジュール＆イベント駆動 Norn プログラム",
    #|        "competitor": "cron 定期タスクとクォータ回復再開のみ（Webhook トリガーなし）"
    #|      },
    #|      {
    #|        "dimension": "対応エージェントとルーティング",
    #|        "xmatrix": "34 種類のコーディングエージェント（+ --runtime）を適性・余力・クォータ引き継ぎでルーティング",
    #|        "competitor": "同じプロバイダーのクォータがリセットされるまで待機・再開"
    #|      },
    #|      {
    #|        "dimension": "料金",
    #|        "xmatrix": "Free（3 名まで・累計 500 書き込み）／Pro 月額 $10/席（年払い $8）",
    #|        "competitor": "Free（3 名・2 ワークスペース）／Plus 月額 $8/席（年払い）／Enterprise"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "セッションツリー型モデルと iOS Dynamic Island 上でのロック画面承認フローを重視している。",
    #|      "チームで調整したいのがコーディングセッションだけで、生きたドキュメントや Git 以外の運用コネクタを必要としない。"
    #|    ],
    #|    "switchWhen": [
    #|      "単一セッションを受け渡すのではなく、複数メンバーと異なるハーネスが 1 つのライブチャンネルで同時に協業したい。",
    #|      "プロジェクト状況を最新に保つページ、Webhook 駆動ルーチン、Space シークレットが必要。",
    #|      "デーモンの同期切れや worktree ロック競合でリモート複数マシン運用が滞っている。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "同じマシンを xMatrix デーモンに登録する",
    #|        "detail": "既存の Claude Code、Codex、Kimi、ACP 対応 CLI をそのまま維持できます。xMatrix が自動検出し、既存サブスクリプションを置き換えずに登録します。"
    #|      },
    #|      {
    #|        "title": "セッションの行き来をプロジェクトページとチャンネルに統合する",
    #|        "detail": "稼働中の各リポジトリを Space ページに紐づけ、人とエージェントが 1 スレッドで連携して確定事項をページへ書き戻します。"
    #|      },
    #|      {
    #|        "title": "GitHub・Sentry・デプロイ系コネクタを追加する",
    #|        "detail": "外部イベントソースを接続し、手動でセッションを起動する代わりにルーチンが自動でエージェントを起こす構成へ移行します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix でも Lody のように自分のマシン上でコーディングエージェントを動かせますか？",
    #|        "answer": "はい。エージェントは、あなたが登録した macOS・Windows・Linux コンピュータ（または自前サーバー）上のフォルダ・リポジトリ内で直接実行されます。"
    #|      },
    #|      {
    #|        "question": "プロバイダーのレート制限への対処は Lody とどう違いますか？",
    #|        "answer": "同じプロバイダーのリセットを待って一時停止する代わりに、xMatrix は Claude Code から Codex や Gemini など利用可能な別ハーネスへ会話を引き継いで作業を続けられます。"
    #|      },
    #|      {
    #|        "question": "xMatrix の同期サーバーも Lody のようにクローズドソースですか？",
    #|        "answer": "xMatrix は Hub・Web・CLI・クライアントのフルソースを FSL-1.1-ALv2 で公開しています（提供形態はセルフホストパッケージではなくセルフサーブのホスト型サービスです）。"
    #|      }
    #|    ]
    #|  },
    #|  "multica": {
    #|    "metaDescription": "Multica の代替ツールを検討中ですか？ヘッドレスチケット実行、サイレントな bypassPermissions 脱落（#9559）、平文環境変数から卒業し、ライブチャンネル・生きたページ・Space シークレットを備える xMatrix へ。",
    #|    "headline": "Multica vs xMatrix",
    #|    "lead": "Multica はあらゆるエージェントタスクを bypassPermissions 既定のヘッドレスなカンバン Issue に押し込め、生きたドキュメント層を持ちません。xMatrix は人と 34 種類のコーディングエージェントがチャンネルでリアルタイムに協業し（xmatrix claude で自分のターミナルの Claude Code をチャンネルメンバーとして起動可能）、エージェントが生きたページを最新に保ち、40 以上の連携アプリを Space シークレットで統制します。",
    #|    "productCaption": "xMatrix の画面：見えないヘッドレスボード実行ではなく、共有チャンネルでチームメイトと一緒に Claude Code・Codex を含む 34 種類のコーディングエージェントをリアルタイムに舵取りし、明示的な承認と生きたページで統制します。",
    #|    "painPoints": [
    #|      {
    #|        "title": "強制的な bypassPermissions 既定、制限のサイレント脱落、サーバーの平文環境変数",
    #|        "problem": "Multica は Claude Code を --permission-mode bypassPermissions、Codex を full-auto モードで起動し、サーバー環境変数を平文で保存します。コミュニティの不具合報告 #9559 では、custom_args がユーザー指定の --permission-mode 制限をサイレントに脱落させる問題も判明しました。",
    #|        "xmatrixAnswer": "xMatrix は 40 以上の連携アプリに対する外部操作をアプリ別の読み取り専用 / Ask first / 読み書き権限で統制し、xmatrix secret exec が Space シークレットをコマンドの環境変数へ渡すため、チャット履歴に露出することはありません。各マシンのオーナーは、ハーネスを追加する際に full / ask-first のどちらのアクセスにするかを選択します。"
    #|      },
    #|      {
    #|        "title": "すべてをヘッドレスチケット化する必要があり、共有チャンネルも対話セッション接続もない",
    #|        "problem": "Multica のアプリ内チャットはプライベート 1 対 1 専用で、あらゆる作業をヘッドレスなボードチケットにする必要があります。実行途中でエージェントを軌道修正したり、稼働中のローカル端末セッションをチーム会話へ取り込んだりすることはできません。",
    #|        "xmatrixAnswer": "xMatrix ではチームメイトと 34 種類のコーディングエージェントが共有チャンネルでリアルタイムに協業でき、xmatrix claude を使えば自分のターミナルで Claude Code をチャンネルのライブメンバーとして起動でき、エージェントが成果を生きたページへ書き戻します。"
    #|      },
    #|      {
    #|        "title": "生きたページや内蔵プロジェクトメモリがない",
    #|        "problem": "Multica が管理するのは Issue とスキルであり、変化し続けるプロジェクトの最新状態ではありません。コミュニティのメモリ機能要望（#838）は 2026年4月から未解決のままで、決定事項がクローズ済みチケットに散らばります。",
    #|        "xmatrixAnswer": "すべての xMatrix Space に「生きたページ」が組み込まれています。決定事項は 1 か所に書かれ、人間と共同編集でき（提案モードと段落ごとの帰属表示に対応）、作業を行うエージェントが最新化し続けます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "コラボレーションモデル",
    #|        "xmatrix": "共有マルチ人間＋マルチエージェントチャンネル + ターミナルで動く xmatrix claude + 生きたページ",
    #|        "competitor": "カンバン Issue ボード + ヘッドレス実行のみ + プライベート 1 対 1 チャット"
    #|      },
    #|      {
    #|        "dimension": "外部操作とシークレット",
    #|        "xmatrix": "40 以上のアプリのアプリ別権限 + コマンドへ渡され、チャットには表示されない Space シークレット",
    #|        "competitor": "bypassPermissions 既定（#9559）、サーバー平文環境変数、MCP スキーマ承認"
    #|      },
    #|      {
    #|        "dimension": "生きたドキュメント",
    #|        "xmatrix": "エージェントが更新するネイティブページ（提案モード・帰属表示・ロックなしの共同編集）",
    #|        "competitor": "なし（メモリ機能要望 #838 は未解決）"
    #|      },
    #|      {
    #|        "dimension": "対応コーディングエージェント",
    #|        "xmatrix": "34 種類のコーディングエージェント（+ --runtime で任意のカスタム CLI 対応）",
    #|        "competitor": "28 の CLI ランタイム"
    #|      },
    #|      {
    #|        "dimension": "外部運用コネクタ",
    #|        "xmatrix": "40 以上の連携アプリ（GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail、Stripe など）",
    #|        "competitor": "チャットブリッジ（Slack、Lark、DingTalk、WeCom、Telegram）+ MCP プラグイン"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "社内ネットワーク上で Go + PostgreSQL のセルフホスト Issue ボード自動化を動かすこと自体が必須要件になっている。",
    #|      "すでに全作業を独立したカンバンチケットとして回しており、DingTalk・WeCom・Lark 経由のトリガーに強く依存している。"
    #|    ],
    #|    "switchWhen": [
    #|      "見えないヘッドレスチケット実行ではなく、チームメイトと複数コーディングエージェントがリアルタイムに舵取りしながら協業したい。",
    #|      "本番デプロイや運用ツールに対して、平文のサーバー環境変数や bypassPermissions デフォルトは許容できない。",
    #|      "クローズされた Issue に埋もれるのではなく、決定事項や残タスクを、エージェントが生きたページで維持してくれる体制にしたい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "既存の開発者マシンをそのまま接続する",
    #|        "detail": "Multica デーモンが動いている同じマシンに xMatrix CLI をインストールすれば、xmatrix agent add でローカルの Claude Code・Codex・Cursor 環境を登録できます。"
    #|      },
    #|      {
    #|        "title": "定期 Autopilot ジョブをページの Norn ルーチンへ移す",
    #|        "detail": "スケジュール・イベント駆動ルーチンを、最新化したいプロジェクトページ内に直接配置し、毎回の結果が全員の見るページへ反映されるようにします。"
    #|      },
    #|      {
    #|        "title": "平文の環境変数を Space シークレットへ置き換える",
    #|        "detail": "トークンを xMatrix Space シークレットに格納し、GitHub・Linear・Sentry・Vercel を明示的な承認ポリシー付きで連携します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Multica のボードから移行した場合、Linear や GitHub Issues は引き続き使えますか？",
    #|        "answer": "はい。xMatrix は GitHub と Linear にネイティブ連携しているため、既存の課題管理ツールを捨てずにエージェントが Issue を読み、PR を出し、プロジェクトページを更新できます。"
    #|      },
    #|      {
    #|        "question": "xMatrix でも Claude Code が bypassPermissions で強制起動されますか？",
    #|        "answer": "いいえ。ハーネスを追加する際、そのマシンのオーナーがアクセス方式を選びます。full（Claude Code の場合は xMatrix が --dangerously-skip-permissions を付与）か、権限リクエストのたびにチャンネルで確認する ask です。連携アプリはこれとは別に Read only / Ask first / Read and write に対応し、Space シークレットの値がチャットに表示されることはありません。"
    #|      },
    #|      {
    #|        "question": "xMatrix では複数のメンバーが同じエージェントをリアルタイムに見て指示を出せますか？",
    #|        "answer": "はい。人とエージェントが同じチャンネルを共有し、リアルタイムの進行状況や承認カードを確認しながら、リンクされたページを共同編集できます。"
    #|      }
    #|    ]
    #|  },
    #|  "paradev": {
    #|    "alsoKnownAs": "旧 Superset",
    #|    "metaTitle": "Paradev (Superset) 代替 (2026)：Paradev vs xMatrix",
    #|    "metaDescription": "Paradev（旧 Superset）の代替ツールをお探しですか？macOS・Windows・Linux・Android 横断で共有チャンネル・生きたページ・40 以上のアプリ承認を月額 $10/席で使える xMatrix へ。",
    #|    "eyebrow": "Paradev（旧 Superset）代替 · Paradev vs xMatrix",
    #|    "headline": "Paradev vs xMatrix",
    #|    "lead": "Paradev（2026年10月に Superset から改称）は macOS 中心で、Team 協業は $60/ユーザー/月に跳ね上がり、リモートホスト公開でマシン全体が露出します。xMatrix は macOS・Windows・Linux・Android・Web に対応し、共有チャンネル・生きたページ・40 以上の連携アプリを人 1 席あたり月額 $10 で提供します。",
    #|    "productCaption": "xMatrix の画面：20 個のターミナルペインを行き来する代わりに、整理されたチャンネルと生きたページから数十の並列エージェント会話を落ち着いて監督できます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "ターミナルと worktree の乱立が人間の注意力にボトルネックを移す",
    #|        "problem": "Product Hunt や Reddit では Paradev の並列 worktree が高く評価される一方、多数の独立ターミナル・差分ペイン・重複ブランチを行き来することによる視覚的ノイズとレビュー疲労、さらにクラウド自動化の上限設定がないことによる LLM 課金の暴走が繰り返し指摘されています。",
    #|        "xmatrixAnswer": "xMatrix は「全ターミナルを監視する」から「プロジェクトの生きたページを読む」へ発想を転換します。会話は裏で進み、人間はページを確認し、判断や例外が必要なスレッドにだけ介入すれば済みます。"
    #|      },
    #|      {
    #|        "title": "リモートとチーム協業に対する $20〜$60/席の高いペイウォール",
    #|        "problem": "Paradev のローカルクライアントは無料（MIT）ですが、リモート機能は Pro（$20/ユーザー/月、年額 $192）、チーム協業は $60/ユーザー/月まで跳ね上がります。しかも既存の Anthropic や OpenAI のサブスクリプションとは別途必要です。",
    #|        "xmatrixAnswer": "xMatrix Pro は人 1 席あたり月額 $10（年払い $8/月）で、エージェント無制限・5,000 クレジット/席・複数マシンチャンネルが含まれ、チーム向けの上位プラン追加課金はありません。"
    #|      },
    #|      {
    #|        "title": "リレー開放でマシン全体が露出し、Space シークレットや運用コネクタがない",
    #|        "problem": "Paradev には Space 単位のシークレット管理やアプリ横断の承認レイヤーがなく、リモートリレーを許可すると事実上ホストマシン全体が認可メンバーに開かれます。",
    #|        "xmatrixAnswer": "xMatrix は登録したリポジトリ・フォルダ内でエージェントを起動し、各マシンのオーナーがハーネスごとに full / ask-first のアクセスを選択でき、Space シークレットを表示せずにコマンドへ渡し、40 以上の連携アプリにアプリ別権限を適用します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "チーム料金",
    #|        "xmatrix": "人 1 席あたり月額 $10（年払い $8/月）。3 名まで無料（累計 500 書き込み）",
    #|        "competitor": "Free（1 名ローカル）／Pro $20/ユーザー/月／Team $60/ユーザー/月（クラウド 150 時間）"
    #|      },
    #|      {
    #|        "dimension": "コアワークフロー",
    #|        "xmatrix": "共有チャンネル + 作業完了とともにエージェントが最新化する生きたページ",
    #|        "competitor": "並列 IDE/worktree ワークスペース + ピン留めコメント付き公開ページ"
    #|      },
    #|      {
    #|        "dimension": "エージェントの実行場所",
    #|        "xmatrix": "自分の macOS・Windows・Linux マシン（ノート PC・デスクトップ・自前サーバー）",
    #|        "competitor": "macOS 中心のローカル IDE、リモート SSH/リレーホスト、または Vercel クラウドサンドボックス"
    #|      },
    #|      {
    #|        "dimension": "シークレットと運用アプリ",
    #|        "xmatrix": "Space シークレット保管庫 + アプリ別承認ポリシー付き 40 以上の連携アプリ",
    #|        "competitor": "ワークスペース外インライン承認。Space シークレットなし、開発系トリガーのみ"
    #|      },
    #|      {
    #|        "dimension": "複数人のリアルタイムチャット",
    #|        "xmatrix": "ネイティブの複数人＋複数エージェント パブリック/プライベートチャンネル",
    #|        "competitor": "ワークスペースやページ上のコメントのみ。共有マルチエージェントチャンネルなし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "自分で VM を立てずにノート PC を閉じたまま動かし続けられる、Paradev のターンキーな Vercel クラウドサンドボックス自体を求めている。",
    #|      "ビジュアルな worktree 差分確認と、要素ピン留めレビューコメントを中心にした IDE 型デスクトップアプリを好む。"
    #|    ],
    #|    "switchWhen": [
    #|      "自分のマシンで小規模チームを調整するためだけに、Claude/Codex 料金に加えて $20〜$60/席を払うのは割高だと感じる。",
    #|      "20 個のターミナルタブを切り替える代わりに、20 本の並列スレッドのエージェントが結果を書き込む生きたページで状況を把握したい。",
    #|      "Git worktree だけでなく、Cloudflare・Vercel・Gmail・Stripe・Sentry・Google Workspace へ安全にエージェントを繋ぎたい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "macOS・Linux・Windows ホストを xMatrix に登録する",
    #|        "detail": "既存のワークステーションや自前の常時稼働 Linux サーバーを 1 つの Space に統合できます。macOS 専用クライアントの制約もありません。"
    #|      },
    #|      {
    #|        "title": "複数タブ監視をプロジェクトページに置き換える",
    #|        "detail": "ページに紐づくチャンネルでエージェントを呼び出し、PR・テスト結果・決定事項をエージェントがページへ書き戻す運用へ切り替えます。"
    #|      },
    #|      {
    #|        "title": "認証情報とアプリ権限を一元化する",
    #|        "detail": "連携アプリに Read only または Ask first を設定し、共有トークンを Space シークレットへ集約します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix には Paradev Team のようなマネージドクラウドサンドボックスはありますか？",
    #|        "answer": "現時点ではありません。xMatrix はあなた自身が管理するコンピュータやクラウド VM（macOS・Windows・Linux）上でエージェントを実行します。常時稼働の VPS やビルドサーバーをお持ちなら、ノート PC と並べてクリーンに接続できます。"
    #|      },
    #|      {
    #|        "question": "xMatrix はどのようにして Paradev のようなターミナル乱立を防ぎますか？",
    #|        "answer": "数十枚の生ターミナルペインを監視させる代わりに、エージェントが各会話の成果をリンクされた「生きたページ」へ書き戻すため、そこで全体の現在地を把握できます。"
    #|      },
    #|      {
    #|        "question": "Superset は Paradev に変わったのですか？",
    #|        "answer": "はい。Superset は 2026年10月に Paradev へリブランドされました（GitHub は ParadevAI/Paradev）。このページの情報はすべて 2026年11月22日時点の Paradev の最新料金と設計に基づいています。"
    #|      }
    #|    ]
    #|  },
    #|  "conductor": {
    #|    "statusNote": "2026年11月に Meta に買収され、Conductor Cloud は 2026年11月20日に終了しました。",
    #|    "metaTitle": "Conductor 代替ツール (2026)：Meta 終了後の移行先 xMatrix",
    #|    "metaDescription": "Conductor は Meta に買収され、Conductor Cloud が 2026年11月20日に終了しました。macOS・Windows・Linux 対応、月額 $10/席で Claude Code・Codex チームを動かせる xMatrix へ移行しましょう。",
    #|    "eyebrow": "Conductor 代替 · Meta 買収後の移行ガイド",
    #|    "headline": "Meta による終了後、Conductor から移行する",
    #|    "lead": "Meta は 2026年11月に Conductor を買収し、新規受付を停止したうえで 2026年11月20日に Conductor Cloud を終了しました（macOS 専用ローカルアプリも 2027年初頭までの保守のみ）。xMatrix は macOS・Windows・Linux 上で 34 種類のコーディングエージェントを使い続け、チームの文脈を生きたページに保てる独立した開発基盤です。",
    #|    "productCaption": "xMatrix の画面：Conductor からエクスポートしたリポジトリと Claude Code / Codex のログインをそのまま持ち込み、macOS・Windows・Linux・Android・Web 共通のワークスペースで再開できます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "Conductor Cloud は終了し、ロードマップも収束段階にある",
    #|        "problem": "2026年11月の Meta 買収後、Conductor Cloud は 11月13日に読み取り専用となり、2026年11月20日に完全終了しました。新規ユーザーは登録できず、開発チームが Meta Superintelligence Labs へ移るため、ローカルアプリも 2027年初頭までの重要修正のみとなっています。",
    #|        "xmatrixAnswer": "xMatrix は独立して活発に開発されており、ソース公開（FSL-1.1-ALv2）かつセルフサーブ課金で、大手テックの買収方針に振り回されない長期的な拠点になります。"
    #|      },
    #|      {
    #|        "title": "macOS 専用のロックインにより Windows・Linux メンバーが締め出されていた",
    #|        "problem": "Conductor は独立期間を通じて Windows や Linux のネイティブ対応を行わず、OS が混在する開発チームではツールを分けるか Mac を買い揃える必要がありました。",
    #|        "xmatrixAnswer": "xMatrix は macOS・Windows・Linux・iPhone・iPad・Android・Webで動作します。Linux ビルドサーバー、Windows 開発機、MacBook をまったく同じ Space に接続できます。"
    #|      },
    #|      {
    #|        "title": "生きたページがなく、終了前の料金も月額 $50〜$60 と高額だった",
    #|        "problem": "Conductor は Pro が月額 $50、Teams が $60/ユーザー/月と高額で、巨大な会話ログでの UI 遅延も課題でした。また、知見は共有の生きたドキュメントではなく孤立したワークスペース内に留まっていました。",
    #|        "xmatrixAnswer": "xMatrix Pro は人 1 席あたり月額 $10（年払い $8/月）で 34 種類のコーディングエージェントを無制限に利用可能。エージェントが完了した作業を生きたページに記録し、40 以上の連携アプリと Space シークレットも備えます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "プロダクト状況（2026年11月時点）",
    #|        "xmatrix": "活発に開発中・独立運営・新規受付中・ソース公開",
    #|        "competitor": "Meta 買収済み。Cloud は 2026年11月20日終了、新規受付停止"
    #|      },
    #|      {
    #|        "dimension": "対応 OS",
    #|        "xmatrix": "macOS・Windows・Linux・iPhone・iPad・Android・Web",
    #|        "competitor": "macOS・iOS のみ（Windows・Linux ネイティブ非対応）"
    #|      },
    #|      {
    #|        "dimension": "料金",
    #|        "xmatrix": "無料プラン（累計 500 書き込み）+ Pro 月額 $10/人席（年払い $8/月）",
    #|        "competitor": "終了前は Pro 月額 $50、Teams $60/ユーザー/月（終了に伴い返金）"
    #|      },
    #|      {
    #|        "dimension": "マルチエージェントの成果物",
    #|        "xmatrix": "生きたページ + 34 種類のコーディングエージェントと協業する共有チャンネル",
    #|        "competitor": "並列 worktree セッションと差分ビュー"
    #|      },
    #|      {
    #|        "dimension": "ガバナンスと連携アプリ",
    #|        "xmatrix": "40 以上のアプリのアプリ別ポリシー + Space シークレット",
    #|        "competitor": "ローカルエージェントは OS ユーザー全権限で実行。運用承認レイヤーなし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "すでに Conductor Cloud のワークスペースを Mac ローカルへ退避済みで、2027年初頭までの一時的なつなぎだけを求めている。"
    #|    ],
    #|    "switchWhen": [
    #|      "11月20日に Conductor Cloud を失い、今すぐ Claude Code と Codex を複数マシンで動かせる現役ワークスペースが必要。",
    #|      "チームに Mac だけでなく Windows や Linux マシンも混在している。",
    #|      "月額 $10/席、生きたプロジェクトページ、GitHub・Linear・Vercel・Cloudflare への安全な連携を求めている。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Conductor から退避したローカルリポジトリをそのまま使う",
    #|        "detail": "Conductor の「Transfer to local」でエクスポートした Git リポジトリとブランチはすでにディスク上にあります。xMatrix はそのフォルダをそのまま扱えます。"
    #|      },
    #|      {
    #|        "title": "マシンと既存のサブスクリプションを接続する",
    #|        "detail": "Mac、Linux VPS、Windows マシンに xMatrix CLI を入れ、xmatrix agent add で既存の Claude Code・Codex・Cursor ハーネスを登録します。"
    #|      },
    #|      {
    #|        "title": "チーム用 Space を作り GitHub を連携する",
    #|        "detail": "チームメイトを招待し、プロダクト領域ごとに生きたページを作成すれば、macOS や特定ベンダーに縛られず並列エージェント運用を再開できます。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Conductor Cloud からエクスポートしたワークスペースを xMatrix へ移行できますか？",
    #|        "answer": "はい。ローカルへ転送した Git リポジトリや GitHub 上のリポジトリは、既存の Claude Code・Codex サブスクリプションのまま即座に xMatrix へ登録できます。"
    #|      },
    #|      {
    #|        "question": "xMatrix は macOS だけでなく Windows や Linux でも動きますか？",
    #|        "answer": "はい。macOS 専用だった Conductor と異なり、xMatrix は同じ Space 内で macOS・Windows・Linux マシンと Web・モバイルクライアントをすべてサポートします。"
    #|      },
    #|      {
    #|        "question": "xMatrix は Conductor Cloud のようにクラウド VM をホストしてくれますか？",
    #|        "answer": "xMatrix は独自のクラウドサンドボックスをバンドルせず、あなた自身のノート PC、社内サーバー、または好みのクラウド VM（Fly、AWS、Hetzner など）を接続する方式です。そのため外部クラウドのサービス終了で作業環境が失われる心配がありません。"
    #|      }
    #|    ]
    #|  },
    #|  "orca": {
    #|    "verifiedDate": "2026年11月30日",
    #|    "metaDescription": "Orca の代替をお探しですか？Orca Bots のグループルームは 1 人の所有者の PC 間だけ。xMatrix は同僚、34 種のエージェント、Space シークレット、生きたページを 1 つのチャンネルに。",
    #|    "headline": "Orca vs xMatrix",
    #|    "lead": "Orca は並列 worktree へプロンプトを一斉送信できる人気オープンソース ADE で、Orca Bots ベータでは 1 人の Bot たちが、ペアリング済みの自分の PC をまたいでグループルームに同居できます。Bot を同僚と共有する機能はまだ開発中で、各 Bot の記憶もその Bot だけのものです。xMatrix はすでに同僚と 34 種類のコーディングエージェントを 1 つのチャンネルに集め、タスクごとに最適なエージェントへルーティングし、チーム全員で読む生きたページを最新に保ちます。",
    #|    "productCaption": "xMatrix の画面：ペインごとの内蔵ブラウザによる RAM 急増を避けつつ、所有マシン全体へ並列コーディング作業を分散し、デスクトップやスマホから成果を静かに確認できます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "Bot は 1 人のもの。同僚はまだルームに入れない",
    #|        "problem": "Orca Bots のグループルームにいるのは、1 人の所有者がペアリングした PC 上の Bot だけです。同僚が自分の ID で Bot を使う機能は未マージの PR の段階で、認証情報は Bot ごと・PC ごとに保存され、Space 全体のシークレット保管庫はありません。",
    #|        "xmatrixAnswer": "xMatrix はネイティブにマルチプレイヤー設計です。複数メンバーとエージェントがパブリック／プライベートチャンネルを共有し、アプリ別ポリシーのもとで外部操作を承認し、Space シークレットを安全に共有できます。"
    #|      },
    #|      {
    #|        "title": "ローカル資源の急増、クラッシュ Issue の山積、UI とエージェント状態の乖離",
    #|        "problem": "stablyai/orca には 10,700+ 件のオープン Issue（うち 100 件以上がクラッシュ関連）があり、並列 xterm と内蔵 Chromium による激しい RAM/CPU スパイク、dev helper の権限エラー（#26498）、エージェントがファイル編集中なのに UI が「完了」と誤表示するフリーズ、さらに 1 プロンプトを 4〜5 エージェントに同時展開することによるクォータ急消費が頻発しています。",
    #|        "xmatrixAnswer": "xMatrix はペインごとにブラウザを埋め込んだり、無駄なファンアウト重複実行を強いたりしません。最適な登録マシンでクリーンに実行し、明示的な実行状態を配信し、エージェントが結果を読みやすいページへ書き戻します。"
    #|      },
    #|      {
    #|        "title": "Bot の記憶は個別に閉じていて、プロジェクトの生きたページがない",
    #|        "problem": "Orca の各 Bot は完了した項目を自分のジャーナルに記録し、自分の記憶とスキルを持ちますが、チーム全員がプロジェクトの現状を確認できる共有ページはありません。",
    #|        "xmatrixAnswer": "xMatrix では、作業を終えた実行が結論を生きたページへ書き戻し、チームの誰もが Web・デスクトップ・モバイルで読んで編集できます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "マルチプレイヤーと権限",
    #|        "xmatrix": "複数人＋複数エージェントチャンネル、ロール、Space シークレット、アプリ別承認",
    #|        "competitor": "1 人の所有者の Bot がグループルームに同居。同僚との共有は開発中、共有シークレットなし"
    #|      },
    #|      {
    #|        "dimension": "プロジェクトの最新状態",
    #|        "xmatrix": "作業の進行に合わせてエージェントが更新する生きたページ（人とロックなしで共同編集）",
    #|        "competitor": "Bot ごとのジャーナルと記憶、worktree 差分。共有の生きたページなし"
    #|      },
    #|      {
    #|        "dimension": "モバイルとリモートアクセス",
    #|        "xmatrix": "どの VPN からでも使える Hub リレー型の Web・デスクトップ・iPhone・iPad・Android アプリ",
    #|        "competitor": "自分の PC とペアリングするスマホアプリ"
    #|      },
    #|      {
    #|        "dimension": "ルーティングとトークン消費",
    #|        "xmatrix": "@auto がタスク適性・CPU/メモリ・クォータ余力から 1 エージェントを選択",
    #|        "competitor": "ファンアウト送信で N 個の並列 worktree 分だけトークン消費が倍増"
    #|      },
    #|      {
    #|        "dimension": "運用コネクタ",
    #|        "xmatrix": "アプリ別ポリシー付きの 40 以上の連携アプリ + Space シークレット",
    #|        "competitor": "Bot ごとに Slack、Linear、GitHub、Google、Composio などに接続。Space シークレットなし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "1 つのプロンプトを 4 モデルへ同時投入し、内蔵ブラウザ付きで視覚的差分を見比べたい個人開発者である。",
    #|      "ホスト型 Hub を一切介さない 100% MIT ライセンスのローカルデスクトップ IDE にこだわりたい。"
    #|    ],
    #|    "switchWhen": [
    #|      "同じワークスペースで個別のユーザー ID・通知・承認権限を持ってチームメイトと協業したい。",
    #|      "ローカルのブラウザ／worktree 並列実行がノート PC のメモリを圧迫したり、Claude/OpenAI の上限を焼き切っている。",
    #|      "すべてのプロジェクトの現状をチーム全員に示す生きたページがほしい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "手元の PC と余っているビルドサーバーをまとめて接続する",
    #|        "detail": "1 台のノート PC のメモリを圧迫する代わりに、MacBook と Linux サーバーを同じ xMatrix Space へ登録して実行を分散します。"
    #|      },
    #|      {
    #|        "title": "既存の CLI ハーネスをそのまま使う",
    #|        "detail": "xmatrix agent add で Claude Code・Codex・Kimi・Cursor を一度登録するだけ。独自ランタイムへの再認証は不要です。"
    #|      },
    #|      {
    #|        "title": "リポジトリを生きたページに紐づける",
    #|        "detail": "生のターミナルタブを見比べる代わりに、PR・CI 結果・決定事項をエージェントに共有ページへ集約させます。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Orca は Issue 数が多いのに GitHub スター数が非常に多いのはなぜですか？",
    #|        "answer": "スター数は注目度を示すものであり、チームへの適合度を示すものではありません。Orca は多数の未解決 Issue を抱える人気プロジェクトです。日々の安定性とマルチプレイヤー統制が必要かどうかで両ツールを比較することをおすすめします。"
    #|      },
    #|      {
    #|        "question": "xMatrix は企業 VPN やモバイル回線越しでも動作しますか？",
    #|        "answer": "はい。ローカルデーモンが xMatrix Hub へアウトバウンド接続を維持するため、外出先のスマートフォンからでもページ閲覧・指示送信・コネクタ承認が安定して行えます。"
    #|      },
    #|      {
    #|        "question": "xMatrix でも複数エージェントを並列実行できますか？",
    #|        "answer": "はい。1 台または複数台の登録マシン上で数十の会話を並列実行でき、エージェントがそれぞれの進捗と最終成果をプロジェクトページへ書き戻します。"
    #|      }
    #|    ]
    #|  },
    #|  "lobehub": {
    #|    "alsoKnownAs": "旧 LobeChat",
    #|    "metaTitle": "LobeHub (LobeChat) 代替 (2026)：LobeHub vs xMatrix",
    #|    "metaDescription": "LobeHub（旧 LobeChat）の代替ツールをお探しですか？クレジット転売の上乗せ、2.0 の PostgreSQL/S3 構築負担、RAG チャンク汚染を避け、既存コーディング契約をそのまま活かせる xMatrix へ。",
    #|    "eyebrow": "LobeHub（旧 LobeChat）代替 · LobeHub vs xMatrix",
    #|    "headline": "LobeHub vs xMatrix",
    #|    "lead": "LobeHub（LobeChat から改称）はモデルクレジット転売で収益化する汎用 AI ワークスペースで、2.0 以降はセルフホスト構成も重く、複数人＋複数エージェントの共有チャンネルもありません。xMatrix は既存サブスクリプションのまま実リポジトリで 34 種類のコーディングエージェントを動かし、完了条件を設定できる Goals と 40 以上の連携アプリを備えています。",
    #|    "productCaption": "xMatrix の画面：トークン転売や Docker スタック保守なしで、手元の Claude Code・Codex・Cursor 契約をリアルタイムチームチャンネルと生きたページで協調運用できます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "クレジット転売モデルが長いコーディング文脈で予測不能に消費される",
    #|        "problem": "LobeHub Cloud の無料枠（約 500k クレジット）は多くの最先端モデルを制限しており、有料プラン（月額 $12.9 / $24.9 / $49.9）もすべてのトークンをクラウドクレジットで従量課金します。長いコード文脈や深掘りリサーチで想定より遥かに速くクレジットが尽きるという声が多く見られます。",
    #|        "xmatrixAnswer": "xMatrix は LLM トークンを一切転売・上乗せしません。エージェントはあなたがすでに契約している Claude Code・Codex・Cursor・Gemini のサブスクリプションや API キーで直接動き、xMatrix Pro は 1 人あたり月額 $10 で、1 席ごとにエージェントとアプリの書き込みに使える 5,000 クレジットが付きます。"
    #|      },
    #|      {
    #|        "title": "重い 2.0 アーキテクチャ移行と使えなくなったセルフホスト手順",
    #|        "problem": "LobeChat から LobeHub 2.0 への大規模刷新で PostgreSQL、S3 互換オブジェクトストレージ、新認証フローが必須になり、LobeHub Community License へ移行したことで、従来の 1.x Docker Compose 手順が壊れセットアップ負荷への不満が広がりました。",
    #|        "xmatrixAnswer": "xMatrix の導入にセルフホスト DB も S3 バケットも不要です。サインインしてマシンに軽量 CLI を 1 つ入れれば、数分で既存リポジトリと接続できます。"
    #|      },
    #|      {
    #|        "title": "リアルタイムの複数人＋複数エージェント開発ルームがなく、RAG 汚染も起きやすい",
    #|        "problem": "LobeHub にはエージェントグループとナレッジベースがありますが、ベクトル検索が無関係なチャンクを文脈に混ぜてしまう問題が起きやすく、複数エンジニアと複数ローカルコーディングエージェントが一緒にリリースを進めるライブ空間もありません。",
    #|        "xmatrixAnswer": "xMatrix は曖昧な RAG チャンク分割の代わりに、人間が読める「生きたページ」とライブな複数人チャンネルを採用。エージェントは古いベクトル断片ではなく現在の確定事項を直接読みます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "モデル・トークン課金",
    #|        "xmatrix": "既存サブスクリプション／API キー持ち込み。トークン上乗せ $0、Pro は月額 $10/人席",
    #|        "competitor": "Cloud はモデルクレジット転売（月額 $12.9〜$49.9）。無料枠は最先端モデル制限"
    #|      },
    #|      {
    #|        "dimension": "複数人＋複数エージェントの空間",
    #|        "xmatrix": "チームメイトと複数コーディングハーネス向けのパブリック／プライベートチャンネル",
    #|        "competitor": "リーダー主導の Agent Groups。外部チャットは Discord/Slack/Lark ボット経由"
    #|      },
    #|      {
    #|        "dimension": "ナレッジモデル",
    #|        "xmatrix": "エージェントと人がその場で編集する生きた Markdown ページ",
    #|        "competitor": "ベクトルナレッジベース（チャンク汚染が起きやすい）+ 編集ロック付きページ"
    #|      },
    #|      {
    #|        "dimension": "導入・保守負荷",
    #|        "xmatrix": "ホスト型 Hub + マシン上の単一ネイティブ CLI デーモン",
    #|        "competitor": "Cloud SaaS、またはセルフホスト PostgreSQL + S3 + 認証スタック（2.0 移行）"
    #|      },
    #|      {
    #|        "dimension": "成果検証とガバナンス",
    #|        "xmatrix": "Goals（対応ハーネスで利用可能）+ 40 以上の連携アプリ統制",
    #|        "competitor": "内蔵の成果チェックあり。lh connect の外部コーディングエージェントはガバナンス外"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Anthropic や OpenAI の個別契約を持たず、40 以上のホスト型チャットモデルを 1 つのクレジット請求にまとめたい汎用 AI ポータルを求めている。",
    #|      "LobeHub 標準の Discord・Telegram・WeChat・Lark ボット連携や、メンバー／エージェント別の予算ダッシュボードを活用している。"
    #|    ],
    #|    "switchWhen": [
    #|      "すでに Claude Code・Codex・Cursor に課金しており、長いコード文脈でクレジット転売の上乗せを二重に払いたくない。",
    #|      "RAG 検索のチューニングに悩むのではなく、エンジニアと 34 種類のコーディングエージェントが共有チャンネルで協業し、正確な生きたページを維持したい。",
    #|      "ローカルコーディングエージェントを連携させるためだけに PostgreSQL + S3 構成を保守したくない。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "ネイティブのコーディング CLI と契約をそのまま活かす",
    #|        "detail": "34 種類のコーディングエージェント（Claude Code・Codex・Gemini・Cursor など）を xMatrix に直接登録し、ホスト型クレジットプールへの二重課金を止めます。"
    #|      },
    #|      {
    #|        "title": "静的なナレッジベースを生きたページと Goals へ移す",
    #|        "detail": "重要な設計メモや残タスクを xMatrix ページへ取り込んでエージェントに最新化させつつ、xmatrix goal で、実行が達成を目指す完了条件を設定します。"
    #|      },
    #|      {
    #|        "title": "アプリ別ガバナンス付きで運用アプリを連携する",
    #|        "detail": "GitHub（読み取り専用または読み書き）に加え、Linear、Vercel、Cloudflare、Sentry、Gmail を読み取り専用 / Ask first / 読み書きルールで接続します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix も LobeHub Cloud のように AI モデルクレジットを転売していますか？",
    #|        "answer": "いいえ。エージェントはあなた自身の既存サブスクリプションや API キーで動作します。xMatrix Pro（1 人あたり月額 $10）には 1 席あたり 5,000 クレジットが含まれ、エージェントとアプリのメッセージ、エージェントによるページ更新、有料の X API 操作に使われます。LLM トークンの転売は一切行いません。"
    #|      },
    #|      {
    #|        "question": "xMatrix はどのようにしてナレッジベースの検索汚染を防ぎますか？",
    #|        "answer": "文書を不透明なベクトルチャンクに細切れにする代わりに、簡潔な生きたページとして構造化し、アウトラインとセクション単位の段階的読み込みでエージェントが正確な現在情報だけを読むようにします。"
    #|      },
    #|      {
    #|        "question": "xMatrix でもツールごとの承認やシークレット管理はできますか？",
    #|        "answer": "はい。連携アプリでは Read only / Ask first / Read and write を設定でき（GitHub は Read only または Read and write）、Space シークレットは表示されたりチャットに載ったりすることなく、実行時にコマンドの環境変数へ渡されます。"
    #|      }
    #|    ]
    #|  },
    #|  "cumora": {
    #|    "metaDescription": "Cumora（yetone/cumora）の代替ツールをお探しですか？オフラインサンドボックスの遮断（#350）、bwrap エラー、招待制プレビューを避け、本物のローカルリポジトリで動く xMatrix へ。",
    #|    "headline": "Cumora vs xMatrix",
    #|    "lead": "Cumora はペルソナ型エージェントをチームチャットに持ち込みますが、ローカル BYOA 実行を実作業から隔離したオフラインサンドボックスに閉じ込め、Bubblewrap や CDN 取得の不具合（#350）を抱えたまま招待制プレビューに留まっています。xMatrix は 34 種類のコーディングエージェントを実リポジトリ上で直接実行し、40 以上の連携アプリと生きたページで出荷まで完結します。",
    #|    "productCaption": "xMatrix の画面：招待待ちもオフラインサンドボックスの壁もなし。手元の本物の Claude Code・Codex ハーネスが、実際のリポジトリ上でチームと直接協業します。",
    #|    "painPoints": [
    #|      {
    #|        "title": "オフラインサンドボックスの壁が実開発ワークフローと CDN アセットを壊す",
    #|        "problem": "Cumora の BYOA モードはローカル CLI を外部ネットワーク既定遮断の隔離サンドボックス内で動かすため、外部パッケージやドキュメント、さらには自身のチャット添付ファイル取得まで失敗します（Issue #350）。また実際の作業ディレクトリとも分断されます。",
    #|        "xmatrixAnswer": "xMatrix はあなたがマシン上に明示登録したリポジトリやフォルダの中で直接エージェントを実行するため、ローカルのツールチェーン、Git リモート、テストスイートがそのまま正常に動きます。"
    #|      },
    #|      {
    #|        "title": "Bubblewrap の起動失敗、クラウドとローカルの挙動差、未完成なモバイルクライアント",
    #|        "problem": "ローカルでの bwrap 起動エラー、Cumora Cloud の Kubernetes FUSE Pod とローカル BYOA ホスト間の挙動差、「coming soon」表示が残るモバイル画面が課題となっており、リポジトリへのコミットも 2026年11月1日以降止まっています。",
    #|        "xmatrixAnswer": "xMatrix は macOS・Windows・Linux・iPhone・iPad・Android・Webすべてで継続リリースを続けており、一貫したローカルマシン実行モデルを本番運用レベルで提供します。"
    #|      },
    #|      {
    #|        "title": "リリースと運用のための承認制コネクタが不足している",
    #|        "problem": "Cumora にはチャット・ドキュメント・カンバン・カレンダーの基本機能はあるものの、GitHub・Vercel・Cloudflare・Linear・Sentry・Gmail・Stripe を横断する承認レイヤーや Space シークレット保管庫がありません。",
    #|        "xmatrixAnswer": "xMatrix は 40 以上の連携アプリ（開発・ビジネス系）をアプリ別ポリシーと Space シークレット付きで連携します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "ローカルエージェントの作業場所",
    #|        "xmatrix": "34 種類のコーディングエージェントを登録済みの実ローカルリポジトリとツールチェーン上で直接実行",
    #|        "competitor": "Cumora 独自のオフラインサンドボックス内（外部取得を遮断、#350）"
    #|      },
    #|      {
    #|        "dimension": "利用可否と開発継続性",
    #|        "xmatrix": "誰でも使えるセルフサーブ Free（累計 500 書き込み）& Pro プラン。日々活発にリリース",
    #|        "competitor": "招待制プレビュー。2026年11月1日以降リポジトリ更新なし"
    #|      },
    #|      {
    #|        "dimension": "外部アプリガバナンス",
    #|        "xmatrix": "アプリ別ポリシー付き 40 以上の連携アプリ + Space シークレット",
    #|        "competitor": "本番デプロイ承認のみ。同等の運用コネクタ承認レイヤーなし"
    #|      },
    #|      {
    #|        "dimension": "生きたプロジェクトドキュメント",
    #|        "xmatrix": "人と共同編集し、エージェントが作業の進行に合わせて更新するページ",
    #|        "competitor": "ペルソナチャットに併設されたドキュメント・カンバン・カレンダー"
    #|      },
    #|      {
    #|        "dimension": "モバイルとクロス OS 対応",
    #|        "xmatrix": "macOS・Windows・Linux・iPhone・iPad・Android・Web",
    #|        "competitor": "デスクトップ／Web 中心。モバイルは「coming soon」状態の未実装あり"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "招待制プレビュー期間中に、Cumora Cloud のマネージド Kubernetes Pod 側で推論コストを肩代わりしてもらうこと自体が目的である。",
    #|      "ローカルリポジトリから切り離されたゼロネットワークのサンドボックス内でペルソナ型チャットエージェントを動かしたい。"
    #|    ],
    #|    "switchWhen": [
    #|      "オフラインサンドボックスのエラーに悩まされず、本物のリポジトリ・依存パッケージ・テスト環境でそのままエージェントを動かしたい。",
    #|      "招待制プレビューではなく、今すぐオープンに使えて活発に更新されているワークスペースが必要。",
    #|      "GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail への承認制アクセスを 1 つの Space に統合したい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "ウェイトリストなしですぐ始める",
    #|        "detail": "無料の xMatrix Space を作成できます（3 名まで・エージェント無制限）。"
    #|      },
    #|      {
    #|        "title": "既存のローカルリポジトリとハーネスを登録する",
    #|        "detail": "Mac・Linux・Windows ホストで xmatrix agent add を実行し、コードがある実ディレクトリで Claude Code・Codex・Cursor を動かします。"
    #|      },
    #|      {
    #|        "title": "進行中の文脈を生きたページへ集約する",
    #|        "detail": "ペルソナチャットやカンバンボードに分散させる代わりに、決定事項・リリース状況・残タスクをページで最新に保ちます。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix も Cumora のようにローカルコーディングエージェントの外部通信を遮断しますか？",
    #|        "answer": "いいえ。エージェントは登録済みのローカル環境で通常の開発ネットワークのまま動くため、パッケージ導入や API ドキュメント参照、テスト実行が滞りません。連携アプリ経由の書き込みは、アプリごとに設定した権限に従います。"
    #|      },
    #|      {
    #|        "question": "xMatrix を試すのに招待コードは必要ですか？",
    #|        "answer": "いいえ。xMatrix はオープンなセルフサーブ形式で、3 名まで・エージェント無制限の無料プランからすぐ始められます。"
    #|      },
    #|      {
    #|        "question": "xMatrix はコード専用ですか？ドキュメントや運用業務の更新にも使えますか？",
    #|        "answer": "両方に対応します。リポジトリでコードを出荷するだけでなく、リリース計画・リサーチ・採用・インシデント対応・日常運用の生きたページもエージェントが最新化し続けます。"
    #|      }
    #|    ]
    #|  },
    #|  "t3-code": {
    #|    "metaDescription": "T3 Code の代替ツールをお探しですか？固有のユーザー ID、共有チャンネル（GitHub Discussions #27974）、生きたプロジェクトページ（#15858）、Space シークレット、プロバイダー間引き継ぎ（#15846）を xMatrix で実現。",
    #|    "headline": "T3 Code vs xMatrix",
    #|    "lead": "T3 Code は優れた無料の個人向けコーディングワークベンチですが、各環境が 1 アカウントに紐づき、共有の生きたプロジェクトページがなく、クォータが切れるとリセットか手動切り替えまで「Limited」で待ちます。xMatrix はチームに共有チャンネル、生きたページ、Space シークレット、そして複数マシン横断の 34 種類のコーディングエージェントを提供します。",
    #|    "productCaption": "xMatrix の画面：所有マシン全体で 34 種類のコーディングエージェントが協業し、チーム全員の生きたページを最新化し続ける本物のマルチプレイヤーチャンネル。",
    #|    "painPoints": [
    #|      {
    #|        "title": "本物のマルチプレイヤー ID も共有チームチャンネルもない",
    #|        "problem": "T3 Code は各環境を単一の T3 Connect アカウントに紐づけるため、ログ上の発言者は全員ただの「user」になり、ゲストリンクも 24 時間で失効して毎回ホストの承認が必要です。GitHub Discussions でのチーム対応要望（#27974、#12283、#27708）は未解決のままで、サードパーティフォークへ移るチームが出ています。",
    #|        "xmatrixAnswer": "xMatrix は最初から複数人＋複数エージェントの Space として設計されています。固有のユーザー ID、パブリック／プライベートチャンネル、執筆者付きのページ編集、依頼者への的確な通知を備えます。"
    #|      },
    #|      {
    #|        "title": "「Limited」で完全停止。プロバイダー間の自動クォータ引き継ぎがない",
    #|        "problem": "T3 Code で Claude や Codex が利用上限に達すると、リセットか手動切り替えまでスレッドが「Limited」で凍結します。GitHub Discussions での自動プロバイダーフェイルオーバー要望（#15846、#24453、#18949）は未実装であり、ラッパーのサブタスク消費による上限早期到達や誤った「Limited」表示も報告されています。",
    #|        "xmatrixAnswer": "xMatrix は登録ハーネス全体のプロバイダークォータ窓を監視し、上限に達したプロバイダー（例：Claude Code）から別の空きプロバイダー（例：Codex や Gemini）へ自動で作業を引き継いで前進を止めません。"
    #|      },
    #|      {
    #|        "title": "生きたプロジェクトページ、Space シークレット、運用コネクタがない",
    #|        "problem": "T3 Code はローカル差分やエミュレータに強い一方、共有プロジェクトメモリや生きたドキュメント（GitHub Discussions #15858）がなく、新規スレッドの既定は Full access、無料 T3 Connect トンネルも 3 台までで、運用系アプリの統制も範囲外です。",
    #|        "xmatrixAnswer": "xMatrix ではエージェントが完了した作業を生きたページに記録します。34 種類のハーネスで好きなだけマシンを接続でき、Space シークレットを保管し、Vercel・Cloudflare・Sentry・Gmail・Stripe など 40 以上の連携アプリを統制できます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "マルチプレイヤーと帰属表示",
    #|        "xmatrix": "本格的なチーム Space、個人ごとの ID、公開／非公開チャンネル、執筆者付き編集",
    #|        "competitor": "単一ユーザー環境。24 時間ゲストリンク（ベータ）のみ、チーム ID なし"
    #|      },
    #|      {
    #|        "dimension": "プロバイダーがクォータ上限に達したとき",
    #|        "xmatrix": "未コミット変更を保ったまま別プロバイダーへ自動引き継ぎ",
    #|        "competitor": "Limited で一時停止。手動切替かリセット待ちのみ"
    #|      },
    #|      {
    #|        "dimension": "プロジェクト状況と生きたドキュメント",
    #|        "xmatrix": "エージェントが最新化し人と共同編集する生きたページ",
    #|        "competitor": "スレッド単位の履歴のみ。プロジェクトメモリや生きた文書なし（GitHub Discussions #15858）"
    #|      },
    #|      {
    #|        "dimension": "標準の安全性と運用ガバナンス",
    #|        "xmatrix": "マシンのオーナーがハーネスごとに full / ask アクセスを選択。40 以上のアプリのアプリ別ポリシー + Space シークレット",
    #|        "competitor": "新規スレッドは既定で Full access。マシンローカル秘密情報、開発課題のみ"
    #|      },
    #|      {
    #|        "dimension": "対応エージェントとリモートマシン",
    #|        "xmatrix": "所有する macOS・Windows・Linux マシン全体で 34 種類のコーディングエージェント（+ --runtime）",
    #|        "competitor": "10 ハーネス + ACP。T3 Connect 無料枠は 3 台まで"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "完全に 1 人で開発しており、内蔵差分レビュー・チェックポイント巻き戻し・ブラウザプレビュー・iOS/Android シミュレータ付きの無料ローカル IDE を求めている。",
    #|      "1〜3 台のマシンでアカウントレスなローカル利用ができれば十分で、チームメイト・生きたドキュメント・コード以外のコネクタは不要。"
    #|    ],
    #|    "switchWhen": [
    #|      "2 名以上で明確な発言者・編集者の帰属と共有文脈を持ちながら、同じワークスペースでコーディングエージェントを使いたい。",
    #|      "Codex や Gemini の枠が余っているのに Claude の 5 時間／週間上限でスレッドが「Limited」のまま止まるのにうんざりしている。",
    #|      "何十本ものスレッドの成果を生きたページにまとめつつ、Vercel・Cloudflare・Linear・Sentry・Gmail も安全に連携したい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "既存のローカル CLI をそのまま使う（MCP 併用も可能）",
    #|        "detail": "T3 Code 用に導入済みのローカル Claude Code・Codex・Cursor・OpenCode・Grok・Antigravity CLI をそのまま xMatrix で利用できます。"
    #|      },
    #|      {
    #|        "title": "T3 Chat バンドルなしで 4 台以上のマシンを接続する",
    #|        "detail": "ノート PC・ビルドサーバー・自前サーバーを 1 つの Space へ直接登録し、余力のあるマシンとプロバイダーへ @auto で自動ルーティングさせます。"
    #|      },
    #|      {
    #|        "title": "プロジェクトごとに「生きたページ」を持たせる",
    #|        "detail": "新しいスレッドを開くたびに設計方針を説明し直すのをやめ、全ハーネスが共通で読むプロジェクトページに一度だけ記述します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "T3 Code が無料なのに、なぜ xMatrix Pro に課金する価値があるのですか？",
    #|        "answer": "1〜3 台のマシンで使う個人向け無料ワークベンチだけが目的なら T3 Code は素晴らしい選択です。チームが xMatrix を選ぶのは、本物のマルチプレイヤー Space、生きたプロジェクトページ、プロバイダー間の自動クォータ引き継ぎ、Space シークレット、40 以上の連携アプリ統制が必要だからです。"
    #|      },
    #|      {
    #|        "question": "Claude が上限に達したとき、xMatrix は自動で別プロバイダーへ切り替えますか？",
    #|        "answer": "はい。あるプロバイダーのクォータ窓が尽きると、単一ベンダーの複数アカウント規約違反ローテーションを行うのではなく、あなたが登録している別の空きハーネスへ自動的にルーティング・引き継ぎを行います。"
    #|      },
    #|      {
    #|        "question": "T3 Code と xMatrix を併用することもできますか？",
    #|        "answer": "はい。xMatrix はページの読み書きやチャンネル送信用の MCP サーバーを公開しており、同じローカルリポジトリをロックせずに併用できます。"
    #|      }
    #|    ]
    #|  },
    #|  "herdr": {
    #|    "metaDescription": "herdr（herdr-core）の代替ツールを評価中ですか？内蔵認証、チーム権限、ウェイトリストなしで今すぐ使えるクロスデバイス連携、アプリ別承認、生きたページを xMatrix で。",
    #|    "headline": "herdr vs xMatrix",
    #|    "lead": "herdr は人気 Rust 製 TUI マルチプレクサから herdr-core＋ネイティブアプリへと進化しましたが、破壊的なプロトコル変更や GUI ロックインへの Reddit 反発を招きつつ、複数ユーザー認証・承認・シークレット・本番クラウドリレーはまだ揃っていません。xMatrix は統制の効いた協業基盤を今すぐ提供します。",
    #|    "productCaption": "xMatrix の画面：無認証のプレビューソケットではなく、認証済み Space・Space シークレット・生きたページを備えたデスクトップ／Web／モバイル横断連携が今日から動きます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "認証、権限境界、承認フロー、シークレット管理が存在しない",
    #|        "problem": "herdr-core は明確に単一ユーザー向けローカルランタイムであり、ソケットに到達できる相手は事実上シェルアクセス権を得ます。ユーザーロール、操作承認、シークレット保管庫、定期・Webhook 自動化はいずれもありません。",
    #|        "xmatrixAnswer": "xMatrix はローカル実行の上に信頼境界を構築します。検証済みの人・エージェント ID、表示もチャット掲載もせずにコマンドへ渡す Space シークレット、アプリ別承認ポリシー、Norn 自動化を標準搭載しています。"
    #|      },
    #|      {
    #|        "title": "プロトコル変動、破壊的変更、TUI から GUI への転換に対する反発",
    #|        "problem": "herdr-core への書き直しで既存サードパーティクライアントが壊れ、v0.9.2 でペイングラフィックス API が削除されたほか、汎用 SSH TUI から専用クライアントへの移行に Reddit で反発が起きました。SSH stderr のペイン混入、macOS メインスレッド停止（os error 35）、systemd ユニット間の CLAUDE_CODE_* 環境変数リークも継続 Issue となっています。",
    #|        "xmatrixAnswer": "xMatrix はバージョン管理された Hub/CLI 互換契約と実行単位の明示的分離のもと、Web・デスクトップ・CLI・モバイルの一貫した体験を提供します。"
    #|      },
    #|      {
    #|        "title": "Herdr Cloud はまだウェイトリスト制で、ターミナルには生きたドキュメントが残らない",
    #|        "problem": "クロスデバイス暗号化リレー（Herdr Cloud）と公式モバイルアプリはウェイトリスト／開発中であり、仮に公開されても PTY マルチプレクサではあらゆる意思決定がターミナルのスクロールバックに埋もれます。",
    #|        "xmatrixAnswer": "macOS・Windows・Linux・iPhone・iPad・Android・Web間のクロスデバイス連携は今日すぐ機能し、エージェントが完了した作業を生きたページへ書き戻します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "ID とセキュリティ境界",
    #|        "xmatrix": "認証済み Space、メンバーロール、Space シークレット、アプリ別承認",
    #|        "competitor": "なし（ローカルソケットへのアクセス＝フルシェルアクセス）"
    #|      },
    #|      {
    #|        "dimension": "クロスデバイス連携とモバイル",
    #|        "xmatrix": "macOS・Windows・Linux・iPhone・iPad・Android・Webで今すぐ稼働",
    #|        "competitor": "現在は手動 SSH 構築。Herdr Cloud リレーはウェイトリスト"
    #|      },
    #|      {
    #|        "dimension": "作業成果の蓄積先",
    #|        "xmatrix": "エージェントが最新化する生きたページ + 検索可能なチャンネル",
    #|        "competitor": "永続 PTY スクロールバックペイン"
    #|      },
    #|      {
    #|        "dimension": "自動化と連携アプリ",
    #|        "xmatrix": "スケジュール＆イベント駆動 Norn プログラム + 40 以上の連携アプリ",
    #|        "competitor": "内蔵 cron、Webhook 自動化、アプリコネクタなし"
    #|      },
    #|      {
    #|        "dimension": "主な対象ユーザー",
    #|        "xmatrix": "複数エージェントと運用アプリを統括する個人開発者およびチーム",
    #|        "competitor": "PTY ランタイム上で独自構築したい単一ユーザー向けターミナル上級者"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "SSH 越しにカスタム端末 UI をスクリプト制御するため、生の JSON-RPC / OpenRPC ソケットを持つ Apache-2.0 ローカル PTY デーモンそのものがほしい。",
    #|      "完全に 1 人でターミナル完結の作業をしており、チーム共有・生きたページ・外部アプリ承認は一切不要。"
    #|    ],
    #|    "switchWhen": [
    #|      "Herdr Cloud のウェイトリストを待ったり SSH ProxyCommand のリークを調査したりせず、今すぐクロスデバイスのデスクトップ＆モバイル連携を使いたい。",
    #|      "Vercel・Cloudflare・Linear などの連携アプリを通じてエージェントが操作する前に、本格的な認証・Space シークレット・人間の承認を挟みたい。",
    #|      "永続 PTY ペインを探し回る代わりに、プロジェクト状況を常に最新のページで把握したい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "既存ツールと並べて xMatrix CLI をインストールする",
    #|        "detail": "手動 SSH トンネル構築なしで、コマンド 1 つで macOS・Linux・Windows マシンを登録できます。"
    #|      },
    #|      {
    #|        "title": "コーディングハーネスを一度登録する",
    #|        "detail": "xmatrix agent add で Claude Code・Codex・Cursor・Gemini・OpenCode を追加します。既存の契約はそのままローカルに残ります。"
    #|      },
    #|      {
    #|        "title": "定常的な進捗把握を生きたページへ移す",
    #|        "detail": "進行中プロジェクトのページを作り、定期・イベント駆動ルーチンでエージェントに最新化させます。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "ブラウザやノート PC の蓋を閉じてもエージェント実行は続きますか？",
    #|        "answer": "はい。デスクトップ、Mac Studio、Linux VPS などスリープせずに稼働しているマシン上の実行はデーモン上で継続し、再接続時に Web・デスクトップ・モバイルへ結果が同期されます。"
    #|      },
    #|      {
    #|        "question": "ローカル PTY ソケットを公開する方式と比べて、xMatrix はどこが安全ですか？",
    #|        "answer": "xMatrix はサーバー側で Space 認証とメンバー権限を強制し、マシン登録と Space アクセスを分離し、xmatrix secret exec でシークレットを表示せずにコマンドへ渡し、外部 SaaS 操作を Read only / Ask first の権限で統制します。"
    #|      },
    #|      {
    #|        "question": "ターミナルから xMatrix を操作することもできますか？",
    #|        "answer": "はい。ネイティブ Rust 製 CLI（xmatrix）を使えば、人間もエージェントもシェルから直接ページの閲覧、メッセージ送信、実行診断、承認制コネクタ実行を行えます。"
    #|      }
    #|    ]
    #|  },
    #|  "seedmux": {
    #|    "metaDescription": "Seedmux の代替ツールをお探しですか？macOS＋iPhone ロックイン、クローズドソース、スマホ起動の YOLO 既定設定を脱し、macOS・Windows・Linux・Android・iOS 対応の xMatrix へ。",
    #|    "headline": "Seedmux vs xMatrix",
    #|    "lead": "Seedmux は洗練された Ghostty + tmux 製 macOS 端末と iPhone コンパニオンを組み合わせていますが、クローズドソースで Mac 専用・単一ユーザー向けであり、スマホ起動セッションが既定で YOLO モードになります。xMatrix は macOS・Windows・Linux・Android・iOS を横断する複数マシン協業、チーム Space、生きたページを提供します。",
    #|    "productCaption": "xMatrix の画面：承認制のアプリ統制と、各マシンのオーナーが選んだハーネスのアクセス設定を備えたまま、macOS・Windows・Linux・iPhone・iPad・Android・Web で 1 つのワークスペースを共有します。",
    #|    "painPoints": [
    #|      {
    #|        "title": "macOS＋iPhone ロックインにより Windows・Linux・Android が置き去りになる",
    #|        "problem": "Seedmux はノッチ通知に依存したネイティブ macOS アプリと（Seedmux Pro 向けの）iPhone コンパニオン専用です。Windows や Linux のネイティブデスクトップアプリも、Web ワークスペースも、Android アプリもありません。",
    #|        "xmatrixAnswer": "xMatrix は macOS・Windows・Linux・iPhone・iPad・Android・Webで動作し、あなたやチームメイトが使うあらゆるマシンとスマホが同じ Space に参加できます。"
    #|      },
    #|      {
    #|        "title": "単一ユーザー向け端末ペインと、モバイルでの YOLO デフォルト設定",
    #|        "problem": "Seedmux にはチームチャンネルも共有ロールも Space シークレットもなく、iPhone コンパニオンから開始したセッションは既定で YOLO 権限になります。また携帯回線や企業ファイアウォール越しのリレーでは承認遅延も起きやすくなります。",
    #|        "xmatrixAnswer": "xMatrix はどのデバイスから作業を始めても同じルールを適用します。各ハーネスはマシンのオーナーが確認した full / ask-first のアクセスで動き、連携アプリは Read only / Ask first / Read and write の権限に従い、Space シークレットはチャットに出ず、Ask first の操作は Space 管理者が共有チャンネルで承認します。"
    #|      },
    #|      {
    #|        "title": "壊れやすい CLI 状態スクレイピングと、残らないプロジェクトドキュメント",
    #|        "problem": "tmux 経由でローカル CLI ペインをラップする方式のため、CLI のアップデートや認証トークン失効でペイン状態検知が止まることがあり、多ペイン同時実行は MacBook の RAM を圧迫し、成果もスクロールバックに消えていきます。",
    #|        "xmatrixAnswer": "xMatrix は明示的なライフサイクル状態を持つ構造化ハーネスアダプタを採用し、接続マシン全体へ作業を分散して、完了した成果を生きたページへ蓄積します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "対応プラットフォーム",
    #|        "xmatrix": "macOS・Windows・Linux・iPhone・iPad・Android・Web",
    #|        "competitor": "macOS＋iPhone コンパニオンのみ（Linux ホストへは SSH/リレー経由）"
    #|      },
    #|      {
    #|        "dimension": "チームコラボレーション",
    #|        "xmatrix": "複数人＋複数エージェントチャンネルと共同編集の生きたページ",
    #|        "competitor": "単一ユーザー端末のみ。共有チームチャンネルやドキュメントなし"
    #|      },
    #|      {
    #|        "dimension": "モバイルの安全既定値",
    #|        "xmatrix": "マシンのオーナーが確認したハーネスのアクセス（full / ask）+ どのデバイスからでも同じアプリ別ポリシー",
    #|        "competitor": "スマホ起動セッションは既定で YOLO モード"
    #|      },
    #|      {
    #|        "dimension": "ソースの透明性",
    #|        "xmatrix": "FSL-1.1-ALv2 でソース公開",
    #|        "competitor": "クローズドソースのバイナリ配布"
    #|      },
    #|      {
    #|        "dimension": "外部運用アプリ",
    #|        "xmatrix": "40 以上の連携アプリ（GitHub、Linear、Vercel、Cloudflare、Sentry、Gmail、Stripe など）",
    #|        "competitor": "端末の CLI コマンドのみ。SaaS コネクタ承認レイヤーなし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "Ghostty の描画、tmux ペイン分割、MacBook ノッチポップアップそのものを重視する個人 macOS＋iPhone ターミナル愛好家である。"
    #|    ],
    #|    "switchWhen": [
    #|      "Windows・Linux・Android を使っている、またはそれらを使うチームメイトと協業している。",
    #|      "各マシンのオーナーがハーネスごとに full / ask-first のアクセスを明示的に選んだうえで、スマホから操作したい。",
    #|      "一時的な端末ペインではなく、意思決定と進捗を生きたページとして残したい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "既存の CLI ツールとサブスクリプションをそのまま使う",
    #|        "detail": "Mac と Linux ホストに xMatrix をインストールし、xmatrix agent add で 34 種類のコーディングエージェント（Claude Code・Codex・Grok・OpenCode・Kimi など）を追加します。"
    #|      },
    #|      {
    #|        "title": "独自リレーを建てずに Web・デスクトップ・モバイルを使う",
    #|        "detail": "任意のブラウザ、デスクトップアプリ、iPhone・iPad・Android アプリから進捗追跡と承認を行えます。"
    #|      },
    #|      {
    #|        "title": "ワーカー出力を生きたページに集約する",
    #|        "detail": "ワーカーペインのレシートを手動で巡回する代わりに、各エージェントがプロジェクトページの担当セクションを更新します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix にも Seedmux のワーカーのような構造化されたタスクレシートはありますか？",
    #|        "answer": "はい。エージェントへ送られるすべてのプログラムリクエストは型付き応答（typed reply）で完了し、明示的なライフサイクル状態や更新内容がチャンネルとリンク先ページへ直接反映されます。"
    #|      },
    #|      {
    #|        "question": "MacBook と一緒に Linux サーバーも接続できますか？",
    #|        "answer": "はい。Linux・macOS・Windows マシンにネイティブの xMatrix デーモンを入れれば、すべてが Space 内の統合された Agents マトリクスに表示されます。"
    #|      },
    #|      {
    #|        "question": "xMatrix はオープンソースですか、それともクローズドソースですか？",
    #|        "answer": "クローズドソースの Seedmux と異なり、xMatrix は GitHub（LambdaLabsHQ/xmatrix）上で FSL-1.1-ALv2 ライセンスのもとソース公開されています。"
    #|      }
    #|    ]
    #|  },
    #|  "linear": {
    #|    "alsoKnownAs": "Linear Coding Sessions & Loops",
    #|    "metaTitle": "Linear Agents 代替 (2026)：Linear vs xMatrix",
    #|    "metaDescription": "Linear Agents の代替ツールを比較中ですか？12 か月失効のプリペイドクレジット、クラウド専用チケット実行、Enterprise 限定監査ログを避け、ローカル実行・ライブチャンネル・生きたページの xMatrix へ。",
    #|    "eyebrow": "Linear Agents 代替 · Linear vs xMatrix",
    #|    "headline": "Linear Agents vs xMatrix",
    #|    "lead": "Linear は卓越した課題管理ツールであり、Linear Agents は要件が明確な Issue をクラウドサンドボックスの PR に変えられます（20 分ごとに $0.25＋12 か月で失効する別建てプリペイド残高からのトークン課金）。課題管理は Linear に残したまま xMatrix と連携すれば、自分のマシン上で 34 種類のコーディングエージェントをライブチャンネルと生きたページで運用できます。",
    #|    "productCaption": "xMatrix の画面：Linear を連携したまま、サンドボックス従量課金や失効するプリペイド残高なしで、ローカルの Claude Code や Codex をライブチャンネルで動かせます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "12 か月で失効し返金不可の別建てプリペイドクレジット財布",
    #|        "problem": "Basic（$10/席）や Loops に必須の Business（$16/席）に加え、Linear Coding Sessions には別建ての USD プリペイド残高（最低 $10、12 か月で失効、返金不可）のチャージが必要で、トークン代に加えて 20 分ごとに $0.25 のサンドボックス料金がかかります。曖昧なチケットでリトライが続くとクレジットが急速に消えます。",
    #|        "xmatrixAnswer": "xMatrix はすでに契約している Claude Code・Codex・Cursor サブスクリプションを使って自分のマシン上でエージェントを実行するため、サンドボックスの時間課金も失効するプリペイド残高もありません。"
    #|      },
    #|      {
    #|        "title": "すべてがチケット前提。ライブな複数エージェントチャンネルもローカルマシン統括もない",
    #|        "problem": "Linear Agents は範囲が明確な Issue をクラウドサンドボックスで片付けるのには向いていますが、手元の MacBook・Linux ビルド機・Windows マシンにまたがるエージェント統括や、複数ハーネスを同時に舵取りするリアルタイム共有チャンネルはありません。",
    #|        "xmatrixAnswer": "xMatrix は人と複数のローカルハーネスがリアルタイムで協業するライブチャンネルを提供し、その結果を生きたページへ直接反映します。"
    #|      },
    #|      {
    #|        "title": "コード操作ごとの承認がなく、エージェント監査ログも薄い",
    #|        "problem": "Linear の監査ログは Enterprise プラン限定であり、個別エージェントの細かい操作までは記録されません。Cloudflare・Vercel・Gmail・Sentry・Stripe を横断するアプリ別承認ゲートもありません。",
    #|        "xmatrixAnswer": "xMatrix は全プランで会話・実行トレース、Space シークレット、さらに Linear 自身を含む 40 以上の連携アプリに対するアプリ別ポリシーを提供します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "コーディングエージェントの実行場所",
    #|        "xmatrix": "自分の macOS・Windows・Linux マシン（ノート PC・デスクトップ・自前サーバー）",
    #|        "competitor": "Linear のクラウドサンドボックス（$0.25/20 分）または外部ベンダークラウド"
    #|      },
    #|      {
    #|        "dimension": "エージェント課金モデル",
    #|        "xmatrix": "34 種類のコーディングエージェントで既存契約持ち込み。Pro は人 1 席あたり月額 $10（年払い $8）",
    #|        "competitor": "席料金（$10〜$16/月）+ 別建てプリペイドクレジット（12 か月失効・返金不可）"
    #|      },
    #|      {
    #|        "dimension": "得意な仕事のタイプ",
    #|        "xmatrix": "ライブチャンネル・生きたページ・運用から始まる作業（Linear と直接連携）",
    #|        "competitor": "クラウド PR へ流せる明確にスコープ定義された Issue チケット"
    #|      },
    #|      {
    #|        "dimension": "ガバナンスと監査性",
    #|        "xmatrix": "全プランで 40 以上のアプリ横断のアプリ別ポリシー + Space シークレット",
    #|        "competitor": "チーム単位のエージェント ON/OFF。監査ログは Enterprise 限定かつ操作粒度なし"
    #|      },
    #|      {
    #|        "dimension": "Linear と併用できるか？",
    #|        "xmatrix": "ネイティブ Linear コネクタで xMatrix エージェントが Linear Issue を読み書き可能",
    #|        "competitor": "Issue 中心。外部エージェントは Agent Interaction API で接続"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "ワークフローが完全に「明確な単体チケット → PR」だけで完結しており、ローカルマシンのセットアップを一切したくない。",
    #|      "すでに Linear Business で業務が完結しており、たまに Linear Issue 上でクラウド Loops を回す程度で十分。"
    #|    ],
    #|    "switchWhen": [
    #|      "20 分ごとのサンドボックス料金や失効プリペイド残高を気にせず、既存の Claude Code / Codex 契約を自分のハードウェアで活かしたい。",
    #|      "チケットだけでなく、設計・リリース・運用のためのライブ複数エージェントチャンネルと生きたページが必要。",
    #|      "Linear、GitHub、Vercel、Cloudflare、Sentry、Gmail を横断するアプリ別承認と Space シークレットを使いたい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "Linear は課題管理として残したまま xMatrix に接続する",
    #|        "detail": "Linear を捨て去る必要はありません。xMatrix に Linear アプリを連携すれば、ローカルエージェントが Issue を読み、PR を出し、ステータスを同期します。"
    #|      },
    #|      {
    #|        "title": "手元のマシンとハーネスを登録する",
    #|        "detail": "クラウドサンドボックス料金なしで、自分のワークステーション上の Claude Code・Codex・Cursor・Gemini を実行します。"
    #|      },
    #|      {
    #|        "title": "プロジェクトの最新情報を生きたページで維持する",
    #|        "detail": "各ワークストリームにページを紐づけ、チケットコメントの外側でも設計決定・リリース状況・ブロッカーを一目で読めるようにします。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix を使うために Linear をやめる必要はありますか？",
    #|        "answer": "いいえ。xMatrix にはネイティブの Linear コネクタがあるため、Issue 管理は Linear に残したまま、複数エージェント実行・生きたページ・承認制運用ワークフローを xMatrix で回せます。"
    #|      },
    #|      {
    #|        "question": "Linear の Coding Sessions で BYOK を使えば済むのでは？",
    #|        "answer": "BYOK を使っても、Linear Coding Sessions は失効するプリペイドクレジットから 20 分 $0.25 が課金されるクラウドサンドボックス専用であり、ローカルマシンの統括や Linear 以外の運用コネクタ制御はできません。"
    #|      },
    #|      {
    #|        "question": "xMatrix では Loops のような定期自動化に追加料金がかかりますか？",
    #|        "answer": "いいえ。スケジュールおよびイベント駆動の Norn ルーチンは xMatrix のページに標準内蔵されており、既存のプランクレジット内で使えます。上位 Business プランへのアップグレードは不要です。"
    #|      }
    #|    ]
    #|  },
    #|  "notion": {
    #|    "alsoKnownAs": "Notion AI & External Agents",
    #|    "metaTitle": "Notion Custom Agents 代替 (2026)：Notion vs xMatrix",
    #|    "metaDescription": "Notion Custom Agents の代替ツールをお探しですか？月額 $20〜$24 の Business 壁、3 つのクレジット財布、作成者枯渇による途中停止、モバイル制限を解消する xMatrix の生きたページ。",
    #|    "eyebrow": "Notion Custom Agents 代替 · Notion vs xMatrix",
    #|    "headline": "Notion vs xMatrix",
    #|    "lead": "Notion Custom Agents は $20〜$24/席の Business ペイウォールと複雑な 3 種類のクレジット財布の奥にあり、共有エージェントを使うと作成者個人の Select クレジットを消費して途中で停止します。xMatrix では 34 種類のコーディングエージェントが実リポジトリで出荷しながら生きたページを更新し、クレジットは Space ごとに 1 つの共有プールから使われます。",
    #|    "productCaption": "xMatrix の画面：エージェントが実際のリポジトリで動き、チャンネルでチームと話し、生きたページを最新化。Space 共通プールとフルモバイル対応でストレスなく使えます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "3 種類のクレジット財布と、作成者の残高枯渇による途中停止",
    #|        "problem": "Notion は AI 利用枠を個人の Standard クレジット（1,500/月）、個人の Select クレジット（500/月、Custom Agents に必須）、管理者購入の Workspace Notion Credits（$10/1,000）の 3 つに分割しています。個人残高はプールも繰越もできず、チームメイトが共有エージェントを動かすと既定で作成者個人の Select 枠を消費し、0 になった瞬間にタスク途中で止まります。",
    #|        "xmatrixAnswer": "xMatrix Pro は 1 人あたり月額 $10（年払いで $8/月）です。1 席ごとに月 5,000 クレジットが Space 共有の 1 つのプールに加算され、エージェントとアプリの書き込みで消費されます（人の書き込みは無料）。使い切った後は、オーナーが購入するパック（5,000 クレジットで $10）と 1 席あたり 2,500 の猶予枠が続きます。LLM トークンの転売は一切ありません。"
    #|      },
    #|      {
    #|        "title": "ローカルマシン実行、クロスデバイス連携、リアルタイムエージェントチャンネルがない",
    #|        "problem": "Notion は文書を手作業の場として扱い、コーディングは外部クラウド API（アルファ版）へ委譲します。手元のノート PC やビルドサーバーで Claude Code や Codex を直接動かせず、Space シークレットも複数人＋複数エージェントのライブチャンネルもありません。",
    #|        "xmatrixAnswer": "xMatrix ではチャンネルで話すだけで macOS・Windows・Linux 上の実リポジトリでエージェントが動き、エージェントが開発作業の流れの中で生きたページを更新します。"
    #|      },
    #|      {
    #|        "title": "モバイルでは共有 Custom Agents の作成はおろか実行すらできない",
    #|        "problem": "Notion モバイルアプリでは Custom Agents を作成できず、実行できるのも自分が個人所有するエージェントだけに限られるため、外出先のチームメイトは共有エージェントを使えません。",
    #|        "xmatrixAnswer": "xMatrix のメンバーは Web・デスクトップアプリ・iPhone・iPad・Android アプリからページを閲覧し、Space のエージェントを呼び出せます。Ask first のコネクタ操作も Space 管理者がそこから承認できます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "料金とクレジット体系",
    #|        "xmatrix": "Free（累計 500 書き込み）+ Pro 月額 $10/席（年払い $8）。Space 全体で共有する単一枠",
    #|        "competitor": "Business 月額 $20〜$24/席 + 3 種類の別財布（Standard、Select、Workspace $10/1,000）"
    #|      },
    #|      {
    #|        "dimension": "エージェントの実行場所",
    #|        "xmatrix": "自分の macOS・Windows・Linux マシン上で 34 種類のコーディングエージェントを直接実行",
    #|        "competitor": "Notion クラウドブラウザ／VM。コーディングは外部ベンダークラウドへ委譲"
    #|      },
    #|      {
    #|        "dimension": "ドキュメントの鮮度維持",
    #|        "xmatrix": "実作業を行うコーディングエージェントが出荷と同時にページを更新（提案モード・帰属表示あり）",
    #|        "competitor": "人間がエージェント／トリガーを呼んでブロック編集（提案モード・帰属表示あり）"
    #|      },
    #|      {
    #|        "dimension": "モバイルでのチーム利用",
    #|        "xmatrix": "モバイルでもチャンネル・ページ・エージェント呼び出しを利用可能。Space 管理者は承認もモバイルから実行可能",
    #|        "competitor": "モバイルで Custom Agents を作成不可。チーム共有エージェントも実行不可"
    #|      },
    #|      {
    #|        "dimension": "シークレットと開発連携",
    #|        "xmatrix": "Space シークレット保管庫 + 40 以上の連携アプリ（Notion 自身も含む）",
    #|        "competitor": "CLI 実行向けの Space 単位シークレット保管庫なし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "非エンジニア部門を含め、リレーショナル Notion データベース、CRM テーブル、リッチな文書フォーマット運用が会社の中核になっている。"
    #|    ],
    #|    "switchWhen": [
    #|      "Standard・Select・Workspace の 3 種類のクレジット管理や、作成者 1 人の個人枠枯渇で共有エージェントが止まるトラブルから解放されたい。",
    #|      "現実からズレていく Wiki ではなく、実リポジトリで動くコーディングエージェントが、作業しながらプロジェクトページを維持する仕組みがほしい。",
    #|      "エンジニアがモバイルからも共有エージェント・Space シークレット・承認制デプロイ／運用コネクタを使えるようにしたい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "一夜で全移行せず、まず Notion を連携する",
    #|        "detail": "xMatrix にはネイティブの Notion コネクタがあるため、既存の Notion 仕様書を参照しながら生きた開発ステータスだけを xMatrix ページで運用できます。"
    #|      },
    #|      {
    #|        "title": "変化の激しいプロジェクト情報から xMatrix ページへ移す",
    #|        "detail": "Notion で最も早く陳腐化しやすいリリーストラッキング、設計判断、インシデント手順書から始めましょう。"
    #|      },
    #|      {
    #|        "title": "スケジュール・イベント駆動の Norn ルーチンを埋め込む",
    #|        "detail": "各ページ内にルーチンを直接組み込み、Notion Select クレジットを消費せずに GitHub や Sentry・定期実行でページを最新化します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "既存の Notion ワークスペースと xMatrix を連携できますか？",
    #|        "answer": "はい。xMatrix には Read only / Ask first / Read & write を設定できるネイティブ Notion コネクタが組み込まれています。"
    #|      },
    #|      {
    #|        "question": "自分が設定したエージェントをチームメイトが使うと追加課金されますか？",
    #|        "answer": "いいえ。xMatrix Pro では 1 人席あたり月 5,000 エージェントクレジットが Space 全体でプールされるため、作成者個人のクレジット財布がボトルネックになることはありません。"
    #|      },
    #|      {
    #|        "question": "同じ xMatrix ページを人間とエージェントが同時に編集するとどうなりますか？",
    #|        "answer": "ロックはかかりません。ライブで共同執筆しているエージェントは、あなたが入力中の段落には手を出さず、エージェントが書いている箇所をあなたが編集した時点で停止します。CLI から編集しているエージェントの変更があなたの編集と重なった場合、その変更は拒否され、エージェントは最新のテキストを受け取って統合し直します。"
    #|      }
    #|    ]
    #|  },
    #|  "slack-code": {
    #|    "alsoKnownAs": "Slack Code API",
    #|    "metaTitle": "Slack Code 代替 (2026)：15件API制限のない xMatrix",
    #|    "metaDescription": "Slack Code の代替ツールをお探しですか？非 Marketplace アプリに対する 1 req/分・15 件履歴制限、Free の 90 日制限、エージェント実行基盤不在を解決する xMatrix。",
    #|    "headline": "Slack Code vs xMatrix",
    #|    "lead": "Slack Code API は Slack 内にタスクチャンネルと差分プレビューを追加しますが、Slack 本体はあくまでチャット UI であり、エージェント実行基盤も生きたドキュメントもなく、非 Marketplace アプリには厳しい API 制限（履歴エンドポイント 1 リクエスト/分・最大 15 件）が課されています。Slack コネクタで Slack と連携したまま、自分のマシン上で 34 種類のコーディングエージェントを動かし、決定事項を生きたページに残せます。",
    #|    "productCaption": "xMatrix の画面：15 件 API 制限のないフル文脈アクセスを備え、自分のマシンと生きたページに支えられたネイティブな複数人＋複数エージェントチャンネル。",
    #|    "painPoints": [
    #|      {
    #|        "title": "厳しい Slack API 制限がカスタムコーディングエージェントから文脈を奪う",
    #|        "problem": "Slack は非 Marketplace アプリの conversations.history と conversations.replies を 1 分あたり 1 リクエスト・1 リクエスト最大 15 件へ厳格化し、カスタムエージェントの文脈取得を大幅に制限して開発者から AI 囲い込みとの反発を招きました。さらに Free ワークスペースでは 90 日で履歴が消えます。",
    #|        "xmatrixAnswer": "xMatrix はエージェント前提で設計されているため、チャンネル全履歴の参照やページのアウトライン／セクション単位の読み込みを標準提供し、自分の Space に 15 件制限のような人工的な壁はありません。"
    #|      },
    #|      {
    #|        "title": "Slack はチャット UI に過ぎず、実行基盤・マシン間ルーティング・Space シークレットがない",
    #|        "problem": "Slack Code は差分やパートナーエージェントの進捗を表示できても、パートナーエージェントを別途契約するか、マシンランナー・デーモン・クォータ引き継ぎ・シークレット注入を自前で構築・運用する必要があります。",
    #|        "xmatrixAnswer": "xMatrix は実行協調スタック一式を標準提供します。macOS・Windows・Linux マシンを一度登録すれば、Claude Code・Codex・Cursor・Gemini 横断のルーティングとクリーンな Space シークレット注入が即座に使えます。"
    #|      },
    #|      {
    #|        "title": "ナレッジが流れ去る Slack チャンネルに埋もれて死ぬ",
    #|        "problem": "タスクチャンネルを作っても Slack には生きたプロジェクトドキュメント層がないため、数百件のメッセージの下に意思決定が沈み、新しいメンバーやエージェントは毎回「今も有効な決定」を推測する羽目になります。",
    #|        "xmatrixAnswer": "xMatrix のチャンネルは生きたページとリンクしており、エージェントが現在状態をその場で書き換えるため、ページを読めばプロジェクトの現在地がわかります。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "エージェントの文脈取得と API 制限",
    #|        "xmatrix": "ネイティブな全履歴チャンネル読み取り + 構造化ページのアウトライン／セクション読み取り",
    #|        "competitor": "非 Marketplace アプリの履歴／返信は 1 req/分・15 件上限。Free は 90 日制限"
    #|      },
    #|      {
    #|        "dimension": "実行ランタイム",
    #|        "xmatrix": "34 種類のコーディングエージェント（+ --runtime）に対応する内蔵クロスデバイスデーモン",
    #|        "competitor": "チャット UI のみ。別途パートナーエージェント契約か自前ホスティングが必要"
    #|      },
    #|      {
    #|        "dimension": "プロジェクトの最新状態",
    #|        "xmatrix": "作業完了に合わせてエージェントが更新する生きたページ",
    #|        "competitor": "流れ去るチャット履歴とアーカイブされたタスクチャンネル"
    #|      },
    #|      {
    #|        "dimension": "統制された連携アプリとシークレット",
    #|        "xmatrix": "Space シークレット + アプリ別ポリシー付き 40 以上の連携アプリ",
    #|        "competitor": "内蔵のエージェントシークレット保管庫やアプリ横断の実行ガバナンスなし"
    #|      },
    #|      {
    #|        "dimension": "Slack と併用できるか？",
    #|        "xmatrix": "ネイティブ Slack コネクタで Slack のメッセージをチャンネルに取り込み、エージェントは権限設定に従って Slack へ投稿",
    #|        "competitor": "Slack 内部に完全閉鎖"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "会社全体が Slack から絶対に離れられない方針で、有料の Marketplace パートナーエージェントが既存 Slack スレッドに差分を貼るだけで十分である。"
    #|    ],
    #|    "switchWhen": [
    #|      "Slack の 1 req/分・15 件の履歴 API 制限がカスタムエージェントワークフローを壊している。",
    #|      "自前の接着インフラを作らずに、Claude Code・Codex・Cursor を複数マシンで動かせる即戦力ランナーがほしい。",
    #|      "Slack のスクロールバックに消えるのではなく、意思決定を生きたページへ蓄積したい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "全社連絡は Slack に残し、xMatrix へ接続する",
    #|        "detail": "xMatrix のネイティブ Slack コネクタを Ask first または Read only で接続すれば、非エンジニアとの接点を切らずに開発実務を構造化できます。"
    #|      },
    #|      {
    #|        "title": "マルチエージェント開発チャンネルを xMatrix へ移す",
    #|        "detail": "マシンを登録し、フル文脈が使える xMatrix チャンネル上で Claude Code・Codex・Cursor を直接動かします。"
    #|      },
    #|      {
    #|        "title": "Slack のピン留めメッセージを生きたページへ昇格させる",
    #|        "detail": "古びたピン留めやブックマークを、作業の進行に合わせてエージェントが更新するページに置き換えます。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix から既存の Slack ワークスペースへ投稿・連携できますか？",
    #|        "answer": "はい。xMatrix にはアプリ別の Read only / Ask first / Read & write を設定できるネイティブ Slack コネクタが含まれています。"
    #|      },
    #|      {
    #|        "question": "xMatrix では自分のエージェントが読めるチャンネル履歴に制限がありますか？",
    #|        "answer": "いいえ。エージェントは会話履歴とリンクされた生きたページを直接読めるため、非 Marketplace 向けの 15 件 API 壁のような制限はありません。"
    #|      },
    #|      {
    #|        "question": "Slack＋パートナーコーディングエージェントと比べて xMatrix の料金はどうですか？",
    #|        "answer": "Slack 席料にパートナーエージェント契約を積み上げる代わりに、xMatrix Pro は人 1 席あたり月額 $10（年払い $8/月）で、既存の CLI サブスクリプションを使ったエージェントを無制限に動かせます。"
    #|      }
    #|    ]
    #|  },
    #|  "nowledge-mem": {
    #|    "metaDescription": "Nowledge Mem の代替ツールを比較中ですか？チャットから記憶の断片を推測抽出するだけでなく、複数マシンでコーディングエージェントを実行し公式な生きたページを最新化する xMatrix。",
    #|    "headline": "Nowledge Mem vs xMatrix",
    #|    "lead": "Nowledge Mem は AI ツール横断の巧みなローカルグラフ／ベクトル記憶層を作りますが、あくまで受動的なメモリ保管庫であり、過去チャットから事実を推測するだけでコーディングエージェント実行も外部ツール統制もできず、Team ワークスペースもプライベートベータのままです。xMatrix では作業を行う実行自身が公式な生きたページを書き、チーム全員で今日から共有できます。",
    #|    "productCaption": "xMatrix の画面：過去チャットから記憶を受動推測するのではなく、実際に仕事を出荷するコーディングエージェント自身がチーム全体の生きたプロジェクトページを正確に保ちます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "推測で抽出した記憶断片か、作業主体が更新する公式プロジェクトページか",
    #|        "problem": "Nowledge Mem はチャットを裏で観察し、30 日減衰や矛盾キューを伴う Trace → Unit → Crystal の記憶グラフを推定構築します。PR マージやデプロイで開発の事実が変わったとき、確率的な記憶抽出は公式記録からどうしてもズレが生じます。",
    #|        "xmatrixAnswer": "xMatrix では、PR をマージしたり検証を完了したまさにそのエージェント実行が、プロジェクトの生きたページをその場で書き換えます。提案モード、段落ごとの帰属表示、リビジョン履歴を備え、人もエージェントも同じ公式記録を読みます。"
    #|      },
    #|      {
    #|        "title": "エージェント統括、チームチャンネル、複数マシン実行がない",
    #|        "problem": "Nowledge Mem はコーディングエージェントを起動せず、共有チャンネルで複数メンバーを調整することも、マシン間で作業をルーティングすることもできません。別途ランナー、トンネル、MCP 設定を継ぎ接ぎする必要があります。",
    #|        "xmatrixAnswer": "xMatrix は協調レイヤー全体を一つのプロダクトに統合しています。共有チャンネル、34 種類のコーディングエージェントを横断する複数マシンルーティング、アウトライン／セクション単位の段階的ページ読み込み、生きたページが最初から揃っています。"
    #|      },
    #|      {
    #|        "title": "プライベートベータのままのチーム同期と、運用ガバナンスの欠如",
    #|        "problem": "Nowledge Mem Team は依然プライベートベータで、ローカル構成には macOS 15+ と手動の MCP／プロキシ配線が必要であり、本番ツール向けの Space シークレットやアプリ別承認ゲートもありません。",
    #|        "xmatrixAnswer": "xMatrix の Space は macOS・Windows・Linux・iPhone・iPad・Android・Webで今すぐセルフサーブ利用でき、Space シークレットと 40 以上の連携アプリに対するアプリ別ポリシーを備えます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "中核の役割",
    #|        "xmatrix": "共有チャンネルでマルチエージェント作業を実行し、生きたページを最新化",
    #|        "competitor": "ツール横断の会話記憶を抽出・索引化・検索"
    #|      },
    #|      {
    #|        "dimension": "唯一の正解ソース（Source of Truth）",
    #|        "xmatrix": "稼働中の実行が直接書き換える公式な生きた Markdown ページ",
    #|        "competitor": "30 日減衰のある推定グラフ／ベクトル Crystal（LLM Wiki は派生ビュー）"
    #|      },
    #|      {
    #|        "dimension": "チーム利用の提供状況",
    #|        "xmatrix": "Free（累計 500 書き込み）・Pro チーム Space を今すぐセルフサーブで利用可能",
    #|        "competitor": "個人ローカルアプリ GA、Cloud パブリックベータ、Team ワークスペースはプライベートベータ"
    #|      },
    #|      {
    #|        "dimension": "エージェント実行",
    #|        "xmatrix": "自分のマシン横断で 34 種類のコーディングエージェント（+ --runtime）を起動・ルーティング",
    #|        "competitor": "コーディングエージェントの実行やルーティングは非対応"
    #|      },
    #|      {
    #|        "dimension": "シークレットと外部アプリ",
    #|        "xmatrix": "Space シークレット + アプリ別ポリシー付き 40 以上の連携アプリ",
    #|        "competitor": "Team にホスト型 Slack 接続あり。運用コネクタ承認基盤なし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "コード実行のやり方は変えず、Web 版 ChatGPT・Claude Web・Cursor 横断の個人用オフライン記憶グラフだけを作りたい。"
    #|    ],
    #|    "switchWhen": [
    #|      "過去ログから事実を推測するバックグラウンド抽出器ではなく、実作業を行うエージェント自身が公式なプロジェクトページを維持してほしい。",
    #|      "プライベートベータを待たず、複数マシンでのエージェント実行と 40 以上の連携アプリ統制を備えたチーム Space を今日から使いたい。",
    #|      "macOS・Windows・Linux・Android・Web 間で手動のローカルプロキシ／トンネル配線をなくしたい。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "永続的な知見を生きた xMatrix ページへ昇格させる",
    #|        "detail": "重要な意思決定や設計メモ（OKF / Markdown エクスポートを含む）をプロジェクト別の xMatrix ページへ整理します。"
    #|      },
    #|      {
    #|        "title": "コーディングハーネスを一度接続する",
    #|        "detail": "Claude Code・Codex・Cursor・Gemini を xMatrix に登録すれば、各実行が必要なページアウトライン／セクションだけを読み、更新を書き戻します。"
    #|      },
    #|      {
    #|        "title": "Norn ルーチンでページの鮮度を定期維持する",
    #|        "detail": "待機チャットログにバックグラウンド LLM 抽出トークンを費やす代わりに、エージェントがスケジュールに沿ってメトリクスやリリースノート、ブロッカーを更新します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "ベクトルデータベースなしで、エージェントが文脈を読みすぎるのをどう防いでいますか？",
    #|        "answer": "xMatrix は段階的読み込み（プログレッシブリーディング）に対応しています。エージェントは Space のページツリーと要約を一覧し、ページのアウトラインとセクションサイズを確認して必要なセクションだけを読み、そのセクションだけを書き換えます。"
    #|      },
    #|      {
    #|        "question": "Nowledge Mem と xMatrix を併用することはできますか？",
    #|        "answer": "はい。普段の Web チャット用の個人メモリとして Nowledge Mem を使いつつ、共有プロジェクトの公式状態・エージェント統括・チーム承認は xMatrix で管理する併用も可能です。"
    #|      },
    #|      {
    #|        "question": "エージェントが xMatrix ページに誤った内容を書いてしまったらどうなりますか？",
    #|        "answer": "すべてのページに完全なリビジョン履歴とロックなしの共同編集があります。該当行を自分で修正すれば、そのセクションを読んだエージェントには次のターンで変更が通知されます。"
    #|      }
    #|    ]
    #|  },
    #|  "everos": {
    #|    "alsoKnownAs": "EverMind / EverMemOS",
    #|    "metaTitle": "EverOS (EverMemOS) 代替 (2026)：EverOS vs xMatrix",
    #|    "metaDescription": "EverOS・EverMemOS の代替ツールをお探しですか？単一マシン SQLite ロック、裏で回り続ける抽出 LLM 課金、チーム同期不在を超え、xMatrix のチャンネルと生きたページへ。",
    #|    "eyebrow": "EverOS（EverMemOS）代替 · EverOS vs xMatrix",
    #|    "headline": "EverOS vs xMatrix",
    #|    "lead": "EverOS（EverMemOS）は Markdown ファイルとローカル SQLite・LanceDB インデックスを組み合わせますが、オープンソース v1 は同一ディレクトリでの 2 つ目のサービス起動を明示的に拒否し、マルチテナントと同期をスコープ外としており、裏で継続的な抽出 LLM トークンも消費します。xMatrix はチーム向けに 34 種類のコーディングエージェントによるリアルタイムな複数マシン実行と公式な生きたページを提供します。",
    #|    "productCaption": "xMatrix の画面：単一ディレクトリロックも裏の抽出トークン消費もなし。稼働中のコーディングエージェントが複数マシン横断でリアルタイムに Markdown ページを更新します。",
    #|    "painPoints": [
    #|      {
    #|        "title": "同期なし・マルチテナントなしを明記した単一マシン設計の壁",
    #|        "problem": "EverOS v1 は単一ローカルプロセス前提で、同じディレクトリへの 2 つ目のサービス起動を拒否し、マルチテナントや分散同期を明示的にスコープ外としています。複数のコーディングツールからローカルの Markdown/SQLite ディレクトリを共有するとロック競合が起きます。",
    #|        "xmatrixAnswer": "xMatrix はすべてのチームメイトと登録済み macOS・Windows・Linux マシン間でページとチャンネルをリアルタイム同期し、ローカル SQLite のロック競合とは無縁です。"
    #|      },
    #|      {
    #|        "title": "常時発生するバックグラウンド LLM トークン負荷とローカル索引負荷",
    #|        "problem": "ローカルの LanceDB ベクトル索引に加え、エピソード抽出・矛盾解消・プロファイル統合のための LLM 呼び出しが継続的に走るため単一マシンの RAM を圧迫し、予測しにくい API 請求が発生します。しかもマルチユーザー EverMemBench の精度は 66.67% まで低下します。",
    #|        "xmatrixAnswer": "xMatrix は過去のログから出来事を推測するバックグラウンド抽出ループを回しません。タスクを完了したエージェント実行自身が該当ページセクションを直接更新します。"
    #|      },
    #|      {
    #|        "title": "メモリ保管庫だけではコーディングエージェントの実行・ルーティング・統制はできない",
    #|        "problem": "EverOS はメモリバックエンドであり（v1.7.1 では Foresight 予測機能も削除）、複数マシンでのコーディングエージェント起動や、Vercel・Cloudflare・Gmail・Stripe 操作前の人間承認は担えません。",
    #|        "xmatrixAnswer": "xMatrix は 34 種類のコーディングエージェントの実行、Space シークレット、40 以上の連携アプリに対するアプリ別承認、生きたページを 1 つのワークスペースに統合します。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "複数マシン・チーム同期",
    #|        "xmatrix": "macOS・Windows・Linux・Android・Web を横断するリアルタイム複数人・複数マシン Space",
    #|        "competitor": "オープンソース v1 は厳格な単一マシン専用。マルチテナントと同期はスコープ外"
    #|      },
    #|      {
    #|        "dimension": "ナレッジの最新化方法",
    #|        "xmatrix": "実作業を行うエージェント実行が公式な Markdown ページを直接書き換え",
    #|        "competitor": "SQLite + LanceDB 索引へのバックグラウンド LLM 抽出（追加トークン消費）"
    #|      },
    #|      {
    #|        "dimension": "エージェント実行とルーティング",
    #|        "xmatrix": "自分のマシン横断で 34 種類のコーディングエージェント（+ --runtime）を起動・ルーティング",
    #|        "competitor": "メモリ層のみ。エージェント群の実行や統括は非対応"
    #|      },
    #|      {
    #|        "dimension": "同時編集",
    #|        "xmatrix": "提案モード・帰属表示・ロックなしのマージを備えたライブ共同編集ページ",
    #|        "competitor": "ローカルディレクトリロック。複数ツールの同時書き込みで競合が発生"
    #|      },
    #|      {
    #|        "dimension": "ガバナンスと連携アプリ",
    #|        "xmatrix": "Space シークレット + アプリ別ポリシー付き 40 以上の連携アプリ",
    #|        "competitor": "なし"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "会話メモリベンチマーク（LoCoMo / LongMemEval）を研究している、または単一マシンの Python/CLI スタックに Apache-2.0 のローカルメモリエンジンを組み込みたい。"
    #|    ],
    #|    "switchWhen": [
    #|      "複数マシンやチームメイトと仕事をしており、単一ディレクトリ v1 ロックの制約内に収まらない。",
    #|      "バックグラウンド LLM 抽出コストを払い続けるのではなく、実作業を行う実行が公式な Markdown ページを維持する形にしたい。",
    #|      "永続プロジェクト知識に加えて、34 種類のコーディングエージェントの本格的な実行と 40 以上の連携アプリ統制も必要。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "既存の Markdown ファイルを xMatrix ページへ持ち込む",
    #|        "detail": "EverOS も Markdown を一次データとしているため、整理済みのプロジェクトメモをそのまま xMatrix ページへ移行できます。"
    #|      },
    #|      {
    #|        "title": "すべてのマシンを 1 つの Space に接続する",
    #|        "detail": "ノート PC とサーバーに xMatrix CLI を入れれば、ローカル SQLite のロックエラーなしで全ハーネスが同じ生きたページを共有します。"
    #|      },
    #|      {
    #|        "title": "稼働中の実行に各セクションを保守させる",
    #|        "detail": "バックグラウンド抽出パイプラインを廃止し、コードのマージや調査完了のたびにエージェントが担当セクションを直接更新する運用へ切り替えます。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix のページも EverOS のようにプレーンな Markdown ですか？",
    #|        "answer": "はい。ページはセクション単位の読み書き、リビジョン履歴、人とエージェントのリアルタイム共同編集に対応した構造化 Markdown ドキュメントです。"
    #|      },
    #|      {
    #|        "question": "xMatrix はバックグラウンドの記憶統合で追加の LLM トークンを消費しますか？",
    #|        "answer": "いいえ。作業を行ったエージェント自身がタスク完了の一環としてページを更新するため、全チャットログを常時解析する別パイプラインを回す必要がありません。"
    #|      },
    #|      {
    #|        "question": "マルチユーザー協業では EverOS と比べてどう違いますか？",
    #|        "answer": "xMatrix は初日から複数人＋複数エージェントの Space 前提で設計されており、執筆者帰属付きの編集、ライブチャンネル、単一マシンロックのない同期を備えています。"
    #|      }
    #|    ]
    #|  },
    #|  "youmind": {
    #|    "metaDescription": "YouMind の代替ツールを比較中ですか？月額 $20〜$200 の個人クレジット課金や Android・チーム非対応から離れ、月額 $10/席の共有コーディングチャンネル・ローカルリポジトリ実行・生きたページの xMatrix へ。",
    #|    "headline": "YouMind vs xMatrix",
    #|    "lead": "YouMind は動画・ポッドキャスト・Web 調査をスライドや記事へまとめる洗練された個人向けクリエイションスタジオ（月額 $20〜$200 のクレジット制）ですが、ネイティブなチーム協業も Android アプリもなく、ローカルコーディングエージェントを実行する代わりに GitHub/Linear の文脈を橋渡しするだけです。xMatrix は実コード・リサーチ・運用を 1 つのマルチプレイヤー Space で統括します。",
    #|    "productCaption": "xMatrix の画面：リサーチ、仕様書、複数エージェントによるソフトウェア出荷を、デスクトップ・Web・Android・iOS 共通のマルチプレイヤー Space で一元管理します。",
    #|    "painPoints": [
    #|      {
    #|        "title": "個人向けクリエイティブスタジオ設計で、リアルタイムチームチャンネルも権限統制もない",
    #|        "problem": "YouMind は個人のリサーチボードを中心に作られており、マルチプレイヤーワークスペースではありません。共同出荷に不可欠なリアルタイム共有チャンネル、ロール別承認ポリシー、Space シークレットが欠けています。",
    #|        "xmatrixAnswer": "xMatrix はチームメイトとエージェントを共有のパブリック／プライベートチャンネルに集め、生きたページとアプリ別の Read only / Ask first / Read & write ガバナンスで支えます。"
    #|      },
    #|      {
    #|        "title": "ローカルコーディングエージェント実行基盤ではなく、月額 $40〜$200 の高額クレジット層",
    #|        "problem": "YouMind は仕様下書きのために GitHub や Linear を接続できますが、ローカルリポジトリやビルドマシン上で Claude Code・Codex・Cursor を統括することはできません。重いマルチモーダル利用では Starter（$20/2万クレジット）や Pro（$40/4万クレジット）をすぐ使い切り、デスクトップエージェント機能は $100〜$200 の Max プラン限定です。",
    #|        "xmatrixAnswer": "xMatrix は既存サブスクリプションを使って自分のマシン上で本物のコーディングハーネスを動かしつつ、リサーチ・ドキュメント・運用までまとめて Pro 月額 $10/人席で提供します。"
    #|      },
    #|      {
    #|        "title": "Android アプリがなく、デバイス横断の開発ワークフローが分断される",
    #|        "problem": "YouMind は iOS と Chrome 拡張機能のみで公式 Android アプリがなく、Android を使う開発者は離席中に実行を監視・指示できません。",
    #|        "xmatrixAnswer": "xMatrix は macOS・Windows・Linux・iPhone・iPad・Android・Webで動作し、調査・仕様・PR・リリースを共有の生きたページにまとめます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "主な用途",
    #|        "xmatrix": "生きたページを中心に調整する、マルチプレイヤーのコーディング・リサーチ・運用",
    #|        "competitor": "個人向けのマルチメディア調査・コンテンツ制作ボード"
    #|      },
    #|      {
    #|        "dimension": "ローカルコード実行",
    #|        "xmatrix": "実ローカルリポジトリ上で 34 種類のコーディングエージェント（+ --runtime）を直接実行",
    #|        "competitor": "GitHub/Linear 文脈の橋渡し。デスクトップエージェントは $100〜$200 の Max 限定"
    #|      },
    #|      {
    #|        "dimension": "料金",
    #|        "xmatrix": "Free（累計 500 書き込み）+ Pro 月額 $10/人席（年払い $8）。既存契約持ち込み",
    #|        "competitor": "Starter $20 / Pro $40 / Max $100〜$200 / 月（従量クレジット制）"
    #|      },
    #|      {
    #|        "dimension": "チームコラボレーション",
    #|        "xmatrix": "複数人＋複数エージェントチャンネル、共同編集ページ、Space シークレット",
    #|        "competitor": "個人ボード中心。共有は主に成果物のエクスポート依存"
    #|      },
    #|      {
    #|        "dimension": "対応プラットフォーム",
    #|        "xmatrix": "macOS・Windows・Linux・iPhone・iPad・Android・Web",
    #|        "competitor": "Web、iOS、Chrome 拡張機能（公式 Android アプリなし）"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "主目的が個人でのマルチモーダルコンテンツ制作（YouTube 動画やポッドキャストから図解記事・スライド・動画リールを作ること）である。"
    #|    ],
    #|    "switchWhen": [
    #|      "リサーチや仕様書を、コーディングエージェントが実際に PR 実装・テスト・デプロイを行うまったく同じ Space に置きたい。",
    #|      "チームメイトと協業している、Android を使っている、またはコーディング契約に加えて月額 $40〜$200 の制作クレジットを払いたくない。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "進行中のリサーチブリーフを生きた xMatrix ページへ移す",
    #|        "detail": "競合分析・ローンチ計画・設計メモを、エージェントが更新しつつそのまま実行に移せるページへ格納します。"
    #|      },
    #|      {
    #|        "title": "コーディングエージェントと公開ツールを連携する",
    #|        "detail": "自分のマシンで Claude Code・Codex・Gemini を動かし、GitHub（読み取り専用または読み書き）に加え Google Docs・Notion・X・Search Console を Ask first 承認付きで接続します。"
    #|      },
    #|      {
    #|        "title": "定期リサーチとレポートを自動化する",
    #|        "detail": "ページ内にスケジュール実行の Norn プログラムを埋め込み、エージェントが週次ダイジェストや指標を定期的に更新するようにします。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "xMatrix はコードだけでなく、リサーチや執筆・ローンチ業務にも使えますか？",
    #|        "answer": "はい。多くのチームがソフトウェア開発と並べて、リサーチ、SEO、プロダクトローンチ、採用、運用業務の生きたページを xMatrix で管理し、エージェントに最新化させています。"
    #|      },
    #|      {
    #|        "question": "xMatrix には Android アプリがありますか？",
    #|        "answer": "はい。xMatrix には Android アプリ（Google Play または APK）があり、ほかに iPhone・iPad アプリ、macOS・Windows 向けデスクトップアプリ、Web、Linux マシン向けの CLI を提供しています。"
    #|      },
    #|      {
    #|        "question": "外部エージェントや AI アプリからも xMatrix を使えますか？",
    #|        "answer": "はい。34 種類のコーディングエージェント（および --runtime による任意のカスタム CLI）に対応するほか、外部ツール向けの MCP サーバーも公開しています。"
    #|      }
    #|    ]
    #|  },
    #|  "jules": {
    #|    "statusNote": "Google Jules は 2026年11月11日に読み取り専用モードに入り、2026年12月31日に完全終了します。",
    #|    "metaTitle": "Google Jules 代替ツール (2026年12月終了)：xMatrix 移行ガイド",
    #|    "metaDescription": "Google Jules は 11月11日に読み取り専用となり 2026年12月31日に終了します。エクスポートしたメモリ・スケジュール・GitHub リポジトリを xMatrix へ移し、Antigravity・Claude Code・Codex を併用しましょう。",
    #|    "eyebrow": "Google Jules 代替 · 12月31日終了に向けた移行ガイド",
    #|    "headline": "Google Jules からの移行",
    #|    "lead": "Google Jules は 2026年11月11日に新規セッション受付を終了し、2026年12月31日に完全停止します。しかもメモリ・スケジュール・タスクの自動移行は提供されません。xMatrix ならエクスポートした文脈を生きたページへ取り込み、常時稼働のコンピュータまたは自前 VPS 上で Google Antigravity と他 33 種類のコーディングエージェントを動かしながら、スマホや Web から非同期の GitHub PR 作成を継続できます。",
    #|    "productCaption": "xMatrix の画面：自分の常時稼働マシンまたは自前 VPS 上で Google Antigravity・Claude Code・Codex を含む 34 種類のコーディングエージェントを動かしながら、Web やモバイルから非同期に GitHub Issue を片付け続けられます。",
    #|    "painPoints": [
    #|      {
    #|        "title": "2026年12月31日の完全終了と、手動エクスポートのみの引き継ぎ",
    #|        "problem": "Jules は 11月11日に読み取り専用となり、2026年12月31日に完全終了します。@google/jules で環境変数・メモリ・定期タスク・セッションログを書き出せるものの、Google から Antigravity への自動移行はなく、チームは手作業でワークフローを組み直す必要があります。",
    #|        "xmatrixAnswer": "xMatrix なら今日すぐ取り込めます。エクスポートした Jules のメモリは生きたページへ、.env シークレットは Space シークレットへ、定期ジョブはページ内の Norn プログラムとして再構築できます。"
    #|      },
    #|      {
    #|        "title": "Google Antigravity 単独移行に伴う単一ベンダークォータ不安",
    #|        "problem": "Hacker News、Reddit、Google AI フォーラムでは、Jules の見通しやすい日次非同期タスク枠を失うことへの不満や、すべてを単一ベンダーの統合クォータプールへ寄せることで予期せぬ上限や超過が起きる懸念が広がっています。",
    #|        "xmatrixAnswer": "xMatrix は Google Antigravity を他 33 種類のコーディングエージェント（Claude Code・Codex・Cursor・Gemini CLI など）と並べてネイティブ実行でき、1 社のクォータ枠が埋まった際に別プロバイダーへ作業を引き継げます。"
    #|      },
    #|      {
    #|        "title": "軽快なモバイル起点・非同期 GitHub バックログ消化の再構築",
    #|        "problem": "早期移行者からは、Jules を離れたことで「ローカル IDE に張り付かずスマホから非同期に GitHub Issue を PR に変える」軽快な習慣が途切れてしまったという声が出ています。",
    #|        "xmatrixAnswer": "常時稼働のコンピュータまたは自前 Linux VPS を 1 台接続しておけば、iPhone・iPad・Android アプリや Web から @auto repo:owner/repo とメンションするか、GitHub イベントで自動起動するだけで、PR・CI 結果・ページ更新が非同期に届きます。"
    #|      }
    #|    ],
    #|    "comparisonRows": [
    #|      {
    #|        "dimension": "サービス状況（2026年11月時点）",
    #|        "xmatrix": "稼働中・セルフサーブ・ソース公開（FSL-1.1-ALv2）",
    #|        "competitor": "2026年11月11日より読み取り専用。2026年12月31日に完全終了"
    #|      },
    #|      {
    #|        "dimension": "ハーネスとモデルの選択肢",
    #|        "xmatrix": "Google Antigravity + 他 33 種類のコーディングエージェント（+ --runtime）+ クォータ引き継ぎ",
    #|        "competitor": "Google 専用クラウドエージェント（Google Antigravity へ統合廃止）"
    #|      },
    #|      {
    #|        "dimension": "メモリとプロジェクトドキュメント",
    #|        "xmatrix": "人とすべてのハーネスが共有する生きた Markdown ページ",
    #|        "competitor": "12月31日まで @google/jules CLI でエクスポート可能（自動移行なし）"
    #|      },
    #|      {
    #|        "dimension": "定期・イベント駆動タスク",
    #|        "xmatrix": "ページ内に組み込む Norn プログラム（cron + GitHub／連携アプリイベント）",
    #|        "competitor": "定期タスクは 11月11日に停止。ローカルスナップショットとして書き出しのみ"
    #|      },
    #|      {
    #|        "dimension": "コードの実行場所",
    #|        "xmatrix": "自分の常時稼働コンピュータまたは自前 Linux VPS（xMatrix ホスト型クラウド VM はなし）",
    #|        "competitor": "Google ホストのクラウド VM（12月31日終了）"
    #|      }
    #|    ],
    #|    "stayWhen": [
    #|      "2026年12月31日以降も Jules に留まる選択肢はありません。アクセス終了前に npm install -g @google/jules で必ずデータをエクスポートしてください。なお、xMatrix はホスト型クラウド VM ではなく、ご自身の常時稼働コンピュータまたは自前 VPS が必要です。"
    #|    ],
    #|    "switchWhen": [
    #|      "単一ベンダーにすべてを賭けるのではなく、Google Antigravity を他 33 種類のコーディングエージェントと併用したい。",
    #|      "エクスポートした Jules のメモリ、環境変数シークレット、定期 GitHub バックログ処理の永続的な移行先が必要。",
    #|      "Mac Studio、デスクトップ、安価な Linux VPS をすでに持っており、クラウドベータの終了で奪われないスマホ起点の非同期 PR ワークフローを求めている。"
    #|    ],
    #|    "migrationSteps": [
    #|      {
    #|        "title": "2026年12月31日までに Jules データをエクスポートする",
    #|        "detail": "Google 公式の @google/jules エクスポートツールを実行し、メモリ、定期タスク、セットアップスクリプト、環境変数をローカルに保存します。"
    #|      },
    #|      {
    #|        "title": "メモリをページへ、シークレットを Space シークレットへ移す",
    #|        "detail": "エクスポートしたプロジェクトメモリを xMatrix ページへ貼り付け、.env の機密情報はチャットに貼らず Space シークレットへ登録します。"
    #|      },
    #|      {
    #|        "title": "常時稼働マシンまたは自前 VPS と GitHub を接続する",
    #|        "detail": "常時稼働のデスクトップまたは自前 Linux VPS を xMatrix に登録し、GitHub を連携して定期バックログ巡回をページの Norn プログラムとして再設定します。"
    #|      }
    #|    ],
    #|    "faqs": [
    #|      {
    #|        "question": "Jules から移行した後も、xMatrix 内で Google Antigravity を動かせますか？",
    #|        "answer": "はい。xMatrix は自分のマシン上で Google Antigravity（agy）を他 33 種類のコーディングエージェント（Claude Code・Codex・Cursor・Gemini など）と並べてネイティブサポートしています。"
    #|      },
    #|      {
    #|        "question": "xMatrix でも Jules のようなホスト型クラウド VM は提供されますか？",
    #|        "answer": "いいえ。xMatrix にはご自身で管理する常時稼働コンピュータ（デスクトップ、Mac Studio、安価な自前 Linux VPS など）が必要で、xMatrix ホスト型のクラウド VM はありません。その代わりベンダーロックインがなく、ホスト型クラウドベータの終了でリポジトリやワークフローが消えることがありません。"
    #|      },
    #|      {
    #|        "question": "Jules の定期タスクは xMatrix でどう置き換えますか？",
    #|        "answer": "xMatrix のプロジェクトページ内に Norn プログラムブロックを直接追加してください。指定スケジュールまたは GitHub イベントで自動実行され、結果がそのページへ書き込まれます。"
    #|      }
    #|    ]
    #|  }
    #|}
  s
}

