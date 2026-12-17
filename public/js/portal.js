// =============================================================
// ポータル共通認証ガード・ハンバーガーメニュー・ユーティリティ（portal-auth.js）
// =============================================================

/**
 * ポータルページの認証状態を確認する
 * @param {Object} options
 * @param {boolean} options.inlineLock trueなら同一ページ内のロック画面を表示、falseなら/portalへリダイレクト
 */
async function requirePortalAuth(options = { inlineLock: false }) {
  const hasPlatformAccessTicket = new URLSearchParams(window.location.hash.slice(1)).has('platform-access');
  try {
    await window.exchangePlatformAccessTicket?.();
    const res = await memberFetch('/api/site-status');
    const status = await res.json();
    if (status.authorized) {
      if (status.token && !siteToken) {
        siteToken = status.token;
        sessionStorage.setItem(window.tenantStorageKey('it_club_site_token'), siteToken);
      }
      renderPortalShell();
      return true;
    }
  } catch (error) {
    if (hasPlatformAccessTicket) {
      showToast(error.message || '管理者アクセスを開始できませんでした。', 'error');
    }
  }

  if (options.inlineLock) {
    document.getElementById('site-lock-screen')?.classList.remove('hidden');
    return false;
  }

  const redirectTo = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.replace(window.tenantPath(`/portal/?redirect=${redirectTo}`));
  return false;
}

// 共通ナビバー・左スライドハンバーガーメニュー・フッターを描画
// 共通ナビバー（common.jsの統一機能を使用）＆フッターを描画
function renderPortalShell() {
  let cachedObj = {};
  try {
    const cached = localStorage.getItem(SITE_BRANDING_CACHE_KEY);
    if (cached) cachedObj = JSON.parse(cached);
  } catch (_) {}

  const settings = Object.assign({}, cachedObj, (appData && appData.settings) || {});

  if (typeof renderUnifiedSiteNavbar === 'function') {
    renderUnifiedSiteNavbar(settings);
  }

  const footerHost = document.getElementById('portal-footer-host');
  if (footerHost) {
    footerHost.innerHTML = `
      <footer class="footer py-5">
        <div class="content has-text-centered">
          <div class="gemini-badge mb-2">
            <span class="icon gemini-sparkle"><i class="fa-solid fa-wand-magic-sparkles"></i></span>
            <span>Built with Gemini</span>
          </div>
          <p class="is-size-7 has-text-grey mt-1">&copy; 情報技術部50期部員</p>
          <p class="is-size-7 has-text-grey mt-1 mb-0" data-app-version></p>
        </div>
      </footer>
    `;
  }

  if (Object.keys(settings).length > 0 && typeof applySiteBrandingAndTheme === 'function') {
    applySiteBrandingAndTheme(settings);
  }
}

function revealPortalApp() {
  const app = document.getElementById('main-app-container');
  if (!app || !app.classList.contains('hidden')) return;
  app.classList.add('portal-app-entering');
  app.classList.remove('hidden');
  app.setAttribute('aria-busy', 'false');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => app.classList.remove('portal-app-entering'));
  });
}

// 共通データ取得（ブランディングキャッシュ同期付き）
async function fetchPortalPublicData() {
  const res = await memberFetch('/api/public-data');
  if (!res.ok) return null;
  appData = await res.json();
  const s = appData.settings || {};
  if (typeof applySiteBrandingAndTheme === 'function') {
    applySiteBrandingAndTheme(s);
    try {
      localStorage.setItem(SITE_BRANDING_CACHE_KEY, JSON.stringify(s));
    } catch (_) {}
  }
  return appData;
}

// ヒーロー背景スタイル適用
function applyHeroDesign(settings = {}, elementId = 'main-hero-section') {
  const hero = document.getElementById(elementId);
  if (!hero) return;

  const mode = settings.hero_bg_mode || 'default';
  const color = settings.hero_bg_color || '#0ea5e9';
  const image = settings.hero_bg_image || '';

  hero.classList.remove('is-default-theme', 'has-bg-image');
  hero.style.background = '';
  hero.style.backgroundImage = '';

  if (mode === 'color') {
    hero.style.background = color;
  } else if (mode === 'image' && image) {
    hero.classList.add('has-bg-image');
    hero.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
  } else {
    hero.style.background = getConfiguredHeroBackgroundStyle(settings);
  }
}

// リッチテキストサニタイズ＆URL自動リンク化
function formatRichContent(rawHtml) {
  if (!rawHtml) return '詳細本文はありません。';
  const template = document.createElement('template');
  template.innerHTML = rawHtml;

  const allowedTags = new Set([
    'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE',
    'H2', 'H3', 'H4', 'HR',
    'BR', 'P', 'DIV', 'SPAN', 'FONT', 'UL', 'OL', 'LI',
    'A', 'IMG', 'IFRAME', 'BLOCKQUOTE', 'CODE', 'PRE',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'
  ]);

  function sanitizeNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent;
      const urlRegex = /(https?:\/\/[^\s<>"'）)」』】]+)/g;
      if (!urlRegex.test(text)) return;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      text.replace(urlRegex, (match, url, offset) => {
        if (offset > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, offset)));
        }
        const a = document.createElement('a');
        a.href = url;
        a.textContent = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        frag.appendChild(a);
        lastIdx = offset + match.length;
      });
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode.replaceChild(frag, node);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      node.remove();
      return;
    }

    const tag = node.tagName;
    if (!allowedTags.has(tag)) {
      const textNode = document.createTextNode(node.textContent);
      node.parentNode.replaceChild(textNode, node);
      return;
    }

    if (tag === 'IFRAME') {
      const src = (node.getAttribute('src') || '').trim();
      const width = node.getAttribute('width') || '100%';
      const height = node.getAttribute('height') || '420';
      while (node.attributes.length > 0) {
        node.removeAttribute(node.attributes[0].name);
      }
      if (/^https:\/\//i.test(src)) {
        node.setAttribute('src', src);
        node.setAttribute('width', width);
        node.setAttribute('height', height);
        node.setAttribute('frameborder', '0');
        node.setAttribute('allowfullscreen', 'true');
        node.setAttribute('loading', 'lazy');
      } else {
        node.remove();
      }
      return;
    }

    if (tag === 'IMG') {
      const src = (node.getAttribute('src') || '').trim();
      const alt = (node.getAttribute('alt') || '作品画像').trim();
      while (node.attributes.length > 0) {
        node.removeAttribute(node.attributes[0].name);
      }
      if (/^(https:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(src)) {
        node.setAttribute('src', src);
        node.setAttribute('alt', alt);
        node.setAttribute('loading', 'lazy');
      } else {
        node.remove();
      }
      return;
    }

    const color = node.style ? node.style.color : '';
    const fontColorAttr = tag === 'FONT' ? node.getAttribute('color') : '';
    const hrefAttr = tag === 'A' ? node.getAttribute('href') : '';

    while (node.attributes.length > 0) {
      node.removeAttribute(node.attributes[0].name);
    }

    if (color) node.style.color = color;
    if (fontColorAttr) node.style.color = fontColorAttr;

    if (tag === 'A') {
      if (hrefAttr && /^https?:\/\//i.test(hrefAttr.trim())) {
        node.setAttribute('href', hrefAttr.trim());
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      } else {
        node.removeAttribute('href');
      }
      return;
    }

    Array.from(node.childNodes).forEach(sanitizeNode);
  }

  Array.from(template.content.childNodes).forEach(sanitizeNode);
  return template.innerHTML;
}
// =============================================================
// ポータルホーム専用スクリプト（/portal/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('site-lock-screen') ||
      !document.getElementById('main-app-container')) return;
  startPortalLoading();
  try {
    const ok = await requirePortalAuth({ inlineLock: true });
    if (ok) {
      await enterPortalHome();
    } else {
      finishPortalLoading();
    }
  } catch (error) {
    finishPortalLoading();
    showToast(error.message || 'ポータルを読み込めませんでした。', 'error');
  }
});

async function unlockSite() {
  const password = document.getElementById('site-password-input').value;
  const rememberMode = document.querySelector('input[name="remember-mode"]:checked')?.value || 'browser';

  let res;
  let data;
  try {
    res = await fetch('/api/site-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, rememberMode }),
    });
    data = await res.json();
  } catch (error) {
    const message = res && !res.ok
      ? `ログインAPIに接続できません（HTTP ${res.status}）。ページを再読み込みしてください。`
      : '通信に失敗しました。接続を確認して、もう一度お試しください。';
    document.getElementById('site-lock-error').classList.remove('hidden');
    showToast(message, 'error');
    return;
  }

  if (res.ok && data.success) {
    siteToken = data.token;
    if (rememberMode === 'browser' || rememberMode === 'ip') {
      localStorage.setItem(window.tenantStorageKey('it_club_site_token'), siteToken);
    } else {
      sessionStorage.setItem(window.tenantStorageKey('it_club_site_token'), siteToken);
    }
    document.getElementById('site-lock-error').classList.add('hidden');

    // サブページからリダイレクトされてきた場合は元のURLへ戻す
    const redirect = new URLSearchParams(window.location.search).get('redirect');
    if (redirect) {
      try {
        const redirectUrl = new URL(redirect, window.location.origin);
        const tenantPrefix = String(window.__PORTAL_TENANT_PREFIX__ || '').replace(/\/+$/, '');
        const isPortalPath =
          redirectUrl.origin === window.location.origin &&
          (redirectUrl.pathname === '/portal' ||
            redirectUrl.pathname.startsWith('/portal/') ||
            (tenantPrefix &&
              (redirectUrl.pathname === `${tenantPrefix}/portal` ||
                redirectUrl.pathname.startsWith(`${tenantPrefix}/portal/`))));
        if (isPortalPath) {
          window.location.replace(
            `${window.tenantPath(redirectUrl.pathname)}${redirectUrl.search}${redirectUrl.hash}`
          );
          return;
        }
      } catch (_) {
        // Ignore invalid redirect values and continue to the portal home.
      }
    }

    startPortalLoading();
    renderPortalShell();
    await enterPortalHome();
    showToast('ポータルに入室しました', 'success', 2500);
  } else if (res.status === 401) {
    document.getElementById('site-lock-error').classList.remove('hidden');
    showToast('部員用パスワードが正しくありません', 'error');
  } else {
    const message = data.message || `ログインに失敗しました（HTTP ${res.status}）。`;
    document.getElementById('site-lock-error').classList.remove('hidden');
    showToast(message, 'error');
  }
}

