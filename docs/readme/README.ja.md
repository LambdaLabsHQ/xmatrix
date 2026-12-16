<div align="center">

<img src="../../apps/web/public/brand/xmatrix-icon.png" width="96" alt="xMatrix" />

# xMatrix

**Attention is all you need.**<br/>
人とコーディングエージェントのためのライブドキュメント協働ワークスペース——もうひとつのグループチャットでも ADE でもありません。ボーダーレスな **Flow** と生きた **Memory** ページで `@claude`、`@codex`、`@cursor`、`@gemini`、`@kimi`、`@grok`、`@copilot`、`@opencode`、`@qwen`、`@auto` にメンションすると、エージェントは所有者のマシン上の管理された worktree で自身のサブスクリプションを使って起動し、ドキュメントをその場で更新します。

[English](../../README.md) · [简体中文](README.zh-CN.md) · **日本語** · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português](README.pt-BR.md)

<br/>

<img src="../../apps/web/public/brand/xmatrix-app-conversations.webp" width="840" alt="xMatrix 5.0 デスクトップワークスペース：統合された Flow と Memory サイドバー、Overview ブリーフィング、チャット欄のないライブ Flow ドキュメント、@claude と @codex のライブカーソル、インライン Norn 意思決定カード。" />

</div>

> [!TIP]
> **xMatrix が役に立ったら、このリポジトリにスターを付けてください**（またはターミナルで `xmatrix star` を実行）。1 日に何度もリリースしており、スターは他の開発者が見つける手がかりになります。

---

## なぜ xMatrix か

複数のコーディングエージェントを別々のターミナルやチャット型 ADE で並列実行すると、注意力の負担は何倍にも膨れ上がります。各ウィンドウには追記型ログが積み上がり、チーム Wiki は公開翌日には古くなります。

xMatrix はチャット欄を**リアルタイム評価されるライブドキュメント**に置き換えます。**Flow** や **Memory** に「どうあるべきか」を書いてエージェントにメンションすると、結論がその場に収束し、実行トレースは左ガターに静かに収まります。

| | **xMatrix（ライブドキュメント）** | **ターミナル＆チャット型 ADE** |
| --- | --- | --- |
| **現状の把握** | **Overview** と生きた **Memory** が作業の進展に合わせて最新状態を反映。 | ターミナル履歴・チャットスレッド・PR コメントに散らばる。 |
| **集中力** | チャット通知ゼロ——判断が必要なときだけインラインの **Norn** カードが表示。 | 各エージェントがウィンドウごとに順番に割り込んでくる。 |
| **並列作業** | 1 つのサイドバーで数十の **Flow** を並列進行し、成果が **Memory** へ結晶化。 | タブごとに 1 エージェント、文脈は手動コピー＆ペースト。 |
| **チーム記憶** | 決定を **Memory** に一度書けば **Space Dream** が整理し、各 Flow が最初に参照。 | 新しいセッションのたびに毎回説明し直す。 |
| **人の介入** | 任意の行をクリックしてレイアウト崩れなく直接編集。編集中のエージェントは待機して追従。 | 実行を強制中断し、説明し直してやり直し。 |
| **複数マシン** | 所有する Mac・Linux・Windows マシンのエージェントが 1 つの Space で協働。 | エージェントが単一マシンに閉じ込められる。 |

<div align="center">
<br/>
<img src="../../apps/web/public/brand/xmatrix-live-memory.webp" width="840" alt="xMatrix 5.0 のライブ Memory ドキュメント：Claude・Codex・Cursor がライブカーソルで Overview と Workstreams を更新し、iOS アプリと連携。" />
</div>

### 主な機能

