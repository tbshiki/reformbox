[English](../README.md) | [日本語](README.ja.md)

# ReformBox – Universal Lightbox（日本語）

WordPress の Lightbox を画像以外にも拡張するプラグインです。現在は **グループ・段落・ポスター画像付き動画** ブロックを直接ライトボックス化でき、**画像** は WordPress コア Lightbox に委譲します。ブロックエディタの標準 UI から設定するだけで、コード不要です。

[![WordPress Plugin Version](https://img.shields.io/wordpress/plugin/v/reformbox?logo=wordpress)](https://wordpress.org/plugins/reformbox/)
[![WordPress Tested](https://img.shields.io/wordpress/plugin/tested/reformbox?logo=wordpress)](https://wordpress.org/plugins/reformbox/)
![GitHub License](https://img.shields.io/github/license/tbshiki/reformbox)

> **ステータス:** v0.3.8 - グループの分割モード・暗いテーマ・スマホでの表示の修正と、ブロックの表示を変えるほかのプラグインへの対応。WordPress 6.6 以上が必要

## ReformBox とは？

従来の Lightbox プラグインは「画像を拡大表示」するだけでした。ReformBox は Lightbox を **対応ブロック向けの汎用コンテンツコンテナ**として再定義し、Gutenberg ブロックの内容をモーダル表示できるようにします。

### 使用例

- **画像拡大（Core 連携）** - 画像リンクのクリックで WordPress コア Lightbox を表示（ReformBox はサイドバーの Core Lightbox トグル連携を提供）
- **動画プレイヤー（ポスター必須）** - ポスター画像（カバー画像）をクリックして、Lightbox オーバーレイ内で動画を再生
- **詳細ポップアップ** - 説明文、FAQ、追加情報をモーダルで表示
- **CTA モーダル** - お問い合わせフォームやメッセージを表示
- **コンテンツプレビュー** - テキスト + 画像 + ボタンなどのグループコンテンツをモーダル化
- **ギャラリー** - *(将来予定)* 前/次のナビゲーション付き複数コンテンツ表示

## 機能一覧

| 機能 | 状態 |
|---|---|
| 画像ブロック -> ライトボックス（WordPress コア） | ✅ |
| 動画ブロック -> ライトボックス（ポスター画像必須） | ✅ |
| グループブロック -> ライトボックスコンテナ | ✅ |
| グループ分割モード（表示用/モーダル用スロット） | ✅ |
| 段落ブロック -> セルフライトボックス | ✅ |
| Zoom アニメーション（コア準拠） | ✅ |
| ESC キーで閉じる | ✅ |
| オーバーレイクリックで閉じる（任意） | ✅ |
| フォーカストラップ & キーボード操作 | ✅ |
| ARIA ダイアログ属性 | ✅ |
| 表示中の背景の不活性化（inert） | ✅ |
| アセット遅延ロード | ✅ |
| RTL 対応 | ✅ |
| 管理画面の設定ページ（`設定 -> ReformBox`） | ✅ |
| プラグイン一覧の `Settings` クイックリンク | ✅ |
| ギャラリーナビゲーション（前/次） | 🔜 予定 |
| 埋め込みブロック対応 | 🔜 予定 |
| カスタムアニメーションフック | 🔜 予定 |

## 仕組み

ReformBox は対応ブロックのサイドバーに **「ReformBox」パネル**を追加します。カスタムブロックの学習は不要です。既存のコアブロックをそのまま拡張します。

### ブロックの役割

| 役割 | 対応ブロック | 説明 |
|---|---|---|
| **コンテナ** | グループ | `same`（本文とモーダルで同じ内容）と `split`（直下の子 Group を表示用/モーダル用に分離）の両方に対応 |
| **セルフライトボックス** | 段落, ポスター画像付き動画 | クリックで自身をライトボックス表示（動画はポスター画像をトリガーとして使用） |
| **Core 画像連携** | 画像（`core/image`） | ReformBox パネルのトグルで Core Lightbox 設定（`lightbox.enabled`）を切り替え。表示/クリック挙動は WordPress コアが担当 |

### 使い方

1. **対象ブロックを配置** - グループ/段落/画像、またはポスター画像付きの動画ブロックを追加します。
2. **ReformBox を有効化** - サイドバーの ReformBox パネルで有効化します（画像は Core Lightbox トグルを切り替え）。
3. **完了** - 訪問者がブロックをクリックすると、同内容がモーダルオーバーレイで表示されます。

動画ブロックの場合は、先にブロック設定でポスター画像を設定してから、ReformBox パネルの「クリックでライトボックス表示」を ON にします。ポスター画像が未設定の場合、このトグルは有効化できません。
画像ブロックの場合は ReformBox パネルの「Enable Core Image Lightbox」で WordPress コア Lightbox を ON/OFF します。ReformBox が画像オーバーレイを独自実装するのではなく、画像リンクのクリック挙動と表示はコア実装をそのまま利用します。
グループブロックでは `表示モード` を選べます。`same` は従来どおり同内容表示、`split` は**直下の子 Group** の `スロット種別` で表示用/モーダル用を分離します。
`split` モードでは `Preview` の直下子 Group は本文表示、`Modal` の直下子 Group はモーダル表示、未割り当て（`none`）の直下子 Group は両方に表示されます。モーダル側が空になる場合は、空モーダルを避けるため表示用コンテンツへフォールバックします。表示用の中身が無い場合（`Modal` の直下子 Group、空の段落、空の Group だけの場合）は、本文の代わりに、モーダルを開く「詳細を開く」ボタンを表示します。
`スロット種別` の UI は split 親の**直下の子 Group** でのみ表示されます。
親のグループで ReformBox が有効な場合、内側ブロックは親に従います。子ブロック側の設定 UI はオフ・無効と表示され、子が自分のライトボックスを持つことはありません。子の設定そのものは保存されたまま残り、親を無効にするとまた効きます。

### 設定項目

| 設定 | 対象 | オプション |
|---|---|---|
| ReformBox を有効化 | グループ, 段落, ポスター画像付き動画 | ON / OFF |
| Core 画像 Lightbox を有効化 | 画像 | ON / OFF（`core/image` の `lightbox.enabled` を連携して切替） |
| 表示モード | グループ（ReformBox 有効時） | Same / Split |
| スロット種別 | split 親配下の直下子 Group | Preview / Modal / Preview + Modal (Both) |
| オーバーレイクリックで閉じる | グループ, 段落, ポスター画像付き動画 | ON / OFF |

オーバーレイ背景の色と透過率（全体設定）は **WP 管理画面 -> 設定 -> ReformBox** で変更できます。
背景を既定から変えると、閉じるボタンは白か黒に切り替わります。ただし、背景から透けて見えるページがどんな色でもコントラスト 3:1 以上を保てるときだけです。薄い背景や中間の明るさの背景で、白も黒も保てないときは、テーマの `contrast` の色（無ければ濃い灰色）になります。既定の背景のときは黒です。
グループと段落のライトボックスのカードは白です。ただし、暗い配色のテーマなど、テーマが `theme.json` かスタイルで決めた文字色が、白よりテーマの背景（色・グラデーションのどちらか、または両方）の上で読みやすいときは、その背景になります。文字が白の上でも読める灰色のときは、テーマの見出しやリンクがその背景では読みにくければ、白のままです。文字が明るくて白では読めず、合う背景も無いときは、黒に近い色になります。
同じ設定画面は **管理画面 -> プラグイン -> ReformBox の Settings（設定）** からも開けます。

## 動作要件

- WordPress 6.6 以上
- PHP 7.4 以上
- ブロックエディタ（Gutenberg）

## インストール

1. このリポジトリを `wp-content/plugins/reformbox/` にダウンロードまたは clone
2. `npm install && npm run build` を実行
3. WP 管理画面 -> プラグイン -> **ReformBox - Universal Lightbox** を有効化

## 開発

```bash
# 依存関係インストール
npm install

# 開発ビルド（ウォッチモード）
npm run start

# プロダクションビルド
npm run build

# 配布用プラグイン ZIP を作成（reformbox.zip）
npm run release:zip
```

### 配布用 ZIP の作成

リリース前は次の手順を実行します。

```bash
npm install
npm run lint:js
npm run lint:css
npm run release:zip
```

プロジェクトルートに `reformbox.zip` が生成され、**WP 管理画面 -> プラグイン -> プラグインを追加 -> プラグインのアップロード** からそのままインストールできます。

この ZIP にはコンパイル済みアセットだけでなく、生成元を確認できる `src/`, `package.json`, `webpack.config.js` も含めています。WordPress.org 審査でソースを追える状態を維持するためです。

ZIP の作成（`npm run release:zip` / `npm run package:zip` / `--svn-dir` による同期）は、次の場合に何も書き出さずに中断します。

- バージョンの記載が食い違っている（`npm run check:version` と同じ検査）
- `package.json` の `files` に書いた項目が存在しない（`npm run build` 前の `build/` など）
- プラグイン直下に、`files` で同梱するものにも `scripts/plugin-zip.js` 冒頭の開発用一覧にも無い項目がある。新しいファイルが ZIP から黙って落ちるのを防ぐためです。git が無視する項目は対象外です。

成功すると、収録したファイルの一覧、ZIP のサイズ、SHA-256、元にしたコミットを表示します。同梱するパスにそのコミットとの差分があるときは警告を出します（ZIP は作成されます）。

### WordPress.org リリース

公式ディレクトリ向けにリリースする場合は、次を実行します。

```bash
npm install
npm run lint:js
npm run lint:css
npm run build
npm run release:zip
```

その後に以下を確認します。

1. **Plugin Check** プラグインの `Plugin Repo` ルールセットを通す
2. `Tested up to` を更新する前に、最新の安定版 WordPress で動作確認する
3. ビルド済み `build/` を含めて WordPress.org SVN の `trunk/` へ配置する
4. 初回 SVN 反映前に、割り当てられたプラグインディレクトリの slug が `reformbox` であり、Text Domain と一致していることを確認する
5. 同じ内容を `tags/<version>/` にも配置し、`readme.txt` の `Stable tag` と同期する

### プロジェクト構成

```text
reformbox/
├── reformbox.php              # プラグインブートストラップ
├── includes/
│   └── class-reformbox.php    # コアクラス（アセット管理 + render_block フィルタ）
├── src/
│   ├── editor/
│   │   ├── index.js           # ブロックエディタ拡張（フィルタ + UI）
│   │   └── editor.css         # エディタ専用スタイル
│   ├── view.js                # フロントエンドライトボックス（バニラ JS）
│   └── style.css              # フロントエンドスタイル
├── build/                     # コンパイル済みアセット（git-ignored）
├── package.json
└── webpack.config.js
```

### アーキテクチャ

- **カスタムブロック不使用** - WordPress JS フィルタ（`blocks.registerBlockType`, `editor.BlockEdit`, `editor.BlockListBlock`）でコアブロックを拡張
- **画像ライトボックスは Core 優先** - `core/image` のセルフライトボックスは WordPress コア Lightbox に委譲
- **カスタムオーバーレイも Core に寄せる** - `wp-lightbox-overlay`, `wp-lightbox-close-button` / `close-button`, `wp-lightbox-container` など、使える箇所ではコア Lightbox のクラス規約に合わせる
- **サーバーサイドレンダリング** - PHP `render_block_core/{name}` フィルタでフロントエンドにライトボックス HTML を注入
- **Group 分割レンダリング** - `split` 時は子 `core/group` を表示用/モーダル用に振り分け、モーダル未設定時は安全にフォールバック
- **非破壊的設計** - `save()` を変更しないため、プラグインの有効/無効に関わらずブロックは常に有効
- **遅延ロード** - ライトボックス対応ブロックがページに存在する場合のみ CSS/JS をエンキュー。オーバーレイ背景を変更したときのインライン CSS も同様
- **動画は開くまで先読みしない** - セルフライトボックスの動画は、オーバーレイを開くまで eager preload / autoplay を抑制。自動再生の動画は、閲覧者が「視差効果を減らす」を設定していなければ開いたときに再生する（設定している場合は、一時停止の状態でコントロールを表示して開く）
- **軽量フロントエンド** - WordPress 依存なしのバニラ JS（ミニファイ後 約2.3 KB）

### Core レイアウト追従リファレンス

今後、WordPress コアの Lightbox レイアウトに追従する際の参照先は以下です。

- `CORE_LIGHTBOX_LAYOUT_REFERENCE.md`
- `GROUP_SPLIT_LIGHTBOX_DESIGN.ja.md`（表示用/モーダル用の分離設計）

### CSS カスタマイズ

テーマで以下のクラスをオーバーライドできます。

```css
.reformbox-overlay { }          /* フルスクリーン背景 */
.reformbox-lightbox-container { }/* モーダルボックス */
.reformbox-content { }          /* 内部コンテンツラッパー */
.reformbox-close { }            /* 閉じるボタン */
.reformbox-overlay--media { }   /* 画像/動画バリアント */
```

コンテナの `cursor` は、コアの画像ライトボックスの CSS に上書きされないよう `.reformbox-overlay.wp-lightbox-overlay .reformbox-lightbox-container` で指定しています。変える場合は、これ以上の詳細度のセレクタを使ってください。

閉じるボタンの色を変える場合は、`color` ではなく `--reformbox-close-color` を、`.reformbox-close { --reformbox-close-color: #fff; }` のように指定してください。

グループと段落のライトボックスのカードの色を変える場合は、テーマの明るい文字が明るいカードに載らないよう、背景と文字色を両方指定してください。背景は、テーマのグラデーションの下に隠れないよう、`background-color` ではなく `background` で指定します。見出しやリンクに別の色が付いているときは、その色のまま変わりません。新しいカードの上で読めなければ、それらの色も指定してください。

```css
.reformbox-overlay[data-reformbox-dialog-type="content"] .reformbox-content { background: #fff; color: #111; }
```

## 変更履歴

変更履歴は英語で管理しています。

- 最近のバージョン: [readme.txt](../readme.txt) の Changelog（[WordPress.org のプラグインページ](https://ja.wordpress.org/plugins/reformbox/#developers)にも表示されます）
- それより前のバージョン: [changelog.txt](../changelog.txt)

## ライセンス

GPL-2.0-or-later