async function enterPortalHome() {
  const scheduleDataPromise = memberFetch('/api/schedule?limit=3')
    .then((res) => res.json())
    .catch((error) => ({ error }));
  let publicData;
  try {
    publicData = await fetchPortalPublicData();
    if (!publicData) throw new Error('ポータルのデータを取得できませんでした。再読み込みしてください。');
  } catch (error) {
    const loadError = document.getElementById('portal-load-error');
    if (loadError) {
      loadError.textContent = error.message || 'ポータルのデータを取得できませんでした。';
      loadError.classList.remove('hidden');
    }
    revealPortalApp();
    finishPortalLoading();
    return;
  }
  const s = appData.settings || {};
  document.getElementById('card-drive-link').href = s.drive_url || '#';
  document.getElementById('works-count-badge').textContent = (appData.works || []).length;

  applyHeroDesign(s);
  renderAnnouncements();
  renderSnsLinks();
  await loadHomeSchedule(scheduleDataPromise);

  // お知らせ共有URL（?news=ID または #news/ID）でのアクセス時は該当カードを自動展開＆スクロール
  const params = new URLSearchParams(window.location.search);
  const queryNewsId = params.get('news');
  const hashNewsMatch = (window.location.hash || '').match(/^#news\/(\d+)$/);
  const targetNewsId = queryNewsId ? Number(queryNewsId) : hashNewsMatch ? Number(hashNewsMatch[1]) : null;
  if (targetNewsId) {
    focusAnnouncementCard(targetNewsId);
  }

  document.getElementById('site-lock-screen')?.classList.add('hidden');
  revealPortalApp();
  finishPortalLoading();
}

function startPortalLoading() {
  window.siteLoadingProgress?.start();
}

function finishPortalLoading() {
  window.siteLoadingProgress?.finish();
}

function focusAnnouncementCard(newsId) {
  const card = document.getElementById(`news-card-${newsId}`);
  if (!card) return;
  card.classList.add('is-expanded', 'is-highlighted');
  setTimeout(() => {
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 120);
  setTimeout(() => {
    card.classList.remove('is-highlighted');
  }, 4000);
}

async function loadHomeSchedule(scheduleDataPromise) {
  const container = document.getElementById('schedule-list');
  if (!container) return;
  try {
    const data = await (scheduleDataPromise ||
      memberFetch('/api/schedule?limit=3').then((res) => res.json()));
    if (data.error) throw data.error;

    if (!data.schedules || data.schedules.length === 0) {
      container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在予定されている活動日程はありません（または未設定です）。</div></div>`;
      return;
    }

    const groups = new Map();
    data.schedules.forEach((item) => {
      const iso = normalizeIsoDate(item);
      if (!iso) return;
      if (!groups.has(iso)) groups.set(iso, []);
      groups.get(iso).push(item);
    });

    const dates = Array.from(groups.keys()).sort();
    if (dates.length === 0) {
      container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在予定されている活動日程はありません（または未設定です）。</div></div>`;
      return;
    }

    const scheduleMarkup = dates
      .map((iso, idx) => {
        const items = [...groups.get(iso)].sort((left, right) => {
          const leftAllDay = left.isAllDay || String(left.time || '').trim().startsWith('終日');
          const rightAllDay = right.isAllDay || String(right.time || '').trim().startsWith('終日');
          if (leftAllDay !== rightAllDay) return leftAllDay ? -1 : 1;
          const leftTime = parseEventTimeRange(left);
          const rightTime = parseEventTimeRange(right);
          if (leftTime.isTimed !== rightTime.isTimed) return leftTime.isTimed ? -1 : 1;
          if (leftTime.isTimed && rightTime.isTimed) return leftTime.startMin - rightTime.startMin;
          return 0;
        });
        const [year, month, day] = iso.split('-').map(Number);
        const date = new Date(year, month - 1, day);
        const dateLabel = `${month}月${day}日（${['日', '月', '火', '水', '木', '金', '土'][date.getDay()]}）`;
        const accent = items[0].color || items[0].sourceColor || '#0ea5e9';
        const previewItems = items.slice(0, 3).map((item) => {
          const extra = (item.extras || []).find((entry) => entry && String(entry.value || '').trim());
          const detail = extra ? `${extra.label}：${extra.value}` : item.title || '';
          const timeLabel = item.isAllDay ? '終日' : item.time || '時間未定';
          return `
            <span class="portal-schedule-stack-item">
              <span class="icon is-small"><i class="fa-regular fa-clock"></i></span>
              <span>${escapeHtml(timeLabel)}${detail ? ` ・ ${escapeHtml(detail)}` : ''}</span>
            </span>`;
        }).join('');
        const moreCount = items.length - 3;

        return `
          <div class="column is-4">
            <a class="portal-schedule-stack-link ${items.length > 1 ? 'has-multiple' : ''}" href="${window.tenantPath(`/portal/schedule/?date=${encodeURIComponent(iso)}`)}"
              aria-label="${escapeHtml(dateLabel)}の予定詳細を開く（${items.length}件）"
              style="--schedule-accent: ${escapeHtml(accent)};">
              <div class="portal-schedule-stack-card">
                <div class="is-flex is-justify-content-space-between is-align-items-center mb-2">
                  <span class="tag ${idx === 0 ? 'is-info' : 'is-light'}">${idx === 0 ? '次回活動' : '活動予定'}</span>
                  <span class="tag is-info is-light">${items.length}件</span>
                </div>
                <p class="title is-4 mb-2">${escapeHtml(dateLabel)}</p>
                <div class="portal-schedule-stack-items">${previewItems}</div>
                ${moreCount > 0 ? `<p class="is-size-7 has-text-grey mt-1">ほか ${moreCount} 件</p>` : ''}
                <p class="is-size-7 has-text-info has-text-weight-semibold mt-3 mb-0">タップしてこの日の詳細を見る <i class="fa-solid fa-arrow-right ml-1"></i></p>
              </div>
            </a>
          </div>`;
      })
      .join('');
    container.innerHTML = scheduleMarkup;
  } catch (e) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-danger is-light">予定の読み込みに失敗しました。</div></div>`;
  }
}

function isAnnouncementNew(createdAtStr, newDays) {
  if (!createdAtStr || newDays <= 0) return false;
  const normalized = String(createdAtStr).trim().replace(/\//g, '-');
  let createdDate = null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    createdDate = new Date(`${normalized}T00:00:00+09:00`);
  } else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(normalized)) {
    createdDate = new Date(`${normalized.replace(' ', 'T')}+09:00`);
  } else {
    createdDate = new Date(createdAtStr);
  }

  if (!createdDate || isNaN(createdDate.getTime())) return false;
  const diffMs = Date.now() - createdDate.getTime();
  const maxMs = newDays * 24 * 60 * 60 * 1000;
  return diffMs >= -3600000 && diffMs <= maxMs;
}

function renderAnnouncements() {
  const list = document.getElementById('announcement-list');
  if (!list) return;
  if (!appData.announcements || appData.announcements.length === 0) {
    list.innerHTML = '<p class="has-text-grey">現在お知らせはありません。</p>';
    return;
  }

  const rawDays = appData.settings?.news_new_days;
  const newDays = rawDays !== undefined && rawDays !== '' ? Math.max(0, parseInt(rawDays, 10) || 0) : 3;

  list.innerHTML = appData.announcements
    .map((item) => {
      const showNew = isAnnouncementNew(item.created_at, newDays);
      return `
    <div id="news-card-${item.id}" class="box news-card ${item.is_pinned ? 'is-pinned' : ''} mb-3" onclick="toggleAnnouncement(event, ${item.id})">
      <div class="level is-mobile mb-0">
        <div class="level-left" style="flex-shrink: 1; min-width: 0;">
          <div style="min-width: 0;">
            <p class="is-size-7 has-text-grey mb-1">
              ${
                item.is_pinned
                  ? '<span class="tag is-warning mr-2"><i class="fa-solid fa-thumbtack mr-1"></i>ピン留め</span>'
                  : ''
              }
              ${showNew ? '<span class="news-new-badge mr-2">NEW</span>' : ''}
              <span>${escapeHtml(item.created_at)}</span>
            </p>
            ${
              item.updated_at
                ? `<p class="is-size-7 has-text-grey mb-1">（編集日: ${escapeHtml(item.updated_at)}）</p>`
                : ''
            }
            <p class="title is-5 mb-1">${escapeHtml(item.title)}</p>
            <p class="subtitle is-6 has-text-grey mb-0">${escapeHtml(item.subtitle || '')}</p>
          </div>
        </div>
        <div class="level-right ml-3" style="flex-shrink: 0;">
          <span class="icon has-text-info news-chevron">
            <i class="fa-solid fa-chevron-down"></i>
          </span>
        </div>
      </div>
      <div class="news-detail-body work-detail-body" onclick="event.stopPropagation()">${formatRichContent(item.content)}</div>
    </div>`;
    })
    .join('');
}

function toggleAnnouncement(event, id) {
  if (event && event.target && event.target.closest('a, iframe')) return;
  const card = document.getElementById(`news-card-${id}`);
  if (card) card.classList.toggle('is-expanded');
}

