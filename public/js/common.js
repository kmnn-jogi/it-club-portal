// =============================================================
// 共通ヘルパー・UIコンポーネント（common.js）
// =============================================================

let appData = { settings: {}, announcements: [], attributes: [], works: [], snsLinks: [] };
let adminToken = sessionStorage.getItem('it_club_token') || '';
let siteToken = localStorage.getItem('it_club_site_token') || sessionStorage.getItem('it_club_site_token') || '';
let confirmModalResolver = null;
let savedEditorRange = null;

// URL補完ヘルパー関数 (http/httpsがない場合補完する)
function ensureAbsoluteUrl(url) {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return 'https://' + trimmed;
}

// URLからホスト名（ドメイン）を安全に抽出するヘルパー
function extractHostname(rawUrl) {
  if (!rawUrl) return '';
  try {
    const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : 'https://' + rawUrl.trim();
    const u = new URL(normalized);
    if (u.hostname && u.hostname.includes('.')) {
      return u.hostname;
    }
  } catch (_) {}
  return '';
}

// HTMLエスケープ
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// モーダル開閉
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('is-active');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('is-active');
}

// SNS・一般サイトアイコン自動判定ヘルパー関数
function detectSnsIcon(name, url) {
  const target = `${name || ''} ${url || ''}`.toLowerCase();

  // --- 1. SNS・コミュニケーション系 ---
  if (target.includes('x.com') || target.includes('twitter.com') || /\b(x|twitter)\b/.test(target) || target.includes('ツイッター')) {
    return { icon: 'fa-brands fa-x-twitter', color: '#0f172a', darkClass: 'sns-brand-dark', label: 'X (Twitter)' };
  }
  if (target.includes('instagram.com') || target.includes('instagr.am') || target.includes('instagram') || target.includes('インスタ')) {
    return { icon: 'fa-brands fa-instagram', color: '#e1306c', darkClass: '', label: 'Instagram' };
  }
  if (target.includes('youtube.com') || target.includes('youtu.be') || target.includes('youtube') || target.includes('ユーチューブ')) {
    return { icon: 'fa-brands fa-youtube', color: '#ff0000', darkClass: '', label: 'YouTube' };
  }
  if (target.includes('discord.gg') || target.includes('discord.com') || target.includes('discordapp.com') || target.includes('discord') || target.includes('ディスコード')) {
    return { icon: 'fa-brands fa-discord', color: '#5865f2', darkClass: '', label: 'Discord' };
  }
  if (target.includes('tiktok.com') || target.includes('tiktok') || target.includes('ティックトック')) {
    return { icon: 'fa-brands fa-tiktok', color: '#0f172a', darkClass: 'sns-brand-dark', label: 'TikTok' };
  }
  if (target.includes('line.me') || target.includes('lin.ee') || /\bline\b/.test(target) || target.includes('ライン')) {
    return { icon: 'fa-brands fa-line', color: '#06c755', darkClass: '', label: 'LINE' };
  }
  if (target.includes('facebook.com') || target.includes('fb.com') || target.includes('facebook') || target.includes('フェイスブック')) {
    return { icon: 'fa-brands fa-facebook', color: '#1877f2', darkClass: '', label: 'Facebook' };
  }
  if (target.includes('twitch.tv') || target.includes('twitch') || target.includes('ツイッチ')) {
    return { icon: 'fa-brands fa-twitch', color: '#9146ff', darkClass: '', label: 'Twitch' };
  }
  if (target.includes('bsky.app') || target.includes('bsky.social') || target.includes('bluesky') || target.includes('ブルースカイ')) {
    return { icon: 'fa-brands fa-bluesky', color: '#0285ff', darkClass: '', label: 'Bluesky' };
  }
  if (target.includes('threads.net') || target.includes('threads') || target.includes('スレッズ')) {
    return { icon: 'fa-brands fa-threads', color: '#0f172a', darkClass: 'sns-brand-dark', label: 'Threads' };
  }
  if (target.includes('mastodon.') || target.includes('mastodon') || target.includes('マストドン')) {
    return { icon: 'fa-brands fa-mastodon', color: '#6364ff', darkClass: '', label: 'Mastodon' };
  }
  if (target.includes('reddit.com') || target.includes('reddit')) {
    return { icon: 'fa-brands fa-reddit', color: '#ff4500', darkClass: '', label: 'Reddit' };
  }
  if (target.includes('slack.com') || /\bslack\b/.test(target)) {
    return { icon: 'fa-brands fa-slack', color: '#4a154b', darkClass: 'sns-brand-dark', label: 'Slack' };
  }

  // --- 2. 開発・IT・技術系サービス ---
  if (target.includes('github.com') || target.includes('github.io') || target.includes('github')) {
    return { icon: 'fa-brands fa-github', color: '#24292f', darkClass: 'sns-brand-dark', label: 'GitHub' };
  }
  if (target.includes('gitlab.com') || target.includes('gitlab')) {
    return { icon: 'fa-brands fa-gitlab', color: '#fc6d26', darkClass: '', label: 'GitLab' };
  }
  if (target.includes('zenn.dev') || /\bzenn\b/.test(target)) {
    return { icon: 'fa-solid fa-book-open', color: '#3ea8ff', darkClass: '', label: 'Zenn' };
  }
  if (target.includes('qiita.com') || /\bqiita\b/.test(target)) {
    return { icon: 'fa-solid fa-code', color: '#55c500', darkClass: '', label: 'Qiita' };
  }
  if (target.includes('figma.com') || /\bfigma\b/.test(target)) {
    return { icon: 'fa-brands fa-figma', color: '#f24e1e', darkClass: '', label: 'Figma' };
  }
  if (target.includes('unity.com') || target.includes('unityroom.com') || /\bunity\b/.test(target)) {
    return { icon: 'fa-brands fa-unity', color: '#0f172a', darkClass: 'sns-brand-dark', label: 'Unity' };
  }
  if (target.includes('scratch.mit.edu') || /\bscratch\b/.test(target)) {
    return { icon: 'fa-solid fa-cat', color: '#f59e0b', darkClass: '', label: 'Scratch' };
  }
  if (target.includes('codepen.io') || target.includes('codepen')) {
    return { icon: 'fa-brands fa-codepen', color: '#0f172a', darkClass: 'sns-brand-dark', label: 'CodePen' };
  }
  if (target.includes('atcoder.jp') || target.includes('atcoder') || target.includes('paiza.jp') || target.includes('paiza')) {
    return { icon: 'fa-solid fa-terminal', color: '#0284c7', darkClass: '', label: 'プログラミング競技・学習' };
  }

  // --- 3. Google / クラウド / ドキュメント / ツール系 ---
  if (target.includes('forms.gle') || target.includes('docs.google.com/forms') || target.includes('アンケート') || target.includes('フォーム') || target.includes('申込')) {
    return { icon: 'fa-solid fa-square-poll-vertical', color: '#7c3aed', darkClass: '', label: 'フォーム・アンケート' };
  }
  if (target.includes('docs.google.com/spreadsheets') || target.includes('スプレッドシート') || target.includes('excel')) {
    return { icon: 'fa-solid fa-table', color: '#16a34a', darkClass: '', label: 'スプレッドシート・表計算' };
  }
  if (target.includes('docs.google.com/presentation') || target.includes('スライド')) {
    return { icon: 'fa-solid fa-display', color: '#ea580c', darkClass: '', label: 'スライド資料' };
  }
  if (target.includes('docs.google.com/document') || target.includes('ドキュメント')) {
    return { icon: 'fa-solid fa-file-lines', color: '#2563eb', darkClass: '', label: 'ドキュメント' };
  }
  if (target.includes('drive.google.com') || target.includes('ドライブ')) {
    return { icon: 'fa-brands fa-google-drive', color: '#0ea5e9', darkClass: '', label: 'Google Drive' };
  }
  if (target.includes('calendar.google.com') || target.includes('カレンダー') || target.includes('日程') || target.includes('スケジュール')) {
    return { icon: 'fa-regular fa-calendar-days', color: '#0284c7', darkClass: '', label: 'カレンダー・日程' };
  }
  if (target.includes('maps.google') || target.includes('goo.gl/maps') || target.includes('地図') || target.includes('アクセス') || target.includes('場所')) {
    return { icon: 'fa-solid fa-location-dot', color: '#ef4444', darkClass: '', label: '地図・アクセス' };
  }
  if (target.includes('notion.so') || target.includes('notion.site') || /\bnotion\b/.test(target)) {
    return { icon: 'fa-solid fa-book', color: '#0f172a', darkClass: 'sns-brand-dark', label: 'Notion' };
  }
  if (target.includes('trello.com') || /\btrello\b/.test(target)) {
    return { icon: 'fa-brands fa-trello', color: '#0079bf', darkClass: '', label: 'Trello' };
  }
  if (target.includes('dropbox.com') || /\bdropbox\b/.test(target)) {
    return { icon: 'fa-brands fa-dropbox', color: '#0061ff', darkClass: '', label: 'Dropbox' };
  }
  if (target.includes('zoom.us') || /\bzoom\b/.test(target)) {
    return { icon: 'fa-solid fa-video', color: '#2d8cff', darkClass: '', label: 'Zoom・オンライン会議' };
  }
  if (target.includes('canva.com') || /\bcanva\b/.test(target)) {
    return { icon: 'fa-solid fa-wand-magic-sparkles', color: '#00c4cc', darkClass: '', label: 'Canva' };
  }

  // --- 4. ブログ・メディア・ショップ・一般サイト系 ---
  if (target.includes('note.com') || /\bnote\b/.test(target)) {
    return { icon: 'fa-solid fa-note-sticky', color: '#41c9b4', darkClass: '', label: 'note' };
  }
  if (target.includes('wordpress') || target.includes('ameblo.jp') || target.includes('hatenablog') || target.includes('ブログ') || /\bblog\b/.test(target) || target.includes('日記')) {
    return { icon: 'fa-solid fa-newspaper', color: '#0284c7', darkClass: '', label: 'ブログ・記事' };
  }
  if (target.includes('pixiv.net') || target.includes('ポートフォリオ') || target.includes('portfolio') || target.includes('ギャラリー') || target.includes('gallery')) {
    return { icon: 'fa-solid fa-palette', color: '#ec4899', darkClass: '', label: 'ポートフォリオ・ギャラリー' };
  }
  if (target.includes('booth.pm') || target.includes('suzuri.jp') || target.includes('amazon.') || target.includes('rakuten.co.jp') || target.includes('ショップ') || target.includes('ストア') || /\b(shop|store)\b/.test(target) || target.includes('通販')) {
    return { icon: 'fa-solid fa-store', color: '#f59e0b', darkClass: '', label: 'ショップ・ストア' };
  }
  if (target.includes('nicovideo.jp') || target.includes('vimeo.com') || target.includes('spotify.com') || target.includes('soundcloud.com') || target.includes('動画') || target.includes('配信')) {
    return { icon: 'fa-solid fa-circle-play', color: '#10b981', darkClass: '', label: '動画・メディア' };
  }
  if (target.includes('wikipedia.org') || /\bwiki\b/.test(target) || target.includes('マニュアル') || target.includes('規約')) {
    return { icon: 'fa-solid fa-book-bookmark', color: '#6366f1', darkClass: '', label: 'Wiki・資料' };
  }
  if (target.includes('.ac.jp') || target.includes('.ed.jp') || target.includes('学校') || target.includes('高校') || target.includes('大学') || target.includes('学園') || target.includes('部活') || target.includes('サークル')) {
    return { icon: 'fa-solid fa-school', color: '#0ea5e9', darkClass: '', label: '学校・部活サイト' };
  }
  if (target.includes('mailto:') || target.includes('お問い合わせ') || target.includes('問い合わせ') || target.includes('連絡') || target.includes('contact') || target.includes('メール')) {
    return { icon: 'fa-solid fa-envelope', color: '#0ea5e9', darkClass: '', label: 'お問い合わせ・メール' };
  }
  if (target.includes('tel:') || target.includes('電話')) {
    return { icon: 'fa-solid fa-phone', color: '#16a34a', darkClass: '', label: '電話連絡' };
  }
  if (target.includes('公式') || target.includes('ホームページ') || /\bhp\b/.test(target) || target.includes('webサイト') || target.includes('ウェブサイト') || target.includes('ポータル') || target.includes('official')) {
    const hostname = extractHostname(url);
    return {
      icon: 'fa-solid fa-globe',
      faviconUrl: hostname ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64` : '',
      color: '#0ea5e9',
      darkClass: '',
      label: '公式Webサイト',
    };
  }

  // --- 5. その他の一般Webサイト：ドメインがあればサイトのファビコン（固有アイコン）を自動取得 ---
  const hostname = extractHostname(url);
  if (hostname) {
    return {
      icon: 'fa-solid fa-globe',
      faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`,
      color: '#0ea5e9',
      darkClass: '',
      label: `Webサイト（${hostname}）`,
    };
  }

  return { icon: 'fa-solid fa-globe', faviconUrl: '', color: '#0ea5e9', darkClass: '', label: 'Webサイト（標準）' };
}