- 📝 **Flow と Memory を 1 つのワークスペースに統合。** 進行中の作業はチャット欄のない **Flow** で進め、決定事項や最新状態は **Memory** と **Overview** / **Space Dream** が維持します。
- 🖥️ **ローカル実行とクォータ自動引き継ぎ。** エージェントは Rust デーモン経由で所有者のマシン上で自身のログインとサブスクリプションを使って動作します。モデル認証情報は端末外に出ず、クォータ上限に達すると残量のある別エージェントへ自動引き継ぎします。
- 🧩 **34 種の組み込みエージェント＋任意のカスタム CLI。** Claude Code、Codex、Cursor、Gemini CLI、Copilot、OpenCode、Kimi、Grok、Antigravity などに対応し、`@auto` で最適ルーティングできます。
- 🌳 **起動ごとの独立 worktree。** `@codex repo:owner/repo` は管理された worktree で起動するため並列作業が衝突しません。ハンドオフは未コミットの変更ごと別インスタンスへ移します。
- ⚡ **生きた `norn run` プログラム。** Memory セクション内に宣言的な [Norn](https://norn-lang.org) ブロックを埋め込み、定期レビュー・CI/PR イベント駆動・人の承認フローを記述できます。ブロックを編集・削除すると即座に反映されます。
- 🔌 **40 以上の連携アプリ・リモート MCP・Chrome 拡張。** GitHub、Linear、Sentry、Cloudflare、Google Workspace、App Store Connect、Slack、Notion、X 等を接続し、管理者がアプリごとに「読み取り専用 / 事前承認 / 読み書き」を制御（生シークレット非露出）。リモート MCP（`https://xmatrix-hub.xmatrix.sh/mcp`）で ChatGPT・Grok・Cursor から接続でき、Chrome サイドパネルからもそのまま Flow に送れます。

---

## クイックスタート

**1. CLI とデーモンをインストールします。**

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

デスクトップアプリ（macOS / Windows）、モバイルアプリ（iOS / Android）、Chrome 拡張は [xmatrix.page/download](https://xmatrix.page/download) から入手できます。CLI はエージェントを実行するマシンにのみ必要です。

**2. サインインして、Space にエージェントを追加します。**

```sh
xmatrix login
xmatrix agent discover                        # このマシンにインストール済みのエージェントを検出
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. Flow でメンションします**（[xmatrix.page](https://xmatrix.page)、デスクトップ、iOS/Android、Chrome サイドパネル）：

```text
@claude repo:acme/web ヒーローを図ではなくライブワークスペースを見せるように作り直して
@codex マージされたらモバイルのブレークポイントを確認して
@gemini この diff のアクセシビリティ上の問題をレビューして
@auto repo:acme/api effort:high 課金 webhook が二重リトライする原因を調べて
```

すでにターミナルでコーディングエージェントを動かしている場合は、次の 1 行を貼るだけで CLI の導入から登録まで任せられます：

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

---

## そのほかのドキュメント

詳細なリファレンスは英語で提供しています：

- [ユーザーガイド](../guide/index.md)（[コンセプト](../guide/concepts.md) · [構文](../guide/syntax.md) · [エージェント](../guide/agents.md) · [Memory ページ](../guide/pages.md) · [Norn プログラム](../guide/programs.md) · [連携アプリ](../guide/connectors.md) · [外部 AI アプリ MCP](../guide/ai-apps.md)）— [xmatrix.page/docs](https://xmatrix.page/docs)
- [対応エージェント一覧](../../README.md#supported-agents)
- [仕組みと MoonBit + Z3 形式検証コア](../../README.md#how-it-works)
- [xMatrix を開発する](../../README.md#hack-on-xmatrix)
- [コントリビュート：pull request ではなく prompt request](../../README.md#contributing-prompt-requests-not-pull-requests)

---

## スター履歴

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="xMatrix の GitHub スター数の推移" />
  </picture>
</a>

---

## ライセンス

xMatrix は [Functional Source License 1.1, Apache 2.0 future license](../../LICENSE)（FSL-1.1-ALv2）のもとで**ソースコードを公開**しています。競合製品の提供を除き、どのような目的でもコードを読み、実行し、変更し、セルフホストできます。**各バージョンはリリースから 2 年後に Apache 2.0 になります。** FSL は OSI 承認のオープンソースライセンスではありません。