function renderSnsLinks() {
  const container = document.getElementById('sns-links-section');
  const wrapper = document.getElementById('sns-links-wrapper');
  if (!container) return;

  const s = appData.settings || {};
  const showSnsSection =
    s.portal_show_sns === undefined ||
    s.portal_show_sns === null ||
    s.portal_show_sns === '' ||
    s.portal_show_sns === '1' ||
    s.portal_show_sns === 'true';

  const links = appData.snsLinks || [];
  if (!showSnsSection || links.length === 0) {
    container.innerHTML = '';
    if (wrapper) wrapper.classList.add('hidden');
    return;
  }
  if (wrapper) wrapper.classList.remove('hidden');

  container.innerHTML = links
    .map((item) => {
      const meta = detectSnsIcon(item.name, item.url);
      const safeUrl = ensureAbsoluteUrl(item.url);
      return `
        <div class="box sns-link-box mb-3" style="border-left-color: ${escapeHtml(meta.color)};">
          <div class="columns is-vcentered">
            <div class="column is-8">
              <div style="display: flex; align-items: flex-start; gap: 0.85rem; min-width: 0;">
                <span class="site-icon-wrapper ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
                  ${renderSiteIconHtml(meta, 'fa-lg', false)}
                </span>
                <div style="min-width: 0; flex: 1 1 auto;">
                  <h3 class="title is-4 mb-1">${escapeHtml(item.name)}</h3>
                  <p class="is-size-7 has-text-grey">${escapeHtml(item.url)}</p>
                </div>
              </div>
            </div>
            <div class="column is-4 has-text-right-tablet">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined sns-open-btn">
                <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                <span>リンクを開く</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

// Drive権限申請モーダル＆Googleアカウント自動取得
function openDriveModal() {
  openModal('drive-modal');
  initGoogleAutoFill();
}

function initGoogleAutoFill() {
  const clientId = (appData.settings?.google_client_id || '').trim();
  const box = document.getElementById('google-autofill-box');
  const container = document.getElementById('google-signin-btn-container');

  if (!clientId || typeof google === 'undefined' || !google.accounts) {
    box.classList.add('hidden');
    return;
  }

  box.classList.remove('hidden');
  container.innerHTML = '';
  google.accounts.id.initialize({
    client_id: clientId,
    callback: handleGoogleCredentialResponse,
  });
  google.accounts.id.renderButton(container, {
    theme: 'outline',
    size: 'medium',
    text: 'continue_with',
  });
}

function handleGoogleCredentialResponse(response) {
  try {
    const base64Url = response.credential.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const profile = JSON.parse(jsonPayload);
    if (profile.email) document.getElementById('req-email').value = profile.email;
    if (profile.name && !document.getElementById('req-note').value) {
      document.getElementById('req-note').value = profile.name;
    }
    showToast('Googleアカウントの情報を自動入力しました', 'info');
  } catch (e) {
    showToast('Googleアカウント情報の取得に失敗しました', 'error');
  }
}

async function submitDriveRequest() {
  const email = document.getElementById('req-email').value.trim();
  const note = document.getElementById('req-note').value.trim();
  if (!email) {
    showToast('メールアドレスを入力してください', 'error');
    return;
  }

  const res = await memberFetch('/api/drive-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, note }),
  });
  const data = await res.json();
  if (data.success) {
    showToast('申請を受け付けました！確認次第、共有権限を付与します。', 'success', 4500);
    document.getElementById('req-email').value = '';
    document.getElementById('req-note').value = '';
    closeModal('drive-modal');
  } else {
    showToast(data.message || '申請の送信に失敗しました', 'error');
  }
}
// =============================================================
// 活動予定ページ専用スクリプト（/portal/schedule/index.html）
// =============================================================

let allSchedules = [];
let calendarMetas = []; // [{ name, color }]
let visibleCalendarNames = new Set();
let canManageScheduleEvents = false;
let canEditScheduleWorkbooks = false;
let scheduleWorkbooks = [];
let selectedScheduleWorkbook = null;
let scheduleWorkbookPage = 0;

let currentCalYear = new Date().getFullYear();
let currentCalMonth = new Date().getMonth(); // 0-11
let currentWeekStart = getSundayOfDate(new Date()); // 週間表示の開始日（日曜日）
let currentScheduleView = 'calendar'; // 'calendar' | 'week' | 'list'

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('schedule-hero-section')) return;
  if (!(await requirePortalAuth())) return;
  revealPortalApp();

  ensureScheduleDetailModal();
  const scheduleDataPromise = memberFetch('/api/schedule?all=1')
    .then((res) => res.json())
    .catch((error) => ({ error }));
  const publicData = await fetchPortalPublicData();
  if (!publicData) return;
  if (!isFeatureEnabled(appData.settings || {}, SITE_FEATURES.find((feature) => feature.id === 'portal_show_schedule'))) {
    window.location.replace(window.tenantPath('/portal/'));
    return;
  }
  applyHeroDesign(appData.settings || {}, 'schedule-hero-section');
  await loadFullSchedule(scheduleDataPromise);
  openScheduleDateFromQuery();
});

function getSundayOfDate(d) {
  const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  dt.setDate(dt.getDate() - dt.getDay());
  return dt;
}

function formatLocalIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCalDisplayName(item) {
  const name = String(item?.calendarName || '').trim();
  return name || '活動予定';
}

// カレンダー項目ごとの表示・非表示フィルター構築
function initCalendarFilters() {
  const map = new Map();
  allSchedules.forEach((item) => {
    const name = getCalDisplayName(item);
    if (!map.has(name)) {
      map.set(name, item.color || '#0ea5e9');
    }
  });

  calendarMetas = Array.from(map.entries()).map(([name, color]) => ({ name, color }));
  visibleCalendarNames = new Set(calendarMetas.map((c) => c.name));
  renderCalendarFilters();
}

function renderCalendarFilters() {
  const host = document.getElementById('schedule-calendar-filters');
  if (!host) return;

  if (calendarMetas.length === 0) {
    host.innerHTML = '';
    return;
  }

  const chipsHtml = calendarMetas
    .map((cal) => {
      const isVisible = visibleCalendarNames.has(cal.name);
      return `
        <button
          type="button"
          class="cal-filter-chip ${isVisible ? '' : 'is-off'}"
          onclick="toggleCalendarVisibility(${JSON.stringify(cal.name).replace(/"/g, '&quot;')})"
          title="${isVisible ? 'クリックして非表示' : 'クリックして表示'}"
        >
          <span class="cal-filter-dot" style="background-color: ${escapeHtml(cal.color)};"></span>
          <i class="fa-solid ${isVisible ? 'fa-check' : 'fa-eye-slash'} is-size-7"></i>
          <span>${escapeHtml(cal.name)}</span>
        </button>
      `;
    })
    .join('');

  const showAllBtn =
    visibleCalendarNames.size < calendarMetas.length
      ? `<button type="button" class="button is-small is-light is-rounded" onclick="showAllCalendars()">すべて表示</button>`
      : '';

  host.innerHTML = `
    <div class="box py-3 px-4">
      <div class="cal-filter-bar">
        <span class="is-size-7 has-text-weight-bold has-text-grey mr-1">
          <i class="fa-solid fa-filter mr-1"></i>表示カレンダー:
        </span>
        ${chipsHtml}
        ${showAllBtn}
      </div>
    </div>
  `;
}

function toggleCalendarVisibility(calName) {
  if (visibleCalendarNames.has(calName)) {
    visibleCalendarNames.delete(calName);
  } else {
    visibleCalendarNames.add(calName);
  }
  renderCalendarFilters();
  renderActiveView();
}
window.toggleCalendarVisibility = toggleCalendarVisibility;

function showAllCalendars() {
  visibleCalendarNames = new Set(calendarMetas.map((c) => c.name));
  renderCalendarFilters();
  renderActiveView();
}
window.showAllCalendars = showAllCalendars;

function getFilteredSchedules() {
  if (calendarMetas.length === 0) return allSchedules;
  return allSchedules.filter((item) => visibleCalendarNames.has(getCalDisplayName(item)));
}

// 表示形式の切り替え（月間 / 週間タイムグリッド / リスト）
function switchScheduleView(view) {
  if (view === 'week' || view === 'list') {
    currentScheduleView = view;
  } else {
    currentScheduleView = 'calendar';
  }

  const calView = document.getElementById('schedule-calendar-view');
  const weekView = document.getElementById('schedule-week-view');
  const listView = document.getElementById('schedule-list-view');

  if (calView) calView.classList.toggle('hidden', currentScheduleView !== 'calendar');
  if (weekView) weekView.classList.toggle('hidden', currentScheduleView !== 'week');
  if (listView) listView.classList.toggle('hidden', currentScheduleView !== 'list');

  document.querySelectorAll('[data-view]').forEach((btn) => {
    const isTarget = btn.dataset.view === currentScheduleView;
    btn.classList.toggle('is-info', isTarget);
    btn.classList.toggle('is-active', isTarget);
  });

  renderActiveView();
}
window.switchScheduleView = switchScheduleView;

function renderActiveView() {
  if (currentScheduleView === 'week') {
    renderScheduleWeekGrid();
  } else if (currentScheduleView === 'list') {
    renderScheduleList();
  } else {
    renderScheduleCalendar();
  }
}

function ensureScheduleDetailModal() {
  if (document.getElementById('schedule-detail-modal')) return;
  const modalHtml = `
    <div id="schedule-detail-modal" class="modal">
      <div class="modal-background" onclick="closeModal('schedule-detail-modal')"></div>
      <div class="modal-card" style="width: min(520px, calc(100vw - 2rem)); max-width: 520px; margin: 0 auto;">
        <header class="modal-card-head">
          <p class="modal-card-title" id="schedule-detail-modal-title">活動予定の詳細</p>
          <button class="delete" aria-label="close" onclick="closeModal('schedule-detail-modal')"></button>
        </header>
        <section class="modal-card-body" id="schedule-detail-modal-body"></section>
        <footer class="modal-card-foot is-justify-content-flex-end">
          <button type="button" class="button is-info is-small" onclick="closeModal('schedule-detail-modal')">閉じる</button>
        </footer>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function loadFullSchedule(scheduleDataPromise) {
  const calContainer = document.getElementById('schedule-calendar-view');
  const listContainer = document.getElementById('schedule-page-list');

  try {
    const data = await (scheduleDataPromise ||
      memberFetch('/api/schedule?all=1').then((res) => res.json()));
    if (data.error) throw data.error;
    allSchedules = Array.isArray(data.schedules) ? data.schedules : [];
    canManageScheduleEvents = Boolean(data.permissions?.canManageEvents);
    canEditScheduleWorkbooks = Boolean(data.permissions?.canEditWorkbooks);
    document.getElementById('schedule-add-event-button')?.classList.toggle('hidden', !canManageScheduleEvents);
    try {
      await loadScheduleWorkbooks();
    } catch (error) {
      showToast(error.message || '共有Excelの読み込みに失敗しました', 'error');
    }

    const now = new Date();
    currentCalYear = now.getFullYear();
    currentCalMonth = now.getMonth();
    currentWeekStart = getSundayOfDate(now);

    initCalendarFilters();
    renderActiveView();
  } catch (e) {
    const errHtml = `<div class="notification is-danger is-light">予定の読み込みに失敗しました。</div>`;
    if (calContainer) calContainer.innerHTML = errHtml;
    if (listContainer) listContainer.innerHTML = `<div class="column is-12">${errHtml}</div>`;
  }
}

async function loadScheduleWorkbooks() {
  const section = document.getElementById('schedule-workbook-editor');
  if (!section || !canEditScheduleWorkbooks) {
    section?.classList.add('hidden');
    return;
  }
  const response = await memberFetch('/api/schedule/workbooks');
  if (!response.ok) {
    throw new Error('共有Excelの読み込みに失敗しました。');
  }
  const data = await response.json();
  scheduleWorkbooks = (data.workbooks || []).map((item) => {
    let workbook = null;
    try {
      workbook = JSON.parse(item.workbook || '{}');
    } catch (_) {}
    return { id: Number(item.id), name: String(item.name || ''), workbook };
  }).filter((item) => item.workbook?.sheets?.length);
  section.classList.toggle('hidden', scheduleWorkbooks.length === 0);
  const select = document.getElementById('schedule-workbook-select');
  select.innerHTML = scheduleWorkbooks
    .map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join('');
  if (scheduleWorkbooks.length) {
    await selectScheduleWorkbook(String(scheduleWorkbooks[0].id));
  }
}

async function selectScheduleWorkbook(id) {
  selectedScheduleWorkbook = scheduleWorkbooks.find((item) => item.id === Number(id)) || null;
  scheduleWorkbookPage = 0;
  const sheetSelect = document.getElementById('schedule-workbook-sheet');
  if (!selectedScheduleWorkbook) {
    sheetSelect.innerHTML = '';
    document.getElementById('schedule-workbook-grid').innerHTML = '';
    return;
  }
  sheetSelect.innerHTML = selectedScheduleWorkbook.workbook.sheets
    .map((sheet, index) => `<option value="${index}">${escapeHtml(sheet.name)}</option>`).join('');
  renderScheduleWorkbookGrid();
}

function renderScheduleWorkbookGrid() {
  const host = document.getElementById('schedule-workbook-grid');
  if (!host || !selectedScheduleWorkbook) return;
  const sheetIndex = Number(document.getElementById('schedule-workbook-sheet').value || 0);
  const sheet = selectedScheduleWorkbook.workbook.sheets[sheetIndex];
  if (!sheet) return;
  const rows = sheet.rows;
  const pageSize = 100;
  const start = scheduleWorkbookPage * pageSize;
  const end = Math.min(rows.length, start + pageSize);
  const colCount = Math.max(1, ...rows.slice(start, end).map((row) => row.length));
  const header = Array.from({ length: colCount }, (_, index) => {
    let value = '';
    for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) {
      value = String.fromCharCode(65 + ((n - 1) % 26)) + value;
    }
    return `<th>${value}</th>`;
  }).join('');
  const body = rows.slice(start, end).map((row, rowIndex) => {
    const cells = Array.from({ length: colCount }, (_, colIndex) =>
      `<td contenteditable="true" spellcheck="false" data-row="${start + rowIndex}" data-col="${colIndex}" oninput="updateScheduleWorkbookCell(this)">${escapeHtml(row[colIndex] ?? '')}</td>`
    ).join('');
    return `<tr><th>${start + rowIndex + 1}</th>${cells}</tr>`;
  }).join('');
  host.innerHTML = `
    <table class="table is-bordered is-striped is-narrow is-hoverable is-fullwidth">
      <thead><tr><th>#</th>${header}</tr></thead><tbody>${body}</tbody>
    </table>`;
  document.getElementById('schedule-workbook-page-label').textContent =
    rows.length ? `${start + 1}–${end}行 / ${rows.length}行` : '空のシート';
}

function updateScheduleWorkbookCell(cell) {
  const sheetIndex = Number(document.getElementById('schedule-workbook-sheet').value || 0);
  const rowIndex = Number(cell.dataset.row);
  const colIndex = Number(cell.dataset.col);
  const rows = selectedScheduleWorkbook?.workbook?.sheets?.[sheetIndex]?.rows;
  if (!rows) return;
  while (rows.length <= rowIndex) rows.push([]);
  while (rows[rowIndex].length <= colIndex) rows[rowIndex].push('');
  rows[rowIndex][colIndex] = cell.textContent || '';
}
window.updateScheduleWorkbookCell = updateScheduleWorkbookCell;

function changeWorkbookPage(direction) {
  const sheetIndex = Number(document.getElementById('schedule-workbook-sheet').value || 0);
  const rowCount = selectedScheduleWorkbook?.workbook?.sheets?.[sheetIndex]?.rows?.length || 0;
  const maxPage = Math.max(0, Math.ceil(rowCount / 100) - 1);
  scheduleWorkbookPage = Math.max(0, Math.min(maxPage, scheduleWorkbookPage + direction));
  renderScheduleWorkbookGrid();
}
window.changeWorkbookPage = changeWorkbookPage;

function addScheduleWorkbookRow() {
  const sheetIndex = Number(document.getElementById('schedule-workbook-sheet').value || 0);
  const sheet = selectedScheduleWorkbook?.workbook?.sheets?.[sheetIndex];
  if (!sheet || sheet.rows.length >= 2000) {
    showToast('このシートにはこれ以上行を追加できません', 'error');
    return;
  }
  const columns = Math.max(1, ...sheet.rows.map((row) => row.length));
  sheet.rows.push(Array(columns).fill(''));
  scheduleWorkbookPage = Math.floor((sheet.rows.length - 1) / 100);
  renderScheduleWorkbookGrid();
}
window.addScheduleWorkbookRow = addScheduleWorkbookRow;

function addScheduleWorkbookColumn() {
  const sheetIndex = Number(document.getElementById('schedule-workbook-sheet').value || 0);
  const sheet = selectedScheduleWorkbook?.workbook?.sheets?.[sheetIndex];
  if (!sheet) return;
  if (sheet.rows.some((row) => row.length >= 100)) {
    showToast('このシートにはこれ以上列を追加できません', 'error');
    return;
  }
  sheet.rows.forEach((row) => row.push(''));
  renderScheduleWorkbookGrid();
}
window.addScheduleWorkbookColumn = addScheduleWorkbookColumn;

