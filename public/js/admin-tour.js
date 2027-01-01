// =============================================================
// 幹部管理ダッシュボード タブ別操作ガイド（driver.js）
// 詳細モード・かんたんモード（easy-admin）両対応版
// =============================================================

function isEasyAdminMode() {
  return document.documentElement.dataset.easyMode === '1';
}

const ADMIN_TOUR_STEPS = {
  // 1. お知らせ管理
  'tab-news': [
    {
      mode: 'detail',
      popover: {
        title: '📢 お知らせ管理（詳細モード）',
        description:
          '部員ポータルに掲載する連絡事項の作成・装飾・ピン留め・公開期間（NEWバッジ）などを細かく設定できます。左のメニューは「日常の更新」「確認・承認」「公開・サイト設定」「システム管理」の4グループです。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '📢 お知らせ管理の使いかた',
        description:
          '部員ポータルに載せる連絡事項を作る画面です。<br>タイトルと本文を入れて青いボタンを押すだけで公開できます。日常の更新や申請確認は左のメニューから開けます。',
      },
    },
    {
      element: '#news-title',
      popover: {
        title: 'お知らせのタイトル（必須）',
        description:
          '一覧に表示される見出しです。<br><strong>【入力例】</strong>文化祭の展示作品募集について<br>※空欄のままでは公開できません。',
        side: 'bottom',
      },
    },
    {
      element: '#news-subtitle',
      popover: {
        title: 'サブタイトル（短い要約）',
        description:
          '記事を開かなくてもカード一覧に見える1行メモです（空欄でもOK）。<br><strong>【入力例】</strong>提出期限：10月15日（金）まで',
        side: 'bottom',
      },
    },
    {
      element: '#news-pinned',
      popover: {
        title: '一番上に固定（ピン留め）',
        description:
          'チェックを入れると、新しいお知らせが追加されても<strong>常に一覧の一番上</strong>に固定されます。重要な連絡に使いましょう。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: '#news-form-box .rich-toolbar',
      popover: {
        title: '文字装飾ツールバー',
        description:
          '文字を選択してから押すと、見出し・太字・斜体・リスト・文字色などを設定できます。よく使う機能を先に並べ、引用・画像・表などは「その他の機能」にまとめています。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: '#news-form-box button[aria-controls="news-toolbar-advanced"]',
      popover: {
        title: 'そのほかの編集機能',
        description:
          '引用・区切り線・表・画像・埋め込みに加えて、操作の取り消しや書式クリアもここから使えます。迷ったら本文を書いてから必要な装飾を追加しましょう。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: 'button[onmousedown="openEmbedCodeModal(event)"]',
      popover: {
        title: '埋め込みコード',
        description:
          'Googleフォーム・YouTubeなどの <code>&lt;iframe&gt;</code> 埋め込みコードを本文に追加できます。通常のリンクは「リンク」ボタンから設定してください。',
        side: 'bottom',
      },
    },
    {
      element: '#news-content-editor',
      easyDescription:
        '詳しい日時や場所、注意事項などを入力します。<br>上のボタンを押すと文字を太字や赤色にしたり、リンクを貼ったりできます。',
      popover: {
        title: 'お知らせの本文を入力',
        description:
          '詳しい日時・場所・注意事項を入力します。HTMLタグやiframe埋め込みもそのまま本文内に展開されます。',
        side: 'top',
      },
    },
    {
      element: '#news-submit-btn',
      popover: {
        title: 'ボタンを押して公開！',
        description:
          '入力が終わったらこの青いボタンを押します。<br>押した瞬間に部員ポータルへ反映されます（編集モード時は「更新する」ボタンに変わります）。',
        side: 'top',
      },
    },
    {
      element: '#set-news-new-days',
      popover: {
        title: '「NEW」バッジの表示日数設定',
        description:
          '投稿日から何日間「NEW」の目印を付けるか設定します（<code>3</code> なら3日間表示、<code>0</code> なら非表示）。<br>変更したら右隣の<strong>「保存する」</strong>を押してください。',
        side: 'top',
      },
    },
    {
      element: '#admin-news-list',
      popover: {
        title: '公開済みのお知らせの操作',
        description:
          '公開済みのお知らせはここに並びます。<br>・<strong>共有</strong>：記事直通URLをクリップボードにコピー<br>・<strong>編集</strong>：上のフォームに読み込んで修正<br>・<strong>ピン留め</strong>：固定のON/OFF切替<br>・<strong>削除</strong>：お知らせを削除',
        side: 'top',
      },
    },
  ],

  // 2. 作品・属性管理
  'tab-works': [
    {
      mode: 'detail',
      popover: {
        title: '💻 作品・属性管理（詳細モード）',
        description:
          'ジャンル（属性）の作成から、作品の登録、検索用タグ付け、専用紹介ページのレイアウト作成まで行える画面です。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '💻 作品・属性管理の使いかた',
        description:
          '部員が作ったゲームやアプリをサイトに登録する画面です。<br>タイトル・制作者・URLや説明文を入れて登録します。',
      },
    },
    {
      element: '#attr-name-input',
      popover: {
        title: 'ジャンル（属性）の名前を入力',
        description:
          '作品を分類するカテゴリ名を作ります。<br><strong>【入力例】</strong>ゲーム / Webアプリ / 3DCG / AIツール',
        side: 'bottom',
      },
    },
    {
      element: '#attr-color-input',
      popover: {
        title: 'ラベルの色を選んで追加',
        description:
          'バッジの色を選び、右側の<strong>「+ 属性を追加」</strong>ボタンを押すと登録されます。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-attributes-list',
      popover: {
        title: '登録済みの属性タグ一覧',
        description:
          '追加した属性はここに並びます。不要になった属性は右上の「×」ボタンで削除できます。',
        side: 'bottom',
      },
    },
    {
      element: '#work-title',
      popover: {
        title: '作品タイトル（必須）',
        description:
          '作品の名前を入力します。<br><strong>【入力例】</strong>文化祭シューティングゲーム',
        side: 'bottom',
      },
    },
    {
      element: '#work-author',
      popover: {
        title: '制作者名・学年（必須）',
        description:
          '制作者の学年と名前（またはチーム名）を入力します。<br><strong>【入力例】</strong>2年 情報太郎',
        side: 'bottom',
      },
    },
    {
      element: '#dd-admin-work-attr',
      popover: {
        title: 'ジャンル（属性）を選ぶ',
        description:
          '登録済みの「ゲーム」「Webアプリ」などの属性を選択します（未選択でも登録できます）。',
        side: 'bottom',
      },
    },
    {
      element: '#work-tags',
      popover: {
        title: '検索用タグ（カンマ区切り）',
        description:
          '使用言語・ツール・イベント名をカンマ（<code>,</code>）区切りで入力すると、一覧画面でタグ検索できるようになります。<br><strong>【入力例】</strong>Unity, C#, 文化祭2026',
        side: 'bottom',
      },
    },
    {
      element: '#work-url',
      popover: {
        title: '作品のURL（任意）',
        description:
          'WebゲームやGitHub・配布ページのURLがあれば貼ります。<br>※作品紹介ページだけを作る場合は空欄でもOKです。',
        side: 'bottom',
      },
    },
    {
      element: '#work-desc',
      popover: {
        title: '作品の一言概要',
        description:
          '一覧カードに表示される短い紹介文です。<br><strong>【入力例】</strong>キーボードで操作する爽快アクションゲームです！',
        side: 'bottom',
      },
    },
    {
      element: '#work-is-public',
      popover: {
        title: '一般公開ギャラリーへの掲載',
        description:
          'チェックを入れると、部員ポータルだけでなく<strong>外部向けの作品展示ギャラリー（showcase.html）</strong>にも表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#dd-work-page-template',
      popover: {
        title: '詳細ページの構成テンプレート',
        description:
          '「ゲーム紹介用」「Webアプリ用」などのひな形を選び、右側の<strong>「テンプレートを本文に挿入」</strong>を押すと見出しや表が自動生成されます。',
        side: 'top',
      },
    },
    {
      mode: 'detail',
      element: '#work-page-editor-pane .rich-toolbar',
      popover: {
        title: '詳細ページ専用ツールバー',
        description:
          '大見出し（H2）・中見出し（H3）・引用のほか、<strong>「表を挿入」「+ 行 / + 列」</strong>で操作キー一覧表を作ったり、<strong>「画像URL」</strong>でスクリーンショットを貼れます。',
        side: 'top',
      },
    },
    {
      element: '#work-page-rich-editor',
      popover: {
        title: '詳細ページの本文＆プレビュー',
        description:
          '操作方法や技術的なこだわりポイントを自由に記入できます。右上の<strong>「プレビュー」</strong>ボタンで実際の表示を確認できます。',
        side: 'top',
      },
    },
    {
      element: '#work-submit-btn',
      popover: {
        title: 'ボタンを押して作品を登録！',
        description:
          '入力が終わったらこの青いボタンを押して完了です！<br>登録済みの作品は下のリストからいつでも編集・削除できます。',
        side: 'top',
      },
    },
  ],

  // 3. 外部リンク・SNS管理
  'tab-sns': [
    {
      popover: {
        title: '🔗 外部リンク・SNS管理の使いかた',
        description:
          '公式X（旧Twitter）・YouTube・ブログ・学校ホームページなどのリンクボタンを追加・並び替えする画面です。',
      },
    },
    {
      element: '#sns-name',
      popover: {
        title: 'ボタンに表示する名前（必須）',
        description:
          'リンクボタンに書く名前を入力します。<br><strong>【入力例】</strong>公式X / 活動ブログ / 学校ホームページ',
        side: 'bottom',
      },
    },
    {
      element: '#sns-url',
      popover: {
        title: 'リンク先のURL（必須）',
        description:
          '<code>https://</code> から始まるURLを貼り付けます。<br>URLやサイト名からSNSやサイトのアイコンが自動で判定されます。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-show-on-index',
      popover: {
        title: '一般公開トップページへの表示設定',
        description:
          '・<strong>チェックあり</strong>：外部向けのトップページ（index.html）と部員ポータルの両方に表示<br>・<strong>チェックなし</strong>：部員専用ポータルだけに表示（部内専用ツール等に便利）',
        side: 'bottom',
      },
    },
    {
      element: '#sns-icon-preview',
      popover: {
        title: '自動判定アイコンプレビュー',
        description:
          '入力されたサイト名・URLから自動選択されたアイコン（またはサイト固有のファビコン）がここに表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-submit-btn',
      popover: {
        title: 'リンクを追加する',
        description:
          'このボタンを押すとリンクが登録されます。',
        side: 'top',
      },
    },
    {
      element: '#admin-sns-list',
      popover: {
        title: '表示順の並び替え・編集・削除',
        description:
          '登録済みリンクはここに並びます。<br>右側の<strong>「↑」「↓」ボタン</strong>、または左端のハンドルをつかんでドラッグすると表示順を自由に入れ替えられます。',
        side: 'top',
      },
    },
  ],

  // 4. リンクプロフィール管理
  'tab-bio-links': [
    {
      mode: 'detail',
      popover: {
        title: '🪪 リンクプロフィール管理（詳細モード）',
        description:
          'SNSプロフィール欄用のリンクまとめページ（<code>/links.html</code>）を作成する画面です。背景・カードデザイン・フォント・QRコードまで細かくカスタマイズできます。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '🪪 リンクプロフィール管理の使いかた',
        description:
          'SNSのプロフィール欄に貼る「リンクまとめページ」を作る画面です。<br>プリセットで見た目を決めて、リンクを追加するだけで完成します。',
      },
    },
    {
      element: '#set-bio-enabled',
      popover: {
        title: '公開スイッチ（ON / OFF）',
        description:
          'チェックを入れると外部からアクセスできるようになります。<br>作成途中のときは外しておけば「このサイトは公開されていない」と表示されます。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: 'button[onclick="copyBioPageUrl()"]',
      popover: {
        title: '公開URLのコピー＆実ページ確認',
        description:
          'SNSのプロフィール欄に貼るURLをワンクリックでコピーしたり、実際の公開ページを別タブで開いて確認できます。',
        side: 'bottom',
      },
    },
    {
      element: 'button[onclick="applyBioPreset(\'aurora\')"]',
      popover: {
        title: 'ワンクリック・デザインプリセット',
        description:
          '「オーロラガラス」「サイバー技術部」など6種類のテーマを押すだけで、背景色・文字色・カードデザインがまとめて着せ替えられます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-avatar-url',
      popover: {
        title: 'アイコン画像 URL',
        description:
          'プロフィール一番上に丸く表示されるアイコン画像のURLを入力します。左側にプレビューが表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-avatar-shape',
      popover: {
        title: 'アイコン形状＆枠線エフェクト',
        description:
          'アイコンの形（円形・角丸・六角形）や、SNS風のグラデーションリング・ネオン発光枠を設定できます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-name',
      popover: {
        title: 'アカウント名・プロフィール説明',
        description:
          '部活名や公式アカウント名、活動内容の紹介文を入力します。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-bg-mode',
      popover: {
        title: '背景スタイル＆カラー詳細設定',
        description:
          '2色グラデーション・メッシュ・ドット柄・方眼グリッド・背景画像URLなどを選び、メイン/サブのカラーコードや文字色を指定できます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-theme',
      popover: {
        title: 'カードデザイン・レイアウト・フォント',
        description:
          'カード質感（グラス・ネオン・レトロ等10種）、ボタン角丸、2列グリッド配列、フォント（丸ゴシック・等幅等）、ホバーアニメーションを細かく調整できます。',
        side: 'top',
      },
    },
    {
      element: '#bio-live-phone-frame',
      popover: {
        title: 'スマホ画面リアルタイムプレビュー',
        description:
          '設定を変えた瞬間に、実際のスマホ画面での見え方がここにリアルタイムで反映されます。',
        side: 'left',
      },
    },
    {
      mode: 'detail',
      element: '#set-bio-qr-enabled',
      popover: {
        title: 'QRコードの表示＆デザイン設定',
        description:
          'ページ下部にQRコードを表示するか切り替えられます。ドット形状・四隅マーカー・色・中央アイコンの有無もカスタマイズ可能です。',
        side: 'left',
      },
    },
    {
      element: '#bio-qr-preview-canvas',
      popover: {
        title: 'QRコードの確認＆画像ダウンロード',
        description:
          'リンクまとめページ専用のQRコードです。<strong>「QR保存」</strong>ボタンを押すと画像として保存でき、ポスターやチラシにそのまま使えます。',
        side: 'left',
      },
    },
    {
      element: '#admin-floating-save-toggle',
      popover: {
        title: 'プロフィール・デザイン設定を保存！',
        description:
          '公開スイッチやデザイン・QR設定を変更したら、右下の<strong>「保存」</strong>を開き、「プロフィール・デザイン・QR設定を保存する」を選んでください。',
        side: 'top',
      },
    },
    {
      element: '#bio-link-title',
      popover: {
        title: 'リンクボタンの名前＆URLを追加',
        description:
          'まとめページに並べるリンクの名前（例：公式X）とURLを入力します。',
        side: 'top',
      },
    },
    {
      element: '#bio-link-subtitle',
      popover: {
        title: 'サブタイトル＆注目バッジ（任意）',
        description:
          'ボタン内の補足説明文や、右端に表示する「NEW」「必見」などの強調バッジを設定できます。',
        side: 'top',
      },
    },
    {
      element: 'input[name="bio-link-icon-mode"]',
      popover: {
        title: 'リンクアイコンの設定方法',
        description:
          'URLから自動取得するか、任意の画像URLを自分で指定するかを選べます。',
        side: 'top',
      },
    },
    {
      element: '#admin-bio-links-list',
      popover: {
        title: '登録済みリンク一覧・並び替え',
        description:
          '追加したリンクはここに並びます。「↑」「↓」ボタンやドラッグで表示順を入れ替えたり、編集・削除ができます。',
        side: 'top',
      },
    },
  ],

  // 5. アンケート管理
  'tab-forms': [
    {
      popover: {
        title: '📊 アンケート管理の使いかた',
        description:
          'Googleフォームを部員ポータル内に埋め込んで、部員に回答してもらうための管理画面です。',
      },
    },
    {
      element: '#form-title',
      popover: {
        title: 'アンケートのタイトル（必須）',
        description:
          '何のアンケートか分かるタイトルを入力します。<br><strong>【入力例】</strong>文化祭展示作品の出展アンケート',
        side: 'bottom',
      },
    },
    {
      element: '#form-deadline',
      popover: {
        title: '回答期限（任意）',
        description:
          '締め切り日時を入力するとバッジとして目立たせて表示できます。<br><strong>【入力例】</strong>2026年12月20日（日）まで',
        side: 'bottom',
      },
    },
    {
      element: '#form-url',
      popover: {
        title: 'GoogleフォームのURLを貼る（必須）',
        description:
          'Googleフォームの共有URL（<code>https://docs.google.com/forms/...</code>）か、埋め込み用 <code>&lt;iframe&gt;</code> コードをそのまま貼り付けます。',
        side: 'bottom',
      },
    },
    {
      element: '#form-button-only',
      popover: {
        title: 'ファイル提出系フォームの切替',
        description:
          'フォーム内に「画像やファイルのアップロード」質問がある場合は、Google側の仕様でiframe埋め込みができないため<strong>必ずここにチェック</strong>を入れてください（別タブで開くボタン表示になります）。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: '#form-description',
      popover: {
        title: '案内文・補足説明（任意）',
        description:
          '回答対象者（全員・希望者のみ等）や入力時の注意事項を記入できます。',
        side: 'bottom',
      },
    },
    {
      element: '#form-height',
      popover: {
        title: '埋め込み枠の高さ（px）',
        description:
          '質問数が多いフォームで縦スクロールを減らしたい場合は、数値を大きく（例：<code>900</code> 〜 <code>1200</code>）調整します。',
        side: 'top',
      },
    },
    {
      element: '#form-active',
      popover: {
        title: 'ポータルへの公開状態',
        description:
          'チェックが入っていると部員ポータルに表示されます。締め切り後はチェックを外して非表示にできます。',
        side: 'top',
      },
    },
    {
      element: '#admin-floating-save-toggle',
      popover: {
        title: 'アンケートを追加・保存！',
        description:
          '入力が終わったら右下の<strong>「保存」</strong>を開き、「アンケートを追加する」を選んで公開します。',
        side: 'top',
      },
    },
    {
      element: '#admin-forms-list',
      popover: {
        title: '登録済みアンケート一覧',
        description:
          '登録したアンケートはここに並びます。内容の修正や削除はここから行います。',
        side: 'top',
      },
    },
  ],

  // 6. ブログ管理
  'tab-blog': [
    {
      mode: 'detail',
      popover: {
        title: '📰 ブログ管理（詳細モード）',
        description:
          'ブログ機能全体のON/OFFや一般部員の投稿権限設定、投稿された記事の承認公開・公開範囲・検索掲載設定を行います。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '📰 ブログ管理の使いかた',
        description:
          '部員が投稿したブログ記事を確認して「承認公開」したり、新しい記事を書いたりする画面です。',
      },
    },
    {
      element: '#admin-setting-blog-enabled',
      popover: {
        title: 'ブログ機能全体の有効 / 無効',
        description:
          'チェックを外すと、トップページやポータルのナビゲーションからブログリンク全体が非表示になります。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-setting-blog-member-post',
      popover: {
        title: '一般部員の投稿許可設定',
        description:
          '・<strong>チェックあり</strong>：一般部員もポータルから記事を書いて承認申請できます<br>・<strong>チェックなし</strong>：幹部のみが記事を作成できます',
        side: 'bottom',
      },
    },
    {
      element: '#btn-save-blog-settings',
      popover: {
        title: 'ブログ全体設定を保存',
        description:
          '上の2つのチェックを変更したら、必ずこのボタンを押して保存してください。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-blog-status-filter',
      popover: {
        title: '記事のステータス絞り込み',
        description:
          '「承認待ちのみ」を選ぶと、部員が投稿して公開許可を待っている記事だけを素早く絞り込めます。',
        side: 'bottom',
      },
    },
    {
      element: '#tab-blog a[href$="/portal/blog-editor/"]',
      popover: {
        title: '新規ブログ記事の作成',
        description:
          '幹部が自分で新しい記事を書く場合は、このボタンから記事エディタを開きます。',
        side: 'left',
      },
    },
    {
      element: '#admin-blog-list-container',
      popover: {
        title: '記事の承認公開・公開範囲・検索掲載',
        description:
          '各記事の行から次の操作が可能です。<br>・<strong>認証公開</strong>：承認待ち記事を公開する<br>・<strong>公開範囲</strong>：「部員限定」か「一般公開（外部OK）」か切替<br>・<strong>検索掲載</strong>：Google等の検索結果に載せるか設定',
        side: 'top',
      },
    },
  ],

  // 7. 作品登録申請
  'tab-work-requests': [
    {
      popover: {
        title: '📥 作品登録申請の使いかた',
        description:
          '一般部員が作品ページから「自分の作品を登録してほしい」と送信したリクエストを確認・承認する画面です。',
      },
    },
    {
      element: '#admin-work-requests-list',
      popover: {
        title: '内容を確認して「承認して追加」',
        description:
          '作品タイトル・URL・説明文に問題がないか確認します。<br>・<strong>承認して追加</strong>：押すだけで作品一覧に自動登録されます<br>・<strong>削除</strong>：不要な申請や重複した申請を消去します',
        side: 'top',
      },
    },
  ],

  // 8. Drive権限申請
  'tab-drive': [
    {
      popover: {
        title: '📁 Drive権限申請の使いかた',
        description:
          '部員から届いた「共有Google Driveの閲覧権限を付与してほしい」という申請を管理する画面です。',
      },
    },
    {
      element: '#admin-drive-tbody',
      popover: {
        title: '⚠️ 権限付与の2ステップ手順',
        description:
          '<strong>ステップ1：</strong>一覧のメールアドレスをコピーし、実際のGoogle Driveの「共有」設定から閲覧者として追加します。<br><strong>ステップ2：</strong>追加が終わったら、この表の<strong>「付与済みにする」</strong>ボタンを押してステータスを更新します。<br>※このボタンを押しただけではGoogle Drive側の権限は自動で変わらないためご注意ください。',
        side: 'top',
      },
    },
  ],

  // 9. サイト全体・表示設定
  'tab-site-general': [
    {
      mode: 'detail',
      popover: {
        title: '⚙️ サイト全体・表示設定（詳細モード）',
        description:
          '全ページ共通のサイト名・ロゴ・テーマカラー・見出し背景、ルートURL（<code>/</code>）アクセス時の接続先、各ページの表示セクションON/OFFを設定します。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '⚙️ サイト全体・表示設定の使いかた',
        description:
          'サイトの名前・ロゴ・テーマカラー・見出し背景や、各ページに表示する項目のON/OFFを変更できる画面です。',
      },
    },
    {
      element: '#set-site-name',
      popover: {
        title: 'サイト名（部活名・団体名）',
        description:
          '全ページのナビゲーションバーや見出しに表示される名前です（例：情報技術部）。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: '#set-site-subtitle',
      popover: {
        title: 'ポータル見出しサブタイトル',
        description:
          '部員ポータルのトップ見出し下に表示されるサブテキストです。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: 'input[name="site-logo-mode"]',
      popover: {
        title: 'ロゴの表示モード切替',
        description:
          '用意された16種類のFont Awesomeアイコンから選ぶか、「カスタム画像」を選んで独自のロゴ画像をアップロードできます。',
        side: 'bottom',
      },
    },
    {
      element: '#site-logo-icon-grid',
      popover: {
        title: 'ロゴアイコンを選択',
        description:
          'サイト名の横に表示するアイコンをクリックして選べます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-site-main-color',
      popover: {
        title: 'サイト全体のメインカラー',
        description:
          'サイト全体のボタン・見出し・アクセントカラーを変更します。下のプリセットボタンからワンクリックで選ぶこともできます。',
        side: 'bottom',
      },
    },
    {
      element: '#dd-hero-bg-mode',
      popover: {
        title: 'サイト全体の見出し背景',
        description:
          '一般公開トップと部員ポータル各ページの見出し背景を設定します。メインカラーを使ったグラデーションのほか、サンセット・オーシャン・フォレスト・オーロラ、単色、画像から選べます。',
        side: 'bottom',
      },
    },
    {
      element: '#hero-design-preview',
      popover: {
        title: '背景デザインのプレビュー',
        description:
          '背景スタイルを選んだときの見え方を確認できます。設定は「サイト全体設定を保存する」で反映されます。',
        side: 'left',
      },
    },
    {
      element: '#preview-site-banner',
      popover: {
        title: '表示プレビュー',
        description:
          '設定したサイト名・ロゴ・メインカラーがナビバーやバナーでどう見えるかリアルタイムに確認できます。',
        side: 'left',
      },
    },
    {
      element: '#tenant-admin-password-new',
      popover: {
        title: 'クラブのパスワード管理',
        description:
          '管理者用と部員用のパスワードを個別に変更できます。管理者パスワードを変更すると、再ログインが必要です。',
        side: 'top',
      },
    },
    {
      element: '#set-direct-portal-mode',
      popover: {
        title: 'トップURL（/）アクセス時の接続先設定',
        description:
          '・<strong>チェックあり</strong>：<code>/</code> を開くと即座に部員ポータル（<code>/portal/</code>）へ移動（普段の部活運営向け）<br>・<strong>チェックなし</strong>：一般公開トップページ（<code>index.html</code>）を最初に表示（文化祭・新歓向け）',
        side: 'top',
      },
    },
    {
      element: '#set-portal-show-schedule',
      popover: {
        title: '部員ポータル（portal.html）の表示項目',
        description:
          '活動予定・お知らせ・作品一覧・Google Drive・ブログ・SNSの6項目ごとに、ポータル画面に表示するか切り替えられます。',
        side: 'top',
      },
    },
    {
      mode: 'detail',
      element: '#set-index-show-about',
      popover: {
        title: '一般公開トップ（index.html）の表示項目',
        description:
          '外部向けトップページに表示するセクション（部活紹介・作品展示・ブログ・SNS・部員ポータル入口）を個別にON/OFFできます。',
        side: 'top',
      },
    },
    {
      element: '#admin-floating-save-toggle',
      popover: {
        title: 'サイト全体設定を保存！',
        description:
          '変更が終わったら右下の<strong>「保存」</strong>を開き、「サイト全体設定を保存する」を選んでください。',
        side: 'top',
      },
    },
  ],

  // 10. 一般公開・作品展示設定
  'tab-showcase': [
    {
      mode: 'detail',
      popover: {
        title: '🖥️ 一般公開・作品展示設定（詳細モード）',
        description:
          '文化祭や学校説明会などの期間中だけ外部向けに作品展示ギャラリー（<code>/showcase.html</code>）を公開する設定です。展示Driveフォルダや動画配信方式も管理できます。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '🖥️ 一般公開・作品展示設定の使いかた',
        description:
          '文化祭や学校説明会のときだけ、外部の来場者向けに作品展示ページを公開するスイッチとタイトル設定です。',
      },
    },
    {
      element: '#set-showcase-enabled',
      popover: {
        title: '作品展示ギャラリーの公開 ON / OFF',
        description:
          'イベント期間中だけチェックを入れて保存します。<br>終了後にチェックを外して保存すると、外部からのアクセスを即座に停止できます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-drive-url',
      popover: {
        title: '展示用 Google Drive フォルダ URL（必須）',
        description:
          '一般に見せてもよい作品だけを入れた専用フォルダのURLを指定します。<br><strong>⚠️ 重要：</strong>Google Drive側で共有設定を<strong>「リンクを知っている全員（閲覧者）」</strong>にしておかないと読み込めません。',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-title',
      popover: {
        title: '展示イベント名（タイトル）',
        description:
          '展示ページの上部に大きく表示されるタイトルです。<br><strong>【入力例】</strong>令和8年度 文化祭 情報技術部 作品展',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-allow-download',
      popover: {
        title: '来場者のダウンロード許可＆動画配信方式',
        description:
          '・<strong>ダウンロード許可</strong>：来場者が作品ファイルを保存できるようにするか選びます。<br>・<strong>動画配信方式</strong>：通常は「方法1（Drive一括読み込み）」が推奨です。大規模展示で同時再生が多い場合は「方法2（Cloudflare R2）」を使えます。',
        side: 'left',
      },
    },
    {
      element: '#set-showcase-description',
      popover: {
        title: '展示ページの説明文',
        description:
          '来場者向けの案内メッセージを入力します。',
        side: 'top',
      },
    },
    {
      element: '#admin-floating-save-toggle',
      popover: {
        title: '一般公開・展示設定を保存！',
        description:
          '設定を変更したら右下の<strong>「保存」</strong>を開き、「一般公開・展示設定を保存する」を選んでください。',
        side: 'top',
      },
    },
  ],

  // 11. 活動予定・Drive設定
  'tab-settings': [
    {
      mode: 'detail',
      popover: {
        title: '📅 活動予定・Drive設定（詳細モード）',
        description:
          '複数カレンダー（Googleスプレッドシート・iCal）の連携とセル範囲・フィルタ設定、共有Drive URLを管理します。',
      },
    },
    {
      mode: 'easy',
      popover: {
        title: '📅 活動予定・Drive設定の使いかた',
        description:
          '活動予定カレンダーの追加や、共有Google DriveのURLを設定する画面です。',
      },
    },
    {
      element: '#cal-name',
      popover: {
        title: '活動予定カレンダー名（必須）',
        description:
          'ここから活動予定カレンダーの連携設定です。「通常活動」「大会・イベント予定」など分かりやすい名前を入力します。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-source-type',
      popover: {
        title: '予定データの取得元タイプ',
        description:
          '「Google スプレッドシート」または「Google / iCloud カレンダー（iCal .ics URL）」のどちらかを選択します。',
        side: 'bottom',
      },
    },
    {
      mode: 'detail',
      element: '#cal-color',
      popover: {
        title: 'カレンダーの識別カラー',
        description:
          '複数のカレンダーを登録した際、予定カード左端のライン色で区別できるようにカラーを設定します。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-url',
      popover: {
        title: 'スプレッドシート / カレンダー URL（必須）',
        description:
          '予定表のGoogleスプレッドシートURL、またはカレンダーの公開iCal URL（.ics）を貼り付けます。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-sheet-page',
      popover: {
        title: 'シート指定＆セル範囲・追加表示項目',
        description:
          'スプレッドシートのシート番号（またはシート名）と、日程・活動時間のセル範囲（例：<code>A2:A100</code>）を指定します。下の「+ 表示項目を追加」で活動場所や内容の列も自由に増やせます。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-filter-mode',
      popover: {
        title: 'フィルタ動作＆キーワード指定',
        description:
          '「休み, 中止, テスト期間」のようにカンマ区切りでキーワードを入れると、該当する行を自動で除外（または対象のみ抽出）できます。',
        side: 'top',
      },
    },
    {
      element: '#admin-floating-save-toggle',
      popover: {
        title: 'カレンダーを追加・保存する',
        description:
          'カレンダー情報の入力が終わったら右下の<strong>「保存」</strong>を開き、「カレンダーを追加する」を選んで登録します。',
        side: 'top',
      },
    },
    {
      mode: 'detail',
      element: '#admin-calendars-list',
      popover: {
        title: '登録済みカレンダー一覧',
        description:
          '連携中のカレンダーはここに並びます。編集ボタンからセル範囲やキーワードを後から変更できます。',
        side: 'top',
      },
    },
    {
      element: '#set-drive-url',
      popover: {
        title: '共有 Google Drive URL ＆ 全体保存',
        description:
          '部員ポータルの「共有ドライブを開く」ボタンのリンク先URLを入力し、一番下の<strong>「活動予定・Drive設定を保存する」</strong>を押して完了です！',
        side: 'top',
      },
    },
  ],

  // 12. デプロイ情報・閲覧数（詳細モード専用タブ）
  'tab-security': [
    {
      popover: {
        title: '📈 デプロイ情報・閲覧数の使いかた',
        description:
          '本日の時間帯別アクセス数と、Cloudflare Pagesの稼働バージョン・D1データベース使用容量を確認する管理者向け画面です。',
      },
    },
    {
      element: '#hourly-views-container',
      popover: {
        title: '本日の時間帯別閲覧数（JST）',
        description:
          '0時〜23時までの1時間ごとのアクセス推移グラフです。点にカーソルを合わせる（またはタップする）と正確な閲覧数が表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#system-info-tbody',
      popover: {
        title: 'Cloudflare Pages デプロイ情報',
        description:
          '現在稼働中のビルド日時・ブランチ・コミット情報を確認できます。「詳細・変更コードを見る」から最新の変更履歴とコード差分も閲覧できます。',
        side: 'top',
      },
    },
    {
      element: '#d1-usage-container',
      popover: {
        title: 'D1 データベース使用状況',
        description:
          'お知らせ・作品・ブログ等を保存しているCloudflare D1データベースの現在の使用容量（無料枠5GBに対する割合）と各テーブルのレコード件数です。',
        side: 'top',
      },
    },
  ],
};

// 現在アクティブなタブID（data-tab）を取得
function detectActiveAdminTab() {
  const activeItem = document.querySelector('.admin-sidebar-item.is-active');
  if (activeItem && activeItem.dataset.tab) {
    return activeItem.dataset.tab;
  }
  const visiblePane = document.querySelector('.admin-tab-pane:not(.hidden)');
  if (visiblePane && visiblePane.id) {
    return visiblePane.id;
  }
  return 'tab-news';
}

// 要素が現在の画面上で実際に表示されているか判定（easy-adminの[data-adv]や.hiddenを除外）
function isTourTargetVisible(selector) {
  if (!selector) return true;
  const target = document.querySelector(selector);
  if (!target) return false;
  if (target.closest('.hidden')) return false;
  if (isEasyAdminMode() && target.closest('[data-adv]')) return false;
  const style = window.getComputedStyle(target);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return target.getClientRects().length > 0;
}

// 現在のタブのガイドツアーを開始
function startCurrentTabTour(isManual = false) {
  const driverFactory = window.driver?.js?.driver;
  if (!driverFactory) {
    if (typeof showToast === 'function') {
      showToast('ガイド機能はまだ利用できません。少し待ってから再度お試しください。', 'info');
    }
    return;
  }

  // スマホでサイドバーが開いていたら先に閉じる
  if (typeof closeAdminSidebarMobile === 'function') {
    closeAdminSidebarMobile();
  }

  const isEasy = isEasyAdminMode();
  let tabKey = detectActiveAdminTab();

  // かんたんモードで非表示になるタブにいる場合はお知らせタブへ戻す
  const advTabs = ['tab-security', 'tab-sns', 'tab-bio-links', 'tab-settings'];
  if (isEasy && advTabs.includes(tabKey) && typeof switchAdminTab === 'function') {
    switchAdminTab('tab-news');
    tabKey = 'tab-news';
  }

  const rawSteps = ADMIN_TOUR_STEPS[tabKey];
  if (!rawSteps || rawSteps.length === 0) {
    if (typeof showToast === 'function' && isManual) {
      showToast('この画面の操作ガイドは準備中です', 'info');
    }
    return;
  }

  // 1. モード一致＆画面表示中のステップだけを抽出
  const filteredSteps = rawSteps.filter((step) => {
    if (step.mode === 'easy' && !isEasy) return false;
    if (step.mode === 'detail' && isEasy) return false;
    return isTourTargetVisible(step.element);
  });

  // 2. モード別文言の適用＆表示されるステップ順に連番（1. 2. 3...）を自動付与
  let stepNumber = 0;
  const steps = filteredSteps.map((step) => {
    const rawTitle = isEasy && step.easyTitle ? step.easyTitle : step.popover.title;
    const rawDesc = isEasy && step.easyDescription ? step.easyDescription : step.popover.description;

    let finalTitle = rawTitle;
    if (step.element) {
      stepNumber += 1;
      finalTitle = `${stepNumber}. ${rawTitle}`;
    }

    const cloned = {
      popover: {
        ...step.popover,
        title: finalTitle,
        description: rawDesc,
      },
    };
    if (step.element) {
      cloned.element = step.element;
    }
    return cloned;
  });

  const tour = driverFactory({
    showProgress: true,
    animate: true,
    smoothScroll: true,
    allowClose: true,
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'it-club-driver-popover',
    nextBtnText: '次へ →',
    prevBtnText: '← 戻る',
    doneBtnText: '完了',
    progressText: '{{current}} / {{total}}',
    steps,
    onDestroyed: () => {
      try {
        localStorage.setItem(`it_club_tour_seen_${tabKey}`, '1');
      } catch (_) {}
    },
  });

  tour.drive();
}