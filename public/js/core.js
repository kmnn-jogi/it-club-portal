// =============================================================
// 共通ヘルパー・UIコンポーネント（common.js）
// =============================================================

let appData = { settings: {}, announcements: [], attributes: [], works: [], snsLinks: [] };
let confirmModalResolver = null;
let savedEditorRange = null;

const tenantPrefix = String(window.__PORTAL_TENANT_PREFIX__ || '').replace(/\/+$/, '');
const tenantDirectoryPaths = new Set([
  '/portal',
  '/portal/schedule',
  '/portal/works',
  '/portal/work',
  '/portal/blog',
  '/portal/blog-editor',
  '/portal/forms',
  '/blog',
  '/blog/post',
]);
const tenantStorageKey = (key) =>
  tenantPrefix ? `${key}_${tenantPrefix.slice(1)}` : key;
window.tenantStorageKey = tenantStorageKey;
let adminToken = sessionStorage.getItem(tenantStorageKey('it_club_token')) || '';
let siteToken =
  localStorage.getItem(tenantStorageKey('it_club_site_token')) ||
  sessionStorage.getItem(tenantStorageKey('it_club_site_token')) ||
  '';
const nativeFetch = window.fetch.bind(window);

function tenantPath(path) {
  const value = String(path || '');
  if (!value.startsWith('/') || value.startsWith('//')) return value;
  const suffixIndex = value.search(/[?#]/);
  const pathname = suffixIndex < 0 ? value : value.slice(0, suffixIndex);
  const suffix = suffixIndex < 0 ? '' : value.slice(suffixIndex);
  const sitePath = tenantPrefix && pathname.startsWith(`${tenantPrefix}/`)
    ? pathname.slice(tenantPrefix.length)
    : pathname;
  const normalizedSitePath = tenantDirectoryPaths.has(sitePath)
    ? `${sitePath}/`
    : sitePath;
  const normalizedPath = tenantPrefix
    ? `${tenantPrefix}${normalizedSitePath}`
    : normalizedSitePath;
  if (!tenantPrefix || normalizedPath === tenantPrefix ||
      normalizedPath.startsWith(`${tenantPrefix}/`)) {
    return `${normalizedPath}${suffix}`;
  }
  return `${tenantPrefix}${normalizedPath}${suffix}`;
}

function tenantApiUrl(input, init) {
  const rawUrl = input instanceof Request ? input.url : String(input);
  let url;
  try {
    url = new URL(rawUrl, window.location.origin);
  } catch (_) {
    return { input, init: undefined };
  }
  if (tenantPrefix && url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers || {}).forEach((value, name) => headers.set(name, value));
    headers.set('X-Portal-Tenant-Slug', tenantPrefix.slice(1));
    if (input instanceof Request) {
      return { input: new Request(input, { ...init, headers }), init: undefined };
    }
    return {
      input: input instanceof URL ? url : url.toString(),
      init: { ...init, headers },
    };
  }
  return { input, init: undefined };
}

window.tenantPath = tenantPath;
window.fetch = (input, init) => {
  const request = tenantApiUrl(input, init);
  return nativeFetch(request.input, request.init || init);
};

function rewriteTenantDomUrls(root = document) {
  if (!tenantPrefix) return;
  const nodes = [];
  if (root instanceof Element && root.matches('[href], [src], [action]')) nodes.push(root);
  if (root.querySelectorAll) nodes.push(...root.querySelectorAll('[href], [src], [action]'));
  for (const node of nodes) {
    for (const attribute of ['href', 'src', 'action']) {
      const value = node.getAttribute(attribute);
      if (!value || !value.startsWith('/') || value.startsWith('//')) continue;
      const tenantValue = tenantPath(value);
      if (tenantValue !== value) node.setAttribute(attribute, tenantValue);
    }
  }
}

rewriteTenantDomUrls();
new MutationObserver((records) => {
  for (const record of records) {
    if (record.type === 'attributes') rewriteTenantDomUrls(record.target);
    for (const node of record.addedNodes) {
      if (node instanceof Element) rewriteTenantDomUrls(node);
    }
  }
}).observe(document.documentElement, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['href', 'src', 'action'],
});

const SITE_FEATURES = [
  { id: 'portal_show_schedule', area: 'portal', label: '直近の活動予定（スプレッドシート連携）', defaultEnabled: true },
  { id: 'portal_show_news', area: 'portal', label: '部内お知らせ一覧', defaultEnabled: true },
  { id: 'portal_show_works', area: 'portal', label: '部員の作品一覧カード', defaultEnabled: true },
  { id: 'portal_show_drive', area: 'portal', label: '部員用 Google Drive カード', defaultEnabled: true },
  { id: 'portal_show_blog', area: 'portal', label: '部員ブログカード', defaultEnabled: true, masterKey: 'blog_enabled' },
  { id: 'portal_show_forms', area: 'portal', label: 'アンケート・フォーム', defaultEnabled: true },
  { id: 'portal_show_sns', area: 'portal', label: '外部リンク・SNS一覧', defaultEnabled: true },
  { id: 'index_show_about', area: 'index', label: '部活紹介・活動概要セクション', defaultEnabled: true },
  { id: 'index_show_showcase', area: 'index', label: '一般公開・作品展示ギャラリーへの誘導', defaultEnabled: true, masterKey: 'showcase_enabled' },
  { id: 'index_show_blog', area: 'index', label: '活動ブログへの誘導ボタン', defaultEnabled: true, masterKey: 'blog_enabled' },
  { id: 'index_show_sns', area: 'index', label: '外部リンク・SNS一覧', defaultEnabled: true },
  { id: 'index_show_portal_link', area: 'index', label: '部員専用ポータルへの入り口', defaultEnabled: true },
];

const HERO_GRADIENT_PRESETS = {
  'gradient-sunset': 'linear-gradient(135deg, #c2410c 0%, #be185d 52%, #581c87 100%)',
  'gradient-ocean': 'linear-gradient(135deg, #0e7490 0%, #1d4ed8 52%, #1e1b4b 100%)',
  'gradient-forest': 'linear-gradient(135deg, #15803d 0%, #0f766e 52%, #064e3b 100%)',
  'gradient-aurora': 'linear-gradient(135deg, #0f766e 0%, #4338ca 52%, #7e22ce 100%)',
};

function getHeroBackgroundStyle(mode, mainColor = '#0ea5e9') {
  if (HERO_GRADIENT_PRESETS[mode]) return HERO_GRADIENT_PRESETS[mode];
  return `linear-gradient(135deg, color-mix(in srgb, ${mainColor} 45%, white) 0%, ${mainColor} 55%, color-mix(in srgb, ${mainColor} 70%, black) 100%)`;
}

function getConfiguredHeroBackgroundStyle(settings = {}) {
  const mode = settings.hero_bg_mode || 'default';
  const color1 = /^#[0-9a-f]{6}$/i.test(String(settings.hero_bg_color || ''))
    ? settings.hero_bg_color
    : settings.site_main_color || '#0ea5e9';
  const color2 = /^#[0-9a-f]{6}$/i.test(String(settings.hero_bg_color2 || ''))
    ? settings.hero_bg_color2
    : '';
  const angleValue = Number.parseInt(settings.hero_bg_angle, 10);
  const angle = Number.isFinite(angleValue) ? Math.min(360, Math.max(0, angleValue)) : 135;
  if (color2 && ['default', 'gradient-sunset', 'gradient-ocean', 'gradient-forest', 'gradient-aurora'].includes(mode)) {
    return `linear-gradient(${angle}deg, ${color1}, ${color2})`;
  }
  return getHeroBackgroundStyle(mode, settings.site_main_color || '#0ea5e9');
}

function isFeatureEnabled(settings, feature) {
  if (!feature) return true;
  if (feature.masterKey) {
    const master = settings?.[feature.masterKey];
    if (master !== undefined && master !== null && master !== '' &&
        master !== '1' && master !== 'true') return false;
  }
  const value = settings?.[feature.id];
  return value === undefined || value === null || value === '' || value === '1' || value === 'true';
}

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

const RichEditorCommon = {
  exec(editorId, command, value = null) {
    const editor = document.getElementById(editorId);
    if (!editor) return;
    editor.focus();
    document.execCommand(command, false, value);
  },
  insertHtml(editorId, html) {
    const editor = document.getElementById(editorId);
    if (!editor) return;
    editor.focus();
    document.execCommand('insertHTML', false, html);
  },
  insertTable(editorId, rows = 3, cols = 3) {
    const safeRows = Math.max(1, Math.min(20, Number(rows) || 3));
    const safeCols = Math.max(1, Math.min(12, Number(cols) || 3));
    const header = `<tr>${'<th>項目</th>'.repeat(safeCols)}</tr>`;
    const body = Array.from({ length: safeRows - 1 }, () =>
      `<tr>${'<td>内容</td>'.repeat(safeCols)}</tr>`
    ).join('');
    this.insertHtml(editorId, `<table><thead>${header}</thead><tbody>${body}</tbody></table><p><br></p>`);
  },
  sanitizeHtml(rawHtml) {
    if (!rawHtml) return '';
    const template = document.createElement('template');
    template.innerHTML = String(rawHtml);
    const allowed = new Set([
      'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'H2', 'H3', 'H4', 'HR',
      'BR', 'P', 'DIV', 'SPAN', 'FONT', 'UL', 'OL', 'LI', 'A', 'IMG',
      'IFRAME', 'BLOCKQUOTE', 'CODE', 'PRE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'
    ]);

    const clean = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return;
      if (node.nodeType !== Node.ELEMENT_NODE) {
        node.remove();
        return;
      }
      if (!allowed.has(node.tagName)) {
        node.replaceWith(...node.childNodes);
        return;
      }
      if (node.tagName === 'IFRAME') {
        const src = (node.getAttribute('src') || '').trim();
        if (!/^https:\/\//i.test(src)) {
          node.remove();
          return;
        }
        while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
        node.setAttribute('src', src);
        node.setAttribute('frameborder', '0');
        node.setAttribute('loading', 'lazy');
        node.setAttribute('allowfullscreen', 'true');
        return;
      }
      if (node.tagName === 'IMG') {
        const src = (node.getAttribute('src') || '').trim();
        if (!/^https:\/\//i.test(src) && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(src)) {
          node.remove();
          return;
        }
        const alt = (node.getAttribute('alt') || '画像').trim();
        while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
        node.setAttribute('src', src);
        node.setAttribute('alt', alt);
        node.setAttribute('loading', 'lazy');
        return;
      }
      if (node.tagName === 'A') {
        const href = (node.getAttribute('href') || '').trim();
        while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
        if (/^https?:\/\//i.test(href)) {
          node.setAttribute('href', href);
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }
      } else {
        while (node.attributes.length) node.removeAttribute(node.attributes[0].name);
      }
      Array.from(node.childNodes).forEach(clean);
    };
    Array.from(template.content.childNodes).forEach(clean);
    return template.innerHTML;
  }
};
window.RichEditorCommon = RichEditorCommon;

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