async function saveScheduleWorkbook() {
  if (!selectedScheduleWorkbook) return;
  const response = await memberFetch(`/api/schedule/workbooks/${selectedScheduleWorkbook.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workbook_data: JSON.stringify(selectedScheduleWorkbook.workbook) }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    showToast(data.message || 'Excelの保存に失敗しました', 'error');
    return;
  }
  showToast('Excelの変更を保存しました', 'success');
  await loadFullSchedule(memberFetch('/api/schedule?all=1').then((res) => res.json()));
}
window.saveScheduleWorkbook = saveScheduleWorkbook;

function downloadScheduleWorkbook() {
  if (!selectedScheduleWorkbook || !window.XLSX) {
    showToast('Excelの書き出し機能を利用できません', 'error');
    return;
  }
  const workbook = XLSX.utils.book_new();
  selectedScheduleWorkbook.workbook.sheets.forEach((sheet) => {
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(sheet.rows),
      String(sheet.name || 'Sheet').slice(0, 31)
    );
  });
  const filename = `${selectedScheduleWorkbook.name.replace(/[\\/:*?"<>|]/g, '_')}.xlsx`;
  XLSX.writeFile(workbook, filename);
}
window.downloadScheduleWorkbook = downloadScheduleWorkbook;

function toggleScheduleRecurrence() {
  const recurring = document.getElementById('schedule-event-recurrence').value !== 'none';
  document.getElementById('schedule-event-until-wrap').classList.toggle('hidden', !recurring);
}
window.toggleScheduleRecurrence = toggleScheduleRecurrence;

function openScheduleEventEditor(eventId = null) {
  if (!canManageScheduleEvents) return;
  const event = eventId
    ? allSchedules.find((item) => Number(item.editableEventId) === Number(eventId))
    : null;
  document.getElementById('schedule-event-id').value = eventId || '';
  document.getElementById('schedule-event-modal-title').textContent = event ? '予定を編集' : '予定を追加';
  document.getElementById('schedule-event-title').value = event?.eventTitle || '';
  const defaultStart = new Date();
  defaultStart.setMinutes(0, 0, 0);
  defaultStart.setHours(defaultStart.getHours() + 1);
  document.getElementById('schedule-event-start').value =
    event?.startAt || `${formatLocalIso(defaultStart)}T${String(defaultStart.getHours()).padStart(2, '0')}:00`;
  document.getElementById('schedule-event-end').value = event?.endAt || '';
  document.getElementById('schedule-event-recurrence').value = event?.recurrence || 'none';
  document.getElementById('schedule-event-until').value = event?.recurrenceUntil || '';
  document.getElementById('schedule-event-color').value = event?.color || '#0ea5e9';
  document.getElementById('schedule-event-description').value =
    event?.extras?.find((extra) => extra.label === '詳細')?.value || '';
  toggleScheduleRecurrence();
  openModal('schedule-event-modal');
}
window.openScheduleEventEditor = openScheduleEventEditor;

async function saveScheduleEvent() {
  const id = document.getElementById('schedule-event-id').value;
  const recurrence = document.getElementById('schedule-event-recurrence').value;
  const payload = {
    title: document.getElementById('schedule-event-title').value.trim(),
    start_at: document.getElementById('schedule-event-start').value,
    end_at: document.getElementById('schedule-event-end').value,
    recurrence,
    recurrence_until: recurrence === 'none' ? '' : document.getElementById('schedule-event-until').value,
    color: document.getElementById('schedule-event-color').value,
    description: document.getElementById('schedule-event-description').value.trim(),
  };
  if (!payload.title || !payload.start_at || (recurrence !== 'none' && !payload.recurrence_until)) {
    showToast('予定名・開始日時・繰り返し終了日を入力してください', 'error');
    return;
  }
  const response = await memberFetch(id ? `/api/schedule/events/${id}` : '/api/schedule/events', {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    showToast(data.message || '予定を保存できませんでした', 'error');
    return;
  }
  closeModal('schedule-event-modal');
  showToast(id ? '予定を更新しました' : '予定を追加しました', 'success');
  await loadFullSchedule(memberFetch('/api/schedule?all=1').then((res) => res.json()));
}
window.saveScheduleEvent = saveScheduleEvent;

async function deleteScheduleEvent(id) {
  if (!canManageScheduleEvents || !confirm('この予定と繰り返し予定をすべて削除しますか？')) return;
  const response = await memberFetch(`/api/schedule/events/${id}`, { method: 'DELETE' });
  if (!response.ok) {
    showToast('予定の削除に失敗しました', 'error');
    return;
  }
  closeModal('schedule-detail-modal');
  showToast('予定を削除しました', 'success');
  await loadFullSchedule(memberFetch('/api/schedule?all=1').then((res) => res.json()));
}
window.deleteScheduleEvent = deleteScheduleEvent;

function openScheduleDateFromQuery() {
  const iso = new URLSearchParams(window.location.search).get('date') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;

  const [year, month, day] = iso.split('-').map(Number);
  const requestedDate = new Date(year, month - 1, day);
  if (
    requestedDate.getFullYear() !== year ||
    requestedDate.getMonth() !== month - 1 ||
    requestedDate.getDate() !== day
  ) return;

  currentCalYear = year;
  currentCalMonth = month - 1;
  renderScheduleCalendar();
  document.getElementById('schedule-calendar-view')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  requestAnimationFrame(() => openScheduleDayDetail(iso));
}

function changeScheduleMonth(delta) {
  currentCalMonth += delta;
  if (currentCalMonth < 0) {
    currentCalMonth = 11;
    currentCalYear -= 1;
  } else if (currentCalMonth > 11) {
    currentCalMonth = 0;
    currentCalYear += 1;
  }
  renderScheduleCalendar();
}
window.changeScheduleMonth = changeScheduleMonth;

function changeScheduleWeek(deltaWeeks) {
  const next = new Date(currentWeekStart);
  next.setDate(next.getDate() + deltaWeeks * 7);
  currentWeekStart = next;
  renderScheduleWeekGrid();
}
window.changeScheduleWeek = changeScheduleWeek;

function jumpScheduleWeekToday() {
  currentWeekStart = getSundayOfDate(new Date());
  renderScheduleWeekGrid();
}
window.jumpScheduleWeekToday = jumpScheduleWeekToday;

function normalizeIsoDate(item) {
  if (!item) return '';
  if (item.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(item.isoDate)) return item.isoDate;

  const raw = String(item.date || '').trim();
  const mCompact = raw.match(/^(\d{4})(\d{2})(\d{2})/);
  if (mCompact) {
    return `${mCompact[1]}-${mCompact[2]}-${mCompact[3]}`;
  }
  const mFull = raw.match(/(\d{4})[\/\-年](\d{1,2})[\/\-月](\d{1,2})/);
  if (mFull) {
    return `${mFull[1]}-${String(mFull[2]).padStart(2, '0')}-${String(mFull[3]).padStart(2, '0')}`;
  }
  const mShort = raw.match(/(\d{1,2})[\/\-月](\d{1,2})/);
  if (mShort) {
    return `${currentCalYear}-${String(mShort[1]).padStart(2, '0')}-${String(mShort[2]).padStart(2, '0')}`;
  }
  return '';
}

// 予定テキストから時間帯（分単位）を抽出（週間タイムグリッド配置用）
function parseEventTimeRange(ev) {
  if (ev.isAllDay) return { isTimed: false };
  const raw = String(ev.time || '').trim();
  if (!raw || raw.startsWith('終日')) return { isTimed: false };

  const mRange = raw.match(/(\d{1,2}):(\d{2})\s*[〜~\-–－]\s*(\d{1,2}):(\d{2})/);
  if (mRange) {
    const sh = parseInt(mRange[1], 10);
    const sm = parseInt(mRange[2], 10);
    const eh = parseInt(mRange[3], 10);
    const em = parseInt(mRange[4], 10);
    if (sh <= 23 && eh <= 24) {
      const startMin = sh * 60 + sm;
      const endMin = Math.max(startMin + 30, eh * 60 + em);
      const label = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}〜${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
      return { isTimed: true, startMin, endMin, timeLabel: label };
    }
  }

  const mSingle = raw.match(/(\d{1,2}):(\d{2})/);
  if (mSingle) {
    const sh = parseInt(mSingle[1], 10);
    const sm = parseInt(mSingle[2], 10);
    if (sh <= 23) {
      const startMin = sh * 60 + sm;
      const label = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
      return { isTimed: true, startMin, endMin: startMin + 60, timeLabel: label };
    }
  }

  return { isTimed: false };
}

// 1. 月間カレンダー描画
function renderScheduleCalendar() {
  const container = document.getElementById('schedule-calendar-view');
  if (!container) return;

  const filtered = getFilteredSchedules();
  const year = currentCalYear;
  const month = currentCalMonth;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = formatLocalIso(new Date());

  const eventsByDate = {};
  filtered.forEach((item) => {
    const key = normalizeIsoDate(item);
    if (!key) return;
    if (!eventsByDate[key]) eventsByDate[key] = [];
    eventsByDate[key].push(item);
  });

  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  let cellsHtml = '';

  for (let i = 0; i < firstDay; i++) {
    cellsHtml += `<div class="schedule-cal-cell is-empty"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayEvents = eventsByDate[iso] || [];
    const isToday = iso === todayIso;

    const badgesHtml = dayEvents
      .map((ev) => {
        const bgColor = ev.color || '#0ea5e9';
        const shortLabel = ev.title || ev.calendarName || '活動あり';
        return `<span class="schedule-cal-badge" style="background-color: ${escapeHtml(bgColor)};">${escapeHtml(shortLabel)}</span>`;
      })
      .join('');

    cellsHtml += `
      <div class="schedule-cal-cell ${isToday ? 'is-today' : ''}" onclick="openScheduleDayDetail('${iso}')">
        <div class="has-text-weight-bold is-size-7">${d}</div>
        ${badgesHtml}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="box">
      <div class="level is-mobile mb-4">
        <div class="level-left">
          <button type="button" class="button is-small is-light" onclick="changeScheduleMonth(-1)">
            <span class="icon"><i class="fa-solid fa-chevron-left"></i></span>
            <span>前月</span>
          </button>
        </div>
        <div class="level-center">
          <h2 class="title is-4 mb-0">${year}年 ${month + 1}月</h2>
        </div>
        <div class="level-right">
          <button type="button" class="button is-small is-light" onclick="changeScheduleMonth(1)">
            <span>次月</span>
            <span class="icon"><i class="fa-solid fa-chevron-right"></i></span>
          </button>
        </div>
      </div>

      <div class="schedule-cal-grid mb-2 has-text-centered has-text-weight-bold is-size-7">
        ${weekdays
          .map(
            (w, i) =>
              `<div class="${i === 0 ? 'has-text-danger' : i === 6 ? 'has-text-info' : ''}">${w}</div>`
          )
          .join('')}
      </div>

      <div class="schedule-cal-grid">
        ${cellsHtml}
      </div>
    </div>
  `;
}

// 2. 週間タイムグリッド描画（横＝日付、縦＝時間）
function renderScheduleWeekGrid() {
  const container = document.getElementById('schedule-week-view');
  if (!container) return;

  const filtered = getFilteredSchedules();
  const todayIso = formatLocalIso(new Date());
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

  // 7日分の配列を生成
  const weekDays = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(currentWeekStart);
    dt.setDate(dt.getDate() + i);
    weekDays.push({
      dateObj: dt,
      iso: formatLocalIso(dt),
      month: dt.getMonth() + 1,
      day: dt.getDate(),
      dowIdx: i,
      dowLabel: weekdays[i],
    });
  }

  const startDay = weekDays[0];
  const endDay = weekDays[6];
  const weekTitle = `${startDay.dateObj.getFullYear()}年${startDay.month}月${startDay.day}日 〜 ${endDay.month}月${endDay.day}日`;

  // 表示する時間範囲を決定（基本 7:00〜22:00、早朝・深夜の予定があれば自動拡張）
  let minHour = 7;
  let maxHour = 22;

  const allDayByIso = {};
  const timedByIso = {};
  weekDays.forEach((wd) => {
    allDayByIso[wd.iso] = [];
    timedByIso[wd.iso] = [];
  });

  filtered.forEach((ev) => {
    const iso = normalizeIsoDate(ev);
    if (!iso || !timedByIso[iso]) return;

    const parsed = parseEventTimeRange(ev);
    if (parsed.isTimed) {
      minHour = Math.min(minHour, Math.floor(parsed.startMin / 60));
      maxHour = Math.max(maxHour, Math.min(24, Math.ceil(parsed.endMin / 60)));
      timedByIso[iso].push({ ev, ...parsed });
    } else {
      allDayByIso[iso].push(ev);
    }
  });

  const HOUR_HEIGHT = 44; // 1時間あたりの高さ(px)
  const totalHours = Math.max(1, maxHour - minHour);
  const gridHeightPx = totalHours * HOUR_HEIGHT;

  // 時間軸ラベル＆横罫線生成
  let timeTicksHtml = '';
  let hourLinesHtml = '';
  for (let h = minHour; h <= maxHour; h++) {
    const topPx = (h - minHour) * HOUR_HEIGHT;
    if (h < maxHour) {
      timeTicksHtml += `<div class="week-grid-hour-tick" style="top: ${topPx}px;">${h}:00</div>`;
      hourLinesHtml += `<div class="week-grid-hour-line" style="top: ${topPx}px;"></div>`;
    }
  }

  // 日付ヘッダー列
  const headerColsHtml = weekDays
    .map((wd) => {
      const isToday = wd.iso === todayIso;
      const colorClass = wd.dowIdx === 0 ? 'has-text-danger' : wd.dowIdx === 6 ? 'has-text-info' : '';
      return `
        <div class="week-grid-day-head ${isToday ? 'is-today' : ''}" onclick="openScheduleDayDetail('${wd.iso}')">
          <div class="is-size-7 ${colorClass}">${wd.dowLabel}</div>
          <div class="is-size-6 has-text-weight-bold ${colorClass}">${wd.month}/${wd.day}</div>
        </div>
      `;
    })
    .join('');

  // 終日・時間未定行
  const allDayColsHtml = weekDays
    .map((wd) => {
      const badges = (allDayByIso[wd.iso] || [])
        .map((ev) => {
          const bg = ev.color || '#0ea5e9';
          const label = ev.title || ev.time || ev.calendarName || '予定';
          return `<span class="schedule-cal-badge" style="background-color: ${escapeHtml(bg)};">${escapeHtml(label)}</span>`;
        })
        .join('');
      return `<div class="week-grid-allday-cell" onclick="openScheduleDayDetail('${wd.iso}')">${badges}</div>`;
    })
    .join('');

  // 時間指定イベント列
  const dayColsHtml = weekDays
    .map((wd) => {
      const isToday = wd.iso === todayIso;
      const items = (timedByIso[wd.iso] || []).sort((a, b) => a.startMin - b.startMin);

      const blocksHtml = items
        .map((item, idx) => {
          const topPx = ((item.startMin - minHour * 60) / 60) * HOUR_HEIGHT;
          const heightPx = Math.max(24, ((item.endMin - item.startMin) / 60) * HOUR_HEIGHT);
          const bg = item.ev.color || '#0ea5e9';
          const titleText = item.ev.title || item.ev.calendarName || '予定';

          // 同日に複数予定がある場合にわずかに横位置をずらして重なりを視認可能にする
          const overlapCount = items.filter(
            (other, oIdx) =>
              oIdx < idx && other.startMin < item.endMin && other.endMin > item.startMin
          ).length;
          const leftPct = Math.min(36, overlapCount * 14);
          const widthPct = 100 - leftPct - 2;

          return `
            <div
              class="week-timed-event"
              style="top: ${topPx}px; height: ${heightPx}px; left: ${leftPct + 1}%; width: ${widthPct}%; background-color: ${escapeHtml(bg)};"
              onclick="event.stopPropagation(); openScheduleDayDetail('${wd.iso}')"
            >
              <div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(titleText)}</div>
            </div>
          `;
        })
        .join('');

      return `
        <div
          class="week-grid-day-col ${isToday ? 'is-today' : ''}"
          style="height: ${gridHeightPx}px;"
          onclick="openScheduleDayDetail('${wd.iso}')"
        >
          ${hourLinesHtml}
          ${blocksHtml}
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="box">
      <div class="level is-mobile mb-3" style="flex-wrap: wrap; gap: 0.5rem;">
        <div class="level-left">
          <div class="buttons has-addons mb-0">
            <button type="button" class="button is-small is-light" onclick="changeScheduleWeek(-1)">
              <span class="icon"><i class="fa-solid fa-chevron-left"></i></span>
              <span>前週</span>
            </button>
            <button type="button" class="button is-small is-light" onclick="jumpScheduleWeekToday()">今週</button>
            <button type="button" class="button is-small is-light" onclick="changeScheduleWeek(1)">
              <span>次週</span>
              <span class="icon"><i class="fa-solid fa-chevron-right"></i></span>
            </button>
          </div>
        </div>
        <div class="level-right">
          <h2 class="title is-5 mb-0">${weekTitle}</h2>
        </div>
      </div>

      <div class="week-grid-scroll">
        <div class="week-grid-board">
          <div class="week-grid-row week-grid-header">
            <div class="week-grid-axis-label">日時</div>
            ${headerColsHtml}
          </div>
          <div class="week-grid-row week-grid-allday">
            <div class="week-grid-axis-label">終日/他</div>
            ${allDayColsHtml}
          </div>
          <div class="week-grid-row week-grid-body">
            <div class="week-grid-time-col" style="height: ${gridHeightPx}px;">
              ${timeTicksHtml}
            </div>
            ${dayColsHtml}
          </div>
        </div>
      </div>
    </div>
  `;
}

// 3. リスト描画
function renderScheduleList() {
  const container = document.getElementById('schedule-page-list');
  if (!container) return;

  const filtered = getFilteredSchedules();
  if (filtered.length === 0) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">表示対象の活動予定はありません。</div></div>`;
    return;
  }

  const groups = new Map();
  filtered.forEach((item) => {
    const iso = normalizeIsoDate(item);
    if (!iso) return;
    if (!groups.has(iso)) groups.set(iso, []);
    groups.get(iso).push(item);
  });

  const todayIso = formatLocalIso(new Date());
  const sortedIsoDates = Array.from(groups.keys()).sort();
  const renderDateGroup = (iso, compact = false) => {
      const items = groups.get(iso);
      const [y, m, d] = iso.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      const dateLabel = `${y}年${m}月${d}日（${['日', '月', '火', '水', '木', '金', '土'][dateObj.getDay()]}）`;
      if (compact) {
        return `
          <button type="button" class="schedule-past-day" onclick="openScheduleDayDetail('${iso}')">
            <span>${escapeHtml(dateLabel)}</span>
            <span class="tag is-light is-small">${items.length}件</span>
          </button>`;
      }
      const cards = items
        .map((item) => {
          const badgeColor = item.color || '#0ea5e9';
          const extras = (Array.isArray(item.extras) ? item.extras : [])
            .filter((ex) => ex && ex.label && String(ex.value || '').trim())
            .slice(0, 3)
            .map((ex) => `<span class="tag is-light is-small mr-1 mb-1">${escapeHtml(ex.label)}：${escapeHtml(String(ex.value).trim())}</span>`)
            .join('');
          return `
            <div class="box schedule-card mb-3" style="border-left: 5px solid ${escapeHtml(badgeColor)}; cursor: pointer;" onclick="openScheduleDayDetail('${escapeHtml(iso)}')">
              ${item.calendarName ? `<span class="tag is-light mb-2" style="color:${escapeHtml(badgeColor)};">${escapeHtml(item.calendarName)}</span>` : ''}
              <p class="title is-5 mb-1">${escapeHtml(item.title || item.date || '活動予定')}</p>
              <p class="subtitle is-6 has-text-grey mb-2">
                <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
                ${escapeHtml(item.time || '終日・時間未定')}
              </p>
              ${extras}
            </div>
          `;
        })
        .join('');
      return `
        <div class="column is-12">
          <section class="mb-2">
            <h2 class="title is-5 mb-3">${escapeHtml(dateLabel)}</h2>
            ${cards}
          </section>
        </div>
      `;
  };

  const pastDates = sortedIsoDates.filter((iso) => iso < todayIso).reverse();
  const upcomingDates = sortedIsoDates.filter((iso) => iso >= todayIso);
  const pastEventCount = pastDates.reduce((sum, iso) => sum + groups.get(iso).length, 0);
  const pastHtml = pastDates.length
    ? `
      <div class="column is-12">
        <details class="schedule-past-group">
          <summary>
            <span><i class="fa-solid fa-clock-rotate-left mr-2"></i>過去の予定</span>
            <span class="tag is-light is-small">${pastEventCount}件</span>
          </summary>
          <div class="schedule-past-days">
            ${pastDates.map((iso) => renderDateGroup(iso, true)).join('')}
          </div>
        </details>
      </div>`
    : '';
  const upcomingHtml = upcomingDates.map((iso) => renderDateGroup(iso)).join('');

  container.innerHTML = pastHtml + upcomingHtml;
}

// 日付クリック時の詳細モーダル（表示中のカレンダーのみ対象・追加項目は「名前:そのセルに書いてあること」）
function openScheduleDayDetail(isoDate) {
  const filtered = getFilteredSchedules();
  const dayEvents = filtered.filter((item) => normalizeIsoDate(item) === isoDate);
  const titleEl = document.getElementById('schedule-detail-modal-title');
  const bodyEl = document.getElementById('schedule-detail-modal-body');
  if (!titleEl || !bodyEl) return;

  const [y, m, d] = isoDate.split('-').map(Number);
  titleEl.textContent = y && m && d ? `${y}年${m}月${d}日の予定詳細` : '活動予定の詳細';

  if (dayEvents.length === 0) {
    bodyEl.innerHTML = `<p class="has-text-grey">この日の表示中の活動予定はありません。</p>`;
  } else {
    bodyEl.innerHTML = dayEvents
      .map((ev) => {
        const badgeColor = ev.color || '#0ea5e9';
        const extras = Array.isArray(ev.extras) ? ev.extras : [];

        const extrasHtml = extras
          .filter((ex) => ex && ex.label && String(ex.value || '').trim() !== '')
          .map(
            (ex) =>
              `<div class="mb-1"><strong>${escapeHtml(ex.label)}:</strong>${escapeHtml(String(ex.value).trim())}</div>`
          )
          .join('');

        return `
          <div class="box p-4 mb-3" style="border-left: 5px solid ${escapeHtml(badgeColor)};">
            ${
              ev.calendarName
                ? `<span class="tag mb-2 has-text-white" style="background-color: ${escapeHtml(badgeColor)};">${escapeHtml(ev.calendarName)}</span>`
                : ''
            }
            <p class="title is-5 mb-1">${escapeHtml(ev.date || isoDate)}</p>
            ${
              ev.time
                ? `<p class="is-size-6 mb-1"><span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>${escapeHtml(ev.time)}</p>`
                : ''
            }
            ${
              extrasHtml
                ? `<div class="schedule-extra-list">${extrasHtml}</div>`
                : ''
            }
            ${
              canManageScheduleEvents && ev.editableEventId
                ? `<div class="buttons mt-3 mb-0">
                    <button type="button" class="button is-small is-info is-light" onclick="openScheduleEventEditor(${Number(ev.editableEventId)})">編集</button>
                    <button type="button" class="button is-small is-danger is-light" onclick="deleteScheduleEvent(${Number(ev.editableEventId)})">削除</button>
                  </div>`
                : ''
            }
          </div>
        `;
      })
      .join('');
  }

  openModal('schedule-detail-modal');
}
window.openScheduleDayDetail = openScheduleDayDetail;
// =============================================================
// 作品一覧ページ専用スクリプト（/portal/works/index.html）
// =============================================================

let pendingWorkRequestsCache = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('works-hero-section')) return;
  if (!(await requirePortalAuth())) return;
  revealPortalApp();

  renderCustomDropdown(
    'dd-works-sort',
    [
      { value: 'date_desc', label: '作成日時（新しい順・降順）', icon: 'fa-solid fa-arrow-down-wide-short' },
      { value: 'date_asc', label: '作成日時（古い順・昇順）', icon: 'fa-solid fa-arrow-up-short-wide' },
      { value: 'attr_asc', label: '属性順（昇順 A→Z）', icon: 'fa-solid fa-tags' },
      { value: 'attr_desc', label: '属性順（降順 Z→A）', icon: 'fa-solid fa-tags' },
    ],
    'date_desc',
    () => renderWorks()
  );

  await fetchPortalPublicData();
  if (!isFeatureEnabled(appData.settings || {}, SITE_FEATURES.find((feature) => feature.id === 'portal_show_works'))) {
    window.location.replace(window.tenantPath('/portal/'));
    return;
  }
  applyHeroDesign(appData.settings || {}, 'works-hero-section');
  populateWorksFilterOptions();
  renderWorks();
});

function populateWorksFilterOptions() {
  const attrs = appData.attributes || [];
  const prevAttr = getCustomDropdownValue('dd-works-filter-attr');
  const attrOptions = [{ value: '', label: 'すべての属性', icon: 'fa-solid fa-layer-group' }].concat(
    attrs.map((a) => ({ value: String(a.id), label: a.name, color: a.color }))
  );
  renderCustomDropdown('dd-works-filter-attr', attrOptions, prevAttr, () => renderWorks());

  const tagSet = new Set();
  (appData.works || []).forEach((w) => {
    (w.tags || '')
      .split(/[,、]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => tagSet.add(t));
  });
  const prevTag = getCustomDropdownValue('dd-works-filter-tag');
  const tagOptions = [{ value: '', label: 'すべてのタグ', icon: 'fa-solid fa-hashtag' }].concat(
    Array.from(tagSet)
      .sort()
      .map((t) => ({ value: t, label: `#${t}`, icon: 'fa-solid fa-tag' }))
  );
  renderCustomDropdown('dd-works-filter-tag', tagOptions, prevTag, () => renderWorks());
}

function renderWorks() {
  const list = document.getElementById('works-list');
  if (!list) return;

  const query = (document.getElementById('works-search-input')?.value || '').trim().toLowerCase();
  const filterAttrId = getCustomDropdownValue('dd-works-filter-attr');
  const filterTag = getCustomDropdownValue('dd-works-filter-tag');
  const sortMode = getCustomDropdownValue('dd-works-sort') || 'date_desc';

  let filtered = (appData.works || []).filter((w) => {
    const wTags = (w.tags || '')
      .split(/[,、]/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (filterAttrId && String(w.attribute_id || '') !== filterAttrId) return false;
    if (filterTag && !wTags.includes(filterTag)) return false;

    if (!query) return true;
    return (
      (w.title || '').toLowerCase().includes(query) ||
      (w.author || '').toLowerCase().includes(query) ||
      (w.description || '').toLowerCase().includes(query) ||
      (w.attribute_name || '').toLowerCase().includes(query) ||
      wTags.some((t) => t.toLowerCase().includes(query))
    );
  });

  filtered.sort((a, b) => {
    if (sortMode === 'date_asc') return (a.id || 0) - (b.id || 0);
    if (sortMode === 'attr_asc') {
      const cmp = (a.attribute_name || 'んんん').localeCompare(b.attribute_name || 'んんん', 'ja');
      return cmp !== 0 ? cmp : (b.id || 0) - (a.id || 0);
    }
    if (sortMode === 'attr_desc') {
      const cmp = (b.attribute_name || '').localeCompare(a.attribute_name || '', 'ja');
      return cmp !== 0 ? cmp : (b.id || 0) - (a.id || 0);
    }
    return (b.id || 0) - (a.id || 0);
  });

  if (filtered.length === 0) {
    list.innerHTML =
      '<div class="column is-12"><div class="notification is-info is-light">条件に一致する作品が見つかりませんでした。</div></div>';
    return;
  }

  list.innerHTML = filtered
    .map((w) => {
      const wTags = (w.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean);
      const borderColor = w.attribute_color || '#38bdf8';
      const hasUrl = Boolean(w.url && w.url.trim());
      const detailUrl = window.tenantPath(`/portal/work/?id=${encodeURIComponent(w.id)}`);
      return `
      <div class="column is-12-tablet is-6-desktop is-4-desktop">
        <div class="box work-card" style="border-top-color: ${escapeHtml(borderColor)};">
          <div style="min-width: 0;">
            <div class="tags mb-2">
              ${
                w.attribute_name
                  ? `<span class="tag has-text-white has-text-weight-bold" style="background-color: ${escapeHtml(
                      w.attribute_color || '#0ea5e9'
                    )};">${escapeHtml(w.attribute_name)}</span>`
                  : ''
              }
              <span class="tag is-dark">制作: ${escapeHtml(w.author)}</span>
            </div>
            <h3 class="title is-5 mb-2" style="line-height: 1.4;">
              <a href="${detailUrl}" style="color: inherit;">
                ${escapeHtml(w.title)}
              </a>
            </h3>
            <p class="is-size-6 has-text-grey-dark mb-3">
              ${escapeHtml(w.description || '部員制作の作品です。')}
            </p>
            ${
              wTags.length > 0
                ? `<div class="tags mb-3">${wTags
                    .map((t) => `<span class="tag is-small is-info is-light">#${escapeHtml(t)}</span>`)
                    .join('')}</div>`
                : ''
            }
          </div>
          <div class="pt-2">
            <div class="buttons are-small mb-0" style="display: flex; gap: 0.5rem;">
              <a href="${detailUrl}" class="button is-info" style="flex: 1 1 0;">
                <span class="icon"><i class="fa-solid fa-file-lines"></i></span>
                <span>詳細を見る</span>
              </a>
              ${
                hasUrl
                  ? `<a
                      href="${escapeHtml(ensureAbsoluteUrl(w.url))}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="button is-info is-outlined"
                      style="flex: 1 1 0;"
                    >
                      <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                      <span>作品を開く</span>
                    </a>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>`;
    })
    .join('');
}

// =============================================================
// 作品詳細ページ作成ツール＆5種類のテンプレート定義（Admin同等）
// =============================================================
function insertReqWorkPageTable() { insertRichTable('req-work-page-rich-editor'); }
function addReqWorkPageTableRow() { addRichTableRow('req-work-page-rich-editor'); }
function addReqWorkPageTableCol() { addRichTableCol('req-work-page-rich-editor'); }
function removeReqWorkPageTableRow() { removeRichTableRow('req-work-page-rich-editor'); }
function removeReqWorkPageTableCol() { removeRichTableCol('req-work-page-rich-editor'); }

function initReqWorkPageBuilder(selectedTemplate = 'standard', initialHtml = '') {
  const options = Object.entries(WORK_PAGE_TEMPLATES).map(([key, tpl]) => ({
    value: key,
    label: tpl.label,
    icon: tpl.icon,
  }));
  renderCustomDropdown('dd-req-work-page-template', options, selectedTemplate, null);

  const editor = document.getElementById('req-work-page-rich-editor');
  if (editor) {
    editor.innerHTML = initialHtml || '';
  }
  switchReqWorkPageEditorMode('edit');
}

async function applyReqWorkPageTemplate() {
  const tplKey = getCustomDropdownValue('dd-req-work-page-template') || 'standard';
  const tpl = WORK_PAGE_TEMPLATES[tplKey];
  if (!tpl) return;

  const editor = document.getElementById('req-work-page-rich-editor');
  if (!editor) return;

  if (editor.textContent.trim().length > 0) {
    const ok = await showConfirmModal(
      '現在入力されている本文をテンプレートの内容で上書きしますか？',
      'テンプレート適用確認',
      '上書きする'
    );
    if (!ok) return;
  }

  editor.innerHTML = tpl.html.trim();
  switchReqWorkPageEditorMode('edit');
  showToast('テンプレートを挿入しました', 'success', 2200);
}

function switchReqWorkPageEditorMode(mode) {
  const editPane = document.getElementById('req-work-page-editor-pane');
  const previewPane = document.getElementById('req-work-page-preview-pane');
  const btnEdit = document.getElementById('btn-req-work-mode-edit');
  const btnPreview = document.getElementById('btn-req-work-mode-preview');
  const editor = document.getElementById('req-work-page-rich-editor');
  const previewContent = document.getElementById('req-work-page-preview-content');

  if (mode === 'preview') {
    editPane.classList.add('hidden');
    previewPane.classList.remove('hidden');
    btnEdit.classList.remove('is-info');
    btnPreview.classList.add('is-info');
    previewContent.innerHTML = editor.innerHTML.trim() || '<p class="has-text-grey">（本文がまだ入力されていません）</p>';
  } else {
    previewPane.classList.add('hidden');
    editPane.classList.remove('hidden');
    btnPreview.classList.remove('is-info');
    btnEdit.classList.add('is-info');
  }
}

function execReqWorkPageCmd(command, value = null) {
  window.RichEditorCommon?.exec('req-work-page-rich-editor', command, value);
}

function insertReqWorkPageSnippet(htmlSnippet) {
  window.RichEditorCommon?.insertHtml('req-work-page-rich-editor', htmlSnippet);
}

function insertReqWorkPageTable() {
  insertReqWorkPageSnippet(`
    <table>
      <thead>
        <tr><th>項目</th><th>内容</th></tr>
      </thead>
      <tbody>
        <tr><td>項目1</td><td>詳細を記入</td></tr>
        <tr><td>項目2</td><td>詳細を記入</td></tr>
      </tbody>
    </table><p></p>
  `);
}

// カーソルが置かれている表のセル・行・テーブルを取得
function getSelectedReqWorkPageTableCell() {
  const editor = document.getElementById('req-work-page-rich-editor');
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

// 縦（行）を1つ増やす
function addReqWorkPageTableRow() {
  const target = getSelectedReqWorkPageTableCell();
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

  // 見出し行(thead)にカーソルがある場合はデータ部(tbody)の先頭に追加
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

// 横（列）を1つ増やす
function addReqWorkPageTableCol() {
  const target = getSelectedReqWorkPageTableCell();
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

// 縦（行）を1つ減らす
function removeReqWorkPageTableRow() {
  const target = getSelectedReqWorkPageTableCell();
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

// 横（列）を1つ減らす
function removeReqWorkPageTableCol() {
  const target = getSelectedReqWorkPageTableCell();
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

function insertReqWorkPageImage() {
  const imgUrl = window.prompt('挿入する画像のURL（https://...）を入力してください：');
  if (!imgUrl || !/^https:\/\//i.test(imgUrl.trim())) {
    if (imgUrl !== null) showToast('https:// から始まる画像URLを入力してください', 'error');
    return;
  }
  insertReqWorkPageSnippet(`<p><img src="${escapeHtml(imgUrl.trim())}" alt="作品スクリーンショット" /></p>`);
}

function insertReqWorkPageLink() {
  const linkUrl = window.prompt('リンク先のURL（https://...）を入力してください：');
  if (!linkUrl || !/^https?:\/\//i.test(linkUrl.trim())) {
    if (linkUrl !== null) showToast('有効なURLを入力してください', 'error');
    return;
  }
  const linkText = window.prompt('リンクの表示テキストを入力してください：', linkUrl.trim()) || linkUrl.trim();
  insertReqWorkPageSnippet(
    `<a href="${escapeHtml(linkUrl.trim())}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkText)}</a>`
  );
}

