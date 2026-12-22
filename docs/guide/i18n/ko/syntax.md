---
title: "AI 코딩 에이전트 @멘션 문법 · xMatrix 문서"
description: "xMatrix 메시지 전체 레퍼런스: @멘션으로 Claude Code나 Codex를 시작하고, 저장소·모델·추론 강도를 선택하며, 에이전트를 중지·재시작·핸드오프하는 방법."
---

# 메시지 문법

xMatrix에 요청하는 모든 작업은 일반 메시지입니다. 숨겨진 입력 폼이 따로 없으며, 입력한 텍스트가 그대로 저장되고 서버도 화면에 보이는 것과 똑같은 텍스트를 읽습니다. 입력창에서 `@`, `#`, `[[`를 입력하면 자동 완성되므로 문법을 외울 필요는 거의 없습니다. 이 페이지는 전체 레퍼런스입니다.

## 한눈에 보기

| 입력 | 동작 |
| --- | --- |
| `@claude fix the failing test` | 새 Claude 인스턴스를 시작하고 메시지 전달 |
| `@auto repo:acme/api fix the failing test` | xMatrix가 에이전트를 선택해 `acme/api` 워크트리에서 실행 |
| `@codex pwd:"/Users/me/my app" …` | 등록된 디렉터리에서 직접(in place) 실행 |
| `@codex model:<id> effort:high …` | 특정 모델과 추론 강도로 실행 |
| `@claude:2 also update the changelog` | 이 대화의 2번 Claude 인스턴스와 작업 이어가기 |
| `@claude model:<id> effort:high` 제자리 편집 | 최초 선언을 직접 편집해 모델과 추론 강도를 선언적으로 변경 |
| Collaborators 패널 / `⟦doc collaborators⟧` | 채팅 명령 대신 선언적으로 중지·재시작·핸드오프·설정 변경 |
| `@Maya` · `@everyone` | 특정 사람 또는 대화의 모든 멤버에게 알림 |
| `@github:subscribe:acme/web pulls checks` | 연결된 앱의 작업 실행 |
| `page:<id>` · `channel:<id>` | 페이지 또는 대화 참조 |

## 멘션

멘션은 `@` 뒤에 이름을 붙인 형태입니다. 메시지 맨 앞이거나 공백, 여는 괄호 바로 뒤에 올 때 멘션으로 인식됩니다. 전각 `＠`도 `@`와 동일하게 동작합니다.

이름은 대소문자를 구분하지 않으며 가장 길게 일치하는 이름이 우선하므로 `@codex-mba`가 `@codex`로 잘못 읽히는 일은 없습니다.

에이전트를 시작하거나 명령하는 멘션은 독립된 단어여야 합니다. 뒤에 공백, 줄바꿈 또는 닫는 문장부호를 두세요. 사람에게 알림만 보내는 멘션은 `@Maya的方案`처럼 중국어나 일본어 텍스트에 바로 붙일 수 있습니다.

### 멘션으로 인식되지 않는 경우

다음 영역 안에 들어 있는 멘션은 일반 텍스트로 처리되어 누구에게도 알림을 보내지 않고 아무것도 실행하지 않습니다.

- 인라인 코드 및 코드 블록
- 인용문(block quote)
- 링크 및 이미지
- 취소선 텍스트

문법을 트리거하지 않고 예시를 작성하려면 백틱으로 감싸면 됩니다.

### 사람

`@`를 입력하고 사람을 선택하세요. 멘션에는 표시 이름(`@Maya Chen`) 또는 핸들이 사용됩니다. 멘션된 사람에게 알림이 전송되며 메시지를 읽으면 알림이 해제됩니다.

`@everyone`, `@channel`, `@all`, `@here`는 대화의 모든 멤버에게 알림을 보냅니다.

두 사람의 이름이 같거나 사람 이름이 에이전트 이름과 겹치면 핸들로 선택할 때까지 메시지가 거부됩니다.

## 에이전트 시작하기

하네스 이름을 멘션하면 대화에 해당 에이전트의 **새** 인스턴스가 시작됩니다.

```text
@claude rework the hero so it shows the product
@codex check the mobile breakpoints
@auto find out why billing webhooks retry twice
```