// 判定結果からアイコンHTML（ファビコン＋フォールバック または Font Awesome）を生成
function renderSiteIconHtml(meta, sizeClass = 'fa-2x', isSmallImg = false) {
  if (meta.faviconUrl) {
    const imgClass = isSmallImg ? 'site-favicon-img is-small' : 'site-favicon-img';
    return `
      <img
        src="${escapeHtml(meta.faviconUrl)}"
        alt=""
        class="${imgClass}"
        loading="lazy"
        onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='inline-block';"
      />
      <i class="${escapeHtml(meta.icon)} ${sizeClass}" style="display: none;"></i>
    `;
  }
  return `<i class="${escapeHtml(meta.icon)} ${sizeClass}"></i>`;
}

// カスタムドロップダウンの状態管理レジストリ
const dropdownState = {};

function renderCustomDropdown(containerId, options, selectedValue, onChangeCallback) {
  const container = document.getElementById(containerId);
  if (!container) return;

  dropdownState[containerId] = {
    options,
    value: selectedValue !== undefined && selectedValue !== null ? String(selectedValue) : '',
    onChange: onChangeCallback,
  };

  const currentOpt =
    options.find((o) => String(o.value) === dropdownState[containerId].value) ||
    options[0] || { value: '', label: '選択してください' };

  const renderLeadingVisual = (opt) => {
    if (opt.color) {
      return `<span class="attr-color-pill" style="background-color: ${escapeHtml(opt.color)};"></span>`;
    }
    if (opt.icon) {
      return `<span class="icon is-small has-text-info" style="flex-shrink: 0;"><i class="${escapeHtml(opt.icon)}"></i></span>`;
    }
    return '';
  };

  container.innerHTML = `
    <button type="button" class="custom-dropdown-trigger" onclick="toggleCustomDropdown(event, '${containerId}')">
      <span class="custom-dropdown-trigger-text">
        ${renderLeadingVisual(currentOpt)}
        <span class="custom-dropdown-trigger-label">${escapeHtml(currentOpt.label)}</span>
      </span>
      <span class="icon is-small has-text-grey" style="flex-shrink: 0;"><i class="fa-solid fa-chevron-down"></i></span>
    </button>
    <div class="custom-dropdown-menu">
      ${options
        .map((opt) => {
          const isSelected = String(opt.value) === dropdownState[containerId].value;
          return `
          <div class="custom-dropdown-item ${isSelected ? 'is-selected' : ''}" onclick="selectCustomDropdownItem(event, '${containerId}', '${escapeHtml(String(opt.value))}')">
            <span style="display: flex; align-items: center; gap: 0.5rem; min-width: 0;">
              ${renderLeadingVisual(opt)}
              <span>${escapeHtml(opt.label)}</span>
            </span>
            ${isSelected ? '<span class="icon is-small has-text-info" style="flex-shrink: 0;"><i class="fa-solid fa-check"></i></span>' : ''}
          </div>`;
        })
        .join('')}
    </div>
  `;
}

function getCustomDropdownValue(containerId) {
  return dropdownState[containerId] ? dropdownState[containerId].value : '';
}

function setCustomDropdownValue(containerId, newValue) {
  const st = dropdownState[containerId];
  if (!st) return;
  renderCustomDropdown(containerId, st.options, newValue, st.onChange);
}

function toggleCustomDropdown(event, containerId) {
  event.stopPropagation();
  const target = document.getElementById(containerId);
  const wasOpen = target.classList.contains('is-open');
  document.querySelectorAll('.custom-dropdown.is-open').forEach((el) => el.classList.remove('is-open'));
  if (!wasOpen) {
    target.classList.add('is-open');
  }
}

function selectCustomDropdownItem(event, containerId, value) {
  event.stopPropagation();
  const st = dropdownState[containerId];
  if (!st) return;
  document.getElementById(containerId)?.classList.remove('is-open');
  renderCustomDropdown(containerId, st.options, value, st.onChange);
  if (typeof st.onChange === 'function') {
    st.onChange(value);
  }
}

document.addEventListener('click', () => {
  document.querySelectorAll('.custom-dropdown.is-open').forEach((el) => el.classList.remove('is-open'));
});

// カスタム確認モーダル
function showConfirmModal(message, title = '削除の確認', okLabel = '削除する') {
  return new Promise((resolve) => {
    confirmModalResolver = resolve;
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-message').textContent = message;
    document.getElementById('confirm-modal-ok-btn').textContent = okLabel;
    openModal('confirm-modal');
  });
}

function resolveConfirmModal(result) {
  closeModal('confirm-modal');
  if (confirmModalResolver) {
    const fn = confirmModalResolver;
    confirmModalResolver = null;
    fn(result);
  }
}