async function exchangePlatformAccessTicket() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const ticket = params.get('platform-access');
  if (!ticket) return false;
  const cleanUrl = `${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', cleanUrl);
  const response = await fetch('/api/tenant-access/exchange', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success || !data.token) {
    throw new Error(data.message || `管理者アクセスを開始できませんでした（HTTP ${response.status}）。`);
  }
  adminToken = data.token;
  sessionStorage.setItem(tenantStorageKey('it_club_token'), adminToken);
  return true;
}
window.exchangePlatformAccessTicket = exchangePlatformAccessTicket;

async function logoutPortal() {
  let logoutError = null;
  const token = adminToken || siteToken;
  try {
    if (token) {
      const response = await memberFetch('/api/logout', { method: 'POST' });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || 'ログアウト記録を保存できませんでした。');
      }
    }
  } catch (error) {
    logoutError = error;
  }
  adminToken = '';
  siteToken = '';
  sessionStorage.removeItem(tenantStorageKey('it_club_token'));
  sessionStorage.removeItem(tenantStorageKey('it_club_site_token'));
  localStorage.removeItem(tenantStorageKey('it_club_site_token'));
  if (logoutError) {
    showToast(logoutError.message || 'ログアウト記録を保存できませんでした。', 'error');
    await new Promise((resolve) => setTimeout(resolve, 2200));
  }
  window.location.replace(tenantPath('/portal/'));
}
window.logoutPortal = logoutPortal;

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
      renderFallbackMedia(mediaWrap, hostname, customThumb);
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

  const themeMode = ['light', 'dark', 'system'].includes(s.site_theme_mode) ? s.site_theme_mode : 'system';
  const fontStyle = ['sans', 'rounded', 'serif', 'mono'].includes(s.site_font_style) ? s.site_font_style : 'sans';
  const cardStyle = ['rounded', 'standard', 'sharp'].includes(s.site_card_style) ? s.site_card_style : 'rounded';
  const density = ['comfortable', 'standard', 'compact'].includes(s.site_density) ? s.site_density : 'comfortable';
  const navStyle = ['glass', 'solid', 'minimal'].includes(s.site_nav_style) ? s.site_nav_style : 'glass';

  root.dataset.siteTheme = themeMode;
  root.dataset.siteFont = fontStyle;
  root.dataset.siteCardStyle = cardStyle;
  root.dataset.siteDensity = density;
  root.dataset.siteNavStyle = navStyle;
  const customFontCss = getSiteFontCss(s);
  if (customFontCss) root.style.setProperty('--site-font-family', customFontCss);
  else root.style.removeProperty('--site-font-family');
  root.style.setProperty('--site-primary', mainColor);
  root.style.setProperty('--site-primary-light', `hsl(${h}, ${sat}%, ${Math.min(92, l + 12)}%)`);
  root.style.setProperty('--site-primary-dark', `hsl(${h}, ${sat}%, ${Math.max(18, l - 12)}%)`);

  const colorDefaults = {
    '#0ea5e9': mainColor,
    '#38bdf8': `hsl(${h}, ${sat}%, ${Math.min(92, l + 12)}%)`,
    '#0284c7': `hsl(${h}, ${sat}%, ${Math.max(18, l - 12)}%)`,
  };
  const colorSelectors = Object.entries(colorDefaults)
    .filter(([oldColor, newColor]) => oldColor !== newColor)
    .map(([oldColor]) => `[style*="${oldColor}"]`);
  if (mainColor !== '#0ea5e9') {
    colorSelectors.push('[style*="rgba(14, 165, 233,"]');
  }
  if (colorSelectors.length > 0) {
    document.querySelectorAll(colorSelectors.join(',')).forEach((el) => {
      let inline = el.getAttribute('style') || '';
      Object.entries(colorDefaults).forEach(([oldColor, newColor]) => {
        inline = inline.replaceAll(oldColor, newColor);
      });
      inline = inline.replaceAll(
        'rgba(14, 165, 233,',
        `rgba(${r}, ${g}, ${b},`
      );
      el.setAttribute('style', inline);
    });
  }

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
  const getFeature = (id) => SITE_FEATURES.find((feature) => feature.id === id);
  const portalSectionMap = {
    schedule: isFeatureEnabled(s, getFeature('portal_show_schedule')),
    news: isFeatureEnabled(s, getFeature('portal_show_news')),
    works: isFeatureEnabled(s, getFeature('portal_show_works')),
    drive: isFeatureEnabled(s, getFeature('portal_show_drive')),
    blog: isFeatureEnabled(s, getFeature('portal_show_blog')),
    forms: isFeatureEnabled(s, getFeature('portal_show_forms')),
    sns: isFeatureEnabled(s, getFeature('portal_show_sns')),
  };
  document.querySelectorAll('[data-portal-section]').forEach((el) => {
    const show = portalSectionMap[el.dataset.portalSection];
    if (show !== undefined) el.classList.toggle('hidden', !show);
  });

  const indexSectionMap = {
    about: isFeatureEnabled(s, getFeature('index_show_about')),
    showcase: isFeatureEnabled(s, getFeature('index_show_showcase')),
    blog: isFeatureEnabled(s, getFeature('index_show_blog')),
    sns: isFeatureEnabled(s, getFeature('index_show_sns')),
    portal: isFeatureEnabled(s, getFeature('index_show_portal_link')),
  };
  document.querySelectorAll('[data-index-section]').forEach((el) => {
    const show = indexSectionMap[el.dataset.indexSection];
    if (show !== undefined) el.classList.toggle('hidden', !show);
  });

  // 5. 全ページ共通ナビゲーションバー＆ハンバーガーメニューの描画
  if (typeof renderUnifiedSiteNavbar === 'function') {
    renderUnifiedSiteNavbar(s);
  }
  if (typeof renderUnifiedFooter === 'function') {
    renderUnifiedFooter(s);
  }

  // 6. トップページアクセス時に直接ポータルへ転送（direct_portal_mode）
  const isDirectPortal = s.direct_portal_mode === '1' || s.direct_portal_mode === 'true';
  const currentPath = tenantPrefix && window.location.pathname.startsWith(`${tenantPrefix}/`)
    ? window.location.pathname.slice(tenantPrefix.length)
    : window.location.pathname;
  if (isDirectPortal && (currentPath === '/' || currentPath.endsWith('/index.html'))) {
    window.location.replace(tenantPath('/portal/'));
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
  document.body.classList.toggle('unified-drawer-open', willOpen);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleUnifiedDrawer(false);
  }
});

function renderUnifiedFooter(s = {}) {
  loadAppVersion();
  if (document.body?.dataset.hideSiteFooter === 'true') return;

  const mode = document.body?.dataset.siteMode || 'public';
  let host = document.getElementById('portal-footer-host');

  if (!host && mode === 'public') {
    if (document.querySelector('body > footer.footer')) return;
    host = document.getElementById('site-footer-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'site-footer-host';
      document.body.appendChild(host);
    }
  }

  if (!host || mode === 'admin') return;
  host.innerHTML = `
    <footer class="footer py-5 site-unified-footer">
      <div class="content has-text-centered">
        ${mode === 'portal'
          ? '<div class="gemini-badge mb-2"><span class="icon gemini-sparkle"><i class="fa-solid fa-wand-magic-sparkles"></i></span><span>Built with Gemini</span></div>'
          : ''}
        <p class="is-size-7 has-text-grey mb-0">&copy; 情報技術部50期部員</p>
        <p class="is-size-7 has-text-grey mt-1 mb-0" data-app-version></p>
      </div>
    </footer>
  `;
}

let appVersionRequest;
function loadAppVersion() {
  if (appVersionRequest) return;
  appVersionRequest = fetch('/api/version', { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok || !data.appVersion) {
        throw new Error(data.message || `バージョンを取得できませんでした（${response.status}）。`);
      }
      return `v${data.appVersion} · ${data.commit || 'local'}`;
    })
    .then((version) => {
      document.querySelectorAll('[data-app-version]').forEach((label) => {
        label.textContent = version;
      });
    })
    .catch((error) => {
      document.querySelectorAll('[data-app-version]').forEach((label) => {
        label.textContent = 'バージョンを取得できませんでした';
        label.title = error.message || 'バージョンを取得できませんでした。';
      });
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadAppVersion, { once: true });
} else {
    loadAppVersion();
}

function renderUnifiedSiteNavbar(s = {}) {
  const host =
    document.getElementById('site-navbar-host') ||
    document.getElementById('portal-navbar-host');
  if (!host) return;

  const pathname = window.location.pathname || '/';
  const sitePath = tenantPrefix && pathname.startsWith(`${tenantPrefix}/`)
    ? pathname.slice(tenantPrefix.length)
    : pathname;
  const mode = host.dataset.navMode || document.body.dataset.siteMode ||
    (sitePath === '/portal' || sitePath.startsWith('/portal/') ? 'portal' : 'public');
  const isPortal = mode === 'portal';

  const isEnabled = (val) => val === undefined || val === null || val === '' || val === '1' || val === 'true';
  const isBlogMasterEnabled = s.blog_enabled === '1' || s.blog_enabled === 'true';
  const getFeature = (id) => SITE_FEATURES.find((feature) => feature.id === id);

  const siteName = (s.site_name || '').trim() || '情報技術部';
  const logoMode = s.site_logo_mode === 'image' ? 'image' : 'icon';
  const logoIcon = (s.site_logo_icon || '').trim() || 'fa-solid fa-laptop-code';
  const logoImage = (s.site_logo_image || '').trim();

  const logoVisualHtml =
    logoMode === 'image' && logoImage
      ? `<img src="${escapeHtml(logoImage)}" alt="${escapeHtml(siteName)}" style="width: 1.55em; height: 1.55em; object-fit: cover; border-radius: 6px; vertical-align: middle;" />`
      : `<i class="${escapeHtml(logoIcon)}"></i>`;

  const normalizePath = (p) => (p || '/').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/';
  const curNorm = normalizePath(sitePath);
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
            <a href="${escapeHtml(tenantPath(item.href))}" class="portal-drawer-link ${active ? 'is-active' : ''}" onclick="toggleUnifiedDrawer(false)">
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
        { href: '/portal/schedule/', label: '活動予定', icon: 'fa-regular fa-calendar-check', show: isFeatureEnabled(s, getFeature('portal_show_schedule')) },
        { href: '/portal/works/', label: '作品一覧', icon: 'fa-solid fa-folder-open', show: isFeatureEnabled(s, getFeature('portal_show_works')) },
        { href: '/portal/blog/', label: '部員ブログ', icon: 'fa-solid fa-newspaper', show: isFeatureEnabled(s, getFeature('portal_show_blog')) },
        {
          href: '/portal/blog-editor/',
          label: '記事を書く',
          icon: 'fa-solid fa-pen-to-square',
          show: isFeatureEnabled(s, getFeature('portal_show_blog')) && s.blog_allow_member_post !== '0',
        },
        { href: '/portal/forms/', label: 'アンケート・フォーム', icon: 'fa-solid fa-square-poll-vertical', show: isFeatureEnabled(s, getFeature('portal_show_forms')) },
      ]
    : [
        { href: '/', label: 'トップページ', icon: 'fa-solid fa-house', show: true },
        { href: '/showcase.html', label: '作品展示ギャラリー', icon: 'fa-solid fa-photo-film', show: isFeatureEnabled(s, getFeature('index_show_showcase')) },
        { href: '/blog/', label: '活動ブログ', icon: 'fa-solid fa-newspaper', show: isFeatureEnabled(s, getFeature('index_show_blog')) },
        { href: '/links.html', label: 'リンク集', icon: 'fa-solid fa-link', show: isFeatureEnabled(s, getFeature('index_show_sns')) },
      ];

  const secondaryItems = isPortal
    ? [
        { href: '/', label: '一般公開ホーム', icon: 'fa-solid fa-globe', show: true },
        {
          href: '/admin',
          label: typeof adminToken !== 'undefined' && adminToken ? '幹部管理画面へ' : '幹部ログイン',
          icon: 'fa-solid fa-user-shield',
          show: true,
        },
      ]
    : [
        { href: '/clubs.html', label: '部活一覧', icon: 'fa-solid fa-people-group', show: true },
        { href: '/portal/', label: '部員専用ポータル', icon: 'fa-solid fa-shield-halved', show: isEnabled(s.index_show_portal_link) },
      ];

  // ロゴ・サイト名クリック時の遷移先（ポータルは/portal/、一般公開はクラブ固有のトップ）
  const brandHref = tenantPath(isPortal ? '/portal/' : '/');

  // 右側クイックボタン
  let quickActionHtml = '';
  if (isPortal) {
    quickActionHtml = `
      <a href="${escapeHtml(tenantPath('/portal/'))}" class="button is-small is-info is-light has-text-weight-bold">
        <span class="icon is-small"><i class="fa-solid fa-house"></i></span>
        <span>ポータルTOP</span>
      </a>`;
  } else if (!isPublicHome) {
    // 一般公開の下層ページ（ブログ・作品展示等）は「ホームに戻る」ボタンを表示
    quickActionHtml = `
      <a href="${escapeHtml(tenantPath('/'))}" class="button is-small is-info is-light has-text-weight-bold">
        <span class="icon is-small"><i class="fa-solid fa-house"></i></span>
        <span>ホームに戻る</span>
      </a>`;
  } else if (isEnabled(s.index_show_portal_link)) {
    // 一般公開トップページは「部員ポータル」ボタンを表示
    quickActionHtml = `
      <a href="${escapeHtml(tenantPath('/portal/'))}" class="button is-small is-info is-rounded has-text-weight-bold">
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
               ${isPortal && (siteToken || adminToken) ? `
                 <li>
                   <button type="button" class="portal-drawer-link" onclick="logoutPortal()">
                     <span class="portal-drawer-link-left">
                       <span class="icon is-small has-text-danger"><i class="fa-solid fa-right-from-bracket"></i></span>
                       <span>ポータルからログアウト</span>
                     </span>
                     <span class="icon is-small has-text-grey-light"><i class="fa-solid fa-chevron-right"></i></span>
                   </button>
                 </li>
               ` : ''}
             </ul>`
            : ''
        }
      </div>

      <div class="pt-3" style="border-top: 1px solid rgba(148,163,184,0.25);">
        <p class="is-size-7 has-text-grey has-text-centered mb-0">&copy; 情報技術部50期部員</p>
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
    if (window.__SITE_BRANDING__) return;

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
    let branding = window.__SITE_BRANDING__;
    if (!branding) {
      const res = await fetch('/api/site-branding');
      if (!res.ok) return;
      ({ branding } = await res.json());
    }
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
    { value: 'aurora', label: 'オーロラ' },
    { value: 'color', label: '単色フラット' },
    { value: 'pattern-dots', label: 'ドット水玉柄' },
    { value: 'pattern-grid', label: '方眼グリッド柄' },
    { value: 'pattern-stripe', label: '斜めストライプ柄' },
    { value: 'pattern-circuit', label: 'テック・回路ライン柄' },
    { value: 'radial-glow', label: 'ラジアルグロー' },
    { value: 'diagonal-split', label: '斜め分割' },
    { value: 'pattern-polka', label: 'ポルカドット' },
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

function getSiteFontCss(settings = {}) {
  const fontUrl = String(settings.site_font_url || '').trim();
  const urlType = settings.site_font_url_type === 'file' ? 'file' : 'google';
  let family = String(
    urlType === 'file' ? settings.site_font_file_family || '' : settings.site_font_family || ''
  ).trim();
  const familyIsSafe = (value) => /^[\w \-\u3040-\u30ff\u3400-\u9fff]{1,80}$/u.test(value);

  if (fontUrl) {
    let url;
    try {
      url = new URL(fontUrl);
    } catch (_) {
      return '';
    }
    if (url.protocol !== 'https:') return '';

    if (urlType === 'google') {
      if (url.hostname !== 'fonts.googleapis.com' || !url.pathname.startsWith('/css')) return '';
      family = (url.searchParams.get('family') || '').split(':')[0].replace(/\+/g, ' ').trim();
      const link = document.getElementById('site-font-custom-google') || document.createElement('link');
      link.id = 'site-font-custom-google';
      link.rel = 'stylesheet';
      link.href = url.href;
      if (!link.isConnected) document.head.appendChild(link);
    } else {
      const extension = url.pathname.match(/\.(woff2?|ttf|otf)$/i)?.[1]?.toLowerCase();
      if (!extension || !family || !familyIsSafe(family)) return '';
      const style = document.getElementById('site-font-custom-file') || document.createElement('style');
      style.id = 'site-font-custom-file';
      style.textContent = `@font-face{font-family:${JSON.stringify(family)};src:url(${JSON.stringify(url.href)}) format("${extension}");font-display:swap}`;
      if (!style.isConnected) document.head.appendChild(style);
    }
  } else {
    document.getElementById('site-font-custom-google')?.remove();
    document.getElementById('site-font-custom-file')?.remove();
    if (family) loadGoogleFontDynamically(family);
  }

  return family && familyIsSafe(family)
    ? `${JSON.stringify(family)}, var(--site-font-fallback)`
    : '';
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
  } else if (mode === 'aurora') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `
      radial-gradient(at 15% 15%, #34d399 0px, transparent 55%),
      radial-gradient(at 85% 30%, #818cf8 0px, ${c2} 70%)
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
  } else if (mode === 'radial-glow') {
    targetEl.style.background = `radial-gradient(circle at 50% 25%, ${c1} 0%, ${c2} 100%)`;
  } else if (mode === 'diagonal-split') {
    targetEl.style.background = `linear-gradient(125deg, ${c1} 0%, ${c1} 49.8%, ${c2} 50.2%, ${c2} 100%)`;
  } else if (mode === 'pattern-polka') {
    targetEl.style.backgroundColor = c1;
    targetEl.style.backgroundImage = `radial-gradient(${c2}55 5px, transparent 5.5px), radial-gradient(${c2}55 5px, transparent 5.5px)`;
    targetEl.style.backgroundPosition = '0 0, 18px 18px';
    targetEl.style.backgroundSize = '36px 36px';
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

// =============================================================
// サイト独自UI統一モジュール（/js/custom-ui.js）
// 対象: カラーピッカー(28色テンプレ) / セレクト / チェック / ラジオ / 数値 / ツールチップ
// =============================================================
(function () {
  const RECENT_COLOR_KEY = 'it_club_recent_colors';

  const COLOR_PRESETS = [
    {
      label: 'テーマ・アクセント',
      colors: [
        { hex: '#0ea5e9', name: 'スカイブルー（標準）' },
        { hex: '#2563eb', name: 'ロイヤルブルー' },
        { hex: '#0284c7', name: 'オーシャンブルー' },
        { hex: '#0d9488', name: 'ティール' },
        { hex: '#10b981', name: 'エメラルド' },
        { hex: '#16a34a', name: 'フォレストグリーン' },
        { hex: '#eab308', name: 'サンフラワー' },
        { hex: '#f97316', name: 'サンセットオレンジ' },
        { hex: '#ef4444', name: 'クリムゾンレッド' },
        { hex: '#e11d48', name: 'ローズピンク' },
        { hex: '#8b5cf6', name: 'バイオレット' },
        { hex: '#6366f1', name: 'インディゴ' },
      ],
    },
    {
      label: 'ソフト・パステル',
      colors: [
        { hex: '#bae6fd', name: 'ペールスカイ' },
        { hex: '#a7f3d0', name: 'ミントグリーン' },
        { hex: '#fef08a', name: 'クリームイエロー' },
        { hex: '#fed7aa', name: 'ピーチ' },
        { hex: '#fecdd3', name: 'サクラピンク' },
        { hex: '#ddd6fe', name: 'ラベンダー' },
        { hex: '#e2e8f0', name: 'クールグレー' },
        { hex: '#ffffff', name: 'ピュアホワイト' },
      ],
    },
    {
      label: 'ダーク・モノトーン',
      colors: [
        { hex: '#0f172a', name: 'ミッドナイトネイビー' },
        { hex: '#1e293b', name: 'スレートダーク' },
        { hex: '#334155', name: 'チャコール' },
        { hex: '#475569', name: 'スチールグレー' },
        { hex: '#18181b', name: 'ジェットブラック' },
        { hex: '#1e1b4b', name: 'ディープインディゴ' },
        { hex: '#064e3b', name: 'ディープグリーン' },
        { hex: '#4c0519', name: 'ボルドー' },
      ],
    },
  ];

  // -------------------------------------------------------------
  // 1. 共通カスタムCSS注入（チェックボックス・ラジオ・スクロールバー・各UI）
  // -------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('site-custom-ui-styles')) return;
    const style = document.createElement('style');
    style.id = 'site-custom-ui-styles';
    style.textContent = `
      /* ネイティブ要素の視覚的隠蔽（JS操作は維持） */
      .cui-hidden-native {
        position: absolute !important;
        width: 1px !important;
        height: 1px !important;
        opacity: 0 !important;
        pointer-events: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
      }

      /* カスタムスクロールバー */
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-track { background: rgba(148, 163, 184, 0.12); border-radius: 999px; }
      ::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.45); border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: var(--aqua-primary, #0ea5e9); }

      /* カスタムチェックボックス＆ラジオボタン（独自スイッチ類は除外） */
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore),
      input[type="radio"]:not(.cui-ignore) {
        appearance: none;
        -webkit-appearance: none;
        width: 1.15em;
        height: 1.15em;
        border: 2px solid rgba(148, 163, 184, 0.7);
        background-color: var(--bulma-scheme-main, #ffffff);
        display: inline-grid;
        place-content: center;
        vertical-align: -0.18em;
        cursor: pointer;
        flex-shrink: 0;
        transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.1s ease;
      }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore) { border-radius: 5px; }
      input[type="radio"]:not(.cui-ignore) { border-radius: 50%; }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore):hover,
      input[type="radio"]:not(.cui-ignore):hover {
        border-color: var(--aqua-primary, #0ea5e9);
      }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore):checked {
        background-color: var(--aqua-primary, #0ea5e9);
        border-color: var(--aqua-primary, #0ea5e9);
      }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore):checked::before {
        content: "";
        width: 0.62em;
        height: 0.62em;
        background-color: #ffffff;
        clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
      }
      input[type="radio"]:not(.cui-ignore):checked {
        border-color: var(--aqua-primary, #0ea5e9);
      }
      input[type="radio"]:not(.cui-ignore):checked::before {
        content: "";
        width: 0.55em;
        height: 0.55em;
        border-radius: 50%;
        background-color: var(--aqua-primary, #0ea5e9);
      }

      /* カスタムセレクトボックス */
      .cui-select-wrap { position: relative; width: 100%; min-width: 0; display: inline-block; }
      .select.is-small .cui-select-trigger { min-height: 2em; padding: 0.25rem 0.65rem; font-size: 0.82rem; }
      .cui-select-trigger {
        width: 100%;
        min-height: 2.5rem;
        padding: 0.45rem 0.8rem;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        font-size: 0.92rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        cursor: pointer;
        text-align: left;
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .cui-select-trigger:hover { border-color: var(--aqua-primary, #0ea5e9); }
      .cui-select-wrap.is-open .cui-select-trigger {
        border-color: var(--aqua-primary, #0ea5e9);
        box-shadow: 0 0 0 0.15em color-mix(in srgb, var(--aqua-primary, #0ea5e9) 25%, transparent);
      }
      .cui-select-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cui-select-caret { font-size: 0.75rem; opacity: 0.7; transition: transform 0.18s ease; flex-shrink: 0; }
      .cui-select-wrap.is-open .cui-select-caret { transform: rotate(180deg); }
      .cui-select-menu {
        position: fixed;
        z-index: 10040;
        max-height: 250px;
        overflow-y: auto;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background-color: var(--bulma-scheme-main, #ffffff);
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.22);
        padding: 0.32rem;
        animation: cuiPopIn 0.13s ease;
      }
      .cui-select-menu.hidden { display: none !important; }
      .cui-select-item {
        padding: 0.48rem 0.7rem;
        border-radius: 6px;
        font-size: 0.9rem;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .cui-select-item:hover { background-color: color-mix(in srgb, var(--aqua-primary, #0ea5e9) 12%, transparent); }
      .cui-select-item.is-selected {
        background-color: color-mix(in srgb, var(--aqua-primary, #0ea5e9) 18%, transparent);
        font-weight: 700;
        color: var(--aqua-deep, var(--aqua-primary, #0ea5e9));
      }

      /* カスタム数値ステッパー（input[type="number"]） */
      input[type="number"]::-webkit-inner-spin-button,
      input[type="number"]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
      input[type="number"] { -moz-appearance: textfield; }
      .cui-num-wrap {
        display: inline-flex;
        align-items: stretch;
        width: 100%;
        border: 1px solid rgba(148, 163, 184, 0.45);
        border-radius: 7px;
        overflow: hidden;
        background-color: var(--bulma-scheme-main, #ffffff);
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .cui-num-wrap:focus-within {
        border-color: var(--aqua-primary, #0ea5e9);
        box-shadow: 0 0 0 0.15em color-mix(in srgb, var(--aqua-primary, #0ea5e9) 25%, transparent);
      }
      .field.has-addons .cui-num-wrap { border-top-right-radius: 0; border-bottom-right-radius: 0; }
      .cui-num-wrap input[type="number"] {
        border: none !important;
        box-shadow: none !important;
        text-align: center;
        padding-left: 0.35rem;
        padding-right: 0.35rem;
        min-width: 0;
        flex: 1;
      }
      .cui-num-btn {
        width: 32px;
        border: none;
        background: rgba(148, 163, 184, 0.12);
        color: inherit;
        font-weight: 700;
        font-size: 0.95rem;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: background-color 0.14s ease, color 0.14s ease;
      }
      .cui-num-btn:hover { background: var(--aqua-primary, #0ea5e9); color: #ffffff; }

      /* カスタムツールチップ */
      .cui-tooltip {
        position: fixed;
        z-index: 10080;
        background: #0f172a;
        color: #f8fafc;
        font-size: 0.76rem;
        font-weight: 600;
        padding: 0.35rem 0.65rem;
        border-radius: 7px;
        border: 1px solid rgba(56, 189, 248, 0.35);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
        pointer-events: none;
        max-width: 260px;
        line-height: 1.4;
        animation: cuiPopIn 0.12s ease;
      }
      .cui-tooltip.hidden { display: none !important; }

      /* カスタムカラーピッカー */
      .cp-trigger-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        min-height: 2.5rem;
        padding: 0.35rem 0.7rem;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        font-size: 0.86rem;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
      }
      .cp-trigger-btn:hover, .cp-trigger-btn.is-open { border-color: var(--aqua-primary, #0ea5e9); }
      .field.has-addons .cp-trigger-btn { border-top-right-radius: 0; border-bottom-right-radius: 0; }
      .cp-trigger-swatch {
        width: 20px; height: 20px; border-radius: 5px;
        border: 1px solid rgba(148, 163, 184, 0.55); flex-shrink: 0;
      }
      .cp-trigger-hex { font-family: ui-monospace, monospace; font-size: 0.82rem; }
      .cp-popover {
        position: fixed; z-index: 10060; width: 292px; max-width: calc(100vw - 1.5rem);
        border-radius: 13px; border: 1px solid rgba(148, 163, 184, 0.35);
        background-color: var(--bulma-scheme-main, #ffffff); color: inherit;
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.26); padding: 0.8rem;
        animation: cuiPopIn 0.14s ease;
      }
      .cp-popover.hidden { display: none !important; }
      .cp-tabs { display: flex; gap: 0.25rem; padding: 0.2rem; border-radius: 8px; background: rgba(148, 163, 184, 0.14); margin-bottom: 0.7rem; }
      .cp-tab-btn { flex: 1; border: none; background: transparent; color: inherit; font-size: 0.78rem; font-weight: 700; padding: 0.32rem; border-radius: 6px; cursor: pointer; }
      .cp-tab-btn.is-active { background: var(--aqua-primary, #0ea5e9); color: #ffffff; }
      .cp-group-title { font-size: 0.7rem; font-weight: 700; color: #64748b; margin: 0.5rem 0 0.35rem; }
      .cp-group-title:first-child { margin-top: 0; }
      .cp-swatch-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 0.38rem; }
      .cp-swatch-item { width: 100%; aspect-ratio: 1/1; border-radius: 7px; border: 1px solid rgba(148, 163, 184, 0.45); cursor: pointer; padding: 0; transition: transform 0.1s ease; }
      .cp-swatch-item:hover { transform: scale(1.1); }
      .cp-swatch-item.is-selected { box-shadow: 0 0 0 2px var(--bulma-scheme-main, #fff), 0 0 0 4px var(--aqua-primary, #0ea5e9); }
      .cp-sv-box { position: relative; width: 100%; height: 126px; border-radius: 8px; overflow: hidden; cursor: crosshair; touch-action: none; border: 1px solid rgba(148, 163, 184, 0.35); margin-bottom: 0.6rem; }
      .cp-sv-white { position: absolute; inset: 0; background: linear-gradient(to right, #fff, rgba(255,255,255,0)); }
      .cp-sv-black { position: absolute; inset: 0; background: linear-gradient(to top, #000, rgba(0,0,0,0)); }
      .cp-sv-thumb { position: absolute; width: 15px; height: 15px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,0.45); transform: translate(-50%, -50%); pointer-events: none; }
      .cp-hue-bar { position: relative; width: 100%; height: 13px; border-radius: 999px; background: linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%); cursor: pointer; touch-action: none; margin-bottom: 0.65rem; }
      .cp-hue-thumb { position: absolute; top: 50%; width: 17px; height: 17px; border-radius: 50%; background: #fff; border: 2px solid #0f172a; transform: translate(-50%, -50%); pointer-events: none; }
      .cp-footer { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.65rem; padding-top: 0.6rem; border-top: 1px solid rgba(148, 163, 184, 0.25); }
      .cp-footer-preview { width: 28px; height: 28px; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.45); flex-shrink: 0; }
      .cp-hex-input { flex: 1; min-width: 0; height: 28px; padding: 0 0.45rem; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.45); background: var(--bulma-scheme-main, #fff); color: inherit; font-family: ui-monospace, monospace; font-size: 0.82rem; font-weight: 600; }
      .cp-done-btn { height: 28px; padding: 0 0.7rem; border-radius: 6px; border: none; background: var(--aqua-primary, #0ea5e9); color: #fff; font-size: 0.78rem; font-weight: 700; cursor: pointer; }

      @keyframes cuiPopIn {
        from { opacity: 0; transform: translateY(-3px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
    `;
    document.head.appendChild(style);
  }

  // -------------------------------------------------------------
  // 2. カスタムセレクトボックス（<select> 自動置換）
  // -------------------------------------------------------------
  let activeSelectMenu = null;
  let activeSelectWrap = null;

  function closeSelectMenu() {
    if (activeSelectMenu) activeSelectMenu.classList.add('hidden');
    if (activeSelectWrap) activeSelectWrap.classList.remove('is-open');
    activeSelectMenu = null;
    activeSelectWrap = null;
  }

  function enhanceSelect(select) {
    if (!select || select.dataset.cuiEnhanced === '1' || select.classList.contains('cui-ignore')) return;
    select.dataset.cuiEnhanced = '1';

    const bulmaWrapper = select.closest('.select');
    if (bulmaWrapper) {
      bulmaWrapper.classList.remove('select');
      bulmaWrapper.style.width = '100%';
    }

    select.classList.add('cui-hidden-native');
    select.setAttribute('tabindex', '-1');

    const wrap = document.createElement('div');
    wrap.className = 'cui-select-wrap';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cui-select-trigger';
    trigger.innerHTML = `<span class="cui-select-label"></span><i class="fa-solid fa-chevron-down cui-select-caret"></i>`;

    const menu = document.createElement('div');
    menu.className = 'cui-select-menu hidden';
    document.body.appendChild(menu);

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    wrap.appendChild(trigger);

    const syncOptions = () => {
      const opts = Array.from(select.options);
      const current = opts[select.selectedIndex] || opts[0];
      trigger.querySelector('.cui-select-label').textContent = current ? current.textContent : '';
      menu.innerHTML = opts
        .map(
          (o, idx) => `
          <div class="cui-select-item ${idx === select.selectedIndex ? 'is-selected' : ''}" data-idx="${idx}">
            <span>${o.textContent}</span>
            ${idx === select.selectedIndex ? '<i class="fa-solid fa-check is-size-7"></i>' : ''}
          </div>`
        )
        .join('');

      menu.querySelectorAll('.cui-select-item').forEach((item) => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(item.dataset.idx);
          select.selectedIndex = idx;
          syncOptions();
          closeSelectMenu();
          select.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
    };

    syncOptions();

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const wasOpen = activeSelectWrap === wrap && !menu.classList.contains('hidden');
      closeSelectMenu();
      if (wasOpen) return;

      syncOptions();
      menu.classList.remove('hidden');
      wrap.classList.add('is-open');
      activeSelectMenu = menu;
      activeSelectWrap = wrap;

      const rect = trigger.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      let top = rect.bottom + 4;
      if (top + menuRect.height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - menuRect.height - 4);
      }
      menu.style.top = `${top}px`;
      menu.style.left = `${rect.left}px`;
      menu.style.width = `${rect.width}px`;
    });

    // JSからの select.value / selectedIndex 変更を検知
    const valDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (valDesc && valDesc.configurable) {
      Object.defineProperty(select, 'value', {
        get() { return valDesc.get.call(this); },
        set(v) { valDesc.set.call(this, v); syncOptions(); },
      });
    }
    const obs = new MutationObserver(syncOptions);
    obs.observe(select, { childList: true, subtree: true, attributes: true });
  }

  // -------------------------------------------------------------
  // 3. カスタム数値入力ステッパー（<input type="number">）
  // -------------------------------------------------------------
  function enhanceNumberInput(input) {
    if (!input || input.dataset.cuiEnhanced === '1' || input.classList.contains('cui-ignore')) return;
    input.dataset.cuiEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'cui-num-wrap';
    if (input.style.width) {
      wrap.style.width = input.style.width;
      input.style.width = '';
    }

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'cui-num-btn';
    decBtn.textContent = '−';

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'cui-num-btn';
    incBtn.textContent = '＋';

    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(decBtn);
    wrap.appendChild(input);
    wrap.appendChild(incBtn);

    const stepBy = (dir) => {
      const step = parseFloat(input.step) || 1;
      const min = input.min !== '' ? parseFloat(input.min) : -Infinity;
      const max = input.max !== '' ? parseFloat(input.max) : Infinity;
      const cur = parseFloat(input.value) || 0;
      const decimals = (String(step).split('.')[1] || '').length;
      let next = Math.min(max, Math.max(min, cur + dir * step));
      input.value = decimals > 0 ? next.toFixed(decimals) : String(next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    decBtn.addEventListener('click', () => stepBy(-1));
    incBtn.addEventListener('click', () => stepBy(1));
  }

  // -------------------------------------------------------------
  // 4. カスタムツールチップ（title属性を独自吹き出し化）
  // -------------------------------------------------------------
  let tooltipEl = null;
  function setupTooltips() {
    if (tooltipEl) return;
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'cui-tooltip hidden';
    document.body.appendChild(tooltipEl);

    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('[title], [data-cui-title]');
      if (!target) return;
      if (target.hasAttribute('title')) {
        const txt = target.getAttribute('title');
        if (!txt) return;
        target.dataset.cuiTitle = txt;
        target.removeAttribute('title');
      }
      const text = target.dataset.cuiTitle;
      if (!text) return;
      tooltipEl.textContent = text;
      tooltipEl.classList.remove('hidden');

      const rect = target.getBoundingClientRect();
      const tipRect = tooltipEl.getBoundingClientRect();
      let top = rect.top - tipRect.height - 6;
      if (top < 6) top = rect.bottom + 6;
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(6, Math.min(window.innerWidth - tipRect.width - 6, left));
      tooltipEl.style.top = `${top}px`;
      tooltipEl.style.left = `${left}px`;
    });

    document.addEventListener('mouseout', (e) => {
      if (e.target.closest('[data-cui-title]') && tooltipEl) {
        tooltipEl.classList.add('hidden');
      }
    });
  }

  // -------------------------------------------------------------
  // 5. カスタムカラーピッカー（28色テンプレート＋2D調整）
  // -------------------------------------------------------------
  let cpPopover = null, cpInput = null, cpTrigger = null, cpTab = 'presets';
  let cpHsv = { h: 199, s: 0.94, v: 0.91 }, cpInternal = false;

  function normHex(hex) {
    if (!hex || typeof hex !== 'string') return null;
    let c = hex.trim();
    if (!c.startsWith('#')) c = '#' + c;
    if (/^#[0-9a-fA-F]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : null;
  }

  function hexToHsv(hex) {
    const n = normHex(hex) || '#0ea5e9';
    const r = parseInt(n.slice(1, 3), 16) / 255;
    const g = parseInt(n.slice(3, 5), 16) / 255;
    const b = parseInt(n.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return { h: Math.round(h * 360), s: max === 0 ? 0 : d / max, v: max };
  }

  function hsvToHex(h, s, v) {
    const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const f = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${f(r)}${f(g)}${f(b)}`;
  }

  function getRecentColors() {
    try { return JSON.parse(localStorage.getItem(RECENT_COLOR_KEY) || '[]').slice(0, 6); }
    catch (_) { return []; }
  }

  function pushRecentColor(hex) {
    const n = normHex(hex);
    if (!n) return;
    try {
      const next = [n, ...getRecentColors().filter((c) => c !== n)].slice(0, 6);
      localStorage.setItem(RECENT_COLOR_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function closeColorPopover(save) {
    if (!cpPopover) return;
    if (save && cpInput) pushRecentColor(cpInput.value);
    cpPopover.classList.add('hidden');
    if (cpTrigger) cpTrigger.classList.remove('is-open');
    cpInput = null;
    cpTrigger = null;
  }

  function updateColorVisuals(hex) {
    if (!cpPopover) return;
    const n = normHex(hex) || '#0ea5e9';
    cpPopover.querySelector('#cp-footer-preview').style.backgroundColor = n;
    const hexIn = cpPopover.querySelector('#cp-hex-input');
    if (document.activeElement !== hexIn) hexIn.value = n.toUpperCase();
    cpPopover.querySelector('#cp-sv-box').style.backgroundColor = `hsl(${cpHsv.h}, 100%, 50%)`;
    cpPopover.querySelector('#cp-sv-thumb').style.left = `${cpHsv.s * 100}%`;
    cpPopover.querySelector('#cp-sv-thumb').style.top = `${(1 - cpHsv.v) * 100}%`;
    cpPopover.querySelector('#cp-hue-thumb').style.left = `${(cpHsv.h / 360) * 100}%`;
    cpPopover.querySelectorAll('.cp-swatch-item').forEach((el) => {
      el.classList.toggle('is-selected', el.dataset.hex === n);
    });
  }

  function applyColor(hex, save) {
    const n = normHex(hex);
    if (!n || !cpInput) return;
    cpInternal = true;
    cpInput.value = n;
    cpInternal = false;
    if (cpTrigger) {
      cpTrigger.querySelector('.cp-trigger-swatch').style.backgroundColor = n;
      cpTrigger.querySelector('.cp-trigger-hex').textContent = n.toUpperCase();
    }
    updateColorVisuals(n);
    if (save) pushRecentColor(n);
    cpInput.dispatchEvent(new Event('input', { bubbles: true }));
    cpInput.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function ensureColorPopover() {
    if (cpPopover) return cpPopover;
    const div = document.createElement('div');
    div.className = 'cp-popover hidden';
    div.innerHTML = `
      <div class="cp-tabs">
        <button type="button" class="cp-tab-btn is-active" data-tab="presets">テンプレート</button>
        <button type="button" class="cp-tab-btn" data-tab="custom">自由に調整</button>
      </div>
      <div id="cp-pane-presets"></div>
      <div id="cp-pane-custom" class="hidden">
        <div class="cp-sv-box" id="cp-sv-box">
          <div class="cp-sv-white"></div><div class="cp-sv-black"></div>
          <div class="cp-sv-thumb" id="cp-sv-thumb"></div>
        </div>
        <div class="cp-hue-bar" id="cp-hue-bar"><div class="cp-hue-thumb" id="cp-hue-thumb"></div></div>
      </div>
      <div class="cp-footer">
        <div class="cp-footer-preview" id="cp-footer-preview"></div>
        <input type="text" class="cp-hex-input" id="cp-hex-input" maxlength="7" />
        <button type="button" class="cp-done-btn" id="cp-done-btn">決定</button>
      </div>
    `;
    document.body.appendChild(div);
    cpPopover = div;

    div.querySelectorAll('.cp-tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        cpTab = b.dataset.tab;
        div.querySelectorAll('.cp-tab-btn').forEach((x) => x.classList.toggle('is-active', x.dataset.tab === cpTab));
        div.querySelector('#cp-pane-presets').classList.toggle('hidden', cpTab !== 'presets');
        div.querySelector('#cp-pane-custom').classList.toggle('hidden', cpTab !== 'custom');
      });
    });

    const bindDrag = (el, fn) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        fn(e);
        const mv = (ev) => fn(ev);
        const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
        el.addEventListener('pointermove', mv);
        el.addEventListener('pointerup', up);
      });
    };

    const svBox = div.querySelector('#cp-sv-box');
    bindDrag(svBox, (e) => {
      const r = svBox.getBoundingClientRect();
      cpHsv.s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      cpHsv.v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
      applyColor(hsvToHex(cpHsv.h, cpHsv.s, cpHsv.v), false);
    });

    const hueBar = div.querySelector('#cp-hue-bar');
    bindDrag(hueBar, (e) => {
      const r = hueBar.getBoundingClientRect();
      cpHsv.h = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 360);
      applyColor(hsvToHex(cpHsv.h, cpHsv.s, cpHsv.v), false);
    });

    const hexIn = div.querySelector('#cp-hex-input');
    hexIn.addEventListener('input', () => {
      const n = normHex(hexIn.value);
      if (n) {
        const p = hexToHsv(n);
        cpHsv = { h: p.s === 0 ? cpHsv.h : p.h, s: p.s, v: p.v };
        applyColor(n, false);
      }
    });
    hexIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closeColorPopover(true); } });
    div.querySelector('#cp-done-btn').addEventListener('click', () => closeColorPopover(true));
    return div;
  }

  function enhanceColorInput(input) {
    if (!input || input.dataset.cuiEnhanced === '1') return;
    input.dataset.cuiEnhanced = '1';

    const initHex = normHex(input.value) || '#0ea5e9';
    input.classList.add('cui-hidden-native');
    input.setAttribute('tabindex', '-1');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cp-trigger-btn';
    trigger.innerHTML = `
      <span class="cp-trigger-swatch" style="background:${initHex};"></span>
      <span class="cp-trigger-hex">${initHex.toUpperCase()}</span>
      <i class="fa-solid fa-chevron-down is-size-7" style="opacity:0.65;"></i>
    `;
    input.insertAdjacentElement('afterend', trigger);

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pop = ensureColorPopover();
      const wasOpen = cpTrigger === trigger && !pop.classList.contains('hidden');
      closeColorPopover(true);
      if (wasOpen) return;

      cpInput = input;
      cpTrigger = trigger;
      trigger.classList.add('is-open');
      const cur = normHex(input.value) || '#0ea5e9';
      cpHsv = hexToHsv(cur);

      const recent = getRecentColors();
      const groups = recent.length
        ? [{ label: '最近使った色', colors: recent.map((h) => ({ hex: h, name: h.toUpperCase() })) }, ...COLOR_PRESETS]
        : COLOR_PRESETS;
      const pane = pop.querySelector('#cp-pane-presets');
      pane.innerHTML = groups
        .map(
          (g) => `<div class="cp-group-title">${g.label}</div><div class="cp-swatch-grid">${g.colors
            .map((c) => `<button type="button" class="cp-swatch-item ${c.hex === cur ? 'is-selected' : ''}" style="background:${c.hex};" data-hex="${c.hex}" data-cui-title="${c.name}"></button>`)
            .join('')}</div>`
        )
        .join('');
      pane.querySelectorAll('[data-hex]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const h = btn.dataset.hex;
          const p = hexToHsv(h);
          cpHsv = { h: p.s === 0 ? cpHsv.h : p.h, s: p.s, v: p.v };
          applyColor(h, true);
        });
      });

      pop.classList.remove('hidden');
      updateColorVisuals(cur);

      const rect = trigger.getBoundingClientRect();
      const pRect = pop.getBoundingClientRect();
      let top = rect.bottom + 6;
      if (top + pRect.height > window.innerHeight - 8) top = Math.max(8, rect.top - pRect.height - 6);
      let left = Math.min(rect.left, window.innerWidth - pRect.width - 8);
      pop.style.top = `${top}px`;
      pop.style.left = `${Math.max(8, left)}px`;
    });

    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.configurable) {
      Object.defineProperty(input, 'value', {
        get() { return desc.get.call(this); },
        set(v) {
          desc.set.call(this, v);
          if (!cpInternal) {
            const n = normHex(v);
            if (n) {
              trigger.querySelector('.cp-trigger-swatch').style.backgroundColor = n;
              trigger.querySelector('.cp-trigger-hex').textContent = n.toUpperCase();
              if (cpInput === input && cpPopover && !cpPopover.classList.contains('hidden')) {
                cpHsv = hexToHsv(n);
                updateColorVisuals(n);
              }
            }
          }
        },
      });
    }
  }

  // -------------------------------------------------------------
  // 6. 全体スキャン＆動的要素監視
  // -------------------------------------------------------------
  function scanAll(root = document) {
    root.querySelectorAll('input[type="color"]').forEach(enhanceColorInput);
    root.querySelectorAll('select').forEach(enhanceSelect);
    root.querySelectorAll('input[type="number"]').forEach(enhanceNumberInput);
  }

  function init() {
    injectStyles();
    setupTooltips();
    scanAll();

    document.addEventListener('pointerdown', (e) => {
      if (activeSelectMenu && !activeSelectMenu.contains(e.target) && (!activeSelectWrap || !activeSelectWrap.contains(e.target))) {
        closeSelectMenu();
      }
      if (cpPopover && !cpPopover.classList.contains('hidden') && !cpPopover.contains(e.target) && (!cpTrigger || !cpTrigger.contains(e.target))) {
        closeColorPopover(true);
      }
    });

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            if (node.matches) {
              if (node.matches('input[type="color"]')) enhanceColorInput(node);
              if (node.matches('select')) enhanceSelect(node);
              if (node.matches('input[type="number"]')) enhanceNumberInput(node);
            }
            if (node.querySelectorAll) scanAll(node);
          }
        });
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
// =============================================================
// プラグイン式メディアプレイヤー（media-player.js）
// ・全画像の確実なズーム＆上下左右パン移動（背面スクロール防止）
// ・カスタムコントロールを維持した動画フルスクリーン拡大
// ・STL / 3MF 3Dモデルビューア（Three.js）対応
// ・方法1（Drive一括Blob取得）/ 方法2（Cloudflare R2優先配信）対応
// =============================================================

const MediaPlayerRegistry = {
  plugins: [],
  currentFiles: [],
  currentIndex: -1,
  allowDownload: false,
  videoMode: 'drive_blob',
  r2BaseUrl: '',
  activeObjectUrls: [],
  activeAudioCtx: null,
  activeCleanups: [],
};

function registerMediaPlugin(plugin) {
  MediaPlayerRegistry.plugins.push(plugin);
}

function getMatchedPlugin(file) {
  for (const plugin of MediaPlayerRegistry.plugins) {
    try {
      if (plugin.match(file)) return plugin;
    } catch (_) {}
  }
  return MediaPlayerRegistry.plugins[MediaPlayerRegistry.plugins.length - 1] || null;
}

function cleanupActiveMediaResources() {
  MediaPlayerRegistry.activeCleanups.forEach((fn) => {
    try {
      fn();
    } catch (_) {}
  });
  MediaPlayerRegistry.activeCleanups = [];

  MediaPlayerRegistry.activeObjectUrls.forEach((u) => {
    try {
      URL.revokeObjectURL(u);
    } catch (_) {}
  });
  MediaPlayerRegistry.activeObjectUrls = [];

  if (MediaPlayerRegistry.activeAudioCtx) {
    try {
      MediaPlayerRegistry.activeAudioCtx.close();
    } catch (_) {}
    MediaPlayerRegistry.activeAudioCtx = null;
  }
}

function openMediaPlayer(files, index, options = {}) {
  if (!files || !files[index]) return;
  MediaPlayerRegistry.currentFiles = files;
  MediaPlayerRegistry.currentIndex = index;
  MediaPlayerRegistry.allowDownload = Boolean(options.allowDownload);
  MediaPlayerRegistry.videoMode = options.videoMode || 'drive_blob';
  MediaPlayerRegistry.r2BaseUrl = (options.r2BaseUrl || '').replace(/\/+$/, '');

  document.documentElement.classList.add('is-mp-open');
  document.body.classList.add('is-mp-open');

  const modal = document.getElementById('media-player-modal');
  if (modal) modal.classList.add('is-active');
  renderCurrentMediaItem();
}

function closeMediaPlayer() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    try {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (_) {}
  }

  cleanupActiveMediaResources();

  document.documentElement.classList.remove('is-mp-open');
  document.body.classList.remove('is-mp-open');

  const stage = document.getElementById('mp-stage');
  if (stage) stage.innerHTML = '';
  const modal = document.getElementById('media-player-modal');
  if (modal) modal.classList.remove('is-active');
}

function navigateMediaPlayer(delta) {
  const next = MediaPlayerRegistry.currentIndex + delta;
  if (next < 0 || next >= MediaPlayerRegistry.currentFiles.length) return;
  MediaPlayerRegistry.currentIndex = next;
  renderCurrentMediaItem();
}

function formatFileSize(bytes) {
  if (!bytes || Number.isNaN(Number(bytes))) return '-';
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTimeSec(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function renderCurrentMediaItem() {
  cleanupActiveMediaResources();

  const files = MediaPlayerRegistry.currentFiles;
  const idx = MediaPlayerRegistry.currentIndex;
  const file = files[idx];
  if (!file) return;

  const plugin = getMatchedPlugin(file);
  const titleEl = document.getElementById('mp-title');
  const badgeEl = document.getElementById('mp-type-badge');
  const counterEl = document.getElementById('mp-counter');
  const prevBtn = document.getElementById('mp-prev-btn');
  const nextBtn = document.getElementById('mp-next-btn');
  const metaNameEl = document.getElementById('mp-meta-name');
  const metaTypeEl = document.getElementById('mp-meta-type');
  const metaSizeEl = document.getElementById('mp-meta-size');
  const metaDateEl = document.getElementById('mp-meta-date');
  const metaDescEl = document.getElementById('mp-meta-desc');
  const downloadBtn = document.getElementById('mp-download-btn');
  const stage = document.getElementById('mp-stage');

  if (titleEl) titleEl.textContent = file.name;
  if (badgeEl && plugin) {
    badgeEl.style.backgroundColor = plugin.color || '#0ea5e9';
    badgeEl.innerHTML = `<i class="${escapeHtml(plugin.icon)} mr-1"></i>${escapeHtml(plugin.label)}`;
  }
  if (counterEl) counterEl.textContent = `${idx + 1} / ${files.length}`;
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx >= files.length - 1;

  if (metaNameEl) metaNameEl.textContent = file.name;
  if (metaTypeEl) metaTypeEl.textContent = plugin ? plugin.label : file.mimeType;
  if (metaSizeEl) metaSizeEl.textContent = formatFileSize(file.size);
  if (metaDateEl) {
    metaDateEl.textContent = file.modifiedTime
      ? new Date(file.modifiedTime).toLocaleString('ja-JP', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '-';
  }
  if (metaDescEl) {
    metaDescEl.textContent = file.description || '制作者コメント・説明はありません。';
  }

  if (downloadBtn) {
    if (MediaPlayerRegistry.allowDownload && file.streamUrl) {
      downloadBtn.classList.remove('hidden');
      downloadBtn.href = `${file.streamUrl}&download=1`;
      downloadBtn.setAttribute('download', file.name);
    } else {
      downloadBtn.classList.add('hidden');
    }
  }

  if (stage) {
    stage.replaceChildren();
    if (plugin) {
      await plugin.render(file, stage, {
        registerObjectUrl: (u) => MediaPlayerRegistry.activeObjectUrls.push(u),
        setAudioContext: (ctx) => {
          MediaPlayerRegistry.activeAudioCtx = ctx;
        },
        registerCleanup: (fn) => MediaPlayerRegistry.activeCleanups.push(fn),
      });
    }
  }
}

document.addEventListener('keydown', (e) => {
  const modal = document.getElementById('media-player-modal');
  if (!modal || !modal.classList.contains('is-active')) return;
  if (e.key === 'Escape') {
    const pseudoFs = document.querySelector('.mp-video-wrapper.is-pseudo-fullscreen');
    if (pseudoFs) {
      pseudoFs.classList.remove('is-pseudo-fullscreen');
      return;
    }
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      closeMediaPlayer();
    }
  }
});

// =============================================================
// 1. 映像プラグイン（自作カスタムUIのままフルスクリーン拡大＋方法1・方法2対応）
// =============================================================
registerMediaPlugin({
  id: 'video',
  label: '映像',
  icon: 'fa-solid fa-film',
  color: '#0ea5e9',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return m.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv)$/.test(n);
  },
  render: async (file, container, ctxHelper) => {
    const canDownload = Boolean(MediaPlayerRegistry.allowDownload);
    const guardAttrs = canDownload
      ? ''
      : 'disablepictureinpicture oncontextmenu="return false;"';

    container.innerHTML = `
      <div id="mp-video-wrapper" class="mp-video-wrapper">
        <div id="mp-video-loading-overlay" aria-hidden="true" style="position: absolute; inset: 0; background: rgba(2, 6, 23, 0.82); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 20; padding: 1.5rem; text-align: center;"></div>

        <video
          id="mp-video-el"
          autoplay
          loop
          playsinline
          ${guardAttrs}
        ></video>

        <div class="mp-video-controls" onclick="event.stopPropagation()">
          <input id="mp-video-seek" class="mp-video-seek" type="range" min="0" max="1000" value="0" />
          <div class="mp-video-btn-row">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <button id="mp-video-play-btn" type="button" class="mp-ctrl-icon-btn" title="再生 / 一時停止">
                <i class="fa-solid fa-pause"></i>
              </button>
              <button id="mp-video-mute-btn" type="button" class="mp-ctrl-icon-btn" title="ミュート切替">
                <i class="fa-solid fa-volume-high"></i>
              </button>
              <input id="mp-video-vol" type="range" min="0" max="1" step="0.05" value="1" style="width: 72px; accent-color: #0ea5e9; cursor: pointer;" title="音量" />
              <span id="mp-video-time" class="is-size-7 has-text-grey-light" style="font-variant-numeric: tabular-nums;">00:00 / 00:00</span>
            </div>

            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <button id="mp-video-loop-btn" type="button" class="mp-ctrl-icon-btn is-active" title="ループ再生切替">
                <i class="fa-solid fa-repeat"></i>
                <span>ループ: ON</span>
              </button>
              <button id="mp-video-fs-btn" type="button" class="mp-ctrl-icon-btn" title="全画面拡大 / 縮小">
                <i class="fa-solid fa-expand"></i>
                <span>拡大</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const wrapperEl = document.getElementById('mp-video-wrapper');
    const videoEl = document.getElementById('mp-video-el');
    const loadingOverlay = document.getElementById('mp-video-loading-overlay');
    const playBtn = document.getElementById('mp-video-play-btn');
    const muteBtn = document.getElementById('mp-video-mute-btn');
    const volSlider = document.getElementById('mp-video-vol');
    const seekSlider = document.getElementById('mp-video-seek');
    const timeLabel = document.getElementById('mp-video-time');
    const loopBtn = document.getElementById('mp-video-loop-btn');
    const fsBtn = document.getElementById('mp-video-fs-btn');

    if (!videoEl || !wrapperEl) return;

    // 読み込み中止用 AbortController（モーダルを閉じたり別動画へ移った時に通信を中断）
    const abortController = new AbortController();
    let isDisposed = false;
    let progressActive = Boolean(window.siteLoadingProgress);
    if (progressActive) window.siteLoadingProgress.start();
    const finishProgress = () => {
      if (!progressActive) return;
      progressActive = false;
      window.siteLoadingProgress.finish();
    };
    ctxHelper.registerCleanup(() => {
      isDisposed = true;
      abortController.abort();
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
      finishProgress();
    });

    const hideLoading = () => {
      if (loadingOverlay) loadingOverlay.classList.add('hidden');
      finishProgress();
    };

    const showVideoError = (statusMsg, detailReason = '') => {
      if (!loadingOverlay) return;

      // file.id がある場合はモーダル枠内で自動的にDrive公式プレビューへフォールバック再生
      if (file.id && wrapperEl) {
        wrapperEl.innerHTML = `
          <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #000;">
            ${
              detailReason
                ? `<div style="background: #1e293b; color: #cbd5e1; font-size: 0.75rem; padding: 0.3rem 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                     <span><i class="fa-solid fa-circle-info has-text-warning mr-1"></i>代替プレイヤーで再生中（理由: ${escapeHtml(detailReason)}）</span>
                   </div>`
                : ''
            }
            <iframe
              src="https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview"
              style="width: 100%; flex: 1 1 auto; border: none; background: #000;"
              allow="autoplay; fullscreen"
              allowfullscreen
            ></iframe>
          </div>
        `;
        wrapperEl.querySelector('iframe')?.addEventListener('load', finishProgress, { once: true });
        return;
      }

      finishProgress();
      loadingOverlay.classList.remove('hidden');
      loadingOverlay.innerHTML = `
        <span class="icon is-large has-text-warning mb-2"><i class="fa-solid fa-triangle-exclamation fa-2x"></i></span>
        <p class="has-text-white has-text-weight-bold mb-1">動画を読み込めませんでした（${escapeHtml(statusMsg)}）</p>
        <p class="is-size-7 has-text-grey-light" style="max-width: 420px;">
          ${escapeHtml(detailReason || 'Google Driveの共有設定またはアクセス上限を確認してください。')}
        </p>
      `;
    };

    if (!canDownload) {
      videoEl.disablePictureInPicture = true;
      const blockSave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      };
      videoEl.addEventListener('contextmenu', blockSave);
      wrapperEl.addEventListener('contextmenu', blockSave);
      const onKeyDown = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault();
      };
      document.addEventListener('keydown', onKeyDown);
      ctxHelper.registerCleanup(() => document.removeEventListener('keydown', onKeyDown));
    }

    const syncPlayIcon = () => {
      if (!playBtn) return;
      playBtn.innerHTML = videoEl.paused
        ? '<i class="fa-solid fa-play"></i>'
        : '<i class="fa-solid fa-pause"></i>';
    };

    const togglePlay = () => {
      if (videoEl.paused) {
        videoEl.play().catch(() => {});
      } else {
        videoEl.pause();
      }
      syncPlayIcon();
    };

    videoEl.addEventListener('click', togglePlay);
    videoEl.addEventListener('play', syncPlayIcon);
    videoEl.addEventListener('pause', syncPlayIcon);
    if (playBtn) playBtn.addEventListener('click', togglePlay);

    let isSeeking = false;
    videoEl.addEventListener('timeupdate', () => {
      if (!isSeeking && seekSlider && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
        seekSlider.value = String(Math.round((videoEl.currentTime / videoEl.duration) * 1000));
      }
      if (timeLabel) {
        timeLabel.textContent = `${formatTimeSec(videoEl.currentTime)} / ${formatTimeSec(videoEl.duration)}`;
      }
    });
    videoEl.addEventListener('loadedmetadata', () => {
      if (timeLabel) {
        timeLabel.textContent = `00:00 / ${formatTimeSec(videoEl.duration)}`;
      }
    });

    if (seekSlider) {
      seekSlider.addEventListener('input', () => {
        isSeeking = true;
        if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
          videoEl.currentTime = (Number(seekSlider.value) / 1000) * videoEl.duration;
        }
      });
      seekSlider.addEventListener('change', () => {
        isSeeking = false;
      });
    }

    if (muteBtn && volSlider) {
      muteBtn.addEventListener('click', () => {
        videoEl.muted = !videoEl.muted;
        muteBtn.innerHTML = videoEl.muted || videoEl.volume === 0
          ? '<i class="fa-solid fa-volume-xmark"></i>'
          : '<i class="fa-solid fa-volume-high"></i>';
      });
      volSlider.addEventListener('input', () => {
        videoEl.volume = Number(volSlider.value);
        videoEl.muted = videoEl.volume === 0;
        muteBtn.innerHTML = videoEl.muted
          ? '<i class="fa-solid fa-volume-xmark"></i>'
          : '<i class="fa-solid fa-volume-high"></i>';
      });
    }

    if (loopBtn) {
      loopBtn.addEventListener('click', () => {
        videoEl.loop = !videoEl.loop;
        loopBtn.classList.toggle('is-active', videoEl.loop);
        loopBtn.innerHTML = videoEl.loop
          ? '<i class="fa-solid fa-repeat"></i><span>ループ: ON</span>'
          : '<i class="fa-solid fa-repeat"></i><span>ループ: OFF</span>';
      });
    }

    // 自作コントロールを含む wrapperEl ごと全画面化する（標準プレイヤー化を防止）
    const updateFsButtonState = () => {
      if (!fsBtn) return;
      const isNativeFs =
        document.fullscreenElement === wrapperEl || document.webkitFullscreenElement === wrapperEl;
      const isPseudoFs = wrapperEl.classList.contains('is-pseudo-fullscreen');
      const active = isNativeFs || isPseudoFs;
      fsBtn.classList.toggle('is-active', active);
      fsBtn.innerHTML = active
        ? '<i class="fa-solid fa-compress"></i><span>戻す</span>'
        : '<i class="fa-solid fa-expand"></i><span>拡大</span>';
    };

    if (fsBtn) {
      fsBtn.addEventListener('click', async () => {
        const isNativeFs =
          document.fullscreenElement === wrapperEl || document.webkitFullscreenElement === wrapperEl;
        const isPseudoFs = wrapperEl.classList.contains('is-pseudo-fullscreen');

        if (isNativeFs) {
          try {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
          } catch (_) {}
          updateFsButtonState();
          return;
        }

        if (isPseudoFs) {
          wrapperEl.classList.remove('is-pseudo-fullscreen');
          updateFsButtonState();
          return;
        }

        try {
          if (wrapperEl.requestFullscreen) {
            await wrapperEl.requestFullscreen();
          } else if (wrapperEl.webkitRequestFullscreen) {
            wrapperEl.webkitRequestFullscreen();
          } else {
            wrapperEl.classList.add('is-pseudo-fullscreen');
          }
        } catch (_) {
          wrapperEl.classList.add('is-pseudo-fullscreen');
        }
        updateFsButtonState();
      });
    }

    document.addEventListener('fullscreenchange', updateFsButtonState);
    document.addEventListener('webkitfullscreenchange', updateFsButtonState);
    ctxHelper.registerCleanup(() => {
      document.removeEventListener('fullscreenchange', updateFsButtonState);
      document.removeEventListener('webkitfullscreenchange', updateFsButtonState);
    });

    // =========================================================
    // 動画データ読み込み制御（方法1: Drive一括Blob / 方法2: R2優先）
    // =========================================================
    const videoMode = MediaPlayerRegistry.videoMode || 'drive_blob';
    const r2BaseUrl = MediaPlayerRegistry.r2BaseUrl || '';

    // 方法1：Google Driveから1回だけ一括取得（Blob URL）して再生
    const loadViaDriveBlob = async () => {
      if (isDisposed) return;
      try {
        const res = await fetch(file.streamUrl, { signal: abortController.signal });
        if (!res.ok) {
          let detailReason = `HTTP ${res.status}`;
          try {
            const errJson = await res.json();
            const reason = errJson?.error?.errors?.[0]?.reason;
            const msg = errJson?.error?.message;
            if (reason || msg) detailReason = `${reason || ''} ${msg || ''}`.trim();
          } catch (_) {}
          const err = new Error(`HTTP ${res.status}`);
          err.detailReason = detailReason;
          throw err;
        }
        const blob = await res.blob();
        if (isDisposed) return;

        const blobUrl = URL.createObjectURL(blob);
        ctxHelper.registerObjectUrl(blobUrl);
        videoEl.src = blobUrl;
        hideLoading();
        await videoEl.play().catch(() => {});
        syncPlayIcon();
      } catch (err) {
        if (err.name === 'AbortError' || isDisposed) return;
        showVideoError(err.message || '403 Forbidden', err.detailReason || '');
      }
    };

    // 方法2：Cloudflare R2 直接配信（R2に無い動画は自動で方法1にフォールバック）
    if (videoMode === 'r2' && r2BaseUrl) {
      const r2Url = `${r2BaseUrl}/${encodeURIComponent(file.name)}`;

      videoEl.onloadeddata = () => {
        if (isDisposed) return;
        hideLoading();
        videoEl.play().catch(() => {});
        syncPlayIcon();
      };
      videoEl.onerror = async () => {
        if (isDisposed) return;
        videoEl.onerror = null;
        videoEl.onloadeddata = null;
        await loadViaDriveBlob();
      };

      videoEl.src = r2Url;
      return;
    }

    // 従来方式：分割ストリーミング
    if (videoMode === 'drive_stream') {
      videoEl.onloadeddata = () => {
        if (isDisposed) return;
        hideLoading();
        videoEl.play().catch(() => {});
        syncPlayIcon();
      };
      videoEl.onerror = () => {
        if (isDisposed) return;
        showVideoError('403 Forbidden');
      };
      videoEl.src = file.streamUrl;
      return;
    }

    // デフォルト（方法1）：Drive一括Blob読み込み
    await loadViaDriveBlob();
  },
});
// =============================================================
// 2. オーディオプラグイン（リアルタイム波形スペクトラム付き）
// =============================================================
registerMediaPlugin({
  id: 'audio',
  label: 'サウンド・BGM',
  icon: 'fa-solid fa-music',
  color: '#8b5cf6',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return m.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/.test(n);
  },
  render: (file, container, ctxHelper) => {
    const guardAttrs = MediaPlayerRegistry.allowDownload
      ? ''
      : 'controlslist="nodownload" oncontextmenu="return false;"';
    container.innerHTML = `
      <div style="width: 100%; max-width: 560px; padding: 2rem 1.5rem; text-align: center;">
        <div style="width: 110px; height: 110px; margin: 0 auto 1.25rem; border-radius: 24px; background: linear-gradient(135deg, #8b5cf6, #0ea5e9); display: flex; align-items: center; justify-content: center; box-shadow: 0 14px 32px rgba(139, 92, 246, 0.35);">
          <i class="fa-solid fa-headphones fa-3x has-text-white"></i>
        </div>
        <h3 class="title is-5 has-text-white mb-4">${escapeHtml(file.name)}</h3>
        <canvas id="mp-audio-visualizer" width="480" height="96" style="width: 100%; height: 96px; border-radius: 10px; background: rgba(15, 23, 42, 0.65); margin-bottom: 1.25rem; display: block;"></canvas>
        <audio id="mp-audio-el" src="${escapeHtml(file.streamUrl)}" crossorigin="anonymous" controls autoplay ${guardAttrs} style="width: 100%;"></audio>
      </div>
    `;

    const audioEl = document.getElementById('mp-audio-el');
    const canvas = document.getElementById('mp-audio-visualizer');
    if (!audioEl || !canvas) return;

    let progressActive = Boolean(window.siteLoadingProgress);
    if (progressActive) window.siteLoadingProgress.start();
    const finishProgress = () => {
      if (!progressActive) return;
      progressActive = false;
      window.siteLoadingProgress.finish();
    };
    audioEl.addEventListener('loadeddata', finishProgress, { once: true });
    audioEl.addEventListener('error', finishProgress, { once: true });
    ctxHelper.registerCleanup(finishProgress);

    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioContextClass();
      ctxHelper.setAudioContext(audioCtx);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      const source = audioCtx.createMediaElementSource(audioEl);
      source.connect(analyser);
      analyser.connect(audioCtx.destination);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      const cCtx = canvas.getContext('2d');

      const draw = () => {
        if (!document.getElementById('mp-audio-visualizer')) return;
        requestAnimationFrame(draw);
        analyser.getByteFrequencyData(dataArray);
        cCtx.clearRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * 0.78;
        let x = 4;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 255;
          const barHeight = Math.max(4, v * (canvas.height - 12));
          const grad = cCtx.createLinearGradient(0, canvas.height - barHeight, 0, canvas.height);
          grad.addColorStop(0, '#38bdf8');
          grad.addColorStop(1, '#a855f7');
          cCtx.fillStyle = grad;
          cCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
          x += canvas.width / bufferLength;
        }
      };
      audioEl.addEventListener('play', () => {
        if (audioCtx.state === 'suspended') audioCtx.resume();
      });
      draw();
    } catch (_) {}
  },
});

