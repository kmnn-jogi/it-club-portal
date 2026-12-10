# プロジェクト概要

この文書は、リポジトリ内の主要ファイルと役割を把握するための案内です。実装の詳細や最新の挙動は、リンク先のソースコードを参照してください。

## プロジェクトの概要

- 部活動向けの公開サイト、部員ポータル、幹部管理画面、最高管理者画面を提供します。
- Cloudflare Pages Functions と D1 を利用する構成です。リクエスト処理は `functions/`、画面とブラウザー側の処理は `public/` にあります。
- 複数のクラブをテナントとして扱い、URLのクラブslugに応じてサイトデータを分離します。
- 現在のアプリケーションバージョンは `1.0.0` です。定義場所は [`functions/tenant.js`](./functions/tenant.js) の `APP_VERSION` です。

## ディレクトリ構成

```text
functions/
  _middleware.js       クラブURLの振り分けと共通リクエスト処理
  api/[[route]].js     /api/* のAPIルーター
  platform.js          最高管理者向けAPI、クラブ管理、全体バックアップ
  tenant.js            DBスキーマ、テナント分離、認証・暗号関連の共通処理

public/
  *.html, *.htm        公開ページおよび管理画面
  portal/              部員ポータル各画面
  blog/                公開ブログ
  css/                 共通・テーマ・管理画面スタイル
  js/                  各画面のブラウザー側処理
```

## 画面とフロントエンド

| ファイル | 役割 |
|---|---|
| [`public/index.html`](./public/index.html) | クラブの公開トップページ |
| [`public/clubs.html`](./public/clubs.html) | 公開中のクラブ一覧 |
| [`public/links.html`](./public/links.html) | リンクプロフィール／リンク一覧 |
| [`public/showcase.html`](./public/showcase.html) | 作品展示ギャラリー |
| [`public/blog/index.html`](./public/blog/index.html) | 公開ブログ一覧 |
| [`public/blog/post/index.html`](./public/blog/post/index.html) | ブログ記事表示 |
| [`public/portal/index.html`](./public/portal/index.html) | 部員ポータル |
| `public/portal/schedule/index.html` | ポータルの予定表 |
| `public/portal/works/index.html` | ポータルの作品一覧 |
| `public/portal/work/index.html` | 作品詳細 |
| `public/portal/blog/index.html` | ポータル内ブログ |
| `public/portal/blog-editor/index.html` | ブログ編集 |
| `public/portal/forms/index.html` | フォーム・アンケート |
| [`public/admin-panel.htm`](./public/admin-panel.htm) | クラブ幹部向け管理画面 |
| [`public/superadmin.html`](./public/superadmin.html) | 最高管理者向け管理画面 |
| [`public/works-template-editor.html`](./public/works-template-editor.html) | 作品ページ用テンプレート編集ツール |

### ブラウザー側スクリプト

| ファイル | 役割 |
|---|---|
| [`public/js/core.js`](./public/js/core.js) | 共通API・画面ヘルパー、サイトナビゲーションやフッター |
| [`public/js/public.js`](./public/js/public.js) | 公開ページの表示処理 |
| [`public/js/portal.js`](./public/js/portal.js) | 部員ポータルの表示・操作 |
| [`public/js/admin.js`](./public/js/admin.js) | 幹部管理画面 |
| [`public/js/superadmin.js`](./public/js/superadmin.js) | 最高管理者画面 |
| [`public/js/clubs.js`](./public/js/clubs.js) | クラブ一覧・回転表示 |
| [`public/js/editor.js`](./public/js/editor.js) | 編集機能 |
| [`public/js/admin-tour.js`](./public/js/admin-tour.js) | 管理画面の操作ガイド |

### スタイルシート

- [`public/css/common.css`](./public/css/common.css): 共通レイアウト・コンポーネント。
- [`public/css/theme.css`](./public/css/theme.css): サイトテーマと色設定。
- [`public/css/easy-admin.css`](./public/css/easy-admin.css): 幹部管理画面向けスタイル。

