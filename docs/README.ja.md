[English](../README.md) | [日本語](README.ja.md)

# ReformBox – Universal Lightbox（日本語）

WordPress の Lightbox を画像以外にも拡張するプラグインです。現在は **グループ・段落・ポスター画像付き動画** ブロックを直接ライトボックス化でき、**画像** は WordPress コア Lightbox に委譲します。ブロックエディタの標準 UI から設定するだけで、コード不要です。

[![WordPress Plugin Version](https://img.shields.io/wordpress/plugin/v/reformbox?logo=wordpress)](https://wordpress.org/plugins/reformbox/)
[![WordPress Tested](https://img.shields.io/wordpress/plugin/tested/reformbox?logo=wordpress)](https://wordpress.org/plugins/reformbox/)
![GitHub License](https://img.shields.io/github/license/tbshiki/reformbox)

> **ステータス:** v0.3.5 - アクセシビリティ強化と開発依存の更新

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
`split` モードでは `Preview` の直下子 Group は本文表示、`Modal` の直下子 Group はモーダル表示、未割り当て（`none`）の直下子 Group は両方に表示されます。モーダル側が空になる場合は、空モーダルを避けるため表示用コンテンツへフォールバックします。
`スロット種別` の UI は split 親の**直下の子 Group** でのみ表示されます。
親のグループで ReformBox が有効な場合、内側ブロックの ReformBox 設定は親に継承され、子ブロック側の設定UIは無効化されます。

### 設定項目

| 設定 | 対象 | オプション |
|---|---|---|
| ReformBox を有効化 | グループ, 段落, ポスター画像付き動画 | ON / OFF |
| Core 画像 Lightbox を有効化 | 画像 | ON / OFF（`core/image` の `lightbox.enabled` を連携して切替） |
| 表示モード | グループ（ReformBox 有効時） | Same / Split |
| スロット種別 | split 親配下の直下子 Group | Preview / Modal / Preview + Modal (Both) |
| オーバーレイクリックで閉じる | グループ, 段落, ポスター画像付き動画 | ON / OFF |

オーバーレイ背景の色と透過率（全体設定）は **WP 管理画面 -> 設定 -> ReformBox** で変更できます。
背景を既定から変えると、閉じるボタンは白か黒に切り替わります。ただし、背景から透けて見えるページがどんな色でもコントラスト 3:1 以上を保てるときだけです。薄い背景や中間の明るさの背景で、白も黒も保てないときは、既定の背景のときと同じ色のままです。
同じ設定画面は **管理画面 -> プラグイン -> ReformBox の Settings（設定）** からも開けます。

## 動作要件

- WordPress 6.4 以上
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

## 変更履歴

### 0.3.6

- WordPress 7.2 で動作確認（フロント表示・エディタ・コア画像ライトボックス委譲）し、`Tested up to` を 7.2 へ更新
- Group・段落のトリガーのマウスカーソルを虫眼鏡（`zoom-in`）から指（`pointer`）に変更。押すとカード型のダイアログが開くボタンであり、split モードでは別の内容が開くため、「拡大」を示すカーソルは合わなかった。コアの画像ライトボックスと、ポスターを押して開く動画は `zoom-in` のまま
- ライトボックスの中身の上で、閉じることを示す `zoom-out` カーソルが出ないよう修正。中身をクリックしても閉じないため（コアの画像ライトボックスも Gutenberg #78898 で、画像のクリックでは閉じず、カーソルも出さない形に変更）。文字の上では文字選択カーソル（I ビーム）、リンクの上では指になる。`zoom-out` は閉じる背景の上だけに出し、「オーバーレイクリックで閉じる」をオフにしたブロックでは背景にも出さない
- オーバーレイ背景の色・透過率の CSS を全ページに出さないよう修正。既定から変えると、ライトボックスの無いページも含めて全ページの `<head>` に `<style id="reformbox-overlay-inline-inline-css">` が出ていた。ReformBox 用の規則は `reformbox-view` のスタイルに付け、ReformBox のライトボックスを描いたページだけに出す。コア画像ライトボックス用の規則は、コアが画像ライトボックスを描いたページだけに出す（`reformbox-core-overlay-inline`）。ブロックテーマ・クラシックテーマの両方に対応
- オーバーレイ背景を変更したとき、閉じるボタンの色を背景に合わせて白か黒に切り替えるよう変更（背景から透けて見えるページがどんな色でも WCAG のコントラスト 3:1 以上を保てるときだけ）。これまでは既定の色のままだったため、背景を暗くすると見えなくなっていた。コア画像ライトボックスの閉じる・前後ボタンも、コア用の背景設定に合わせて同様に切り替える。薄い背景や中間の明るさの背景で、白も黒も 3:1 を保てないときは、既定の背景のときと同じ色のまま（0.3.5 と同じ）。背景が既定のままなら変わらない
- 開閉アニメーションの keyframes 名に `reformbox-` を付け、コアの画像ライトボックスと名前が重ならないよう修正。同じ名前の keyframes は後から読み込まれた定義がページ全体に効くため、両方があるページでは ReformBox の定義がコアのアニメーションを上書きしていた。WordPress 7.2 でコアのズームに切り抜き（`clip-path`）が加わり、切り抜いた画像を開くと最初のフレームで切り抜き前の画像全体がはみ出して見えていた。ReformBox のアニメーションの見た目は変わらない
- 閲覧者が「視差効果を減らす」（`prefers-reduced-motion: reduce`）を設定しているとき、自動再生の動画をライトボックスを開いても再生しないよう変更。一時停止の状態で開き、コントロールから再生できる（コントロール無しで保存した動画にも、このときはコントロールを表示する）。WordPress 7.2 のコアの動画ブロックも、この閲覧者には自動再生しない。自動再生でない動画は変わらない
- 最小幅・最小高さを付けた動画（WordPress 7.2 の動画ブロックの寸法設定。`<video>` のインライン `min-width` / `min-height` として保存される）が、狭い画面でライトボックスからはみ出す問題を修正。インラインの指定がライトボックスの大きさの指定に勝ち、375px では動画の一部しか見えずコントロールも隠れていた。ライトボックス内では動画の箱の大きさを `!important` で固定する。影・duotone・保存済みのマークアップはそのまま

### 0.3.5

- ライトボックスを閉じる際、テーマ・WordPress コア・他プラグインが元から指定した `inert` を保持し、ReformBox 自身が付与した属性だけを解除するよう修正
- フォーカストラップの対象をメディアコントロール・iframe・summary・編集可能要素へ拡張し、disabled・非表示・inert 配下・負の tabindex は除外。キーボードだけで動画コントロールへ移動・操作できるよう改善
- `adm-zip` と WordPress ビルドツールを更新し、開発依存の既知脆弱性を削減。`npm audit --omit=dev` は 0 件を維持し、配布プラグインに npm の実行時依存は含まれない

### 0.3.4

- WordPress 7.1 で動作確認（フロント表示・エディタ・コア画像ライトボックス委譲）し、`Tested up to` を 7.1 へ更新
- ライトボックス表示中、オーバーレイ以外の body 直下要素を `inert` にする対応を追加（コアの画像ライトボックスの `setInertElements` と同じ方式）。`aria-modal` だけでは支援技術の仮想カーソルが背景を読み上げてしまう問題を解消
- コア画像ライトボックスの CSS が読み込まれるページで、オーバーレイの不透明度設定が無視される問題を修正。コアが同じ `.scrim` を同詳細度かつ後ろで指定するため、動画オーバーレイは alpha を失って完全不透明になり、コンテンツ用ダイアログは `prefers-reduced-motion` 時に 0.9 × 0.9 になっていた。不透明度は rgba の alpha 側だけで決まるよう統一
- スマートフォン幅でコンテンツ用ライトボックスがほぼ画面幅いっぱいに表示される問題を修正。左右の余白をどの画面幅でも 16px に統一（media オーバーレイと同じ値）
- 内容が短い場合にダイアログが極端に細く（375px 幅で 88px）なる問題を修正し、最小幅を確保
- ダイアログ幅計算から 480px の JavaScript ブレークポイントを撤去。開いたまま画面回転・リサイズしても幅が古い値のまま残らないよう修正
- 閉じるボタンに WordPress 7.1 のコアクラス `wp-lightbox-close-button` を追加（コアが 7.1 で `close-button` から改名）。あわせてコアのボタン寸法を ReformBox 側 CSS にも反映し、コアのライトボックス CSS の有無で見た目が変わらないよう統一

### 0.3.3

- ライトボックス外観設定用に `設定 -> ReformBox` の専用設定ページを追加
- プラグイン一覧のアクションリンクに `Settings` を追加し、設定画面へ直接遷移できるよう改善
- ReformBox 独自オーバーレイの外観設定を「背景色 + 透過率」の 1 系統へ統合
- WordPress コア画像ライトボックス用の外観上書き設定は独立した設定として維持
- 0.3.3 リリース向けにメタデータとドキュメントを同期

### 0.3.2

- ReformBox のライトボックス用スタイルを ReformBox オーバーレイのセレクタに限定し、WordPress コア Lightbox へ意図せず影響しないよう修正
- 閉じるアニメーション中のクリック抜けを防止し、フェードアウト中に背面リンクが誤って発火しないよう修正
- 有効なオーバーレイ対象が存在する場合にのみ `preventDefault` を呼ぶよう、トリガーの起動処理を修正
- オーバーレイのクリーンアップ完了まで最終キーフレーム状態を維持し、閉じるアニメーション終端のちらつきを修正

### 0.3.1

- 画像ライトボックスは WordPress コアへ委譲し、ReformBox はコアトグルのみ同期する挙動をドキュメントで明確化
- 動画セルフライトボックスはポスター画像必須であり、ポスターが表示トリガーになることをドキュメントで明確化
- README / README.ja / readme.txt の文言を現在のプラグイン挙動に合わせて同期

### 0.3.0

- プラグインブートストラップとコアクラスのドキュメントに対する PHPCS 整理
- 一貫した lint のため、WordPress 標準の `phpcs.xml.dist` をプロジェクトに追加
- リリースに向けてドキュメントとバージョンメタデータを同期

### 0.2.0

- 初期実装を完成
- WordPress コアに寄せたライトボックス挙動へ調整
- コンテンツ/メディアオーバーレイの UX を修正（レイアウト、アニメーション、スクロールロック）
- `core/group` 向けに Group 分割モード（表示用/モーダル用スロット）を追加

### 0.1.0

- 初回リリース
- Group ブロックをライトボックスコンテナとして対応
- Image / Video ブロックのセルフライトボックスに対応
- Paragraph ブロックのセルフライトボックスに対応
- WordPress コア準拠のズームアニメーションを追加
- キーボード操作とアクセシビリティ対応を追加

## ライセンス

GPL-2.0-or-later
