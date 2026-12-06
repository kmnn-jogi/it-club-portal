// =============================================================
// 幹部管理ダッシュボード タブ別操作ガイド（driver.js）
// =============================================================

const ADMIN_TOUR_STEPS = {
  // 1. お知らせ管理
  'tab-news': [
    {
      popover: {
        title: '📢 お知らせ管理の使いかた',
        description:
          '部員ポータルに載せる「連絡事項」を作ったり、編集・削除したりする画面です。<br>上から順番に入力していくだけで公開できます。',
      },
    },
    {
      element: '#news-title',
      popover: {
        title: '① お知らせのタイトル（必須）',
        description:
          '一覧に表示される見出しです。<br><strong>【入力例】</strong>文化祭の展示作品募集について<br>※ここは空欄だと公開できません。',
        side: 'bottom',
      },
    },
    {
      element: '#news-subtitle',
      popover: {
        title: '② サブタイトル（短い補足）',
        description:
          '記事を開かなくても見える1行メモです（空欄でもOK）。<br><strong>【入力例】</strong>提出期限：10月15日（金）まで',
        side: 'bottom',
      },
    },
    {
      element: '#news-pinned',
      popover: {
        title: '③ 一番上に固定（ピン留め）',
        description:
          'ここにチェックを入れると、新しいお知らせが増えても<strong>常に一番上</strong>に固定表示されます。大事な連絡に使いましょう。',
        side: 'bottom',
      },
    },
    {
      element: '#news-content-editor',
      popover: {
        title: '④ お知らせの本文を書く',
        description:
          '詳しい連絡内容を書きます。<br>すぐ上のボタンを押すと、文字を<strong>太字・赤色</strong>にしたり、URLリンクやGoogleフォームを埋め込んだりできます。',
        side: 'top',
      },
    },
    {
      element: '#news-submit-btn',
      popover: {
        title: '⑤ ボタンを押して公開！',
        description:
          '入力が終わったらこの青いボタンを押します。<br>押した瞬間に部員ポータルへ公開されます。',
        side: 'top',
      },
    },
    {
      element: '#set-news-new-days',
      popover: {
        title: 'おまけ：「NEW」マークの表示日数',
        description:
          '投稿してから何日間「NEW」の目印を付けるか決められます（例：<code>3</code> なら3日間表示、<code>0</code> なら非表示）。<br>数字を変えたら右隣の<strong>「保存する」</strong>を押してください。',
        side: 'top',
      },
    },
    {
      element: '#admin-news-list',
      popover: {
        title: '投稿済みのお知らせを直す・消す',
        description:
          'すでに公開したお知らせはここに並びます。<br>・<strong>共有</strong>：LINEやチャットに貼るURLをコピー<br>・<strong>編集</strong>：内容を書き直す<br>・<strong>ピン留め</strong>：上への固定を切り替え<br>・<strong>削除</strong>：お知らせを消す',
        side: 'top',
      },
    },
  ],

  // 2. 作品・属性管理
  'tab-works': [
    {
      popover: {
        title: '💻 作品・属性管理の使いかた',
        description:
          '部員が作ったゲームやアプリをサイトに登録する画面です。<br>先に「ジャンル（属性）」を作ってから、作品を登録します。',
      },
    },
    {
      element: '#attr-name-input',
      popover: {
        title: '① ジャンル（属性）の名前を入力',
        description:
          '作品を分類するラベルを作ります。<br><strong>【入力例】</strong>ゲーム / Webアプリ / 3DCG / 動画',
        side: 'bottom',
      },
    },
    {
      element: '#attr-color-input',
      popover: {
        title: '② ラベルの色を選んで追加',
        description:
          '色マスをクリックして好きな色を選び、右側の<strong>「+ 属性を追加」</strong>ボタンを押すと登録されます。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-attributes-list',
      popover: {
        title: '登録済みのジャンル一覧',
        description:
          '追加したジャンルはここに並びます。不要になったジャンルは右上の「×」ボタンで消せます。',
        side: 'bottom',
      },
    },
    {
      element: '#work-title',
      popover: {
        title: '③ 作品タイトル（必須）',
        description:
          'ここから作品の登録です。作品の名前を入力します。<br><strong>【入力例】</strong>文化祭シューティングゲーム',
        side: 'bottom',
      },
    },
    {
      element: '#work-author',
      popover: {
        title: '④ 制作者名・学年（必須）',
        description:
          '作った人の名前や学年を入力します。<br><strong>【入力例】</strong>2年 情報太郎',
        side: 'bottom',
      },
    },
    {
      element: '#dd-admin-work-attr',
      popover: {
        title: '⑤ ジャンル（属性）を選ぶ',
        description:
          'さっき登録した「ゲーム」「Webアプリ」などのジャンルをここから選びます（選ばなくてもOK）。',
        side: 'bottom',
      },
    },
    {
      element: '#work-tags',
      popover: {
        title: '⑥ 検索用タグを入力（任意）',
        description:
          '使ったプログラミング言語やイベント名などをカンマ（<code>,</code>）区切りで入れられます。<br><strong>【入力例】</strong>Unity, C#, 文化祭2026',
        side: 'bottom',
      },
    },
    {
      element: '#work-url',
      popover: {
        title: '⑦ 作品のURL（任意）',
        description:
          '作品を遊べるページや配布ページのURLがあれば貼ります。<br>※下の「詳細ページ」だけを作る場合は空欄のままで大丈夫です。',
        side: 'bottom',
      },
    },
    {
      element: '#work-desc',
      popover: {
        title: '⑧ 一言紹介文（任意）',
        description:
          '作品一覧カードに表示される短い紹介文です。<br><strong>【入力例】</strong>キーボードで操作する爽快アクションゲームです！',
        side: 'bottom',
      },
    },
    {
      element: '#work-is-public',
      popover: {
        title: '⑨ 外部の人にも公開するか選ぶ',
        description:
          'チェックを入れると、部員専用ページだけでなく<strong>文化祭などの一般公開ページ</strong>にも表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#dd-work-page-template',
      popover: {
        title: '⑩ 詳細ページのひな形（テンプレート）',
        description:
          '「ゲーム用」「Webアプリ用」などのひな形を選び、右側の<strong>「テンプレートを本文に挿入」</strong>を押すと、見出しや表が自動で作られます。',
        side: 'top',
      },
    },
    {
      element: '#work-page-rich-editor',
      popover: {
        title: '⑪ 操作方法や解説を書く',
        description:
          '作品の遊び方やこだわりポイントを自由に書けます。<br>右上の<strong>「プレビュー」</strong>ボタンを押すと、実際の見え方を確認できます。',
        side: 'top',
      },
    },
    {
      element: '#work-submit-btn',
      popover: {
        title: '⑫ ボタンを押して作品を登録！',
        description:
          'すべて入力したらこの青いボタンを押して完了です！<br>登録した作品は下のリストからいつでも編集・公開切替・削除ができます。',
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
          '公式X（旧Twitter）・YouTube・ブログ・学校ホームページなどのリンクボタンを追加する画面です。',
      },
    },
    {
      element: '#sns-name',
      popover: {
        title: '① ボタンに表示する名前（必須）',
        description:
          'リンクボタンに書く名前を入力します。<br><strong>【入力例】</strong>公式X / 活動ブログ / 学校ホームページ',
        side: 'bottom',
      },
    },
    {
      element: '#sns-url',
      popover: {
        title: '② リンク先のURL（必須）',
        description:
          '<code>https://</code> から始まるURLを貼り付けます。<br>URLを入れると、XやYouTubeなどのアイコンが自動で選ばれます。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-show-on-index',
      popover: {
        title: '③ 一般公開トップページにも載せるか',
        description:
          '・<strong>チェックあり</strong>：外部の人も見るトップページと部員ポータルの両方に表示<br>・<strong>チェックなし</strong>：部員専用ポータルだけに表示',
        side: 'bottom',
      },
    },
    {
      element: '#sns-icon-preview',
      popover: {
        title: '④ 自動判定されたアイコンの確認',
        description:
          '入力した名前やURLから自動で選ばれたアイコンがここに表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-submit-btn',
      popover: {
        title: '⑤ リンクを追加する',
        description:
          'このボタンを押すとリンクが追加されます。',
        side: 'top',
      },
    },
    {
      element: '#admin-sns-list',
      popover: {
        title: '⑥ 順番の入れ替え・編集・削除',
        description:
          '登録したリンクはここに並びます。<br>右側の<strong>「↑」「↓」ボタン</strong>か、左端をつかんでドラッグすると表示順を自由に入れ替えられます。',
        side: 'top',
      },
    },
  ],

  // 4. リンクプロフィール管理
  'tab-bio-links': [
    {
      popover: {
        title: '🪪 リンクプロフィール管理の使いかた',
        description:
          'SNSのプロフィール欄に貼る「リンクまとめページ（/links.html）」を作る画面です。<br>部活の公式SNSや作品ページを1つのスマホ向けページにまとめられます。',
      },
    },
    {
      element: '#set-bio-enabled',
      popover: {
        title: '① 公開スイッチ（ON / OFF）',
        description:
          'チェックを入れると外部から見られるようになります。<br>まだ作成途中のときはチェックを外しておけば「公開されていません」という画面になります。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-name',
      popover: {
        title: '② プロフィール名と紹介文',
        description:
          'アイコン画像のURL、アカウント名（例：情報技術部 公式）、紹介文を入力します。<br>上の「ワンクリック・デザインプリセット」を押すと見た目が一瞬でオシャレになります。',
        side: 'bottom',
      },
    },
    {
      element: '#bio-live-phone-frame',
      popover: {
        title: '③ スマホ画面プレビュー',
        description:
          '色やテーマを変えると、実際のスマホでどう見えるかがここにリアルタイムで表示されます。',
        side: 'left',
      },
    },
    {
      element: '#bio-qr-preview-canvas',
      popover: {
        title: '④ 専用QRコードの作成・保存',
        description:
          'このリンクまとめページ専用のQRコードが自動で作られます。<br>下の<strong>「QR保存」</strong>ボタンを押すと画像としてダウンロードでき、ポスターやチラシに貼れます。',
        side: 'left',
      },
    },
    {
      element: 'button[onclick="saveBioProfileSettings()"]',
      popover: {
        title: '⑤ デザイン・公開設定を保存！',
        description:
          '公開スイッチやデザインを変えたら、<strong>必ずこの保存ボタン</strong>を押してください。押さないと反映されません。',
        side: 'top',
      },
    },
    {
      element: '#bio-link-title',
      popover: {
        title: '⑥ まとめページに載せるリンクを追加',
        description:
          'ページ内に並べるボタンを作ります。「リンクの名前」と「URL」を入れて下の<strong>「+ リンクを追加する」</strong>を押します。',
        side: 'top',
      },
    },
    {
      element: '#admin-bio-links-list',
      popover: {
        title: '⑦ リンクの並び替え・非表示・削除',
        description:
          '追加したリンクはここに並びます。「↑」「↓」ボタンやドラッグで表示順を入れ替えられます。',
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
          'Googleフォームを部員ポータルの中に埋め込んで、部員に回答してもらうための画面です。',
      },
    },
    {
      element: '#form-title',
      popover: {
        title: '① アンケートのタイトル（必須）',
        description:
          '何のアンケートか分かる名前を入力します。<br><strong>【入力例】</strong>文化祭の出展作品アンケート',
        side: 'bottom',
      },
    },
    {
      element: '#form-deadline',
      popover: {
        title: '② 回答期限（任意）',
        description:
          'いつまでに答えてほしいかを入力します。<br><strong>【入力例】</strong>2026年12月20日（日）まで',
        side: 'bottom',
      },
    },
    {
      element: '#form-url',
      popover: {
        title: '③ GoogleフォームのURLを貼る（必須）',
        description:
          'Googleフォームの「共有リンク（<code>https://docs.google.com/forms/...</code>）」か、埋め込みHTMLをそのまま貼り付けます。',
        side: 'bottom',
      },
    },
    {
      element: '#form-button-only',
      popover: {
        title: '④ ファイル提出フォームの場合',
        description:
          'Googleフォームの中に「画像やファイルのアップロード」質問がある場合は、埋め込み画面だとエラーになるため<strong>必ずここにチェック</strong>を入れてください（別タブで開くボタンになります）。',
        side: 'bottom',
      },
    },
    {
      element: '#form-active',
      popover: {
        title: '⑤ ポータルに公開するか',
        description:
          'チェックが入っていると部員ポータルに表示されます。募集が終わったらチェックを外して非表示にできます。',
        side: 'top',
      },
    },
    {
      element: 'button[onclick="saveAdminForm()"]',
      popover: {
        title: '⑥ アンケートを追加・保存！',
        description:
          '入力が終わったらこの青いボタンを押して公開します。',
        side: 'top',
      },
    },
    {
      element: '#admin-forms-list',
      popover: {
        title: '登録済みアンケートの一覧',
        description:
          '公開中のアンケートはここに並びます。締め切り後の編集や削除はここから行います。',
        side: 'top',
      },
    },
  ],

  // 6. ブログ管理
  'tab-blog': [
    {
      popover: {
        title: '📰 ブログ管理の使いかた',
        description:
          '活動報告や技術記事のブログ機能を管理する画面です。<br>部員が書いた記事の「承認（公開許可）」や、一般公開の設定を行います。',
      },
    },
    {
      element: '#admin-setting-blog-enabled',
      popover: {
        title: '① ブログ機能全体のON / OFF',
        description:
          'チェックを外すと、トップページやポータルからブログメニュー全体が隠れます。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-setting-blog-member-post',
      popover: {
        title: '② 一般部員にも記事を書かせるか',
        description:
          '・<strong>チェックあり</strong>：部員も記事を書いて承認申請できる<br>・<strong>チェックなし</strong>：幹部だけが記事を書ける',
        side: 'bottom',
      },
    },
    {
      element: '#btn-save-blog-settings',
      popover: {
        title: '③ 全体設定を保存する',
        description:
          '上の2つのチェックを変えたら、必ずこのボタンを押して保存してください。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-blog-status-filter',
      popover: {
        title: '④ 記事の状態で絞り込む',
        description:
          '「承認待ちのみ」を選ぶと、部員が投稿して公開を待っている記事だけをすぐに見つけられます。',
        side: 'bottom',
      },
    },
    {
      element: '#tab-blog a[href="/portal/blog-editor"]',
      popover: {
        title: '⑤ 新しいブログ記事を書く',
        description:
          '幹部が自分で新しい記事を書くときは、このボタンを押すと記事作成画面へ移動します。',
        side: 'left',
      },
    },
    {
      element: '#admin-blog-list-container',
      popover: {
        title: '⑥ 記事の認証公開・公開範囲・検索設定',
        description:
          '記事ごとに次の操作ができます。<br>・<strong>認証公開</strong>：承認待ちの記事を公開する<br>・<strong>公開範囲</strong>：「部員限定」か「一般公開（外部OK）」か選ぶ<br>・<strong>Google検索掲載</strong>：一般公開記事を検索結果に出すか選ぶ',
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
          '一般部員がポータルから「自分の作品を載せてほしい！」と送ってきたリクエストを確認する画面です。',
      },
    },
    {
      element: '#admin-work-requests-list',
      popover: {
        title: '内容を確認して「承認して追加」',
        description:
          '作品名・URL・説明文に問題がないか確認します。<br>・<strong>承認して追加</strong>：押すだけで作品一覧に自動登録されます<br>・<strong>削除</strong>：不適切な申請や不要な履歴を消します',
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
          '部員から届いた「共有Google Driveを見られるようにしてほしい」という申請を処理する画面です。',
      },
    },
    {
      element: '#admin-drive-tbody',
      popover: {
        title: '⚠️ 大事な2ステップの手順',
        description:
          '<strong>ステップ1：</strong>表示されているメールアドレスをコピーし、実際のGoogle Driveの「共有」画面で追加します。<br><strong>ステップ2：</strong>追加が終わったら、この画面の<strong>「付与済みにする」</strong>ボタンを押して完了です！<br>※ボタンを押しただけではDriveの権限は自動で付かないので注意してください。',
        side: 'top',
      },
    },
  ],

  // 9. サイト全体・表示設定
  'tab-site-general': [
    {
      popover: {
        title: '⚙️ サイト全体・表示設定の使いかた',
        description:
          'サイトの名前・ロゴ・テーマカラーや、各ページに表示するメニューのON/OFFをまとめて設定します。',
      },
    },
    {
      element: '#set-site-name',
      popover: {
        title: '① サイト名（部活名・団体名）',
        description:
          '画面左上のナビゲーションバーや見出しに表示される名前です（例：情報技術部）。',
        side: 'bottom',
      },
    },
    {
      element: '#site-logo-icon-grid',
      popover: {
        title: '② ロゴアイコン・画像を選ぶ',
        description:
          '16種類のアイコンから好きなものをクリックするか、「カスタム画像」を選んで独自のロゴ画像をアップロードできます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-site-main-color',
      popover: {
        title: '③ サイト全体のメインカラー',
        description:
          'ボタンや見出しの基本色を変更できます。下のカラーボタンからワンクリックで選ぶこともできます。',
        side: 'bottom',
      },
    },
    {
      element: '#preview-site-banner',
      popover: {
        title: '④ 見た目プレビュー',
        description:
          '設定した名前・ロゴ・色がどう見えるか、ここでリアルタイムに確認できます。',
        side: 'left',
      },
    },
    {
      element: '#set-direct-portal-mode',
      popover: {
        title: '⑤ トップURL（/）を開いたときの動き',
        description:
          '・<strong>チェックあり</strong>：URLを開くとすぐ部員ポータルへ移動（普段の部活運営向け）<br>・<strong>チェックなし</strong>：一般向けトップページを最初に表示（文化祭・新歓向け）',
        side: 'top',
      },
    },
    {
      element: '#set-portal-show-schedule',
      popover: {
        title: '⑥ 各ページの表示項目ON / OFF',
        description:
          '使わない機能（予定表・作品一覧・ブログなど）のチェックを外すと、ページ上から隠せます（データは消えません）。',
        side: 'top',
      },
    },
    {
      element: 'button[onclick="saveSiteGeneralSettings()"]',
      popover: {
        title: '⑦ 最後に必ず保存ボタンを押す！',
        description:
          '設定を変更したら、一番下のこの青いボタンを押して保存してください。',
        side: 'top',
      },
    },
  ],

  // 10. 一般公開・作品展示設定
  'tab-showcase': [
    {
      popover: {
        title: '🖥️ 一般公開・作品展示設定の使いかた',
        description:
          '文化祭や学校説明会のときだけ、Google Driveに入れた作品を外部の来場者に見せられる「展示ギャラリー（/showcase.html）」の設定画面です。',
      },
    },
    {
      element: '#set-showcase-enabled',
      popover: {
        title: '① 一般公開のON / OFFスイッチ',
        description:
          'イベント期間中だけチェックを入れて保存します。<br>終わったらチェックを外して保存すると、外部からのアクセスをすぐに遮断できます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-drive-url',
      popover: {
        title: '② 展示用 Google Drive フォルダのURL',
        description:
          '展示したい作品だけを入れた専用フォルダのURLを貼ります。<br><strong>⚠️ 重要：</strong>Google Drive側で共有設定を<strong>「リンクを知っている全員（閲覧者）」</strong>にしておかないと表示されません！',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-title',
      popover: {
        title: '③ 展示イベント名',
        description:
          '展示ページの一番上に表示されるタイトルです。<br><strong>【入力例】</strong>令和8年度 文化祭 情報技術部 作品展',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-allow-download',
      popover: {
        title: '④ 来場者のダウンロード許可',
        description:
          'チェックを入れると、来場者が作品ファイルを自分のスマホやPCに保存できるようになります。見てほしいだけならオフにします。',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-description',
      popover: {
        title: '⑤ 展示ページの説明文と保存',
        description:
          '来場者向けの案内文を入力したら、一番下の<strong>「一般公開・展示設定を保存する」</strong>ボタンを押して完了です！',
        side: 'top',
      },
    },
  ],

  // 11. URL・日程・デザイン
  'tab-settings': [
    {
      popover: {
        title: '🎨 URL・日程・デザインの使いかた',
        description:
          'ポータル上部の背景デザインや、活動予定カレンダー（Googleスプレッドシート / カレンダー）、共有DriveのURLを設定する画面です。',
      },
    },
    {
      element: '#dd-hero-bg-mode',
      popover: {
        title: '① トップ見出しの背景デザイン',
        description:
          'ポータル一番上の帯の背景を「標準グラデーション」「好きな単色」「写真アップロード」から選べます。',
        side: 'bottom',
      },
    },
    {
      element: '#hero-design-preview',
      popover: {
        title: '② 背景のプレビュー確認',
        description:
          '選んだ色や写真がどう見えるかここで確認できます。',
        side: 'left',
      },
    },
    {
      element: '#cal-name',
      popover: {
        title: '③ 活動予定カレンダーの連携（カレンダー名）',
        description:
          'ここから活動予定表の連携設定です。「通常活動」「大会予定」などカレンダーの名前を入れます。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-source-type',
      popover: {
        title: '④ 予定の取得元を選ぶ',
        description:
          '「Google スプレッドシート」か「Google / iCloud カレンダー（iCal URL）」のどちらかを選びます。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-url',
      popover: {
        title: '⑤ スプレッドシートまたはカレンダーのURL',
        description:
          '予定が書かれているスプレッドシートのURL、またはカレンダーの公開URL（.ics）を貼り付けます。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-filter-keywords',
      popover: {
        title: '⑥ 特定の予定を除外・抽出する（任意）',
        description:
          '「休み, 中止」のようにカンマ区切りで文字を入れると、その文字が含まれる行を自動で隠せます。',
        side: 'top',
      },
    },
    {
      element: 'button[onclick="saveAdminCalendar()"]',
      popover: {
        title: '⑦ カレンダーを追加する',
        description:
          'カレンダーの入力が終わったらこのボタンを押して登録します（複数登録もできます）。',
        side: 'top',
      },
    },
    {
      element: '#set-drive-url',
      popover: {
        title: '⑧ 共有Drive URLと全体保存',
        description:
          '部員ポータルの「共有ドライブを開く」ボタンの飛び先URLを入力し、一番下の<strong>「URL・日程・デザイン設定を保存する」</strong>を押して完了です！',
        side: 'top',
      },
    },
  ],

  // 12. デプロイ情報・閲覧数
  'tab-security': [
    {
      popover: {
        title: '📈 デプロイ情報・閲覧数の使いかた',
        description:
          '今日どれくらいサイトが見られているか（アクセス数）と、システムの稼働状態・データ容量を確認できる画面です。',
      },
    },
    {
      element: '#hourly-views-container',
      popover: {
        title: '① 本日の時間帯別アクセスグラフ',
        description:
          '0時〜23時までの閲覧数の推移です。<br>グラフの丸い点にマウスを合わせるかタップすると、その時間帯の詳しいアクセス回数が表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#system-info-tbody',
      popover: {
        title: '② サイトの更新バージョン情報',
        description:
          '現在公開されているプログラムの更新日時やバージョンを確認できます。「詳細・変更コードを見る」から最新の変更履歴も見られます。',
        side: 'top',
      },
    },
    {
      element: '#d1-usage-container',
      popover: {
        title: '③ データベースの空き容量チェック',
        description:
          'お知らせや作品データなどを保存しているデータベースの使用容量です。無料枠（5GB）のうち何％使っているか一目で分かります。',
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

// 現在のタブのガイドツアーを開始
function startCurrentTabTour(isManual = false) {
  const driverFactory = window.driver?.js?.driver;
  if (!driverFactory) {
    if (typeof showToast === 'function') {
      showToast('ガイド機能の読み込み中です。少し待ってから再度お試しください。', 'info');
    }
    return;
  }

  // スマホでサイドバーが開いていたら先に閉じる
  if (typeof closeAdminSidebarMobile === 'function') {
    closeAdminSidebarMobile();
  }

  const tabKey = detectActiveAdminTab();
  const rawSteps = ADMIN_TOUR_STEPS[tabKey];
  if (!rawSteps || rawSteps.length === 0) {
    if (typeof showToast === 'function' && isManual) {
      showToast('この画面の操作ガイドは準備中です', 'info');
    }
    return;
  }

  // 非表示（.hidden 等）の要素があるステップは自動スキップ
  const steps = rawSteps.filter((step) => {
    if (!step.element) return true;
    const target = document.querySelector(step.element);
    return target && target.offsetParent !== null;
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