// =============================================================
// 3. 画像プラグイン（全画像対応・1.0〜5.0倍ズーム＆上下左右パン移動）
// =============================================================
registerMediaPlugin({
  id: 'image',
  label: '画像・イラスト',
  icon: 'fa-solid fa-image',
  color: '#ec4899',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return m.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico)$/.test(n);
  },
  render: (file, container, ctxHelper) => {
    container.innerHTML = `
      <div id="mp-img-viewport" style="position: relative; width: 100%; height: 100%; overflow: hidden; display: flex; align-items: center; justify-content: center; touch-action: none; overscroll-behavior: none; cursor: zoom-in;">
        <img
          id="mp-image-el"
          src="${escapeHtml(file.streamUrl)}"
          alt="${escapeHtml(file.name)}"
          draggable="false"
          style="max-width: 94%; max-height: 86%; object-fit: contain; border-radius: 6px; transform-origin: center center; will-change: transform; pointer-events: none; user-select: none;"
        />

        <div class="mp-floating-toolbar" onclick="event.stopPropagation()">
          <button id="mp-img-zoom-out" type="button" class="button is-small is-dark" title="縮小">
            <span class="icon is-small"><i class="fa-solid fa-magnifying-glass-minus"></i></span>
          </button>
          <span id="mp-img-zoom-label" class="tag is-dark has-text-weight-bold" style="min-width: 58px; justify-content: center;">100%</span>
          <button id="mp-img-zoom-in" type="button" class="button is-small is-dark" title="拡大">
            <span class="icon is-small"><i class="fa-solid fa-magnifying-glass-plus"></i></span>
          </button>
          <button id="mp-img-zoom-reset" type="button" class="button is-small is-info" title="元のサイズ・位置に戻す">
            <span class="icon is-small"><i class="fa-solid fa-rotate-left"></i></span>
            <span>リセット</span>
          </button>
        </div>
      </div>
    `;

    const viewport = document.getElementById('mp-img-viewport');
    const img = document.getElementById('mp-image-el');
    const zoomInBtn = document.getElementById('mp-img-zoom-in');
    const zoomOutBtn = document.getElementById('mp-img-zoom-out');
    const resetBtn = document.getElementById('mp-img-zoom-reset');
    const zoomLabel = document.getElementById('mp-img-zoom-label');

    if (!viewport || !img) return;

    let scale = 1;
    let tx = 0;
    let ty = 0;
    const MIN_SCALE = 1;
    const MAX_SCALE = 5;

    const applyTransform = (animate = false) => {
      if (scale <= 1.001) {
        scale = 1;
        tx = 0;
        ty = 0;
      }
      img.style.transition = animate ? 'transform 0.18s ease-out' : 'none';
      img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
      viewport.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
      if (zoomLabel) zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    };

    const setScale = (nextScale, animate = true) => {
      scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
      applyTransform(animate);
    };

    if (zoomInBtn) zoomInBtn.addEventListener('click', () => setScale(scale + 0.5, true));
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => setScale(scale - 0.5, true));
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        scale = 1;
        tx = 0;
        ty = 0;
        applyTransform(true);
      });
    }

    // ダブルクリックで拡大/リセット切替
    viewport.addEventListener('dblclick', (e) => {
      if (e.target.closest('.mp-floating-toolbar')) return;
      e.preventDefault();
      if (scale > 1) {
        scale = 1;
        tx = 0;
        ty = 0;
      } else {
        scale = 2.5;
      }
      applyTransform(true);
    });

    // マウスホイールでズーム（背面スクロール防止）
    viewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.deltaY < 0 ? 0.3 : -0.3;
        setScale(scale + delta, false);
      },
      { passive: false }
    );

    // PCマウスドラッグによる上下左右パン移動
    let isMouseDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;

    viewport.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (scale <= 1) return;
      isMouseDragging = true;
      dragStartX = e.clientX - tx;
      dragStartY = e.clientY - ty;
      viewport.style.cursor = 'grabbing';
    });

    const onWindowMouseMove = (e) => {
      if (!isMouseDragging) return;
      tx = e.clientX - dragStartX;
      ty = e.clientY - dragStartY;
      applyTransform(false);
    };

    const onWindowMouseUp = () => {
      if (!isMouseDragging) return;
      isMouseDragging = false;
      viewport.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    ctxHelper.registerCleanup(() => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    });

    // スマホ・タブレット：1本指パン移動＆2本指ピンチズーム（背面スクロール完全ブロック）
    let touchMode = 'none'; // 'pan' | 'pinch'
    let touchStartX = 0;
    let touchStartY = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let lastTapTime = 0;

    const getTouchDistance = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    viewport.addEventListener(
      'touchstart',
      (e) => {
        if (e.target.closest('.mp-floating-toolbar')) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.touches.length === 1) {
          const now = Date.now();
          if (now - lastTapTime < 280) {
            if (scale > 1) {
              scale = 1;
              tx = 0;
              ty = 0;
            } else {
              scale = 2.5;
            }
            applyTransform(true);
            lastTapTime = 0;
            return;
          }
          lastTapTime = now;

          touchMode = 'pan';
          touchStartX = e.touches[0].clientX - tx;
          touchStartY = e.touches[0].clientY - ty;
        } else if (e.touches.length === 2) {
          touchMode = 'pinch';
          pinchStartDist = getTouchDistance(e.touches[0], e.touches[1]);
          pinchStartScale = scale;
        }
      },
      { passive: false }
    );

    viewport.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (touchMode === 'pan' && e.touches.length === 1 && scale > 1) {
          tx = e.touches[0].clientX - touchStartX;
          ty = e.touches[0].clientY - touchStartY;
          applyTransform(false);
        } else if (touchMode === 'pinch' && e.touches.length === 2 && pinchStartDist > 0) {
          const dist = getTouchDistance(e.touches[0], e.touches[1]);
          setScale(pinchStartScale * (dist / pinchStartDist), false);
        }
      },
      { passive: false }
    );

    viewport.addEventListener(
      'touchend',
      (e) => {
        if (e.touches.length === 0) {
          touchMode = 'none';
        } else if (e.touches.length === 1) {
          touchMode = 'pan';
          touchStartX = e.touches[0].clientX - tx;
          touchStartY = e.touches[0].clientY - ty;
        }
      },
      { passive: false }
    );
  },
});