// ================= 部員からの作品登録申請モーダル（作成・再編集） =================
async function openWorkRequestModal() {
  resetWorkRequestForm();
  openModal('work-request-modal');
  await loadPendingWorkRequests();
}

function resetWorkRequestForm() {
  document.getElementById('req-work-edit-id').value = '';
  document.getElementById('req-work-title').value = '';
  document.getElementById('req-work-author').value = '';
  document.getElementById('req-work-tags').value = '';
  document.getElementById('req-work-url').value = '';
  document.getElementById('req-work-desc').value = '';

  const pubCb = document.getElementById('req-work-is-public');
  if (pubCb) pubCb.checked = false;

  const attrs = appData.attributes || [];
  const attrOptions = [{ value: '', label: '（属性なし）', icon: 'fa-regular fa-circle' }].concat(
    attrs.map((a) => ({ value: String(a.id), label: a.name, color: a.color }))
  );
  renderCustomDropdown('dd-req-work-attr', attrOptions, '', null);

  initReqWorkPageBuilder('standard', '');

  document.getElementById('req-work-modal-title').textContent = '部員の作品 登録申請';
  document.getElementById('req-work-submit-label').textContent = '登録を申請する';
  document.getElementById('req-work-cancel-edit-btn')?.classList.add('hidden');
}