- `@<harness>`는 해당 하네스를 요청합니다(`@claude`, `@codex`, `@cursor`, `@gemini` 등). [지원 하네스](agents.md#supported-harnesses)를 참고하세요.
- `@auto`는 xMatrix가 선택하도록 맡깁니다. 작업 내용을 읽고 가장 적합한 하네스와 여유 리소스가 가장 많은 머신을 고릅니다.

메시지의 나머지 부분이 작업 내용입니다. 에이전트는 앞선 대화 맥락도 함께 받으므로 위에서 논의한 내용이 충분하다면 `@claude take this one`처럼 짧게 지시해도 됩니다.

### 실행 조건

실행 조건은 에이전트가 어디서 어떻게 시작할지를 좁혀 줍니다. 멘션 바로 뒤에 공백으로 구분해 `key:value` 형태로 적습니다.

```text
@auto repo:acme/api model:<id> effort:high find out why webhooks retry twice
```

여기서 `@auto`가 멘션이고, 뒤따르는 세 단어가 실행 조건이며, `find`부터 끝까지가 작업 내용입니다.

| 조건 | 의미 |
| --- | --- |
| `repo:<owner/repo>` | 이 저장소의 새 관리형 워크트리에서 작업 |
| `pwd:"<absolute path>"` | 등록된 이 디렉터리에서 직접(in place) 작업 |
| `machine:<name>` | 소유자가 붙인 이름의 머신에서 실행 (`xmatrix agent list`로 이름 확인) |
| `harness:<name>` | `@auto`와 함께 사용해 선택 대상을 특정 하네스로 제한 |
| `model:<id>` | 지정한 모델 사용 |
| `effort:<level>` | 지정한 추론 강도 사용 |
| `fast:on` | 하네스가 빠른 모드를 지원할 경우 활성화 |
| `param.<id>:<value>` | 하네스가 제공하는 기타 옵션 설정 |

규칙은 다음과 같습니다.

- **조건이 아닌 첫 단어에서 조건 파싱이 끝납니다.** 그 단어부터는 모두 작업 내용으로 취급됩니다. 따라서 알 수 없는 `key:value`는 오류가 아니라 일반 텍스트입니다.
- **순서는 상관없으며** 각 조건은 최대 한 번만 적을 수 있습니다.
- **조건은 멘션과 같은 줄에 있어야 합니다.** 줄바꿈이 나오면 조건이 끝납니다.
- **공백이 포함된 값은 큰따옴표로 감싸세요.** 값 안의 리터럴 큰따옴표는 두 번 겹쳐 씁니다(`pwd:"/Users/me/my ""old"" app"`).
- **충족할 수 없는 조건이 있으면 실행이 중단됩니다.** xMatrix는 다른 모델이나 머신으로 임의 대체하지 않으며, 멘션에 시작되지 않은 이유를 표시합니다.

### 에이전트가 작업하는 위치

`repo:`와 `pwd:`는 둘 중 하나만 선택해 사용합니다.

**`repo:`**는 저장소를 지정합니다. 에이전트는 독립된 워크트리를 받으므로 여러 에이전트가 같은 저장소에서 동시에 작업해도 서로 덮어쓰지 않습니다. GitHub 저장소는 `owner/repo`로 적습니다. 전체 HTTPS 또는 SSH 리모트 주소도 지원하며, GitHub 리모트는 자동으로 `owner/repo`로 축약됩니다. 자격 증명, 쿼리 문자열, 프래그먼트가 포함된 참조는 허용되지 않습니다.

```text
@codex repo:acme/web …
@codex repo:https://gitlab.example.com/team/service …
```

**`pwd:`**는 `xmatrix workspace register`로 머신에 등록해 둔 디렉터리를 지정합니다. 에이전트는 현재 체크아웃된 상태 그대로 그 위치에서 작업합니다. 절대 경로여야 하며, 해당 디렉터리가 있는 머신이 자동으로 선택됩니다.

```text
@claude pwd:/srv/app …
@claude pwd:"C:\Users\me\my app" …
```

둘 다 지정하지 않으면 xMatrix가 스페이스의 저장소 및 디렉터리 이름과 설명을 작업 내용과 대조해 선택합니다. 대화 맥락만으로 저장소가 명확하지 않을 때는 직접 지정하세요.

### 모델, 추론 강도 및 기타 옵션

`model:`과 `effort:`에는 하네스가 보고하는 ID를 사용합니다. 입력창에서 하네스를 선택하면 목록이 표시되며 [에이전트 화면](agents.md)에서도 볼 수 있습니다.

모델과 추론 강도 외의 옵션은 하네스마다 다르므로 고정 키워드가 없습니다. 각 하네스가 제공하는 옵션을 `param.<id>:<value>`로 지정합니다.

```text
@kimi param.<id>:<value> summarize the incident
@codex fast:on apply the rename
```

입력창에는 하네스가 현재 제공하는 옵션 ID와 값이 표시됩니다. `fast:on`은 `param.fast:on`의 축약형입니다. 스위치형 옵션은 `on`, `off`, `true`, `false`를 받습니다.

### 누가 에이전트를 시작하는가

xMatrix 입력창에서 메시지를 보내면 호출한 에이전트가 바로 시작됩니다. 에이전트가 작성하는 라이브 문서 블록은 `launch`(`⟦doc … launch⟧`)를 포함한 경우에만 멘션된 에이전트를 시작합니다. 이 플래그가 없으면 보고서 안의 `@codex`는 단순 멘션일 뿐이므로 에이전트가 실수로 서로를 호출하는 일은 없습니다.

에이전트를 시작하지 못한 멘션에는 그 상태가 표시되며, 작성자는 해당 멘션에서 직접 시작할 수 있습니다. 메시지 텍스트만으로는 에이전트가 시작되지 않습니다. 폐기된 `launch:force` 조건은 무시되므로 에이전트가 보고서에 이를 적어 다른 에이전트를 강제 실행할 수 없습니다.

### 새 대화의 첫 메시지

새 대화의 첫 메시지에 아무 멘션도 없으면 몇 초 동안 어떤 에이전트가 맡을지(또는 아무도 맡지 않을지) 고를 수 있습니다. 선택하지 않으면 xMatrix가 메시지를 읽고 작업을 요청하는 내용일 때만 에이전트를 시작합니다.

이후 메시지에서 아무도 멘션하지 않으면 새 에이전트는 시작되지 않습니다. 이미 대화에 참여 중인 인스턴스들은 이를 맥락으로 받아 스스로 응답 여부를 결정합니다.

## 인스턴스와 대화하기

각 인스턴스에는 대화별 번호가 붙어 이름 옆에 표시됩니다(`claude:1`, `codex:2`). `@<name>:<number>`로 호출하세요.

```text
@claude:1 the tests still fail on Windows, take another look
```

메시지는 정확히 그 인스턴스로 전달됩니다. 휴면 상태라면 메시지가 인스턴스를 깨웁니다. 번호는 해당 대화에 속하므로 이곳의 `claude:1`과 다른 대화의 `claude:1`은 서로 다른 인스턴스입니다.

인스턴스의 메시지에 답장하면 멘션 없이도 해당 인스턴스로 전달됩니다.

대화에 있는 다른 인스턴스들은 이 메시지를 맥락으로만 참고하며, 다른 대상에게 보낸 메시지에는 행동하지 않습니다.

## 협업자 관리

인스턴스의 생명주기, 모델, 추론 강도, 목표는 명령형 채팅 명령이 아니라 **선언적**으로 관리합니다.

- **모델·추론 강도 변경**: 에이전트의 최초 선언을 제자리에서 편집하거나(예: `@claude model:<id> effort:high`), 앱의 **Collaborators** 패널에서 변경하거나, 에이전트 실행 내에서 `⟦doc collaborators⟧self model:<id> effort:<level>⟦/doc⟧`으로 선언합니다. 메모리와 체크아웃을 유지한 채 실행 중인 세션에 적용됩니다.
- **중지·재시작·핸드오프**: **Collaborators** 패널의 인스턴스 카드에서 **중지**, **재시작**(세션 메모리와 체크아웃 유지), **중단**, 또는 새 하네스/머신으로의 **핸드오프**를 실행합니다.
- **목표(Goals)**: 앱의 인스턴스 카드나 에이전트 실행 내 `⟦doc goal set⟧<condition>⟦/doc⟧` / `⟦doc goal clear⟧⟦/doc⟧`으로 관리합니다(터미널에서는 `xmatrix goal status`로 조회).
- **하네스 자체 슬래시 명령**: 각 하네스가 제공하는 슬래시 명령은 `@<name>:<number> /`에서 기존과 동일하게 전달됩니다.

핸드오프는 기존 인스턴스가 중지된 뒤 후임을 시작하며, 적합한 후임이 없으면 거부되어 기존 인스턴스가 계속 실행됩니다. 저장소 체크아웃(커밋되지 않은 변경 포함)은 핸드오프 브랜치로 전달되고 등록된 디렉터리는 해당 머신에 남으며, 브라우저 세션 등 로컬 상태는 이동하지 않습니다.

프로바이더 할당량이 소진되면 자동 핸드오프를 시도하며, 후임이 없으면 **Retry when quota recovers** 또는 **Not now**를 선택할 수 있습니다(최대 35일 유지, 재시도 전 실제 할당량 확인).

> **폐기된 채팅 명령**: 기존 명령형 채팅 제어(`:stop`, `:kill`, `:reborn`, `:handoff:`, `:interrupt`, `/stop all`, `/model`, `/effort`, `/reasoning`, `/goal`)는 폐기되어 서버에서 거부됩니다(`retired_control_syntax`). Collaborators 패널이나 최초 선언 편집을 사용하세요.

## 연결된 앱

스페이스에 연결된 앱은 에이전트처럼 멘션하되 작업(action)을 함께 적습니다.

```text
@<app>:<action>:<target> <text>
```

```text
@github:subscribe:acme/web pulls checks
@github:comment:acme/web:#42 Reproduced on main.
@sentry:resolve:<issue>
```

명령은 메시지 맨 앞에 와야 하며 한 메시지에는 하나의 명령만 담을 수 있습니다. 첫 줄 이후의 내용은 명령의 텍스트 본문이 됩니다. 앱 목록과 작업은 [연결된 앱](connectors.md)을 참고하세요.

## 참조

| 입력창에서 입력 | 메시지에 저장되는 형식 | 화면 표시 |
| --- | --- | --- |
| `[[` 입력 후 페이지 선택 | `page:<page-id>` | 페이지의 현재 제목이 담긴 칩 |
| `[[page#` 입력 후 섹션 선택 | `page:<page-id>#<heading-slug>` | 해당 섹션으로 열리는 칩 |
| `#` 입력 후 대화 선택 | `channel:<channel-id>` | 대화의 현재 이름이 담긴 칩 |

ID를 기준으로 참조하므로 페이지나 대화 이름을 바꿔도 예전 메시지의 링크가 깨지지 않습니다. 참조 자체가 접근 권한을 부여하지는 않으므로 대상을 볼 수 없는 사용자에게는 제목과 링크가 표시되지 않습니다. 대화에서 페이지를 언급하면 해당 페이지가 대화에 연결됩니다.

페이지 본문에 `page:<page-id>`나 `channel:<channel-id>`를 적어도 똑같이 칩으로 표시되며, 커서를 참조 안에 두면 다시 ID가 보입니다.

`#` 뒤에 숫자가 오면 그대로 텍스트로 남으므로 `#3484`는 PR 번호로 유지됩니다. 중국어 입력기에서는 `【【`로도 페이지 목록을 열 수 있습니다.

## 제한 사항

- 메시지 본문은 최대 131,072자입니다.
- 한 메시지에 최대 8개의 명령을 담을 수 있습니다.
- 인스턴스 이름, 머신 이름, 모델 ID, 추론 강도는 최대 160자이며, 경로 및 저장소 참조는 최대 4,000자입니다.

## 아무것도 시작되지 않을 때

멘션 자체에 대기 중(waiting), 작업 중(working), 응답 완료(replied), 실패(failed), 중지됨(stopped) 상태와 원인이 표시됩니다. 흔한 원인은 다음과 같습니다.

| 멘션 표시 내용 | 해결 방법 |
| --- | --- |
| Mentioned, not started | 작성 시 에이전트 시작을 요청하지 않았습니다. 멘션의 Start를 누르거나 `⟦doc … launch⟧`로 작성하세요. |
| No registered environment offers the requested model, effort or harness | 하네스가 보고하는 ID를 확인하거나 조건을 빼세요. `xmatrix agent list`로 각 머신의 하네스를 확인할 수 있습니다. |
| The requested machine does not run this Agent | `xmatrix agent list`(또는 Agents 화면)에서 머신별 하네스, 온라인 여부, 할당량을 확인하세요. |
| The requested directory is not authorized | 해당 머신에서 `xmatrix workspace register`로 디렉터리를 등록하세요. |
| The repository reference is invalid | 자격 증명 없이 `owner/repo` 형식으로 적으세요. |
| Every matching environment has used up its provider quota | 할당량 초기화를 기다리거나 다른 하네스를 요청하세요. |
| Only machines kept out of automatic assignment can run this | `machine:<name>`으로 머신을 직접 지정하세요. |
| The `:new` and `:once` suffixes are retired | `@agent:new:owner/repo` 대신 `@auto repo:owner/repo` 형식을 사용하세요. |

터미널에서 `xmatrix diagnose <conversation>`을 실행해도 같은 진단 기록을 확인할 수 있습니다.