// =============================================================
// 4. 3Dモデルプラグイン（STL / 3MF ビューア - Three.js）
// =============================================================
registerMediaPlugin({
  id: '3d',
  label: '3Dモデル',
  icon: 'fa-solid fa-cube',
  color: '#06b6d4',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return (
      n.endsWith('.stl') ||
      n.endsWith('.3mf') ||
      m.includes('stl') ||
      m.includes('3mf') ||
      m === 'application/sla'
    );
  },
  render: async (file, container, ctxHelper) => {
    if (!window.THREE) {
      container.innerHTML = `<p class="has-text-danger p-4">3D表示ライブラリの読み込みに失敗しました。ページを再読み込みしてください。</p>`;
      return;
    }

    container.innerHTML = `
      <div id="mp-3d-wrapper" class="mp-3d-wrapper">
        <div id="mp-3d-loading" style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; z-index: 5;">
          <span class="icon is-large has-text-info"><i class="fa-solid fa-cube fa-spin fa-2x"></i></span>
          <p class="is-size-7 has-text-grey-light mt-2">3Dモデルデータを解析しています...</p>
        </div>

        <div class="mp-floating-toolbar" onclick="event.stopPropagation()">
          <button id="mp-3d-autorotate-btn" type="button" class="button is-small is-info" title="自動回転のON/OFF">
            <span class="icon is-small"><i class="fa-solid fa-arrows-rotate"></i></span>
            <span>自動回転: ON</span>
          </button>
          <button id="mp-3d-wire-btn" type="button" class="button is-small is-dark" title="ワイヤーフレーム表示切替">
            <span class="icon is-small"><i class="fa-solid fa-border-all"></i></span>
            <span>ワイヤー</span>
          </button>
          <button id="mp-3d-grid-btn" type="button" class="button is-small is-info" title="グリッド床の表示切替">
            <span class="icon is-small"><i class="fa-solid fa-table-cells"></i></span>
            <span>グリッド</span>
          </button>
          <button id="mp-3d-reset-btn" type="button" class="button is-small is-dark" title="カメラ視点をリセット">
            <span class="icon is-small"><i class="fa-solid fa-crosshairs"></i></span>
            <span>視点リセット</span>
          </button>
        </div>
      </div>
    `;

    const wrapper = document.getElementById('mp-3d-wrapper');
    const loadingEl = document.getElementById('mp-3d-loading');
    const abortController = new AbortController();
    let isDisposed = false;
    ctxHelper.registerCleanup(() => {
      isDisposed = true;
      abortController.abort();
    });
    if (!wrapper) return;

    try {
      const res = await fetch(file.streamUrl, { signal: abortController.signal });
      if (isDisposed) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await res.arrayBuffer();

      const width = wrapper.clientWidth || 640;
      const height = wrapper.clientHeight || 480;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b1220);

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 1000);
      camera.position.set(4.2, 3.2, 4.8);

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputEncoding = THREE.sRGBEncoding;
      wrapper.appendChild(renderer.domElement);

      // ライティング設定（立体感がはっきり出る3点照明＋環境光）
      const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.85);
      scene.add(hemiLight);

      const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.9);
      dirLight1.position.set(5, 8, 6);
      scene.add(dirLight1);

      const dirLight2 = new THREE.DirectionalLight(0x7dd3fc, 0.45);
      dirLight2.position.set(-6, -3, -5);
      scene.add(dirLight2);

      // グリッド床
      const gridHelper = new THREE.GridHelper(8, 16, 0x38bdf8, 0x1e293b);
      scene.add(gridHelper);

      // モデルのパース（STL / 3MF）
      const nameLower = (file.name || '').toLowerCase();
      let targetObject = null;
      const meshes = [];

      if (nameLower.endsWith('.3mf') || (file.mimeType || '').toLowerCase().includes('3mf')) {
        const ThreeMFLoaderClass = THREE.ThreeMFLoader || THREE['3MFLoader'];
        if (!ThreeMFLoaderClass) throw new Error('3MFLoaderが読み込まれていません');
        const loader = new ThreeMFLoaderClass();
        targetObject = loader.parse(buffer);
        targetObject.traverse((child) => {
          if (child.isMesh) {
            if (!child.material) {
              child.material = new THREE.MeshStandardMaterial({
                color: 0x38bdf8,
                metalness: 0.15,
                roughness: 0.45,
              });
            }
            meshes.push(child);
          }
        });
      } else {
        if (!THREE.STLLoader) throw new Error('STLLoaderが読み込まれていません');
        const loader = new THREE.STLLoader();
        const geometry = loader.parse(buffer);
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          metalness: 0.18,
          roughness: 0.42,
        });
        const mesh = new THREE.Mesh(geometry, material);
        meshes.push(mesh);
        targetObject = mesh;
      }

      // バウンディングボックス計算＆中央配置・正規化スケーリング
      const box = new THREE.Box3().setFromObject(targetObject);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const normScale = 3.6 / maxDim;

      const pivot = new THREE.Group();
      targetObject.position.set(-center.x, -center.y, -center.z);
      pivot.add(targetObject);
      pivot.scale.setScalar(normScale);
      // 底面がグリッド床（y=0）付近に接地するよう調整
      pivot.position.y = (size.y * normScale) / 2;
      scene.add(pivot);

      if (loadingEl) loadingEl.remove();

      // OrbitControls（マウス＆タッチの回転・ズーム・平行移動）
      const controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.target.set(0, (size.y * normScale) / 2, 0);
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.8;
      controls.update();

      // ツールバー制御
      const autoRotBtn = document.getElementById('mp-3d-autorotate-btn');
      const wireBtn = document.getElementById('mp-3d-wire-btn');
      const gridBtn = document.getElementById('mp-3d-grid-btn');
      const resetBtn = document.getElementById('mp-3d-reset-btn');

      if (autoRotBtn) {
        autoRotBtn.addEventListener('click', () => {
          controls.autoRotate = !controls.autoRotate;
          autoRotBtn.classList.toggle('is-info', controls.autoRotate);
          autoRotBtn.classList.toggle('is-dark', !controls.autoRotate);
          autoRotBtn.innerHTML = controls.autoRotate
            ? '<span class="icon is-small"><i class="fa-solid fa-arrows-rotate"></i></span><span>自動回転: ON</span>'
            : '<span class="icon is-small"><i class="fa-solid fa-arrows-rotate"></i></span><span>自動回転: OFF</span>';
        });
      }

      let isWireframe = false;
      if (wireBtn) {
        wireBtn.addEventListener('click', () => {
          isWireframe = !isWireframe;
          wireBtn.classList.toggle('is-info', isWireframe);
          wireBtn.classList.toggle('is-dark', !isWireframe);
          meshes.forEach((m) => {
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => (mat.wireframe = isWireframe));
            } else if (m.material) {
              m.material.wireframe = isWireframe;
            }
          });
        });
      }

      if (gridBtn) {
        gridBtn.addEventListener('click', () => {
          gridHelper.visible = !gridHelper.visible;
          gridBtn.classList.toggle('is-info', gridHelper.visible);
          gridBtn.classList.toggle('is-dark', !gridHelper.visible);
        });
      }

      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          camera.position.set(4.2, 3.2, 4.8);
          controls.target.set(0, (size.y * normScale) / 2, 0);
          controls.update();
        });
      }

      // リサイズ追従
      const handleResize = () => {
        if (!wrapper || !renderer) return;
        const w = wrapper.clientWidth;
        const h = wrapper.clientHeight;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      };
      window.addEventListener('resize', handleResize);
      let resizeObserver = null;
      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(wrapper);
      }

      let animId = null;
      let disposed = false;
      const animate = () => {
        if (disposed) return;
        animId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      ctxHelper.registerCleanup(() => {
        disposed = true;
        if (animId) cancelAnimationFrame(animId);
        window.removeEventListener('resize', handleResize);
        if (resizeObserver) resizeObserver.disconnect();
        controls.dispose();
        meshes.forEach((m) => {
          if (m.geometry) m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else if (m.material) {
            m.material.dispose();
          }
        });
        renderer.dispose();
      });
    } catch (err) {
      container.innerHTML = `
        <div class="has-text-centered p-5" style="max-width: 440px;">
          <span class="icon is-large has-text-danger mb-2"><i class="fa-solid fa-triangle-exclamation fa-2x"></i></span>
          <h4 class="title is-5 has-text-white mb-2">3Dモデルの読み込みに失敗しました</h4>
          <p class="is-size-7 has-text-grey-light">${escapeHtml(err.message || 'ファイル形式を確認してください')}</p>
        </div>
      `;
    }
  },
});

