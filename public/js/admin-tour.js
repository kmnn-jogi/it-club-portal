// =============================================================
// 幹部管理ダッシュボード タブ別操作ガイド（driver.js）
// =============================================================

const ADMIN_TOUR_STEPS = {
  // 1. お知らせ管理
  'tab-news': [
    {
      popover: {
        title: '📢 お知らせ管理ガイド',
        description: '部員ポータルに表示する連絡事項の作成・ピン留め・編集を行う画面です。',
      },
    },
    {
      element: '#news-title',
      popover: {
        title: '1. タイトル（必須）',
        description: '一覧でパッと見て内容が分かる見出しを入力します。',
        side: 'bottom',
      },
    },
    {
      element: '#news-subtitle',
      popover: {
        title: '2. サブタイトル（要約）',
        description: 'カードを開かなくても見える短い補足（提出期限や対象学年など）を入力できます。',
        side: 'bottom',
      },
    },
    {
      element: '#news-pinned',
      popover: {
        title: '3. ピン留め設定',
        description: '重要なお知らせにチェックを入れると、常に一覧の一番上に固定表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#news-content-editor',
      popover: {
        title: '4. 本文・文字装飾・埋め込み',
        description: '上のツールバーから太字・文字色・リンク挿入・Googleフォーム等の埋め込みができます。',
        side: 'top',
      },
    },
    {
      element: '#news-submit-btn',
      popover: {
        title: '5. お知らせを公開する',
        description: 'このボタンを押すと即座にポータルへ公開されます。',
        side: 'top',
      },
    },
    {
      element: '#set-news-new-days',
      popover: {
        title: 'NEWバッジの表示日数',
        description: '投稿日から何日間「NEW」マークを付けるか設定できます（0で非表示）。',
        side: 'top',
      },
    },
    {
      element: '#admin-news-list',
      popover: {
        title: '公開中のお知らせ一覧',
        description: '投稿済みの記事の「共有・編集・ピン留め切替・削除」はここから行えます。',
        side: 'top',
      },
    },
  ],

  // 2. 作品・属性管理
  'tab-works': [
    {
      popover: {
        title: '💻 作品・属性管理ガイド',
        description: '部員が制作した作品の登録や、ジャンル分け用の「属性」を管理します。',
      },
    },
    {
      element: '#attr-name-input',
      popover: {
        title: '1. 属性（ジャンル）の追加',
        description: '「ゲーム」「Webアプリ」などの属性名とバッジカラーを先に登録しておけます。',
        side: 'bottom',
      },
    },
    {
      element: '#work-title',
      popover: {
        title: '2. 作品タイトルと制作者',
        description: '作品名と制作者（例：2年 情報太郎）を入力します。どちらも必須項目です。',
        side: 'bottom',
      },
    },
    {
      element: '#dd-admin-work-attr',
      popover: {
        title: '3. 属性とタグの設定',
        description: '登録した属性の選択や、検索用のタグ（カンマ区切り）を設定できます。',
        side: 'bottom',
      },
    },
    {
      element: '#work-is-public',
      popover: {
        title: '4. 一般公開ギャラリーへの公開',
        description: 'チェックを入れると、部員ポータルだけでなく外部向けの展示ページにも公開されます。',
        side: 'bottom',
      },
    },
    {
      element: '#dd-work-page-template',
      popover: {
        title: '5. 作品詳細ページの作成',
        description: '「ゲーム用」「Webアプリ用」などのテンプレートを挿入して、操作方法や解説ページを作れます。',
        side: 'top',
      },
    },
    {
      element: '#work-submit-btn',
      popover: {
        title: '6. 作品を追加する',
        description: '入力が終わったらこのボタンで登録完了です。下のリストからいつでも編集・公開切替できます。',
        side: 'top',
      },
    },
  ],

  // 3. 外部リンク・SNS管理
  'tab-sns': [
    {
      popover: {
        title: '🔗 外部リンク・SNS管理ガイド',
        description: '公式X・YouTube・ブログ・学校サイトなどの外部リンクを登録・並び替えできます。',
      },
    },
    {
      element: '#sns-name',
      popover: {
        title: '1. サイト名を入力',
        description: '「公式X」「活動ブログ」など、ボタンに表示される名前を入力します。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-url',
      popover: {
        title: '2. URLを入力',
        description: 'URLを入力すると、サービス名やドメインからアイコンと色が自動判定されます。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-show-on-index',
      popover: {
        title: '3. 一般トップへの表示設定',
        description: 'チェックを外すと、一般公開ページには出さず「部員専用ポータル内だけ」に表示できます。',
        side: 'bottom',
      },
    },
    {
      element: '#sns-submit-btn',
      popover: {
        title: '4. リンクを追加',
        description: '追加後は下の一覧でドラッグ＆ドロップ、または「↑↓」ボタンで表示順を自由に入れ替えられます。',
        side: 'top',
      },
    },
  ],

  // 4. リンクプロフィール管理
  'tab-bio-links': [
    {
      popover: {
        title: '🪪 リンクプロフィール管理ガイド',
        description: 'SNSのプロフィール欄に貼る「リンクまとめページ（/links.html）」を作成・公開できます。',
      },
    },
    {
      element: '#set-bio-enabled',
      popover: {
        title: '1. 公開スイッチ（ON / OFF）',
        description: 'ここがONの間だけ外部から閲覧可能になります。準備中はOFFにしておけます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-bio-name',
      popover: {
        title: '2. プロフィール・デザイン設定',
        description: 'アイコン画像・部活名・紹介文・背景グラデーション・ボタンデザインをカスタマイズできます。',
        side: 'bottom',
      },
    },
    {
      element: '#bio-qr-preview-canvas',
      popover: {
        title: '3. 専用QRコードの自動生成',
        description: 'ポスターや配布資料に使えるデザインQRコードをリアルタイムで確認・画像ダウンロードできます。',
        side: 'left',
      },
    },
    {
      element: '#bio-link-title',
      popover: {
        title: '4. リンクの追加と並び替え',
        description: 'ここから各SNSや作品ページへのリンクを追加し、下の一覧で表示順を調整できます。',
        side: 'top',
      },
    },
  ],

  // 5. アンケート管理
  'tab-forms': [
    {
      popover: {
        title: '📊 アンケート管理ガイド',
        description: 'Google Form を部員ポータル内に埋め込んで回答を集められる機能です。',
      },
    },
    {
      element: '#form-title',
      popover: {
        title: '1. タイトルと回答期限',
        description: 'アンケートの件名と、必要であれば「12月20日まで」などの期限を入力します。',
        side: 'bottom',
      },
    },
    {
      element: '#form-url',
      popover: {
        title: '2. Google Form URL / 埋め込みコード',
        description: 'Google Formの共有URL、または「<> 埋め込みHTML」をそのまま貼り付けられます。',
        side: 'bottom',
      },
    },
    {
      element: '#form-button-only',
      popover: {
        title: '3. ファイル提出フォームの場合',
        description: '画像やファイルのアップロード項目があるフォームは、ここにチェックを入れると別タブボタン表示になります。',
        side: 'bottom',
      },
    },
    {
      element: '#admin-forms-list',
      popover: {
        title: '4. 登録済みアンケート一覧',
        description: '公開終了したアンケートは「編集」から公開チェックを外すか「削除」で非表示にできます。',
        side: 'top',
      },
    },
  ],

  // 6. 作品登録申請
  'tab-work-requests': [
    {
      popover: {
        title: '📥 作品登録申請ガイド',
        description: '一般部員がポータルから送信した「作品を載せてほしい」申請を確認する画面です。',
      },
    },
    {
      element: '#admin-work-requests-list',
      popover: {
        title: '内容の確認と承認',
        description: 'URLや説明文を確認し、「承認して追加」を押すと自動的に作品一覧へ登録されます。',
        side: 'top',
      },
    },
  ],

  // 7. Drive権限申請
  'tab-drive': [
    {
      popover: {
        title: '📁 Drive権限申請ガイド',
        description: '部員から届いた共有Google Driveへのアクセス権限リクエストを管理します。',
      },
    },
    {
      element: '#admin-drive-tbody',
      popover: {
        title: '権限付与の手順',
        description: '表示されたメールアドレスをGoogle Drive側で共有追加したあと、「付与済みにする」を押して完了にします。',
        side: 'top',
      },
    },
  ],

  // 8. サイト全体・表示設定
  'tab-site-general': [
    {
      popover: {
        title: '⚙️ サイト全体・表示設定ガイド',
        description: 'サイト名・ロゴ・メインカラーや、各ページに表示するブロックのON/OFFをまとめて管理します。',
      },
    },
    {
      element: '#set-site-name',
      popover: {
        title: '1. サイト名とサブタイトル',
        description: '全ページのナビゲーションバーや見出しに表示される団体名を設定します。',
        side: 'bottom',
      },
    },
    {
      element: '#site-logo-icon-grid',
      popover: {
        title: '2. ロゴアイコン・画像',
        description: '16種類のアイコンから選ぶか、独自のロゴ画像をアップロードできます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-site-main-color',
      popover: {
        title: '3. サイト全体のメインカラー',
        description: 'カラーピッカーまたはプリセットから選ぶと、右側のプレビューに即反映されます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-direct-portal-mode',
      popover: {
        title: '4. トップURLアクセス時の動作',
        description: 'チェックを入れると、トップURL（/）を開いたときに一般トップを飛ばして直接部員ポータルへ移動します。',
        side: 'top',
      },
    },
    {
      element: '#set-portal-show-schedule',
      popover: {
        title: '5. 各ページの表示項目ON/OFF',
        description: '使わない機能（予定表・作品一覧など）のチェックを外すと、ポータルやトップ画面から隠せます。',
        side: 'top',
      },
    },
  ],

  // 9. 一般公開・作品展示設定
  'tab-showcase': [
    {
      popover: {
        title: '🖥️ 一般公開・作品展示設定ガイド',
        description: '文化祭や学校説明会向けに、Google Drive内の作品を一般公開ギャラリー（/showcase.html）として展示できます。',
      },
    },
    {
      element: '#set-showcase-enabled',
      popover: {
        title: '1. 一般公開のON / OFF',
        description: '展示期間中だけONにして保存します。OFFにすると外部からのアクセスを即座に遮断します。',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-drive-url',
      popover: {
        title: '2. 展示用 Google Drive フォルダURL',
        description: '「リンクを知っている全員（閲覧者）」に設定した展示専用フォルダのURLを貼り付けます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-showcase-title',
      popover: {
        title: '3. 展示タイトル・ダウンロード設定',
        description: 'イベント名の設定や、来場者にファイル保存を許可するかどうかを切り替えられます。',
        side: 'bottom',
      },
    },
    {
      element: '#setting-showcase-r2-url',
      popover: {
        title: '4. 動画配信方式（同時再生対策）',
        description: '複数PCで同時に動画を再生するイベントでは「一括メモリ読み込み」または「Cloudflare R2」がおすすめです。',
        side: 'top',
      },
    },
  ],

  // 10. URL・日程・デザイン
  'tab-settings': [
    {
      popover: {
        title: '🎨 URL・日程・デザイン設定ガイド',
        description: 'トップ見出し背景のデザイン変更や、活動予定カレンダー・共有ドライブURLを連携します。',
      },
    },
    {
      element: '#dd-hero-bg-mode',
      popover: {
        title: '1. トップ見出しの背景スタイル',
        description: '標準グラデーション・単色カラー・写真アップロードから選んで右側のプレビューで確認できます。',
        side: 'bottom',
      },
    },
    {
      element: '#cal-name',
      popover: {
        title: '2. 複数カレンダー連携',
        description: 'GoogleスプレッドシートやiCal（.ics）URLを複数登録し、色分けして活動予定に表示できます。',
        side: 'bottom',
      },
    },
    {
      element: '#set-drive-url',
      popover: {
        title: '3. 部員用共有Drive URLと保存',
        description: 'ポータルの「共有ドライブを開く」ボタンのリンク先を設定し、最後に保存ボタンを押してください。',
        side: 'top',
      },
    },
  ],

  // 11. デプロイ情報・閲覧数
  'tab-security': [
    {
      popover: {
        title: '📈 デプロイ情報・閲覧数ガイド',
        description: '本日の時間帯別アクセス推移と、現在のサイトバージョン情報を確認できる画面です。',
      },
    },
    {
      element: '#hourly-views-container',
      popover: {
        title: '本日の閲覧数グラフ（JST）',
        description: '0時〜23時までのアクセス推移です。グラフ上の点にカーソルを合わせるかタップすると詳細回数が表示されます。',
        side: 'bottom',
      },
    },
    {
      element: '#system-info-tbody',
      popover: {
        title: 'Cloudflare Pages デプロイ情報',
        description: '現在公開されているプログラムのCommit SHAやデプロイ日時・ブランチを確認できます。',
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