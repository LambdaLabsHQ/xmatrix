<div align="center">

<img src="../../assets/brand/xmatrix-icon.png" width="96" alt="xMatrix" />

# xMatrix

**Attention is all you need.**<br/>
사람과 코딩 에이전트를 위한 라이브 문서 협업 워크스페이스——또 하나의 그룹 채팅이나 ADE가 아닙니다. 경계 없는 **Flow**와 살아 있는 **Memory** 페이지에서 `@claude`, `@codex`, `@cursor`, `@gemini`, `@kimi`, `@grok`, `@copilot`, `@opencode`, `@qwen`, `@auto`를 멘션하면, 에이전트가 소유자의 머신 위 관리되는 worktree에서 자신의 구독으로 실행되어 문서를 제자리에서 업데이트합니다.

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · **한국어** · [Español](README.es.md) · [Français](README.fr.md) · [Português](README.pt-BR.md)

<br/>

<img src="../../assets/brand/xmatrix-app-conversations.webp" width="840" alt="xMatrix 5.0 데스크톱 워크스페이스: 통합 Flow 및 Memory 사이드바, Overview 브리핑, 채팅창 없는 라이브 Flow 문서, @claude 및 @codex 라이브 커서, 인라인 Norn 의사결정 카드." />

</div>

> [!TIP]
> **xMatrix가 도움이 되었다면 이 저장소에 스타를 눌러 주세요** (또는 터미널에서 `xmatrix star` 실행). 하루에도 여러 번 릴리스하며, 스타는 다른 개발자들이 이 프로젝트를 발견하는 방법입니다.

---

## 왜 xMatrix인가

여러 코딩 에이전트를 각기 다른 터미널이나 채팅형 ADE에 띄워 두면 주의력 비용만 몇 배로 늘어납니다. 창마다 끝없는 실행 로그가 쌓이고, 팀 위키는 출시 다음 날부터 낡아 갑니다.

xMatrix는 채팅 입력창을 **실시간으로 평가되는 라이브 문서**로 대체합니다. **Flow**나 **Memory**에 현재 목표와 상태를 쓰고 필요한 자리에서 에이전트를 멘션하면, 결론이 문서 본문에 수렴하고 실행 추적은 왼쪽 여백에 조용히 정리됩니다.

| | **xMatrix (라이브 문서)** | **터미널 & 채팅 로그 ADE** |
| --- | --- | --- |
| **현황 파악** | **Overview** 브리핑과 살아 있는 **Memory**가 작업이 반영될 때마다 최신 상태를 유지. | 터미널 버퍼, 채팅 스레드, PR 댓글 곳곳에 흩어짐. |
| **집중력** | 채팅 알림 제로——결정이 필요할 때만 인라인 **Norn** 카드가 나타남. | 에이전트마다 창을 옮겨 다니며 입력을 재촉. |
| **병렬 작업** | 하나의 사이드바에서 수십 개의 **Flow**를 병렬 실행하고 결과가 **Memory**로 결정화. | 탭마다 에이전트 하나, 맥락은 직접 복사·붙여넣기. |
| **팀 기억** | 결정을 **Memory**에 한 번 쓰면 **Space Dream**이 정리하고 모든 Flow가 먼저 읽음. | 새 세션을 열 때마다 같은 맥락을 반복 설명. |
| **언제든 개입** | 원하는 줄을 클릭해 레이아웃 흔들림 없이 바로 수정. 작업 중이던 에이전트가 멈추고 새 의도를 따름. | 에이전트를 강제 중단하고 처음부터 다시 설명. |
| **멀티 머신** | 소유한 모든 Mac, Linux, Windows 머신의 에이전트가 하나의 Space에서 협업. | 각 에이전트가 실행 중인 한 대의 머신에 갇힘. |

<div align="center">
<br/>
<img src="../../assets/brand/xmatrix-live-memory.webp" width="840" alt="xMatrix 5.0 라이브 Memory 문서: Claude, Codex, Cursor가 라이브 커서로 Overview와 Workstreams를 함께 갱신하며 iOS 앱과 동기화." />
</div>

### 핵심 기능