// =============================================================
// 5. スライド・パワポ・PDF プラグイン
// =============================================================
registerMediaPlugin({
  id: 'slides',
  label: 'スライド・資料',
  icon: 'fa-solid fa-display',
  color: '#f59e0b',
  match: (f) => {
    const m = f.mimeType || '';
    const n = (f.name || '').toLowerCase();
    return (
      m === 'application/pdf' ||
      m === 'application/vnd.google-apps.presentation' ||
      m === 'application/vnd.google-apps.document' ||
      m.includes('presentationml') ||
      m.includes('ms-powerpoint') ||
      n.endsWith('.pdf') ||
      n.endsWith('.pptx') ||
      n.endsWith('.ppt')
    );
  },
  render: (file, container) => {
    const mime = file.mimeType || '';
    const nameLower = (file.name || '').toLowerCase();
    const isGoogleSlides = mime === 'application/vnd.google-apps.presentation';
    const isPptx =
      mime.includes('presentationml') ||
      mime.includes('ms-powerpoint') ||
      nameLower.endsWith('.pptx') ||
      nameLower.endsWith('.ppt');

    if (isGoogleSlides && file.id) {
      const embedUrl = `https://docs.google.com/presentation/d/${encodeURIComponent(file.id)}/embed?start=false&loop=false&delayms=3000`;
      container.innerHTML = `
        <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #0f172a; overflow: hidden;">
          <iframe
            src="${escapeHtml(embedUrl)}"
            style="width: 100%; height: 100%; border: none; background: #000;"
            allowfullscreen="true"
            mozallowfullscreen="true"
            webkitallowfullscreen="true"
            title="${escapeHtml(file.name)}"
          ></iframe>
        </div>
      `;
      return;
    }

    if (isPptx && file.id) {
      const previewUrl = `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview`;
      container.innerHTML = `
        <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #0f172a; overflow: hidden;">
          <iframe
            src="${escapeHtml(previewUrl)}"
            style="width: 100%; height: 100%; border: none; background: #1e293b;"
            allowfullscreen="true"
            title="${escapeHtml(file.name)}"
          ></iframe>
        </div>
      `;
      return;
    }

    const pdfUrl = `${file.streamUrl}&exportPdf=1#toolbar=0&navpanes=0&view=Fit`;
    container.innerHTML = `
      <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #0f172a; overflow: hidden;">
        <iframe
          src="${escapeHtml(pdfUrl)}"
          style="width: 100%; height: 100%; border: none; background: #1e293b;"
          title="${escapeHtml(file.name)}"
        ></iframe>
      </div>
    `;
  },
});