async function loadPendingWorkRequests() {
  const wrapper = document.getElementById('req-pending-list-wrapper');
  const listEl = document.getElementById('req-pending-list');
  if (!wrapper || !listEl) return;

  try {
    const res = await memberFetch('/api/work-requests');
    if (!res.ok) {
      wrapper.classList.add('hidden');
      return;
    }
    const data = await res.json();
    pendingWorkRequestsCache = data.requests || [];

    if (pendingWorkRequestsCache.length === 0) {
      wrapper.classList.add('hidden');
      return;
    }

    wrapper.classList.remove('hidden');
    listEl.innerHTML = pendingWorkRequestsCache
      .map(
        (r) => `
        <div class="is-flex is-align-items-center is-justify-content-space-between py-2" style="border-top: 1px solid rgba(148, 163, 184, 0.25); gap: 0.5rem;">
          <div style="min-width: 0;">
            <p class="has-text-weight-semibold is-size-7 mb-0">
              ${
                r.attribute_name
                  ? `<span class="tag is-small has-text-white mr-1" style="background-color: ${escapeHtml(
                      r.attribute_color || '#0ea5e9'
                    )};">${escapeHtml(r.attribute_name)}</span>`
                  : ''
              }
              ${escapeHtml(r.title)}（${escapeHtml(r.author)}）
            </p>
            <p class="is-size-7 has-text-grey mb-0">申請日時: ${escapeHtml(r.created_at)}</p>
          </div>
          <button
            type="button"
            class="button is-small is-info is-light"
            style="flex-shrink: 0;"
            onclick="startEditWorkRequest(${r.id})"
          >
            <span class="icon is-small"><i class="fa-solid fa-pen"></i></span>
            <span>編集する</span>
          </button>
        </div>`
      )
      .join('');
  } catch (e) {
    wrapper.classList.add('hidden');
  }
}

function startEditWorkRequest(id) {
  const target = pendingWorkRequestsCache.find((r) => Number(r.id) === Number(id));
  if (!target) return;

  document.getElementById('req-work-edit-id').value = target.id;
  document.getElementById('req-work-title').value = target.title || '';
  document.getElementById('req-work-author').value = target.author || '';
  setCustomDropdownValue('dd-req-work-attr', target.attribute_id ? String(target.attribute_id) : '');
  document.getElementById('req-work-tags').value = target.tags || '';
  document.getElementById('req-work-url').value = target.url || '';
  document.getElementById('req-work-desc').value = target.description || '';

  const pubCb = document.getElementById('req-work-is-public');
  if (pubCb) pubCb.checked = Number(target.is_public) === 1;

  initReqWorkPageBuilder(target.page_template || 'standard', target.page_content || '');

  document.getElementById('req-work-modal-title').textContent = '作品登録申請を編集中';
  document.getElementById('req-work-submit-label').textContent = '変更内容を保存する';
  document.getElementById('req-work-cancel-edit-btn')?.classList.remove('hidden');

  showToast(`「${target.title}」の編集モードに切り替えました`, 'info', 2500);
}

async function submitWorkRequest() {
  const editId = document.getElementById('req-work-edit-id')?.value.trim() || '';
  const title = document.getElementById('req-work-title').value.trim();
  const author = document.getElementById('req-work-author').value.trim();
  const attribute_id = getCustomDropdownValue('dd-req-work-attr');
  const tags = document.getElementById('req-work-tags').value.trim();
  const is_public = document.getElementById('req-work-is-public')?.checked ? 1 : 0;
  const page_template = getCustomDropdownValue('dd-req-work-page-template') || 'standard';
  const page_content = document.getElementById('req-work-page-rich-editor')?.innerHTML.trim() || '';

  let url = document.getElementById('req-work-url').value.trim();
  if (url && !/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  const description = document.getElementById('req-work-desc').value.trim();

  if (!title || !author) {
    showToast('作品タイトルと制作者名は必須です', 'error');
    return;
  }

  const endpoint = editId ? `/api/work-requests/${editId}` : '/api/work-request';
  const method = editId ? 'PUT' : 'POST';

  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      author,
      attribute_id,
      tags,
      url,
      description,
      is_public,
      page_template,
      page_content,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.success) {
    closeModal('work-request-modal');
    showToast(
      editId
        ? '作品登録申請の内容を更新しました！'
        : '作品の登録申請を送信しました！幹部の承認後に一覧へ公開されます。',
      'success',
      4500
    );
  } else {
    showToast(data.message || '申請の送信に失敗しました', 'error');
  }
}
// =============================================================
// 作品詳細ページ専用スクリプト（/portal/work/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('work-detail-hero')) return;
  if (!(await requirePortalAuth())) return;
  revealPortalApp();

  const params = new URLSearchParams(window.location.search);
  const workId = Number(params.get('id'));
  if (!workId) {
    window.location.replace(window.tenantPath('/portal/works'));
    return;
  }

  await fetchPortalPublicData();
  if (!isFeatureEnabled(appData.settings || {}, SITE_FEATURES.find((feature) => feature.id === 'portal_show_works'))) {
    window.location.replace(window.tenantPath('/portal/'));
    return;
  }
  renderWorkDetail(workId);
});

function renderWorkDetail(workId) {
  const work = (appData.works || []).find((item) => Number(item.id) === Number(workId));
  if (!work) {
    showToast('指定された作品が見つかりませんでした', 'error');
    setTimeout(() => window.location.replace(window.tenantPath('/portal/works')), 1200);
    return;
  }

  const hero = document.getElementById('work-detail-hero');
  hero.classList.remove('is-tpl-standard', 'is-tpl-game', 'is-tpl-web', 'is-tpl-tech', 'is-tpl-simple');
  const tpl = work.page_template || 'standard';
  hero.classList.add(`is-tpl-${tpl}`);

  const badgesEl = document.getElementById('work-detail-badges');
  badgesEl.innerHTML = `
    ${
      work.attribute_name
        ? `<span class="tag is-medium has-text-white has-text-weight-bold" style="background-color: ${escapeHtml(
            work.attribute_color || '#0ea5e9'
          )};">${escapeHtml(work.attribute_name)}</span>`
        : ''
    }
    <span class="tag is-medium is-dark">制作: ${escapeHtml(work.author)}</span>
  `;

  document.title = `${work.title} | 作品詳細`;
  document.getElementById('work-detail-title').textContent = work.title || '無題の作品';
  document.getElementById('work-detail-subtitle').textContent = work.description || '部員制作の作品ページ';

  document.getElementById('work-detail-author').textContent = work.author || '-';
  document.getElementById('work-detail-attr').textContent = work.attribute_name || '未設定';
  document.getElementById('work-detail-date').textContent = work.created_at || '-';

  const wTags = (work.tags || '')
    .split(/[,、]/)
    .map((t) => t.trim())
    .filter(Boolean);
  document.getElementById('work-detail-tags').innerHTML = wTags
    .map((t) => `<span class="tag is-info is-light">#${escapeHtml(t)}</span>`)
    .join('');

  const linkArea = document.getElementById('work-detail-link-area');
  if (work.url && work.url.trim()) {
    linkArea.innerHTML = `
      <a href="${escapeHtml(ensureAbsoluteUrl(work.url))}" target="_blank" rel="noopener noreferrer" class="button is-info is-fullwidth">
        <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
        <span>作品ページ・配布先を開く</span>
      </a>
    `;
  } else {
    linkArea.innerHTML = '<p class="is-size-7 has-text-grey">外部URLは設定されていません。</p>';
  }

  const bodyEl = document.getElementById('work-detail-content');
  if (work.page_content && work.page_content.trim()) {
    bodyEl.innerHTML = formatRichContent(work.page_content);
  } else {
    bodyEl.innerHTML = `
      <h2>作品概要</h2>
      <p>${escapeHtml(work.description || 'この作品の詳細ページはまだ作成されていません。')}</p>
      ${
        work.url && work.url.trim()
          ? `<p class="mt-4"><a href="${escapeHtml(
              ensureAbsoluteUrl(work.url)
            )}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined">
              <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
              <span>外部リンクで作品を見る</span>
            </a></p>`
          : ''
      }
    `;
  }
}
// =============================================================
// フォーム・アンケート一覧スクリプト（/portal/forms/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('forms-hero-section')) return;
  if (!(await requirePortalAuth())) return;
  revealPortalApp();

  const formsDataPromise = memberFetch('/api/forms')
    .then((res) => res.json())
    .catch((error) => ({ error }));
  const publicData = await fetchPortalPublicData();
  if (!publicData) return;
  if (!isFeatureEnabled(appData.settings || {}, SITE_FEATURES.find((feature) => feature.id === 'portal_show_forms'))) {
    window.location.replace(window.tenantPath('/portal/'));
    return;
  }
  applyHeroDesign(appData.settings || {}, 'forms-hero-section');
  await loadPortalForms(formsDataPromise);
});

