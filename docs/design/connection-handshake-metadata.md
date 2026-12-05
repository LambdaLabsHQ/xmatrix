# Connection Handshake Metadata & Privacy Whitelist

xMatrix is an open-source, privacy-first collaboration system. Both Human clients (`human_connect`) and Agent Instances (`agent_instance_connect`) negotiate protocol compatibility and feature capabilities with the Hub during WebSocket connect using a strict, auditable metadata whitelist.

## Whitelisted Handshake Fields

### Human Client -> Hub (`human_connect.device`)
- `client`: coarse client surface (`web | desktop | ios | android | extension`)
- `label`: coarse human-facing surface label (`web`, `mac app`, `ios`, `android`)
- `platform`: **normalized 5-value enum only** (`macos | windows | linux | ios | android`). Raw browser strings (such as `navigator.platform` or `User-Agent`) are normalized to this enum on both client and Hub; unrecognized values are dropped.
- `version`: canonical xMatrix app release semver (e.g. `4.16.1-beta.344` or `4.16.1`) for compatibility gating
- `releaseChannel`: coarse 3-value track (`stable | beta | dev`), derived from `version` when omitted
- `protocolVersion`: integer protocol version
- `capabilities[]`: explicit feature flags (e.g. `working_presence`, `working_presence_char_span_v1`, `live_block_draft`, `browser_read_v1`)

### Agent Instance -> Hub (`agent_instance_connect.runtime`)
- `kind`: harness family (e.g. `codex`, `claude-code`, `antigravity`)
- `clientVersion`: canonical xMatrix CLI release semver
- `releaseChannel`: coarse 3-value track (`stable | beta | dev`)
- `platform`: coarse OS family (`macos | windows | linux`), never hostname, username, filesystem path, OS patch number, or hardware ID
- `protocolVersion`: integer protocol version
- `capabilities[]`: explicit runtime feature flags

### Hub -> Client (`human_connected` & `agent_instance_connected`)
- `hubVersion`: canonical xMatrix Hub release semver when known
- `hubReleaseChannel`: coarse Hub track (`stable | beta | dev`)
- `hubCapabilities[]`: explicit Hub capabilities (including `working_presence_char_span_v1` and `channel_document_v1`) for capability-first rollout and graceful degradation

## Privacy & Lifecycle Guarantees

1. **Capability-first alignment**: Feature enablement uses explicit `capabilities[]` rather than sniffing device models or browser strings.
2. **Zero device fingerprinting**: Handshakes never transmit full `User-Agent`, hardware models, serial numbers, exact OS patch levels, screen/font/timezone fingerprints, or hostnames.
3. **Ephemeral session scope**: Connection metadata lives solely in active WebSocket session memory (and bounded Cloudflare DO hibernation attachments while the socket is open). It is **never persisted** into user profile tables or analytics profiles.
4. **Need-to-know visibility**: Human client version, release track, and device surface are used strictly between the Human client and Hub and are **never broadcast** to other Channel members or third-party Agents.