// =============================================================
// 6. HTML・Web作品プラグイン（サンドボックス隔離実行）
// =============================================================
registerMediaPlugin({
  id: 'html',
  label: 'HTML・Web作品',
  icon: 'fa-solid fa-code',
  color: '#10b981',
  match: (f) => {
    const m = f.mimeType || '';
    const n = (f.name || '').toLowerCase();
    return m === 'text/html' || n.endsWith('.html') || n.endsWith('.htm');
  },
  render: async (file, container, ctxHelper) => {
    const abortController = new AbortController();
    ctxHelper.registerCleanup(() => abortController.abort());
    try {
      const res = await fetch(file.streamUrl, { signal: abortController.signal });
      const htmlText = await res.text();
      container.innerHTML = `
        <div style="width: 100%; height: 100%; background: #ffffff; overflow: hidden; display: flex; flex-direction: column;">
          <div style="background: #1e293b; color: #94a3b8; font-size: 0.75rem; padding: 0.35rem 0.75rem; display: flex; justify-content: space-between; align-items: center;">
            <span><i class="fa-solid fa-shield-halved has-text-success mr-1"></i>サンドボックス安全モードでHTML作品を実行中</span>
            <span>${escapeHtml(file.name)}</span>
          </div>
          <iframe
            id="mp-html-sandbox"
            sandbox="allow-scripts"
            style="width: 100%; flex: 1 1 auto; border: none; background: #ffffff;"
            title="${escapeHtml(file.name)}"
          ></iframe>
        </div>
      `;
      const iframe = document.getElementById('mp-html-sandbox');
      if (iframe) {
        iframe.srcdoc = htmlText;
      }
    } catch (e) {
      container.innerHTML = `<p class="has-text-danger">HTML作品の読み込みに失敗しました。</p>`;
    }
  },
});