// 左下カスタムトースト通知
function showToast(message, type = 'success', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast-popup is-${type}`;

  const iconClass =
    type === 'error'
      ? 'fa-circle-exclamation'
      : type === 'info'
      ? 'fa-circle-info'
      : 'fa-circle-check';

  toast.innerHTML = `
    <div style="display: flex; align-items: center; gap: 0.6rem; min-width: 0;">
      <span class="icon is-small" style="flex-shrink: 0;"><i class="fa-solid ${iconClass}"></i></span>
      <span>${escapeHtml(message)}</span>
    </div>
    <button type="button" class="toast-close-btn" aria-label="閉じる">
      <i class="fa-solid fa-xmark"></i>
    </button>
  `;

  const removeToast = () => {
    if (toast.classList.contains('is-hiding')) return;
    toast.classList.add('is-hiding');
    setTimeout(() => toast.remove(), 280);
  };

  toast.querySelector('.toast-close-btn').addEventListener('click', removeToast);
  container.appendChild(toast);

  setTimeout(removeToast, duration);
}

// 認証付きFetchヘルパー
function memberFetch(url, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (siteToken) headers['X-Site-Token'] = siteToken;
  if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
  return fetch(url, Object.assign({}, options, { headers }));
}

// =============================================================
// 外部リンク小窓プレビュー（PC: ホバー / スマホ: 1回目タップで小窓・2回目で遷移）
// =============================================================
// =============================================================
// 外部リンク小窓プレビュー（OGPカード表示 / 自サイト内はiframe表示）
// =============================================================
(function initLinkPreviewPopover() {
  const POPOVER_ID = 'jougi-link-preview-popover';
  const ogpCache = new Map();
  let hoverTimer = null;
  let armedTarget = null;

  function ensurePopover() {
    let el = document.getElementById(POPOVER_ID);
    if (el) return el;

    const style = document.createElement('style');
    style.textContent = `
      #${POPOVER_ID} {
        position: fixed;
        z-index: 9999;
        width: 330px;
        max-width: calc(100vw - 24px);
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 12px;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
        overflow: hidden;
        display: none;
        font-size: 0.85rem;
      }
      #${POPOVER_ID}.is-open {
        display: block;
      }
      #${POPOVER_ID} .jlp-media-wrap {
        position: relative;
        width: 100%;
        height: 168px;
        background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${POPOVER_ID} iframe {
        width: 200%;
        height: 200%;
        border: 0;
        transform: scale(0.5);
        transform-origin: 0 0;
        pointer-events: none;
        background: #ffffff;
        position: absolute;
        inset: 0;
      }
      #${POPOVER_ID} .jlp-ogp-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      #${POPOVER_ID} .jlp-placeholder {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        padding: 1rem;
        text-align: center;
        color: #cbd5e1;
      }
      #${POPOVER_ID} .jlp-placeholder img {
        width: 40px;
        height: 40px;
        border-radius: 10px;
        background: #ffffff;
        padding: 4px;
        object-fit: contain;
      }
      #${POPOVER_ID} .jlp-body {
        padding: 0.7rem 0.85rem;
      }
      #${POPOVER_ID} .jlp-title {
        font-weight: 700;
        margin-bottom: 0.2rem;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        line-height: 1.35;
      }
      #${POPOVER_ID} .jlp-desc {
        color: #cbd5e1;
        font-size: 0.76rem;
        line-height: 1.4;
        margin-bottom: 0.35rem;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      #${POPOVER_ID} .jlp-desc:empty {
        display: none;
      }
      #${POPOVER_ID} .jlp-url {
        color: #94a3b8;
        font-size: 0.72rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin-bottom: 0.55rem;
      }
      #${POPOVER_ID} .jlp-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
      }
    `;
    document.head.appendChild(style);

    el = document.createElement('div');
    el.id = POPOVER_ID;
    el.innerHTML = `
      <div class="jlp-media-wrap"></div>
      <div class="jlp-body">
        <div class="jlp-title"></div>
        <div class="jlp-desc"></div>
        <div class="jlp-url"></div>
        <div class="jlp-actions">
          <button type="button" class="button is-small is-dark jlp-close-btn">閉じる</button>
          <a class="button is-small is-info jlp-open-btn" target="_blank" rel="noopener noreferrer">
            <span>サイトを開く</span>
            <span class="icon is-small"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
          </a>
        </div>
      </div>
    `;
    document.body.appendChild(el);

    el.querySelector('.jlp-close-btn').addEventListener('click', hidePopover);
    el.addEventListener('mouseenter', () => clearTimeout(hoverTimer));
    el.addEventListener('mouseleave', () => {
      hoverTimer = setTimeout(hidePopover, 260);
    });
    return el;
  }

  function renderFallbackMedia(mediaWrap, hostname, customThumb = '', statusText = '') {
    if (customThumb) {
      mediaWrap.innerHTML = `<img class="jlp-ogp-img" src="${escapeHtml(customThumb)}" alt="" />`;
      return;
    }
    const faviconUrl = hostname
      ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=128`
      : '';
    mediaWrap.innerHTML = `
      <div class="jlp-placeholder">
        ${faviconUrl ? `<img src="${escapeHtml(faviconUrl)}" alt="" onerror="this.style.display='none'" />` : '<i class="fa-solid fa-globe fa-2x"></i>'}
        <span style="font-size: 0.78rem; font-weight: 600;">${escapeHtml(hostname || '外部リンク')}</span>
        ${statusText ? `<span style="font-size: 0.7rem; color: #94a3b8;">${escapeHtml(statusText)}</span>` : ''}
      </div>
    `;
  }

  function applyOgpData(pop, data, fallbackTitle, hostname, customThumb) {
    const titleEl = pop.querySelector('.jlp-title');
    const descEl = pop.querySelector('.jlp-desc');
    const mediaWrap = pop.querySelector('.jlp-media-wrap');

    titleEl.textContent = data?.title || fallbackTitle;
    descEl.textContent = data?.description || '';

    const imageUrl = data?.image || customThumb || '';
    if (imageUrl) {
      mediaWrap.innerHTML = `<img class="jlp-ogp-img" src="${escapeHtml(imageUrl)}" alt="" />`;
      const img = mediaWrap.querySelector('img');
      img.onerror = () => renderFallbackMedia(mediaWrap, hostname);
    } else {
      renderFallbackMedia(mediaWrap, hostname);
    }
  }

  async function fetchOgp(url) {
    if (ogpCache.has(url)) return ogpCache.get(url);

    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`);
    if (!res.ok) throw new Error('OGP fetch failed');
    const json = await res.json();

    const parsed = {
      title: json?.data?.title || '',
      description: json?.data?.description || '',
      image: json?.data?.image?.url || '',
    };
    ogpCache.set(url, parsed);
    return parsed;
  }

  function positionPopover(pop, target) {
    const rect = target.getBoundingClientRect();
    const popW = 330;
    const popH = pop.offsetHeight || 280;
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - popW - 12);
    const top =
      rect.bottom + popH + 12 <= window.innerHeight
        ? rect.bottom + 8
        : Math.max(12, rect.top - popH - 8);

    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  async function showPopover(target) {
    const rawUrl = target.dataset.previewUrl || target.getAttribute('href') || '';
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return;

    const pop = ensurePopover();
    pop.dataset.currentUrl = rawUrl;

    let parsedUrl = null;
    try {
      parsedUrl = new URL(rawUrl);
    } catch (_) {}

    const hostname = parsedUrl?.hostname || '';
    const isSameOrigin = parsedUrl && parsedUrl.origin === window.location.origin;
    const initialTitle = target.dataset.previewTitle || target.textContent.trim() || hostname || rawUrl;
    const customThumb = target.dataset.previewThumb || '';

    const mediaWrap = pop.querySelector('.jlp-media-wrap');
    const titleEl = pop.querySelector('.jlp-title');
    const descEl = pop.querySelector('.jlp-desc');
    const urlEl = pop.querySelector('.jlp-url');
    const openBtn = pop.querySelector('.jlp-open-btn');

    titleEl.textContent = initialTitle;
    descEl.textContent = '';
    urlEl.textContent = rawUrl;
    openBtn.href = rawUrl;

    if (isSameOrigin) {
      // 同一サイト内（自サーバー上の作品ページ等）はライブiframeで表示
      mediaWrap.innerHTML = `<iframe src="${escapeHtml(rawUrl)}" sandbox="allow-scripts allow-same-origin" loading="lazy"></iframe>`;
    } else if (ogpCache.has(rawUrl)) {
      applyOgpData(pop, ogpCache.get(rawUrl), initialTitle, hostname, customThumb);
    } else {
      renderFallbackMedia(mediaWrap, hostname, customThumb, 'プレビュー情報を取得中...');
    }

    pop.classList.add('is-open');
    positionPopover(pop, target);

    // 外部サイトならOGP情報を非同期取得して反映
    if (!isSameOrigin && !ogpCache.has(rawUrl)) {
      try {
        const ogpData = await fetchOgp(rawUrl);
        if (pop.dataset.currentUrl === rawUrl && pop.classList.contains('is-open')) {
          applyOgpData(pop, ogpData, initialTitle, hostname, customThumb);
          positionPopover(pop, target);
        }
      } catch (_) {
        if (pop.dataset.currentUrl === rawUrl && pop.classList.contains('is-open')) {
          renderFallbackMedia(mediaWrap, hostname, customThumb);
        }
      }
    }
  }

  function hidePopover() {
    const pop = document.getElementById(POPOVER_ID);
    if (pop) {
      pop.classList.remove('is-open');
      pop.dataset.currentUrl = '';
    }
    armedTarget = null;
  }

  function findPreviewTarget(el) {
    if (!el || !el.closest) return null;
    if (el.closest(`#${POPOVER_ID}`)) return null;
    return el.closest('[data-preview-url], a[href^="http"]');
  }

  document.addEventListener('DOMContentLoaded', () => {
    // PC: カーソルを合わせると小窓プレビュー表示
    document.addEventListener('mouseover', (e) => {
      if (window.matchMedia('(pointer: coarse)').matches) return;
      const target = findPreviewTarget(e.target);
      if (!target) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => showPopover(target), 320);
    });

    document.addEventListener('mouseout', (e) => {
      if (window.matchMedia('(pointer: coarse)').matches) return;
      if (findPreviewTarget(e.target)) {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(hidePopover, 260);
      }
    });

    // スマホ・タブレット: 1回目タップでプレビュー小窓、2回目タップで遷移
    document.addEventListener(
      'click',
      (e) => {
        const pop = document.getElementById(POPOVER_ID);
        if (pop && pop.contains(e.target)) return;

        const target = findPreviewTarget(e.target);
        if (!target) {
          hidePopover();
          return;
        }

        const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
        if (isTouch && armedTarget !== target) {
          e.preventDefault();
          e.stopPropagation();
          armedTarget = target;
          showPopover(target);
        } else {
          hidePopover();
        }
      },
      true
    );
  });
})();

// =============================================================
// サイト全体設定（メインカラー・サイト名・ロゴ・表示項目）の適用
// =============================================================
const SITE_BRANDING_CACHE_KEY = 'it_club_site_branding_cache';