function normalizeGoogleFormEmbedUrl(rawUrl) {
  const safe = typeof ensureAbsoluteUrl === 'function' ? ensureAbsoluteUrl(rawUrl) : (rawUrl || '').trim();
  if (!safe) return '';
  if (safe.includes('docs.google.com/forms') && safe.includes('/viewform')) {
    return safe.includes('embedded=true')
      ? safe
      : `${safe}${safe.includes('?') ? '&' : '?'}embedded=true`;
  }
  return safe;
}

async function loadPortalForms(formsDataPromise) {
  const container = document.getElementById('forms-list-container');
  if (!container) return;

  try {
    const data = await (formsDataPromise ||
      memberFetch('/api/forms').then((res) => res.json()));
    if (data.error) throw data.error;
    const forms = data.forms || [];

    if (forms.length === 0) {
      container.innerHTML = `<div class="notification is-info is-light">現在公開中のアンケートはありません。</div>`;
      return;
    }

    container.innerHTML = forms
      .map((f) => {
        const rawUrl = f.form_url || f.url || '';
        const safeUrl = typeof ensureAbsoluteUrl === 'function' ? ensureAbsoluteUrl(rawUrl) : rawUrl;
        const isButtonOnly = (f.display_mode || 'embed') === 'button';

        // 1. ファイル提出系など「ボタンのみ表示」モードの場合
        if (isButtonOnly) {
          return `
            <div class="box mb-5" style="border-left: 5px solid var(--aqua-primary);">
              <div class="level mb-2" style="flex-wrap: wrap; gap: 0.5rem;">
                <div class="level-left">
                  <div>
                    <span class="tag is-info is-light mb-2">
                      <span class="icon is-small mr-1"><i class="fa-solid fa-file-arrow-up"></i></span>
                      <span>ファイル提出・外部フォーム</span>
                    </span>
                    <h2 class="title is-4 mb-1">${escapeHtml(f.title)}</h2>
                    ${
                      f.deadline
                        ? `<p class="is-size-7 has-text-danger has-text-weight-semibold">回答期限：${escapeHtml(f.deadline)}</p>`
                        : ''
                    }
                  </div>
                </div>
                <div class="level-right">
                  <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info">
                    <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                    <span>フォームを開いて回答・提出する</span>
                  </a>
                </div>
              </div>
              ${f.description ? `<p class="mb-0" style="white-space: pre-wrap;">${escapeHtml(f.description)}</p>` : ''}
            </div>
          `;
        }

        // 2. 通常埋め込みモード（背景白固定で透けない表示）
        const embedUrl = normalizeGoogleFormEmbedUrl(rawUrl);
        const height = Math.max(360, parseInt(f.embed_height || f.height, 10) || 680);
        return `
          <div class="box mb-5">
            <div class="level mb-3" style="flex-wrap: wrap; gap: 0.5rem;">
              <div class="level-left">
                <div>
                  <h2 class="title is-4 mb-1">
                    <span class="icon has-text-info mr-1"><i class="fa-solid fa-square-poll-vertical"></i></span>
                    ${escapeHtml(f.title)}
                  </h2>
                  ${
                    f.deadline
                      ? `<p class="is-size-7 has-text-danger has-text-weight-semibold">回答期限：${escapeHtml(f.deadline)}</p>`
                      : ''
                  }
                </div>
              </div>
              <div class="level-right">
                <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined is-small">
                  <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                  <span>新しいタブで開く</span>
                </a>
              </div>
            </div>
            ${f.description ? `<p class="mb-3" style="white-space: pre-wrap;">${escapeHtml(f.description)}</p>` : ''}
            <div class="form-embed-wrapper">
              <iframe
                src="${escapeHtml(embedUrl)}"
                width="100%"
                height="${height}"
                frameborder="0"
                marginheight="0"
                marginwidth="0"
                loading="lazy"
              >読み込んでいます…</iframe>
            </div>
          </div>
        `;
      })
      .join('');
  } catch (_) {
    container.innerHTML = `<div class="notification is-danger is-light">アンケートの読み込みに失敗しました。</div>`;
  }
}
// =============================================================
// 部員ポータル内 ブログ一覧・下書き管理スクリプト（/portal/blog/index.html）
// =============================================================