// =============================================================
// 7. フォールバック汎用プラグイン
// =============================================================
registerMediaPlugin({
  id: 'other',
  label: 'その他ファイル',
  icon: 'fa-solid fa-file',
  color: '#64748b',
  match: () => true,
  render: (file, container) => {
    container.innerHTML = `
      <div class="has-text-centered p-5" style="max-width: 440px;">
        <span class="icon is-large has-text-grey-light mb-3"><i class="fa-solid fa-file-lines fa-3x"></i></span>
        <h4 class="title is-5 has-text-white mb-2">${escapeHtml(file.name)}</h4>
        <p class="is-size-7 has-text-grey-light mb-4">
          このファイル形式（${escapeHtml(file.mimeType)}）はブラウザ内プレビューに未対応です。
        </p>
        ${
          MediaPlayerRegistry.allowDownload
            ? `<a href="${escapeHtml(file.streamUrl)}&download=1" class="button is-info">
                <span class="icon"><i class="fa-solid fa-download"></i></span>
                <span>ファイルをダウンロード</span>
              </a>`
            : ''
        }
      </div>
    `;
  },
});
// =============================================================
// 作品詳細ページ テンプレート定義＆表操作共通スクリプト
// （admin.js / portal-works.js 共通）
// =============================================================

const WORK_PAGE_TEMPLATES = {
  standard: {
    label: '1. 標準紹介ページ（バランス型）',
    icon: 'fa-solid fa-file-lines',
    html: `
      <h2>作品について</h2>
      <p>この作品の概要や制作したきっかけをここに記入します。</p>
      <h2>主な機能・見どころ</h2>
      <ul>
        <li>機能・特徴 1：具体的なポイントを記載</li>
        <li>機能・特徴 2：こだわったUIや演出など</li>
        <li>機能・特徴 3：工夫したアルゴリズムや仕組み</li>
      </ul>
      <h2>使い方・遊び方</h2>
      <ol>
        <li>「作品を開く」ボタンからページにアクセスします。</li>
        <li>画面の案内に従って操作してください。</li>
      </ol>
      <h2>今後のアップデート予定</h2>
      <p>追加予定の機能や改善したい点があれば記入してください。</p>
    `,
  },
  game: {
    label: '2. ゲーム・インタラクティブ作品用',
    icon: 'fa-solid fa-gamepad',
    html: `
      <h2>ストーリー・ゲーム概要</h2>
      <p>ゲームの世界観やクリア条件、ジャンルなどを紹介します。</p>
      <h2>操作方法</h2>
      <table>
        <thead>
          <tr><th>キー / 操作</th><th>アクション</th></tr>
        </thead>
        <tbody>
          <tr><td>WASD / 矢印キー</td><td>移動</td></tr>
          <tr><td>スペースキー / クリック</td><td>ジャンプ・決定・攻撃</td></tr>
          <tr><td>Esc / Pキー</td><td>ポーズメニュー</td></tr>
        </tbody>
      </table>
      <h2>動作環境・使用エンジン</h2>
      <ul>
        <li>使用ツール・言語：Unity / C# / JavaScript など</li>
        <li>推奨ブラウザ・OS：PC（Chrome / Edge 最新版）</li>
      </ul>
      <h2>制作者からの攻略アドバイス</h2>
      <blockquote>序盤はアイテムを集めながら進むのがおすすめです！</blockquote>
    `,
  },
  web: {
    label: '3. Webアプリ・便利ツール紹介用',
    icon: 'fa-solid fa-globe',
    html: `
      <h2>ツール概要・解決できる課題</h2>
      <p>このWebアプリ・ツールがどんな場面で役立つかを説明します。</p>
      <h2>主要機能一覧</h2>
      <ul>
        <li><strong>機能A：</strong>説明テキスト</li>
        <li><strong>機能B：</strong>説明テキスト</li>
        <li><strong>機能C：</strong>説明テキスト</li>
      </ul>
      <h2>使用技術スタック</h2>
      <table>
        <thead>
          <tr><th>領域</th><th>使用技術</th></tr>
        </thead>
        <tbody>
          <tr><td>フロントエンド</td><td>HTML / CSS / JavaScript</td></tr>
          <tr><td>バックエンド / API</td><td>Cloudflare Workers / Python など</td></tr>
        </tbody>
      </table>
    `,
  },
  tech: {
    label: '4. 技術解説・制作レポート用',
    icon: 'fa-solid fa-microchip',
    html: `
      <h2>制作の目的・背景</h2>
      <p>なぜこのテーマに取り組んだのか、研究・開発の背景をまとめます。</p>
      <h2>システム構成・仕組み</h2>
      <p>全体の処理の流れや使用したライブラリ・ハードウェア構成を解説します。</p>
      <h2>技術的に工夫した点</h2>
      <ul>
        <li>処理速度やメモリ効率の改善ポイント</li>
        <li>エラー処理やセキュリティ対策</li>
      </ul>
      <h2>苦労した点と解決策</h2>
      <blockquote>開発中に直面したバグや課題と、それをどう乗り越えたかを記録します。</blockquote>
    `,
  },
  simple: {
    label: '5. シンプル（自由記述・白紙ベース）',
    icon: 'fa-solid fa-align-left',
    html: `
      <h2>作品紹介</h2>
      <p>ここに自由なレイアウトで作品の説明を記入してください。</p>
    `,
  },
  music: {
    label: '6. 軽音楽・演奏動画用',
    icon: 'fa-solid fa-music',
    html: `
      <h2>楽曲・バンド紹介</h2>
      <p>演奏した楽曲名・オリジナル曲のテーマや、バンド・ユニットの紹介を記入します。</p>
      <h2>参考にした動画（楽器・パート別）</h2>
      <table>
        <thead>
          <tr><th>楽器・パート</th><th>参考動画（URL・タイトル）</th></tr>
        </thead>
        <tbody>
          <tr><td>ギター（Gt.）</td><td>動画URLや参考にしたポイントを記入</td></tr>
          <tr><td>ベース（Ba.）</td><td>動画URLや参考にしたポイントを記入</td></tr>
          <tr><td>ドラム（Dr.）</td><td>動画URLや参考にしたポイントを記入</td></tr>
        </tbody>
      </table>
      <h2>演奏・音作りのこだわりポイント</h2>
      <ul>
        <li>エフェクター・アンプ設定や機材の工夫</li>
        <li>原曲からアレンジした箇所や聴いてほしいポイント</li>
      </ul>
      <h2>メンバーからのコメント</h2>
      <blockquote>練習で意識した点や、聴いてくれる人へのメッセージをどうぞ！</blockquote>
    `,
  },
    custom_7: {
    label: '7. 大会ランキング',
    icon: 'fa-solid fa-trophy',
    html: `
      <h2>結果</h2>
      <table>
        <thead>
          <tr><th>順位</th><th>名前</th><th>スコア</th></tr>
        </thead>
        <tbody>
          <tr><td>１位</td><td>〇〇</td><td>100</td></tr>
          <tr><td>２位</td><td>〇〇</td><td>90</td></tr>
          <tr><td>3位</td><td>〇〇</td><td>80</td></tr>
        </tbody>
      </table>
      <blockquote>よく頑張りました！！</blockquote>
    `,
  },
};

