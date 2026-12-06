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