function hexToRgb(hex) {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 14, g: 165, b: 233 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function applySiteBrandingAndTheme(s = {}) {
  if (!s || typeof s !== 'object') return;

  // 1. メインカラー（CSS変数＆Bulma Infoテーマ変数に連動）
  const mainColor = /^#[0-9a-fA-F]{6}$/.test((s.site_main_color || '').trim())
    ? s.site_main_color.trim()
    : '#0ea5e9';
  const { r, g, b } = hexToRgb(mainColor);
  const { h, s: sat, l } = rgbToHsl(r, g, b);

  const root = document.documentElement;
  root.style.setProperty('--aqua-primary', mainColor);
  root.style.setProperty('--aqua-light', `hsl(${h}, ${sat}%, ${Math.min(92, l + 12)}%)`);
  root.style.setProperty('--aqua-deep', `hsl(${h}, ${sat}%, ${Math.max(18, l - 12)}%)`);
  root.style.setProperty('--card-hover-shadow', `0 8px 24px rgba(${r}, ${g}, ${b}, 0.18)`);

  // Bulma v1.0.2 の is-info カラー変数も連動
  root.style.setProperty('--bulma-info-h', `${h}deg`);
  root.style.setProperty('--bulma-info-s', `${sat}%`);
  root.style.setProperty('--bulma-info-l', `${l}%`);

  // 2. サイト名・サブタイトルの反映
  const siteName = (s.site_name || '').trim() || '情報技術部';
  const siteSubtitle = (s.site_subtitle || '').trim() || 'スケジュール・共有ドライブ・作品一覧';

  document.querySelectorAll('[data-site-name]').forEach((el) => {
    el.textContent = siteName;
  });
  document.querySelectorAll('[data-site-subtitle]').forEach((el) => {
    el.textContent = siteSubtitle;
  });
  if (document.title.includes('情報技術部')) {
    document.title = document.title.replace(/情報技術部/g, siteName);
  }

  // 3. サイトロゴ（アイコン or カスタム画像）の反映
  const logoMode = s.site_logo_mode === 'image' ? 'image' : 'icon';
  const logoIcon = (s.site_logo_icon || '').trim() || 'fa-solid fa-laptop-code';
  const logoImage = (s.site_logo_image || '').trim();

  document.querySelectorAll('[data-site-logo]').forEach((el) => {
    if (logoMode === 'image' && logoImage) {
      el.innerHTML = `<img src="${escapeHtml(logoImage)}" alt="${escapeHtml(siteName)}" style="width: 1.5em; height: 1.5em; object-fit: cover; border-radius: 6px; vertical-align: middle;" />`;
    } else {
      el.innerHTML = `<i class="${escapeHtml(logoIcon)}"></i>`;
    }
  });

  // 4. portal.html / index.html の各セクション表示制御
  const isEnabled = (val) => val === undefined || val === null || val === '' || val === '1' || val === 'true';
  const isBlogMasterEnabled = s.blog_enabled === '1' || s.blog_enabled === 'true';

  const portalSectionMap = {
    schedule: isEnabled(s.portal_show_schedule),
    news: isEnabled(s.portal_show_news),
    works: isEnabled(s.portal_show_works),
    drive: isEnabled(s.portal_show_drive),
    blog: isBlogMasterEnabled && isEnabled(s.portal_show_blog),
    sns: isEnabled(s.portal_show_sns),
  };
  Object.entries(portalSectionMap).forEach(([key, show]) => {
    document.querySelectorAll(`[data-portal-section="${key}"]`).forEach((el) => {
      el.classList.toggle('hidden', !show);
    });
  });

  const indexSectionMap = {
    about: isEnabled(s.index_show_about),
    showcase: isEnabled(s.index_show_showcase),
    blog: isBlogMasterEnabled && isEnabled(s.index_show_blog),
    sns: isEnabled(s.index_show_sns),
    portal: isEnabled(s.index_show_portal_link),
  };
  Object.entries(indexSectionMap).forEach(([key, show]) => {
    document.querySelectorAll(`[data-index-section="${key}"]`).forEach((el) => {
      el.classList.toggle('hidden', !show);
    });
  });

  // 5. 全ページ共通ナビゲーションバー＆ハンバーガーメニューの描画
  if (typeof renderUnifiedSiteNavbar === 'function') {
    renderUnifiedSiteNavbar(s);
  }

  // 6. トップページアクセス時に直接ポータルへ転送（direct_portal_mode）
  const isDirectPortal = s.direct_portal_mode === '1' || s.direct_portal_mode === 'true';
  const currentPath = window.location.pathname;
  if (isDirectPortal && (currentPath === '/' || currentPath.endsWith('/index.html'))) {
    window.location.replace('/portal.html');
  }
}

// =============================================================
// 全ページ共通ナビゲーションバー＆ハンバーガーメニュー生成
// =============================================================
function toggleUnifiedDrawer(forceOpen) {
  const drawer = document.getElementById('unified-site-drawer');
  const backdrop = document.getElementById('unified-site-drawer-backdrop');
  if (!drawer || !backdrop) return;

  const willOpen = typeof forceOpen === 'boolean' ? forceOpen : !drawer.classList.contains('is-open');
  drawer.classList.toggle('is-open', willOpen);
  backdrop.classList.toggle('is-active', willOpen);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleUnifiedDrawer(false);
  }
});

function renderUnifiedSiteNavbar(s = {}) {
  const host =
    document.getElementById('site-navbar-host') ||
    document.getElementById('portal-navbar-host');
  if (!host) return;

  const pathname = window.location.pathname || '/';
  const mode = host.dataset.navMode || (pathname.startsWith('/portal') ? 'portal' : 'public');
  const isPortal = mode === 'portal';

  const isEnabled = (val) => val === undefined || val === null || val === '' || val === '1' || val === 'true';
  const isBlogMasterEnabled = s.blog_enabled === '1' || s.blog_enabled === 'true';

  const siteName = (s.site_name || '').trim() || '情報技術部';
  const logoMode = s.site_logo_mode === 'image' ? 'image' : 'icon';
  const logoIcon = (s.site_logo_icon || '').trim() || 'fa-solid fa-laptop-code';
  const logoImage = (s.site_logo_image || '').trim();

  const logoVisualHtml =
    logoMode === 'image' && logoImage
      ? `<img src="${escapeHtml(logoImage)}" alt="${escapeHtml(siteName)}" style="width: 1.55em; height: 1.55em; object-fit: cover; border-radius: 6px; vertical-align: middle;" />`
      : `<i class="${escapeHtml(logoIcon)}"></i>`;

  const normalizePath = (p) => (p || '/').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/';
  const curNorm = normalizePath(pathname);
  const isPublicHome = !isPortal && curNorm === '/';

  const isActivePath = (target) => {
    const tNorm = normalizePath(target);
    if (tNorm === '/' || tNorm === '/portal') return curNorm === tNorm;
    if (tNorm === '/portal/works' && (curNorm === '/portal/works' || curNorm === '/portal/work')) return true;
    return curNorm === tNorm || curNorm.startsWith(tNorm + '/');
  };

  const renderDrawerItems = (items) =>
    items
      .filter((item) => item.show !== false)
      .map((item) => {
        const active = isActivePath(item.href);
        return `
          <li>
            <a href="${escapeHtml(item.href)}" class="portal-drawer-link ${active ? 'is-active' : ''}" onclick="toggleUnifiedDrawer(false)">
              <span class="portal-drawer-link-left">
                <span class="icon is-small has-text-info"><i class="${escapeHtml(item.icon)}"></i></span>
                <span>${escapeHtml(item.label)}</span>
              </span>
              <span class="icon is-small has-text-grey-light"><i class="fa-solid fa-chevron-right"></i></span>
            </a>
          </li>
        `;
      })
      .join('');

  // メニュー項目の構築（Adminの表示項目設定に連動）
  const primaryItems = isPortal
    ? [
        { href: '/portal/', label: 'ポータルホーム', icon: 'fa-solid fa-house', show: true },
        { href: '/portal/schedule/', label: '活動予定', icon: 'fa-regular fa-calendar-check', show: isEnabled(s.portal_show_schedule) },
        { href: '/portal/works/', label: '作品一覧', icon: 'fa-solid fa-folder-open', show: isEnabled(s.portal_show_works) },
        { href: '/portal/blog/', label: '部員ブログ', icon: 'fa-solid fa-newspaper', show: isBlogMasterEnabled && isEnabled(s.portal_show_blog) },
        {
          href: '/portal/blog-editor/',
          label: '記事を書く',
          icon: 'fa-solid fa-pen-to-square',
          show: isBlogMasterEnabled && isEnabled(s.portal_show_blog) && s.blog_allow_member_post !== '0',
        },
        { href: '/portal/forms/', label: 'アンケート・フォーム', icon: 'fa-solid fa-square-poll-vertical', show: true },
      ]
    : [
        { href: '/index.html', label: 'トップページ', icon: 'fa-solid fa-house', show: true },
        { href: '/showcase.html', label: '作品展示ギャラリー', icon: 'fa-solid fa-photo-film', show: isEnabled(s.index_show_showcase) },
        { href: '/blog/', label: '活動ブログ', icon: 'fa-solid fa-newspaper', show: isBlogMasterEnabled && isEnabled(s.index_show_blog) },
        { href: '/links.html', label: 'リンク集', icon: 'fa-solid fa-link', show: isEnabled(s.index_show_sns) },
      ];

  const secondaryItems = isPortal
    ? [
        { href: '/index.html', label: '一般公開ホーム', icon: 'fa-solid fa-globe', show: true },
        {
          href: '/admin.html',
          label: typeof adminToken !== 'undefined' && adminToken ? '幹部管理画面へ' : '幹部ログイン',
          icon: 'fa-solid fa-user-shield',
          show: true,
        },
      ]
    : [
        { href: '/portal/', label: '部員専用ポータル', icon: 'fa-solid fa-shield-halved', show: isEnabled(s.index_show_portal_link) },
      ];

  // ロゴ・サイト名クリック時の遷移先（ポータルは/portal/、一般公開は/index.html）
  const brandHref = isPortal ? '/portal/' : '/index.html';

  // 右側クイックボタン
  let quickActionHtml = '';
  if (isPortal) {
    quickActionHtml = `
      <a href="/portal/" class="button is-small is-info is-light has-text-weight-bold">
        <span class="icon is-small"><i class="fa-solid fa-house"></i></span>
        <span>ポータルTOP</span>
      </a>`;
  } else if (!isPublicHome) {
    // 一般公開の下層ページ（ブログ・作品展示等）は「ホームに戻る」ボタンを表示
    quickActionHtml = `
      <a href="/index.html" class="button is-small is-info is-light has-text-weight-bold">
        <span class="icon is-small"><i class="fa-solid fa-house"></i></span>
        <span>ホームに戻る</span>
      </a>`;
  } else if (isEnabled(s.index_show_portal_link)) {
    // 一般公開トップページは「部員ポータル」ボタンを表示
    quickActionHtml = `
      <a href="/portal/" class="button is-small is-info is-rounded has-text-weight-bold">
        <span class="icon is-small"><i class="fa-solid fa-lock-open"></i></span>
        <span>部員ポータル</span>
      </a>`;
  }

  // 上部ナビバー本体（サブタイトルなし・アイコンとサイト名のみ）
  host.innerHTML = `
    <nav class="navbar has-shadow" role="navigation" aria-label="main navigation">
      <div class="container" style="display: flex; align-items: center; justify-content: space-between; padding: 0.55rem 1rem; gap: 0.5rem;">
        <div style="display: flex; align-items: center; min-width: 0;">
          <button type="button" class="portal-hamburger-btn" aria-label="メニューを開く" onclick="toggleUnifiedDrawer()">
            <i class="fa-solid fa-bars"></i>
          </button>
          <a href="${brandHref}" style="display: flex; align-items: center; gap: 0.55rem; color: inherit; text-decoration: none; min-width: 0;">
            <span class="icon is-medium has-text-info" style="flex-shrink: 0;">${logoVisualHtml}</span>
            <span class="has-text-weight-bold is-size-5" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              ${escapeHtml(siteName)}
            </span>
          </a>
        </div>
        <div style="flex-shrink: 0;">
          ${quickActionHtml}
        </div>
      </div>
    </nav>
  `;

  // 左スライドドロワー本体（body直下に1つだけ配置）
  let drawerHost = document.getElementById('unified-drawer-host');
  if (!drawerHost) {
    drawerHost = document.createElement('div');
    drawerHost.id = 'unified-drawer-host';
    document.body.appendChild(drawerHost);
  }

  drawerHost.innerHTML = `
    <div id="unified-site-drawer-backdrop" class="portal-drawer-backdrop" onclick="toggleUnifiedDrawer(false)"></div>
    <aside id="unified-site-drawer" class="portal-drawer" aria-label="サイトメニュー">
      <div>
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 0 0.5rem 1rem; border-bottom: 1px solid rgba(148,163,184,0.25); margin-bottom: 1rem;">
          <a href="${brandHref}" style="display: flex; align-items: center; gap: 0.5rem; min-width: 0; color: inherit; text-decoration: none;">
            <span class="icon has-text-info">${logoVisualHtml}</span>
            <span class="has-text-weight-bold" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(siteName)}</span>
          </a>
          <button type="button" class="delete" aria-label="閉じる" onclick="toggleUnifiedDrawer(false)"></button>
        </div>

        <p class="portal-drawer-group-title">${isPortal ? '部員ポータルメニュー' : 'メニュー'}</p>
        <ul class="portal-drawer-list mb-4">
          ${renderDrawerItems(primaryItems)}
        </ul>

        ${
          secondaryItems.some((i) => i.show !== false)
            ? `<p class="portal-drawer-group-title">${isPortal ? 'その他・管理' : '部員向け'}</p>
               <ul class="portal-drawer-list">
                 ${renderDrawerItems(secondaryItems)}
               </ul>`
            : ''
        }
      </div>

      <div class="pt-3" style="border-top: 1px solid rgba(148,163,184,0.25);">
        <p class="is-size-7 has-text-grey has-text-centered mb-0">&copy; ${escapeHtml(siteName)}</p>
      </div>
    </aside>
  `;
}