let portalPublishedPosts = [];
let portalDraftPosts = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('portal-blog-published-grid')) return;
  await initializePortalBlog();
});

async function fetchPortalBlogJson(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await memberFetch(url, { signal: controller.signal });
    const data = await response.json();
    return { response, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

function showPortalBlogLoading() {
  const grid = document.getElementById('portal-blog-published-grid');
  if (!grid) return;
  grid.replaceChildren();
}

function showPortalBlogLoadError(error) {
  const grid = document.getElementById('portal-blog-published-grid');
  if (!grid) return;
  const message = error?.name === 'AbortError'
    ? '読み込みがタイムアウトしました。通信状態を確認して、もう一度お試しください。'
    : 'ブログを読み込めませんでした。通信状態を確認して、もう一度お試しください。';
  grid.innerHTML = `
    <div class="column is-12">
      <div class="notification is-danger is-light has-text-centered">
        <p class="mb-3">${message}</p>
        <button type="button" class="button is-danger is-light" onclick="initializePortalBlog()">
          <span class="icon"><i class="fa-solid fa-rotate-right"></i></span>
          <span>再試行</span>
        </button>
      </div>
    </div>
  `;
}

async function initializePortalBlog() {
  if (!(await requirePortalAuth())) return;
  revealPortalApp();
  document.getElementById('portal-blog-main')?.classList.remove('hidden');
  document.getElementById('portal-blog-disabled-box')?.classList.add('hidden');
  showPortalBlogLoading();

  try {
    const blogDataPromise = fetchPortalBlogJson('/api/portal/blog')
      .catch((error) => ({ error }));
    const publicData = await fetchPortalBlogJson('/api/public-data');
    if (!publicData.response.ok) {
      throw new Error(`公開データの取得に失敗しました (${publicData.response.status})`);
    }
    appData = publicData.data;
    const settings = appData.settings || {};
    if (typeof applySiteBrandingAndTheme === 'function') {
      applySiteBrandingAndTheme(settings);
      try {
        localStorage.setItem(SITE_BRANDING_CACHE_KEY, JSON.stringify(settings));
      } catch (_) {}
    }
    if (!isFeatureEnabled(appData.settings || {}, SITE_FEATURES.find((feature) => feature.id === 'portal_show_blog'))) {
      window.location.replace(window.tenantPath('/portal/'));
      return;
    }
    populatePortalBlogAttributes();
    await loadPortalBlogData(blogDataPromise);
  } catch (error) {
    console.error('ブログページの初期化に失敗しました', error);
    showPortalBlogLoadError(error);
  }
}

function populatePortalBlogAttributes() {
  const select = document.getElementById('portal-blog-attr-filter');
  if (!select) return;
  const attrs = appData.attributes || [];
  select.innerHTML =
    '<option value="">すべての属性</option>' +
    attrs.map((a) => `<option value="${escapeHtml(String(a.id))}">${escapeHtml(a.name)}</option>`).join('');
}

async function loadPortalBlogData(blogDataPromise) {
  const result = await (blogDataPromise || fetchPortalBlogJson('/api/portal/blog'));
  if (result.error) throw result.error;
  const { response: res, data } = result;
  if (res.status === 403) {
    document.getElementById('portal-blog-main')?.classList.add('hidden');
    document.getElementById('portal-blog-disabled-box')?.classList.remove('hidden');
    return;
  }

  if (!res.ok) throw new Error(`ブログ記事の取得に失敗しました (${res.status})`);
  if (!data.enabled) {
    document.getElementById('portal-blog-main')?.classList.add('hidden');
    document.getElementById('portal-blog-disabled-box')?.classList.remove('hidden');
    return;
  }

  // 部員投稿が停止されている場合は新規執筆ボタンを非表示
  if (!data.allowMemberPost) {
    document.getElementById('btn-write-new-blog')?.classList.add('hidden');
    document.getElementById('hero-write-blog-btn')?.classList.add('hidden');
  }

  portalPublishedPosts = data.posts || [];
  portalDraftPosts = data.drafts || [];

  document.getElementById('badge-published-count').textContent = String(portalPublishedPosts.length);
  document.getElementById('badge-drafts-count').textContent = String(portalDraftPosts.length);

  filterPortalBlogPosts();
  renderPortalBlogDrafts();
}

function switchPortalBlogTab(tab) {
  const tabPub = document.getElementById('tab-portal-blog-published');
  const tabDraft = document.getElementById('tab-portal-blog-drafts');
  const panePub = document.getElementById('pane-portal-blog-published');
  const paneDraft = document.getElementById('pane-portal-blog-drafts');

  if (tab === 'drafts') {
    tabDraft.classList.add('is-active');
    tabPub.classList.remove('is-active');
    paneDraft.classList.remove('hidden');
    panePub.classList.add('hidden');
  } else {
    tabPub.classList.add('is-active');
    tabDraft.classList.remove('is-active');
    panePub.classList.remove('hidden');
    paneDraft.classList.add('hidden');
  }
}

function filterPortalBlogPosts() {
  const kw = (document.getElementById('portal-blog-search')?.value || '').trim().toLowerCase();
  const attrId = document.getElementById('portal-blog-attr-filter')?.value || '';
  const vis = document.getElementById('portal-blog-vis-filter')?.value || '';

  const filtered = portalPublishedPosts.filter((p) => {
    if (attrId && String(p.attribute_id || '') !== attrId) return false;
    if (vis && (p.visibility || 'member') !== vis) return false;
    if (kw) {
      const hay = `${p.title} ${p.summary} ${p.author} ${p.tags} ${p.attribute_name || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  renderPortalPublishedGrid(filtered);
}

function renderPortalPublishedGrid(posts) {
  const grid = document.getElementById('portal-blog-published-grid');
  if (!grid) return;

  if (posts.length === 0) {
    grid.innerHTML = `
      <div class="column is-12">
        <div class="box has-text-centered py-6">
          <p class="has-text-grey mb-3">表示できる公開記事がまだありません。</p>
          <a href="${window.tenantPath('/portal/blog-editor/')}" class="button is-info is-small">最初の記事を書いてみる</a>
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = posts
    .map((p) => {
      const attrColor = p.attribute_color || '#0ea5e9';
      const isPublic = p.visibility === 'public';
      const dateLabel = p.published_at || p.created_at || '';
      const tagList = (p.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean);

      const thumbHtml = p.cover_image
        ? `<img src="${escapeHtml(p.cover_image)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
        : `<div style="width:100%; height:100%; background: linear-gradient(135deg, ${escapeHtml(
            attrColor
          )}, #0f172a); display:flex; align-items:center; justify-content:center; color:#fff;">
             <i class="fa-solid fa-newspaper fa-3x" style="opacity:0.85;"></i>
           </div>`;

      return `
        <div class="column is-12-mobile is-6-tablet is-4-desktop">
          <article class="box p-0 portal-blog-card">
            <div class="portal-blog-thumb" onclick="location.href=window.tenantPath('/blog/post?id=${encodeURIComponent(p.id)}')">
              ${thumbHtml}
              <div style="position:absolute; top:10px; left:10px; display:flex; gap:0.35rem; flex-wrap:wrap;">
                ${
                  isPublic
                    ? `<span class="tag is-success has-text-weight-bold"><i class="fa-solid fa-globe mr-1"></i>一般公開</span>`
                    : `<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-lock mr-1"></i>部員限定</span>`
                }
                ${
                  Number(p.is_pinned) === 1
                    ? `<span class="tag is-info has-text-weight-bold"><i class="fa-solid fa-thumbtack mr-1"></i>おすすめ</span>`
                    : ''
                }
              </div>
            </div>

            <div class="portal-blog-body">
              <div class="is-flex is-align-items-center is-justify-content-space-between mb-2" style="gap:0.4rem;">
                ${
                  p.attribute_name
                    ? `<span class="tag is-small has-text-white has-text-weight-semibold" style="background-color:${escapeHtml(
                        attrColor
                      )};">${escapeHtml(p.attribute_name)}</span>`
                    : `<span class="tag is-small is-light">活動記録</span>`
                }
                <span class="is-size-7 has-text-grey">${escapeHtml(dateLabel)}</span>
              </div>

              <h2 class="title is-5 mb-2" style="cursor:pointer; line-height:1.45;" onclick="location.href=window.tenantPath('/blog/post?id=${encodeURIComponent(
                p.id
              )}')">
                ${escapeHtml(p.title)}
              </h2>
              <p class="is-size-7 has-text-grey-dark mb-3" style="line-height:1.6;">
                ${escapeHtml(p.summary || '記事を読む...')}
              </p>

              <div style="margin-top:auto;">
                ${
                  tagList.length > 0
                    ? `<div class="tags mb-2">
                         ${tagList
                           .slice(0, 4)
                           .map((t) => `<span class="tag is-small is-info is-light">#${escapeHtml(t)}</span>`)
                           .join('')}
                       </div>`
                    : ''
                }
                <div class="is-flex is-align-items-center is-justify-content-space-between pt-2" style="border-top:1px solid rgba(148,163,184,0.2);">
                  <span class="is-size-7 has-text-grey">
                    <i class="fa-solid fa-pen-nib mr-1"></i>${escapeHtml(p.author)}
                  </span>
                  <a href="${window.tenantPath(`/blog/post/?id=${encodeURIComponent(p.id)}`)}" class="button is-small is-info is-light">
                    <span>記事を読む</span>
                    <span class="icon is-small"><i class="fa-solid fa-arrow-right"></i></span>
                  </a>
                </div>
              </div>
            </div>
          </article>
        </div>
      `;
    })
    .join('');
}

function renderPortalBlogDrafts() {
  const container = document.getElementById('portal-blog-drafts-list');
  if (!container) return;

  if (portalDraftPosts.length === 0) {
    container.innerHTML = `
      <div class="box has-text-centered py-6">
        <p class="has-text-grey mb-3">現在、下書きや承認待ちの記事はありません。</p>
        <a href="${window.tenantPath('/portal/blog-editor/')}" class="button is-info is-small">新しい記事を執筆する</a>
      </div>
    `;
    return;
  }

  container.innerHTML = portalDraftPosts
    .map((p) => {
      const isPending = p.status === 'pending';
      return `
        <div class="box p-4 mb-3">
          <div class="level is-mobile" style="flex-wrap:wrap; gap:0.75rem;">
            <div class="level-left" style="max-width:72%;">
              <div>
                <div class="tags mb-1">
                  ${
                    isPending
                      ? `<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-hourglass-half mr-1"></i>幹部の承認待ち</span>`
                      : `<span class="tag is-light has-text-weight-bold"><i class="fa-solid fa-file-lines mr-1"></i>下書き保存中</span>`
                  }
                  ${
                    p.attribute_name
                      ? `<span class="tag is-small has-text-white" style="background-color:${escapeHtml(
                          p.attribute_color || '#0ea5e9'
                        )};">${escapeHtml(p.attribute_name)}</span>`
                      : ''
                  }
                  <span class="is-size-7 has-text-grey ml-1">執筆者: ${escapeHtml(p.author)} / 更新: ${escapeHtml(
        p.updated_at || p.created_at || '-'
      )}</span>
                </div>
                <h3 class="title is-5 mb-1">${escapeHtml(p.title)}</h3>
                <p class="is-size-7 has-text-grey mb-0">${escapeHtml(p.summary || '（概要未入力）')}</p>
              </div>
            </div>
            <div class="level-right">
              <a href="${window.tenantPath(`/portal/blog-editor/?id=${encodeURIComponent(p.id)}`)}" class="button is-info is-small">
                <span class="icon is-small"><i class="fa-solid fa-pen"></i></span>
                <span>編集を続ける</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}