## サーバー側の主要ファイル

### [`functions/_middleware.js`](./functions/_middleware.js)

リクエストの先頭でテナントを判定します。URL先頭のslugから有効なクラブを特定し、テナント用のパスへ振り分けます。テナントの一時停止状態や既定クラブ向けのリダイレクトも扱います。

### [`functions/api/[[route]].js`](./functions/api/[[route]].js)

`/api/*` の共通ルーターです。公開データ、ログイン、予定、フォーム、作品、ブログ、アクセス履歴、クラブ管理APIなどを処理します。最高管理者の `/api/platform/*` は [`functions/platform.js`](./functions/platform.js) に引き渡されます。

主なAPIグループ:

- 公開情報: `/api/clubs`, `/api/landing-info`, `/api/site-branding`, `/api/showcase/*`, `/api/blog/public*`
- 認証・セッション: `/api/login`, `/api/site-login`, `/api/logout`
- 部員機能: `/api/schedule`, `/api/forms`, `/api/work-requests`, `/api/portal/blog*`
- 幹部機能: `/api/admin/*`（設定、作品、予定、フォーム、ブログ、バックアップ等）
- 最高管理者機能: `/api/platform/*`（クラブ、メッセージ、お知らせ、バックアップ等）

実際のルートとHTTPメソッドはAPIルーター内で確認してください。

### [`functions/platform.js`](./functions/platform.js)

最高管理者のログイン・セッション、クラブ作成と管理、クラブごとの設定やパスワード、管理者メッセージ、お知らせ、全体バックアップを処理します。クラブ一覧タイトルなどのプラットフォーム全体設定も扱います。

### [`functions/tenant.js`](./functions/tenant.js)

テナント機能とDB処理の基礎です。

- `DEFAULT_TENANT_ID` と `APP_VERSION` を定義します。
- プラットフォーム用テーブルとテナントデータ用テーブルを列挙します。
- `ensurePlatformSchema()` と `ensureTenantDataSchema()` が必要なスキーマや移行を準備します。
- `createTenantDatabase()` がSQLにテナント条件を適用し、データアクセスをテナント単位に制限します。
- パスワードハッシュ、セッショントークン、定数時間比較の処理を提供します。

テナントデータ用テーブルには、設定、お知らせ、作品、フォーム、申請、閲覧数、リンク、カレンダー、アンケート、ブログ等があります。プラットフォーム側には、クラブ、セッション、アクセス履歴、お知らせ、メッセージ等のテーブルがあります。全体設定の `platform_settings` もプラットフォームDBに保存されます。

## データ分離と認証

- URLのクラブslugはミドルウェアでテナントIDに解決されます。
- `/api/*` はテナントを決定した後、テナントDBラッパーを通じてデータを読み書きします。
- プラットフォーム全体の管理APIは、別の最高管理者セッションで保護されます。
- パスワードはソルト付きPBKDF2でハッシュ化し、セッショントークンはDBにハッシュ値を保存する実装です。
- 既定パスワードや最高管理者パスワード等はソースへ直接記述せず、Cloudflare環境変数で管理してください。

## 環境・開発上の注意

- 実行環境は Cloudflare Pages Functions、データベースは D1 を想定しています。
- コードから確認できる環境変数には `SUPERADMIN_PASSWORD`、`ADMIN_PASSWORD`、`MEMBER_PASSWORD`、`CF_PAGES_COMMIT_SHA`、`CF_PAGES_BRANCH` があります。値そのものをドキュメントやソースへ記録しないでください。
- リポジトリ直下には `package.json` やテスト用ファイルが見当たりません。利用可能なビルド・テストコマンドが設定されているか、実行環境やデプロイ設定とあわせて確認してください。
- スキーマ準備や移行処理を変更する際は、既存テナントと既定クラブ双方への影響を確認してください。
- APIルートの変更時は、認証状態とテナントスコープを維持してください。
