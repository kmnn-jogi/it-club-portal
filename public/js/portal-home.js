// =============================================================
// ポータルホーム専用スクリプト（/portal/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await requirePortalAuth({ inlineLock: true });
  if (ok) {
    await enterPortalHome();
  }
});

async function unlockSite() {
  const password = document.getElementById('site-password-input').value;
  const rememberMode = document.querySelector('input[name="remember-mode"]:checked')?.value || 'browser';

  const res = await fetch('/api/site-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, rememberMode }),
  });
  const data = await res.json();

  if (data.success) {
    siteToken = data.token;
    if (rememberMode === 'browser' || rememberMode === 'ip') {
      localStorage.setItem('it_club_site_token', siteToken);
    } else {
      sessionStorage.setItem('it_club_site_token', siteToken);
    }
    document.getElementById('site-lock-error').classList.add('hidden');

    // サブページからリダイレクトされてきた場合は元のURLへ戻す
    const redirect = new URLSearchParams(window.location.search).get('redirect');
    if (redirect && redirect.startsWith('/portal')) {
      window.location.replace(redirect);
      return;
    }

    renderPortalShell();
    await enterPortalHome();
    showToast('ポータルに入室しました', 'success', 2500);
  } else {
    document.getElementById('site-lock-error').classList.remove('hidden');
    showToast('部員用パスワードが正しくありません', 'error');
  }
}

async function enterPortalHome() {
  document.getElementById('site-lock-screen')?.classList.add('hidden');
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  const s = appData.settings || {};
  document.getElementById('card-drive-link').href = s.drive_url || '#';
  document.getElementById('works-count-badge').textContent = (appData.works || []).length;

  applyHeroDesign(s);
  renderAnnouncements();
  renderSnsLinks();
  await loadHomeSchedule();

  // お知らせ共有URL（?news=ID または #news/ID）でのアクセス時は該当カードを自動展開＆スクロール
  const params = new URLSearchParams(window.location.search);
  const queryNewsId = params.get('news');
  const hashNewsMatch = (window.location.hash || '').match(/^#news\/(\d+)$/);
  const targetNewsId = queryNewsId ? Number(queryNewsId) : hashNewsMatch ? Number(hashNewsMatch[1]) : null;
  if (targetNewsId) {
    focusAnnouncementCard(targetNewsId);
  }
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

async function loadHomeSchedule() {
  const container = document.getElementById('schedule-list');
  if (!container) return;
  try {
    const res = await memberFetch('/api/schedule?limit=3');
    const data = await res.json();

    if (!data.schedules || data.schedules.length === 0) {
      container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在予定されている活動日程はありません（または未設定です）。</div></div>`;
      return;
    }

    container.innerHTML = data.schedules
      .map(
        (item, idx) => `
      <div class="column is-4">
        <div class="box schedule-card" style="border-top: 4px solid ${escapeHtml(item.sourceColor || '#0ea5e9')};">
          <div class="mb-2">
            <span class="tag is-info is-light mr-1">${idx === 0 ? '次回活動' : `第${idx + 1}回`}</span>
            ${item.sourceName ? `<span class="tag has-text-white" style="background-color: ${escapeHtml(item.sourceColor || '#0ea5e9')};">${escapeHtml(item.sourceName)}</span>` : ''}
          </div>
          <p class="title is-4 mb-1">${escapeHtml(item.date)}</p>
          <p class="subtitle is-6 has-text-grey mb-2">
            <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
            ${escapeHtml(item.time)}
          </p>
          ${(item.extras || [])
            .map(
              (ex) => `<p class="is-size-7 mb-1"><strong>${escapeHtml(ex.label)}：</strong>${escapeHtml(ex.value)}</p>`
            )
            .join('')}
        </div>
      </div>`
      )
      .join('');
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
      <div class="news-detail-body" onclick="event.stopPropagation()">${formatRichContent(item.content)}</div>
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