// ================= リッチエディタ共通：表の挿入・行/列の増減 =================
function insertRichTable(editorId) {
  RichEditorCommon.insertTable(editorId, 3, 2);
}

function getSelectedRichTableCell(editorId) {
  const editor = document.getElementById(editorId);
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (node && node.nodeType === Node.TEXT_NODE) {
    node = node.parentNode;
  }
  if (!node || !editor.contains(node)) return null;

  const cell = node.closest('td, th');
  const row = cell ? cell.closest('tr') : null;
  const table = row ? row.closest('table') : null;
  if (!cell || !row || !table || !editor.contains(table)) return null;

  return { cell, row, table };
}

function addRichTableRow(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colCount = target.row.cells.length;
  const newRow = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.textContent = '詳細を記入';
    newRow.appendChild(td);
  }

  if (target.row.parentElement && target.row.parentElement.tagName === 'THEAD') {
    const tbody = target.table.querySelector('tbody');
    if (tbody) {
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      target.table.appendChild(newRow);
    }
  } else {
    target.row.after(newRow);
  }
}

function addRichTableCol(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  target.table.querySelectorAll('tr').forEach((tr) => {
    const isHeader =
      (tr.parentElement && tr.parentElement.tagName === 'THEAD') || Boolean(tr.querySelector('th'));
    const newCell = document.createElement(isHeader ? 'th' : 'td');
    newCell.textContent = isHeader ? '見出し' : '内容';

    const refCell = tr.cells[colIdx];
    if (refCell) {
      refCell.after(newCell);
    } else {
      tr.appendChild(newCell);
    }
  });
}

function removeRichTableRow(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('削除したい行のマスをクリックしてから押してください', 'info');
    return;
  }

  if (target.table.querySelectorAll('tr').length <= 1) {
    target.table.remove();
    return;
  }
  target.row.remove();
}

function removeRichTableCol(editorId) {
  const target = getSelectedRichTableCell(editorId);
  if (!target) {
    showToast('削除したい列のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  if (target.row.cells.length <= 1) {
    target.table.remove();
    return;
  }

  target.table.querySelectorAll('tr').forEach((tr) => {
    if (tr.cells[colIdx]) {
      tr.cells[colIdx].remove();
    }
  });
}