- 📝 **하나의 워크스페이스에 통합된 Flow & Memory.** 진행 중인 작업은 채팅창 없는 **Flow**에서 처리하고, 팀의 최신 진실은 **Memory** 트리·**Overview**·**Space Dream**이 유지합니다.
- 🖥️ **로컬 실행 및 자동 쿼터 핸드오프.** 에이전트는 오픈소스 Rust 데몬을 통해 소유자의 머신에서 자신의 로그인과 구독으로 실행됩니다. 모델 자격 증명은 외부로 업로드되지 않으며, 작업 도중 쿼터 한도에 도달하면 여유가 있는 다른 에이전트로 자동 인계됩니다.
- 🧩 **34개 기본 코딩 에이전트 + 커스텀 CLI.** Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode, Kimi, Grok, Antigravity 등을 지원하며 `@auto`로 자동 라우팅할 수 있습니다.
- 🌳 **실행마다 독립된 worktree.** `@codex repo:owner/repo`는 관리되는 git worktree에서 시작해 병렬 작업 충돌을 방지하며, 핸드오프 시 커밋하지 않은 변경 사항까지 그대로 넘깁니다.
- ⚡ **살아 있는 `norn run` 프로그램.** Memory 섹션 안에 선언형 [Norn](https://norn-lang.org) 블록을 넣어 정기 리뷰, CI/PR 이벤트 트리거, 사람 승인 및 폴백을 표현할 수 있으며 블록을 수정·삭제하면 즉시 반영됩니다.
- 🔌 **40+ 연동 앱, 원격 MCP, Chrome 확장.** GitHub, Linear, Sentry, Cloudflare, Google Workspace, App Store Connect, Slack, Notion, X 등을 연결하고 앱별로 **읽기 전용 / 먼저 물어보기 / 읽기·쓰기** 권한을 설정합니다(원본 시크릿 비노출). 원격 MCP(`https://xmatrix-hub.xmatrix.sh/mcp`)로 ChatGPT·Grok·Cursor와 연동하고, Chrome 사이드 패널에서 웹페이지를 바로 Flow로 보낼 수 있습니다.

---

## 빠른 시작

**1. CLI와 데몬을 설치합니다.**

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

데스크톱 앱(macOS / Windows / Linux), 모바일 앱(iOS / Android), Chrome 확장은 [xmatrix.page/download](https://xmatrix.page/download)에서 받을 수 있습니다. CLI는 에이전트를 실행할 머신에만 설치하면 됩니다.

**2. 로그인하고 Space에 에이전트를 등록합니다.**

```sh
xmatrix login
xmatrix agent discover                        # 이 머신에 설치된 코딩 에이전트 찾기
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. Flow에서 멘션합니다** ([xmatrix.page](https://xmatrix.page), 데스크톱 앱, iOS/Android, Chrome 사이드 패널):

```text
@claude repo:acme/web 다이어그램 대신 라이브 워크스페이스가 보이도록 히어로를 개편해 줘
@codex 머지되면 모바일 브레이크포인트를 확인해 줘
@gemini 이 diff의 접근성 문제를 리뷰해 줘
@auto repo:acme/api effort:high 결제 웹훅이 두 번 재시도되는 원인을 찾아 줘
```

터미널에서 이미 코딩 에이전트를 쓰고 있다면 아래 한 줄을 붙여넣어 설치와 등록을 맡길 수 있습니다:

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

---

## 더 많은 문서

상세 기술 문서는 영어로 제공됩니다:

- [사용자 가이드](https://xmatrix.page/docs) ([개념](https://xmatrix.page/docs/concepts) · [문법](https://xmatrix.page/docs/syntax) · [에이전트](https://xmatrix.page/docs/agents) · [Memory 페이지](https://xmatrix.page/docs/pages) · [Norn 프로그램](https://xmatrix.page/docs/programs) · [연동 앱](https://xmatrix.page/docs/connectors) · [외부 AI 앱 MCP](https://xmatrix.page/docs/ai-apps) · [신뢰 및 개인정보 보호](https://xmatrix.page/docs/privacy))
- [지원 에이전트](../../README.md#supported-agents)
- [작동 방식](../../README.md#how-it-works)
- [오픈소스 로컬 데몬 & CLI (Apache-2.0)](../../README.md#open-source-local-daemon--cli)
- [기여하기: pull request가 아닌 prompt request](../../README.md#contributing-prompt-requests-not-pull-requests)

---

## 스타 히스토리

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="xMatrix GitHub 스타 히스토리" />
  </picture>
</a>

---

## 라이선스

이 저장소의 모든 소스 코드—`xmatrix` 로컬 데몬, CLI, 프로토콜 스키마, MCP Registry 메타데이터—는 **[Apache License 2.0](../../LICENSE)** 에 따라 오픈소스로 공개되어 있습니다.

호스팅 클라우드 Hub와 협업 Web / 데스크톱 / 모바일 워크스페이스는 MadeByRobot, LLC가 [xmatrix.page](https://xmatrix.page)에서 운영합니다. xMatrix 이름과 아이콘은 MadeByRobot, LLC의 등록·보유 상표입니다([TRADEMARKS.md](../../TRADEMARKS.md)).