// 初期表示時の即時キャッシュ適用＆最新設定フェッチ
(function initSiteBrandingLoader() {
  const applyMergedBranding = (extra = {}) => {
    let cachedObj = {};
    try {
      const cached = localStorage.getItem(SITE_BRANDING_CACHE_KEY);
      if (cached) cachedObj = JSON.parse(cached);
    } catch (_) {}
    const merged = Object.assign({}, cachedObj, window.__SITE_BRANDING__ || {}, extra || {});
    if (Object.keys(merged).length > 0) {
      applySiteBrandingAndTheme(merged);
    } else if (typeof renderUnifiedSiteNavbar === 'function') {
      renderUnifiedSiteNavbar({});
    }
  };

  applyMergedBranding();

  document.addEventListener('DOMContentLoaded', async () => {
    applyMergedBranding();
    try {
      const res = await fetch('/api/site-branding');
      if (res.ok) {
        const data = await res.json();
        if (data.branding) {
          localStorage.setItem(SITE_BRANDING_CACHE_KEY, JSON.stringify(data.branding));
          applySiteBrandingAndTheme(data.branding);
        }
      }
    } catch (_) {}
  });
})();

// =============================================================
// ブログ機能 ON/OFF に応じたナビゲーション自動表示制御
// =============================================================
document.addEventListener('DOMContentLoaded', async () => {
  const blogLinks = document.querySelectorAll('.nav-blog-link');
  if (blogLinks.length === 0) return;

  try {
    const res = await fetch('/api/site-branding');
    if (!res.ok) return;
    const { branding } = await res.json();
    const isBlogEnabled = branding?.blog_enabled === '1' || branding?.blog_enabled === 'true';

    blogLinks.forEach((el) => {
      if (isBlogEnabled) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  } catch (_) {}
});

// サイト独自UI一括適用（カラーピッカー・セレクト・チェック・数値・ツールチップ）
(function () {
  if (!document.querySelector('script[src*="custom-ui.js"]')) {
    const s = document.createElement('script');
    s.src = '/js/custom-ui.js';
    document.head.appendChild(s);
  }
})();

// =============================================================
// リンクプロフィール 拡張デザインエンジン＆Google Fonts無制限ローダー
// =============================================================
const BIO_OPTIONS = {
  avatarShapes: [
    { value: 'circle', label: '正円（サークル）' },
    { value: 'rounded', label: '角丸スクエア' },
    { value: 'squircle', label: 'スーパー楕円（iOSアイコン風）' },
    { value: 'square', label: 'シャープ四角' },
    { value: 'hexagon', label: '六角形（ヘキサゴン）' },
    { value: 'octagon', label: '八角形（オクタゴン）' },
    { value: 'diamond', label: 'ひし形（ダイヤ）' },
    { value: 'pentagon', label: '五角形（ペンタゴン）' },
    { value: 'star', label: 'スター・バッジ型' },
    { value: 'shield', label: 'シールド・エンブレム型' },
    { value: 'heart', label: 'ハート型' },
    { value: 'blob', label: 'オーガニック・ブロブ（有機曲線）' },
    { value: 'arch', label: 'アーチ・窓枠型' },
    { value: 'ticket', label: 'チケット・四隅カット型' },
  ],
  avatarBorders: [
    { value: 'none', label: '標準シンプル枠' },
    { value: 'thick-white', label: '極太ホワイトリング' },
    { value: 'double', label: '二重リング' },
    { value: 'dashed', label: 'ステッチ破線リング' },
    { value: 'dotted', label: 'ドット点線リング' },
    { value: 'gradient', label: 'レインボーグラデーション枠' },
    { value: 'sunset-ring', label: 'サンセットオレンジ枠' },
    { value: 'cyber-ring', label: 'サイバーシアン＆マゼンタ枠' },
    { value: 'neon', label: 'ネオン発光（ブルー）' },
    { value: 'neon-pink', label: 'ネオン発光（ピンク）' },
    { value: 'neon-green', label: 'ネオン発光（グリーン）' },
    { value: 'gold', label: 'ロイヤルゴールド枠' },
    { value: 'spin-gradient', label: '回転オーロラリング（アニメ）' },
    { value: 'pulse-ring', label: '鼓動パルス波紋（アニメ）' },
  ],
  bgModes: [
    { value: 'gradient', label: '2色グラデーション' },
    { value: 'sunset', label: 'サンセット（3色グラデーション）' },
    { value: 'aurora-wave', label: 'オーロラウェーブ（動くグラデ）' },
    { value: 'mesh', label: 'メッシュグラデーション' },
    { value: 'color', label: '単色フラット' },
    { value: 'pattern-dots', label: 'ドット水玉柄' },
    { value: 'pattern-grid', label: '方眼グリッド柄' },
    { value: 'pattern-stripe', label: '斜めストライプ柄' },
    { value: 'pattern-circuit', label: 'テック・回路ライン柄' },
    { value: 'pattern-checker', label: '市松チェッカー柄' },
    { value: 'pattern-zigzag', label: 'ジグザグ・シェブロン柄' },
    { value: 'pattern-hexagon', label: 'ハニカム・六角メッシュ柄' },
    { value: 'pattern-cross', label: 'プラス・クロス柄' },
    { value: 'pattern-noise', label: 'スターダスト・星空粒子柄' },
    { value: 'pattern-scanline', label: 'CRTモニター走査線柄' },
    { value: 'image', label: 'カスタム背景画像' },
  ],
  textColors: [
    { value: 'auto', label: '自動判定（背景色に合わせる）' },
    { value: '#ffffff', label: 'ピュアホワイト（#ffffff）' },
    { value: '#f8fafc', label: 'スノーホワイト（#f8fafc）' },
    { value: '#0f172a', label: 'ディープネイビー（#0f172a）' },
    { value: '#1e293b', label: 'チャコールスレート（#1e293b）' },
    { value: '#e0f2fe', label: 'アイスシアン（#e0f2fe）' },
    { value: '#38bdf8', label: 'ネオンブルー（#38bdf8）' },
    { value: '#4ade80', label: 'ターミナルグリーン（#4ade80）' },
    { value: '#fef08a', label: 'クリームイエロー（#fef08a）' },
    { value: '#fde047', label: 'サンゴールド（#fde047）' },
    { value: '#fbcfe8', label: 'サクラピンク（#fbcfe8）' },
    { value: '#f472b6', label: 'ネオンピンク（#f472b6）' },
    { value: '#ddd6fe', label: 'ソフトラベンダー（#ddd6fe）' },
    { value: '#fed7aa', label: 'アプリコット（#fed7aa）' },
  ],
  themes: [
    { value: 'glass', label: 'グラスモーフィズム（すりガラス）' },
    { value: 'glass-dark', label: 'ダークガラス（スモーク透過）' },
    { value: 'clean', label: 'クリーン・ホワイト' },
    { value: 'dark', label: 'ダーク・モダン' },
    { value: 'pop', label: 'ポップ・コミック（太枠＋立体影）' },
    { value: 'neon', label: 'サイバー・ネオン発光' },
    { value: 'neumorphism', label: 'ニューモーフィズム（凹凸立体）' },
    { value: 'retro', label: 'レトロターミナル（黒×緑）' },
    { value: 'pastel', label: 'パステル・ソフトピンク' },
    { value: 'minimal', label: 'ミニマル・下線のみ' },
    { value: 'gradient-border', label: 'レインボーグラデーション枠' },
    { value: 'brutalism', label: 'ネオブルータリズム（原色×極太影）' },
    { value: 'luxury-gold', label: 'ラグジュアリー（漆黒×ゴールド）' },
    { value: 'japanese-washi', label: '和モダン（墨色×朱色）' },
    { value: 'claymorphism', label: 'クレイモーフィズム（ぷっくり立体）' },
    { value: 'pixel-8bit', label: '8bit レトロゲーム風枠' },
  ],
  buttonStyles: [
    { value: 'rounded', label: '標準角丸（14px）' },
    { value: 'pill', label: 'カプセル（完全丸型）' },
    { value: 'soft-square', label: '微角丸（8px）' },
    { value: 'square', label: 'シャープ直角（2px）' },
    { value: 'outline', label: '透明アウトライン枠' },
    { value: 'outline-thick', label: '極太アウトライン枠' },
    { value: 'double', label: '二重枠線（ダブルライン）' },
    { value: 'dashed-border', label: 'ステッチ破線枠' },
    { value: 'chamfer', label: 'サイバー四隅斜めカット' },
    { value: 'bevel-top', label: '左上・右下斜めカット' },
    { value: 'parallelogram', label: '平行四辺形スラント' },
    { value: 'ticket', label: 'チケット風（左右くぼみ）' },
    { value: 'leaf', label: 'リーフ型（対角角丸）' },
    { value: 'tab-left', label: '左アクセントバー強調' },
  ],
  layoutModes: [
    { value: 'list', label: '標準1列リスト' },
    { value: 'list-compact', label: '高密度コンパクト1列' },
    { value: 'list-spacious', label: 'ゆったりワイド余白1列' },
    { value: 'featured-first', label: '1番目特大＋以下1列' },
    { value: 'featured-grid', label: '1番目特大＋以下2列グリッド' },
    { value: 'grid-2', label: '2列タイルグリッド' },
    { value: 'grid-3', label: '3列ミニタイルグリッド' },
    { value: 'alternating', label: '左右ジグザグ配置' },
    { value: 'center-pills', label: 'タグクラウド風・横並び折り返し' },
    { value: 'card-bento', label: 'Bento風・大小ミックス配列' },
  ],
  hoverEffects: [
    { value: 'lift', label: 'ふわっと浮き上がり' },
    { value: 'zoom', label: '拡大ズーム' },
    { value: 'slide', label: '右へスライド' },
    { value: 'shine', label: 'キラッと光沢スイープ' },
    { value: 'glow', label: 'ネオン発光グロー' },
    { value: 'press', label: '押し込み沈み込み' },
    { value: 'tilt', label: 'わずかに傾くチルト' },
    { value: 'bounce', label: '弾むバウンス' },
    { value: 'border-pulse', label: '枠線ハイライト強調' },
    { value: 'fill-invert', label: '色反転フラッシュ' },
    { value: 'wobble', label: '小刻み揺れ（ウォブル）' },
    { value: 'none', label: 'エフェクトなし' },
  ],
  popularGoogleFonts: [
    { value: 'Noto Sans JP', label: 'Noto Sans JP（標準ゴシック）' },
    { value: 'M PLUS Rounded 1c', label: 'M PLUS Rounded 1c（丸ゴシック）' },
    { value: 'Zen Maru Gothic', label: 'Zen Maru Gothic（やわらか丸ゴ）' },
    { value: 'Shippori Mincho', label: 'Shippori Mincho（上品明朝体）' },
    { value: 'Zen Old Mincho', label: 'Zen Old Mincho（オールド明朝）' },
    { value: 'JetBrains Mono', label: 'JetBrains Mono（プログラミング等幅）' },
    { value: 'DotGothic16', label: 'DotGothic16（ドット絵ゲーム風）' },
    { value: 'Hachi Maru Pop', label: 'Hachi Maru Pop（手書きポップ）' },
    { value: 'Yusei Magic', label: 'Yusei Magic（油性マジック手書き）' },
    { value: 'Reggae One', label: 'Reggae One（力強いトゲ文字）' },
    { value: 'RocknRoll One', label: 'RocknRoll One（ロックポップ）' },
    { value: 'Stick', label: 'Stick（直線スティック文字）' },
    { value: 'Train One', label: 'Train One（二重線ロゴ風）' },
    { value: 'Rampart One', label: 'Rampart One（立体シャドウ文字）' },
    { value: 'Yuji Syuku', label: 'Yuji Syuku（毛筆・和風書道）' },
    { value: 'Kaisei Decol', label: 'Kaisei Decol（装飾エレガント明朝）' },
    { value: 'Dela Gothic One', label: 'Dela Gothic One（極太インパクト）' },
    { value: 'Kiwi Maru', label: 'Kiwi Maru（レトロ可愛い丸文字）' },
    { value: 'Orbitron', label: 'Orbitron（英字SFサイバー）' },
    { value: 'Press Start 2P', label: 'Press Start 2P（英字8bitアーケード）' },
    { value: 'Cinzel', label: 'Cinzel（英字クラシック碑文）' },
    { value: 'Pacifico', label: 'Pacifico（英字筆記体ブラシ）' },
    { value: 'Bebas Neue', label: 'Bebas Neue（英字ポスター見出し）' },
  ],
};

// Google Fonts 動的ローダー（Google Fonts 上の任意のフォント名を無制限に読み込み可能）
function loadGoogleFontDynamically(rawFontName) {
  const name = String(rawFontName || '').trim();
  const legacyMap = {
    sans: 'Noto Sans JP',
    rounded: 'M PLUS Rounded 1c',
    serif: 'Shippori Mincho',
    mono: 'JetBrains Mono',
  };
  const fontName = legacyMap[name] || name || 'Noto Sans JP';

  const safeId = 'gfont-dyn-' + fontName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (!document.getElementById(safeId)) {
    const link = document.createElement('link');
    link.id = safeId;
    link.rel = 'stylesheet';
    const familyParam = encodeURIComponent(fontName).replace(/%20/g, '+');
    link.href = `https://fonts.googleapis.com/css2?family=${familyParam}&display=swap`;
    document.head.appendChild(link);
  }
  return `"${fontName.replace(/"/g, '')}", "Noto Sans JP", sans-serif`;
}

// 16種類の背景スタイル適用関数（公開ページ・プレビュー共通）
function applyBioBackgroundStyle(targetEl, p) {
  if (!targetEl) return;
  const c1 = p.bgColor || '#0ea5e9';
  const c2 = p.bgColor2 || '#2563eb';
  const angle = p.bgAngle || '135deg';
  const mode = p.bgMode || 'gradient';

  targetEl.classList.remove('has-bg-image', 'bg-aurora-animated');
  targetEl.style.background = '';
  targetEl.style.backgroundColor = '';
  targetEl.style.backgroundImage = '';
  targetEl.style.backgroundSize = '';
  targetEl.style.backgroundPosition = '';

  if (mode === 'color') {
    targetEl.style.background = c1;
  } else if (mode === 'sunset') {
    targetEl.style.background = `linear-gradient(155deg, ${c1} 0%, ${c2} 55%, #4f46e5 100%)`;
  } else if (mode === 'aurora-wave') {
    targetEl.style.background = `linear-gradient(-45deg, ${c1}, ${c2}, #ec4899, #06b6d4)`;
    targetEl.style.backgroundSize = '320% 320%';
    targetEl.classList.add('bg-aurora-animated');
  } else if (mode === 'mesh') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      radial-gradient(at 15% 15%, ${c2} 0px, transparent 55%),
      radial-gradient(at 85% 20%, #ec4899 0px, transparent 50%),
      radial-gradient(at 75% 85%, ${c2} 0px, transparent 55%),
      radial-gradient(at 20% 85%, #38bdf8 0px, transparent 50%)
    `;
  } else if (mode === 'pattern-dots') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `radial-gradient(${c2} 1.6px, transparent 1.6px)`;
    targetEl.style.backgroundSize = '20px 20px';
  } else if (mode === 'pattern-grid') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      linear-gradient(to right, ${c2}38 1px, transparent 1px),
      linear-gradient(to bottom, ${c2}38 1px, transparent 1px)
    `;
    targetEl.style.backgroundSize = '24px 24px';
  } else if (mode === 'pattern-stripe') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `repeating-linear-gradient(-45deg, transparent, transparent 12px, ${c2}55 12px, ${c2}55 24px)`;
  } else if (mode === 'pattern-circuit') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      radial-gradient(${c2}66 2px, transparent 2px),
      linear-gradient(to right, ${c2}26 1px, transparent 1px),
      linear-gradient(to bottom, ${c2}26 1px, transparent 1px)
    `;
    targetEl.style.backgroundSize = '26px 26px';
  } else if (mode === 'pattern-checker') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      linear-gradient(45deg, ${c2}33 25%, transparent 25%),
      linear-gradient(-45deg, ${c2}33 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, ${c2}33 75%),
      linear-gradient(-45deg, transparent 75%, ${c2}33 75%)
    `;
    targetEl.style.backgroundSize = '28px 28px';
    targetEl.style.backgroundPosition = '0 0, 0 14px, 14px -14px, -14px 0';
  } else if (mode === 'pattern-zigzag') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      linear-gradient(135deg, ${c2}44 25%, transparent 25%),
      linear-gradient(225deg, ${c2}44 25%, transparent 25%)
    `;
    targetEl.style.backgroundSize = '24px 24px';
  } else if (mode === 'pattern-hexagon') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      radial-gradient(circle farthest-side at 0% 50%, ${c1} 23.5%, transparent 0) 21px 30px,
      radial-gradient(circle farthest-side at 0% 50%, ${c2}55 24%, transparent 0) 19px 30px,
      linear-gradient(${c1} 14%, transparent 0, transparent 85%, ${c1} 0) 0 0,
      linear-gradient(150deg, ${c1} 24%, ${c2}55 0, ${c2}55 26%, transparent 0, transparent 74%, ${c2}55 0, ${c2}55 76%, ${c1} 0) 0 0,
      linear-gradient(30deg, ${c1} 24%, ${c2}55 0, ${c2}55 26%, transparent 0, transparent 74%, ${c2}55 0, ${c2}55 76%, ${c1} 0) 0 0,
      linear-gradient(90deg, ${c2}55 2%, ${c1} 0, ${c1} 98%, ${c2}55 0%) 0 0 ${c1}
    `;
    targetEl.style.backgroundSize = '40px 60px';
  } else if (mode === 'pattern-cross') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      radial-gradient(circle, transparent 20%, ${c1} 20%, ${c1} 80%, transparent 80%, transparent),
      linear-gradient(${c2}44 2px, transparent 2px),
      linear-gradient(90deg, ${c2}44 2px, ${c1} 2px)
    `;
    targetEl.style.backgroundSize = '32px 32px';
  } else if (mode === 'pattern-noise') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      radial-gradient(${c2} 1px, transparent 1px),
      radial-gradient(#ffffff88 1px, transparent 1px)
    `;
    targetEl.style.backgroundSize = '37px 37px, 23px 23px';
    targetEl.style.backgroundPosition = '0 0, 11px 13px';
  } else if (mode === 'pattern-scanline') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `repeating-linear-gradient(0deg, transparent, transparent 3px, ${c2}33 3px, ${c2}33 6px)`;
  } else if (mode === 'image' && p.bgImageUrl) {
    targetEl.classList.add('has-bg-image');
    targetEl.style.background = `linear-gradient(rgba(15,23,42,${p.bgOverlay ?? 0.42}), rgba(15,23,42,${p.bgOverlay ?? 0.42})), url("${p.bgImageUrl.replace(/"/g, '%22')}") center / cover`;
  } else {
    targetEl.style.background =
      angle === 'radial'
        ? `radial-gradient(circle at top, ${c1} 0%, ${c2} 100%)`
        : `linear-gradient(${angle}, ${c1} 0%, ${c2} 100%)`;
  }
}

// 全テーマ・形状・枠線・レイアウト・ホバーCSSの一括注入（公開＆プレビュー完全共通）
function injectBioDesignStyles() {
  if (document.getElementById('jougi-bio-design-styles')) return;
  const style = document.createElement('style');
  style.id = 'jougi-bio-design-styles';
  style.textContent = `
    @keyframes bioAuroraFlow {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    .bg-aurora-animated {
      animation: bioAuroraFlow 10s ease infinite;
    }

    @keyframes bioSpinRing {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    @keyframes bioPulseWave {
      0% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0.7); }
      70% { box-shadow: 0 0 0 14px rgba(56, 189, 248, 0); }
      100% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0); }
    }
    @keyframes bioWobble {
      0%, 100% { transform: rotate(0deg); }
      25% { transform: rotate(-1.5deg); }
      75% { transform: rotate(1.5deg); }
    }

    /* ===== アイコン形状 14種 ===== */
    .avatar-circle, .avatar-circle .bio-avatar, .avatar-circle .bio-avatar-placeholder { border-radius: 50%; }
    .avatar-rounded, .avatar-rounded .bio-avatar, .avatar-rounded .bio-avatar-placeholder { border-radius: 26px; }
    .avatar-squircle, .avatar-squircle .bio-avatar, .avatar-squircle .bio-avatar-placeholder { border-radius: 36% 36% 36% 36% / 36% 36% 36% 36%; }
    .avatar-square, .avatar-square .bio-avatar, .avatar-square .bio-avatar-placeholder { border-radius: 4px; }
    .avatar-hexagon, .avatar-hexagon .bio-avatar, .avatar-hexagon .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%);
    }
    .avatar-octagon, .avatar-octagon .bio-avatar, .avatar-octagon .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%);
    }
    .avatar-diamond, .avatar-diamond .bio-avatar, .avatar-diamond .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%);
    }
    .avatar-pentagon, .avatar-pentagon .bio-avatar, .avatar-pentagon .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%);
    }
    .avatar-star, .avatar-star .bio-avatar, .avatar-star .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(50% 0%, 63% 32%, 98% 35%, 71% 57%, 79% 91%, 50% 72%, 21% 91%, 29% 57%, 2% 35%, 37% 32%);
    }
    .avatar-shield, .avatar-shield .bio-avatar, .avatar-shield .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(50% 0%, 95% 16%, 90% 62%, 50% 100%, 10% 62%, 5% 16%);
    }
    .avatar-heart, .avatar-heart .bio-avatar, .avatar-heart .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(50% 22%, 68% 6%, 90% 10%, 98% 32%, 85% 60%, 50% 96%, 15% 60%, 2% 32%, 10% 10%, 32% 6%);
    }
    .avatar-blob, .avatar-blob .bio-avatar, .avatar-blob .bio-avatar-placeholder {
      border-radius: 60% 40% 32% 68% / 58% 36% 64% 42%;
    }
    .avatar-arch, .avatar-arch .bio-avatar, .avatar-arch .bio-avatar-placeholder {
      border-radius: 50% 50% 8px 8px;
    }
    .avatar-ticket, .avatar-ticket .bio-avatar, .avatar-ticket .bio-avatar-placeholder {
      border-radius: 0;
      clip-path: polygon(14% 0%, 86% 0%, 100% 14%, 100% 86%, 86% 100%, 14% 100%, 0% 86%, 0% 14%);
    }

    /* ===== アイコン枠線エフェクト 14種 ===== */
    .ring-thick-white .bio-avatar, .ring-thick-white .bio-avatar-placeholder { border: 5px solid #ffffff; }
    .ring-double { padding: 4px; border: 2px solid rgba(255, 255, 255, 0.85); }
    .ring-dashed { padding: 4px; border: 2.5px dashed rgba(255, 255, 255, 0.9); }
    .ring-dotted { padding: 4px; border: 3px dotted rgba(255, 255, 255, 0.95); }
    .ring-gradient { padding: 4px; background: linear-gradient(45deg, #f59e0b, #ec4899, #8b5cf6, #0ea5e9); }
    .ring-sunset-ring { padding: 4px; background: linear-gradient(135deg, #f97316, #ef4444, #eab308); }
    .ring-cyber-ring { padding: 4px; background: linear-gradient(135deg, #06b6d4, #ec4899); }
    .ring-neon { box-shadow: 0 0 16px rgba(56, 189, 248, 0.9), 0 0 32px rgba(56, 189, 248, 0.5); }
    .ring-neon-pink { box-shadow: 0 0 16px rgba(244, 114, 182, 0.9), 0 0 32px rgba(244, 114, 182, 0.5); }
    .ring-neon-green { box-shadow: 0 0 16px rgba(74, 222, 128, 0.9), 0 0 32px rgba(74, 222, 128, 0.5); }
    .ring-gold { padding: 4px; background: linear-gradient(135deg, #fef08a, #eab308, #a16207); box-shadow: 0 6px 18px rgba(234, 179, 8, 0.45); }
    .ring-spin-gradient { padding: 4px; background: conic-gradient(#0ea5e9, #ec4899, #f59e0b, #10b981, #0ea5e9); }
    .ring-pulse-ring { animation: bioPulseWave 2s infinite; }

    /* ===== リンクボタン形状 14種 ===== */
    .bio-btn-rounded { border-radius: 14px; }
    .bio-btn-pill { border-radius: 999px; }
    .bio-btn-soft-square { border-radius: 8px; }
    .bio-btn-square { border-radius: 2px; }
    .bio-btn-outline { background: transparent !important; border: 1.5px solid currentColor !important; color: inherit !important; box-shadow: none !important; }
    .bio-btn-outline-thick { background: transparent !important; border: 3px solid currentColor !important; color: inherit !important; box-shadow: none !important; }
    .bio-btn-double { border-radius: 10px; outline: 2px solid currentColor; outline-offset: -5px; }
    .bio-btn-dashed-border { border-radius: 12px; border-style: dashed !important; border-width: 2px !important; }
    .bio-btn-chamfer {
      border-radius: 0 !important;
      clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px);
    }
    .bio-btn-bevel-top {
      border-radius: 0 !important;
      clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 0);
    }
    .bio-btn-parallelogram {
      border-radius: 4px !important;
      transform: skewX(-7deg);
    }
    .bio-btn-ticket {
      border-radius: 6px !important;
      clip-path: polygon(0 0, 100% 0, 100% 35%, 97% 50%, 100% 65%, 100% 100%, 0 100%, 0 65%, 3% 50%, 0 35%);
    }
    .bio-btn-leaf {
      border-radius: 24px 4px 24px 4px !important;
    }
    .bio-btn-tab-left {
      border-radius: 10px !important;
      border-left: 6px solid #38bdf8 !important;
    }

    /* ===== 全体デザインテーマ 16種 ===== */
    .theme-glass .bio-link-item {
      background: rgba(255, 255, 255, 0.22);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.42);
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.12);
      color: inherit;
    }
    .theme-glass-dark .bio-link-item {
      background: rgba(15, 23, 42, 0.52);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      color: #f8fafc;
    }
    .theme-clean .bio-link-item {
      background: #ffffff;
      color: #0f172a;
      border: 1px solid rgba(15, 23, 42, 0.08);
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.12);
    }
    .theme-dark .bio-link-item {
      background: rgba(15, 23, 42, 0.92);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.32);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
    }
    .theme-pop .bio-link-item {
      background: #ffffff;
      color: #0f172a;
      border: 2px solid #0f172a;
      box-shadow: 4px 4px 0px #0f172a;
    }
    .theme-neon .bio-link-item {
      background: rgba(9, 13, 26, 0.88);
      color: #e0f2fe;
      border: 1.5px solid #38bdf8;
      box-shadow: 0 0 12px rgba(56, 189, 248, 0.48), inset 0 0 8px rgba(56, 189, 248, 0.16);
    }
    .theme-neumorphism .bio-link-item {
      background: rgba(255, 255, 255, 0.28);
      color: inherit;
      border: 1px solid rgba(255, 255, 255, 0.35);
      box-shadow: 6px 6px 14px rgba(0, 0, 0, 0.16), -4px -4px 12px rgba(255, 255, 255, 0.28);
    }
    .theme-retro .bio-link-item {
      background: #070d0a;
      color: #4ade80;
      border: 2px solid #4ade80;
      box-shadow: 0 0 0 2px #070d0a, 0 0 0 4px #4ade80;
    }
    .theme-pastel .bio-link-item {
      background: #fff1f2;
      color: #881337;
      border: 2px solid #fda4af;
      box-shadow: 0 6px 16px rgba(244, 63, 94, 0.14);
    }
    .theme-minimal .bio-link-item {
      background: transparent;
      color: inherit;
      border: none;
      border-bottom: 1.5px solid currentColor;
      border-radius: 0 !important;
    }
    .theme-gradient-border .bio-link-item {
      background: linear-gradient(#ffffff, #ffffff) padding-box,
                  linear-gradient(135deg, #0ea5e9, #8b5cf6, #ec4899) border-box;
      color: #0f172a;
      border: 2.5px solid transparent;
      box-shadow: 0 8px 20px rgba(99, 102, 241, 0.16);
    }
    .theme-brutalism .bio-link-item {
      background: #fef08a;
      color: #09090b;
      border: 3px solid #09090b;
      box-shadow: 6px 6px 0px #09090b;
    }
    .theme-luxury-gold .bio-link-item {
      background: linear-gradient(145deg, #18181b, #09090b);
      color: #fef08a;
      border: 1.5px solid #eab308;
      box-shadow: 0 8px 22px rgba(234, 179, 8, 0.22);
    }
    .theme-japanese-washi .bio-link-item {
      background: #fafaf9;
      color: #1c1917;
      border: 1.5px solid #78716c;
      border-left: 6px solid #dc2626;
      box-shadow: 0 4px 14px rgba(28, 25, 23, 0.14);
    }
    .theme-claymorphism .bio-link-item {
      background: rgba(255, 255, 255, 0.9);
      color: #1e293b;
      border: none;
      box-shadow: 0 10px 20px rgba(15, 23, 42, 0.16), inset 0 -4px 8px rgba(148, 163, 184, 0.35), inset 0 4px 8px #ffffff;
    }
    .theme-pixel-8bit .bio-link-item {
      background: #1e1b4b;
      color: #fde047;
      border: 3px solid #ffffff;
      box-shadow: 0 4px 0 #000000, 4px 0 0 #000000, -4px 0 0 #000000, 0 -4px 0 #000000;
      border-radius: 0 !important;
    }

    /* ===== リンク配列レイアウト 10種 ===== */
    .layout-list { display: flex; flex-direction: column; }
    .layout-list-compact { display: flex; flex-direction: column; gap: 0.45rem !important; }
    .layout-list-compact .bio-link-item { padding: 0.6rem 0.9rem !important; margin-bottom: 0 !important; font-size: 0.9rem !important; }
    .layout-list-spacious { display: flex; flex-direction: column; gap: 1.35rem !important; }
    .layout-list-spacious .bio-link-item { padding: 1.25rem 1.4rem !important; margin-bottom: 0 !important; }
    .layout-featured-first { display: flex; flex-direction: column; }
    .layout-featured-first .bio-link-item:first-child { padding: 1.35rem 1.4rem !important; font-size: 1.12rem !important; border-width: 2px; }
    .layout-grid-2 { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 0.85rem !important; }
    .layout-grid-2 .bio-link-item { flex-direction: column; text-align: center; margin-bottom: 0 !important; padding: 1.05rem 0.75rem !important; gap: 0.5rem; }
    .layout-grid-2 .bio-link-arrow { display: none !important; }
    .layout-featured-grid { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 0.85rem !important; }
    .layout-featured-grid .bio-link-item:first-child { grid-column: 1 / -1; padding: 1.25rem !important; font-size: 1.08rem !important; }
    .layout-featured-grid .bio-link-item:not(:first-child) { flex-direction: column; text-align: center; margin-bottom: 0 !important; padding: 1rem 0.7rem !important; }
    .layout-featured-grid .bio-link-item:not(:first-child) .bio-link-arrow { display: none !important; }
    .layout-grid-3 { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 0.6rem !important; }
    .layout-grid-3 .bio-link-item { flex-direction: column; text-align: center; margin-bottom: 0 !important; padding: 0.85rem 0.45rem !important; font-size: 0.82rem !important; gap: 0.4rem; }
    .layout-grid-3 .bio-link-arrow { display: none !important; }
    .layout-alternating { display: flex; flex-direction: column; }
    .layout-alternating .bio-link-item:nth-child(odd) { width: 92%; align-self: flex-start; }
    .layout-alternating .bio-link-item:nth-child(even) { width: 92%; align-self: flex-end; }
    .layout-center-pills { display: flex !important; flex-wrap: wrap; justify-content: center; gap: 0.65rem !important; }
    .layout-center-pills .bio-link-item { width: auto !important; flex: 0 1 auto; margin-bottom: 0 !important; padding: 0.65rem 1.15rem !important; }
    .layout-center-pills .bio-link-arrow { display: none !important; }
    .layout-card-bento { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 0.8rem !important; }
    .layout-card-bento .bio-link-item { margin-bottom: 0 !important; }
    .layout-card-bento .bio-link-item:nth-child(3n+1) { grid-column: 1 / -1; }
    .layout-card-bento .bio-link-item:not(:nth-child(3n+1)) { flex-direction: column; text-align: center; }
    .layout-card-bento .bio-link-item:not(:nth-child(3n+1)) .bio-link-arrow { display: none !important; }

    /* ===== ホバーエフェクト 12種 ===== */
    .hover-lift .bio-link-item:hover { transform: translateY(-3px) scale(1.01); }
    .hover-zoom .bio-link-item:hover { transform: scale(1.035); }
    .hover-slide .bio-link-item:hover { transform: translateX(6px); }
    .hover-glow .bio-link-item:hover { box-shadow: 0 0 20px rgba(56, 189, 248, 0.75); }
    .hover-press .bio-link-item:hover { transform: translateY(2px) scale(0.985); }
    .hover-tilt .bio-link-item:hover { transform: rotate(-1.5deg) scale(1.02); }
    .hover-bounce .bio-link-item:hover { transform: translateY(-5px); transition-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1); }
    .hover-border-pulse .bio-link-item:hover { border-color: #38bdf8 !important; }
    .hover-fill-invert .bio-link-item:hover { filter: invert(0.92); }
    .hover-wobble .bio-link-item:hover { animation: bioWobble 0.35s ease; }
    .hover-shine .bio-link-item { position: relative; overflow: hidden; }
    .hover-shine .bio-link-item::after {
      content: ""; position: absolute; top: 0; left: -120%; width: 60%; height: 100%;
      background: linear-gradient(90deg, transparent, rgba(255,255,255,0.38), transparent);
      transform: skewX(-22deg); transition: left 0.55s ease; pointer-events: none;
    }
    .hover-shine .bio-link-item:hover::after { left: 150%; }
  `;
  document.head.appendChild(style);
}

