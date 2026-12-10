const PLATFORM_TOKEN_KEY = 'it_club_superadmin_token';
let platformToken = sessionStorage.getItem(PLATFORM_TOKEN_KEY) || '';
let platformTenantsCache = [];
let currentPlatformPage = 'dashboard';

const PLATFORM_PAGE_LABELS = {
  dashboard: 'ダッシュボード',
  clubs: 'クラブ管理',
  settings: 'サイト設定',
  'site-map': 'サイト関係図',
  messages: '管理者メッセージ',
  notices: 'お知らせ配信',
  backup: 'バックアップ・復元',
};

const PLATFORM_SITE_FEATURES = [
  { key: 'direct_portal_mode', label: 'トップからポータルへ直接移動', area: 'トップ', defaultEnabled: false },
  { key: 'index_show_about', label: 'クラブ紹介', area: 'クラブトップ' },
  { key: 'index_show_showcase', label: '作品展示への案内', area: 'クラブトップ', masterKey: 'showcase_enabled' },
  { key: 'index_show_blog', label: 'ブログへの案内', area: 'クラブトップ', masterKey: 'blog_enabled' },
  { key: 'index_show_sns', label: 'SNS・外部リンク', area: 'クラブトップ' },
  { key: 'index_show_portal_link', label: '部員ポータルへの入口', area: 'クラブトップ' },
  { key: 'portal_show_schedule', label: '活動予定', area: '部員ポータル' },
  { key: 'portal_show_news', label: '部内お知らせ', area: '部員ポータル' },
  { key: 'portal_show_works', label: '作品一覧', area: '部員ポータル' },
  { key: 'portal_show_drive', label: '共有ドライブ', area: '部員ポータル' },
  { key: 'portal_show_sns', label: 'SNS・外部リンク', area: '部員ポータル' },
  { key: 'portal_show_forms', label: 'アンケート・フォーム', area: '部員ポータル' },
  { key: 'portal_show_blog', label: 'ブログ', area: '部員ポータル', masterKey: 'blog_enabled' },
  { key: 'showcase_enabled', label: '作品展示ギャラリー', area: '一般公開', defaultEnabled: false },
  { key: 'blog_enabled', label: 'ブログ機能', area: '一般公開', defaultEnabled: false },
  { key: 'blog_allow_member_post', label: '部員のブログ投稿', area: 'ブログ' },
];

function setPlatformPage(page) {
  if (!Object.prototype.hasOwnProperty.call(PLATFORM_PAGE_LABELS, page)) return;
  currentPlatformPage = page;
  document.querySelectorAll('[data-platform-nav]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.platformNav === page);
  });
  document.querySelectorAll('[data-platform-section]').forEach((section) => {
    section.classList.toggle('hidden', section.dataset.platformSection !== page);
  });
  document.getElementById('platform-page-title').textContent = PLATFORM_PAGE_LABELS[page];
  if (page === 'site-map') loadPlatformSiteMap();
  if (page === 'settings') {
    loadPlatformSiteSettings().catch((error) => showPlatformError(error.message));
  }
  if (page === 'messages') loadPlatformMessages(true);
  if (page === 'notices') loadPlatformNotices();
}

function isSettingEnabled(value, defaultEnabled = true) {
  if (value === undefined || value === null || value === '') return defaultEnabled;
  return value === '1' || value === 'true';
}

function settingLabel(key) {
  const known = PLATFORM_SITE_FEATURES.find((feature) => feature.key === key);
  if (known) return known.label;
  return key.replace(/_/g, ' ');
}

async function loadPlatformSiteMap() {
  const container = document.getElementById('platform-site-map');
  if (!container) return;
  if (!platformTenantsCache.length) {
    container.innerHTML = '<p class="has-text-grey">登録されているクラブはありません。</p>';
    return;
  }
  container.innerHTML = '<p class="has-text-grey"><span class="icon"><i class="fa-solid fa-spinner fa-spin"></i></span> クラブ設定を読み込んでいます...</p>';
  try {
    const tenantSettings = [];
    for (let offset = 0; offset < platformTenantsCache.length; offset += 8) {
      const batch = platformTenantsCache.slice(offset, offset + 8);
      const results = await Promise.all(batch.map(async (tenant) => {
        try {
          const data = await platformApi(
            `/api/platform/tenants/${encodeURIComponent(tenant.id)}/settings`
          );
          return { tenant, settings: data.settings || [], error: '' };
        } catch (error) {
          return { tenant, settings: [], error: error.message || '設定を取得できませんでした。' };
        }
      }));
      tenantSettings.push(...results);
    }

    container.innerHTML = `
      <div class="platform-map-root"><i class="fa-solid fa-list"></i> クラブ一覧ページ <code>/clubs</code></div>
      <div class="platform-map-clubs">
        ${tenantSettings.map(({ tenant, settings, error }) => {
          const settingMap = new Map(settings.map((setting) => [setting.key, setting.value]));
          const active = Number(tenant.is_active) === 1;
          const activeFeatures = error ? [] : PLATFORM_SITE_FEATURES.map((feature) => {
            const enabled = isSettingEnabled(
              settingMap.get(feature.key),
              feature.defaultEnabled !== false
            ) && (!feature.masterKey || isSettingEnabled(
              settingMap.get(feature.masterKey),
              feature.masterDefaultEnabled !== false
            ));
            return { ...feature, enabled };
          });
          const featureGroups = ['クラブトップ', '部員ポータル', '一般公開', 'ブログ', 'トップ']
            .map((area) => ({
              area,
              features: activeFeatures.filter((feature) => feature.area === area),
            }))
            .filter((group) => group.features.length);
          const slug = encodeURIComponent(tenant.slug);
          const featureHtml = featureGroups.map((group) => `
            <div class="platform-map-node">
              <strong>${platformEscape(group.area)}の機能</strong>
              <div class="platform-feature-list">
                ${group.features.map((feature) => `
                  <span class="platform-feature ${feature.enabled ? '' : 'is-disabled'}">
                    ${feature.enabled ? 'ON' : 'OFF'} ・ ${platformEscape(feature.label)}
                  </span>
                `).join('')}
              </div>
            </div>
          `).join('');
          const settingsTable = settings.map((setting) => `
            <tr><th>${platformEscape(settingLabel(setting.key))}<br /><code>${platformEscape(setting.key)}</code></th>
              <td style="white-space:pre-wrap;overflow-wrap:anywhere;">${platformEscape(setting.value || '（未設定）')}</td></tr>
          `).join('');
          return `
            <article class="platform-map-club">
              <div class="is-flex is-align-items-center is-flex-wrap-wrap" style="gap:.5rem;">
                <strong>${platformEscape(tenant.site_name || tenant.name)}</strong>
                <span class="tag ${active ? 'is-success is-light' : 'is-light'}">${active ? '公開中' : '停止中'}</span>
                <code>/${platformEscape(tenant.slug)}/</code>
              </div>
              <div class="platform-map-tree">
                ${error ? `<p class="has-text-danger">${platformEscape(error)}</p>` : ''}
                <div class="platform-map-node">
                  <strong>クラブトップ</strong>
                  ${active ? `<a href="/${slug}/" target="_blank" rel="noopener noreferrer">/${platformEscape(tenant.slug)}/</a>` : '<span class="has-text-grey">停止中のためアクセス不可</span>'}
                </div>
                <div class="platform-map-node">
                  <strong>部員ポータル</strong>
                  ${active ? `<a href="/${slug}/portal/" target="_blank" rel="noopener noreferrer">/${platformEscape(tenant.slug)}/portal/</a>` : '<span class="has-text-grey">停止中のためアクセス不可</span>'}
                </div>
                ${featureHtml}
                ${error ? '' : `<details class="platform-map-settings">
                  <summary class="has-text-link" style="cursor:pointer;">読み込んだ設定項目（${settings.length}）</summary>
                  <div class="table-container mt-2">
                    <table class="table is-fullwidth is-bordered is-striped is-narrow">
                      <thead><tr><th>設定項目</th><th>設定値</th></tr></thead>
                      <tbody>${settingsTable || '<tr><td colspan="2">設定はありません。</td></tr>'}</tbody>
                    </table>
                  </div>
                </details>`}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  } catch (error) {
    container.innerHTML = `<p class="has-text-danger">${platformEscape(error.message || 'サイト関係図を読み込めませんでした。')}</p>`;
    showPlatformError(error.message);
  }
}

function platformEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function platformColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '#0ea5e9';
}

async function platformApi(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (platformToken) headers.set('Authorization', `Bearer ${platformToken}`);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { ...options, headers });
  let data;
  try {
    data = await response.json();
  } catch (_) {
    data = {};
  }
  if (!response.ok) {
    if (response.status === 401 && path !== '/api/platform/login') platformLogout(false);
    throw new Error(data.message || `通信に失敗しました（${response.status}）。`);
  }
  return data;
}

function showPlatformError(message) {
  const error = document.getElementById('platform-error');
  error.textContent = message;
  error.classList.remove('hidden');
}

function clearPlatformError() {
  const error = document.getElementById('platform-error');
  error.textContent = '';
  error.classList.add('hidden');
}

function renderPlatformNoticeTargets(tenants) {
  const container = document.getElementById('platform-notice-targets');
  const activeTenants = (tenants || []).filter((tenant) => tenant.is_active === 1);
  if (!activeTenants.length) {
    container.innerHTML = '<p class="column is-12 has-text-grey">配信できる稼働中のクラブがありません。</p>';
    return;
  }
  container.innerHTML = activeTenants.map((tenant) => `
    <label class="column is-6 is-4-desktop checkbox">
      <input class="platform-notice-target" type="checkbox" value="${platformEscape(tenant.id)}" />
      ${platformEscape(tenant.site_name || tenant.name)}
    </label>
  `).join('');
  document.getElementById('platform-notice-select-all').checked = false;
}

let activePlatformMessageThreadId = null;
let platformMessageThreads = [];

function renderPlatformMessageTenants(tenants) {
  const select = document.getElementById('platform-message-tenant');
  if (!select) return;
  const currentValue = select.value;
  select.innerHTML = (tenants || []).map((tenant) =>
    `<option value="${platformEscape(tenant.id)}">${platformEscape(tenant.site_name || tenant.name)}</option>`
  ).join('');
  if (currentValue && (tenants || []).some((tenant) => tenant.id === currentValue)) {
    select.value = currentValue;
  }
}

async function loadPlatformMessages(openFirst = true) {
  const list = document.getElementById('platform-message-list');
  const tenantId = document.getElementById('platform-message-tenant')?.value;
  if (!list) return;
  if (!tenantId) {
    list.innerHTML = '<p class="has-text-grey">クラブが登録されていません。</p>';
    return;
  }
  try {
    const data = await platformApi(`/api/platform/messages?tenantId=${encodeURIComponent(tenantId)}`);
    platformMessageThreads = Array.isArray(data.threads) ? data.threads : [];
    if (!platformMessageThreads.length) {
      activePlatformMessageThreadId = null;
      list.innerHTML = '<p class="has-text-grey p-3">このクラブのメッセージはまだありません。</p>';
      if (openFirst) showPlatformMessageComposer(true);
      return;
    }
    list.innerHTML = platformMessageThreads.map((thread) => `
      <div class="platform-message-row">
        <button type="button" class="platform-message-item ${Number(thread.id) === activePlatformMessageThreadId ? 'is-selected' : ''}"
          data-thread-id="${Number(thread.id)}">
          <span class="is-flex is-justify-content-space-between is-align-items-center">
            <strong>${platformEscape(thread.subject || '（件名なし）')}</strong>
            ${Number(thread.unread_count) ? `<span class="tag is-danger is-rounded is-small">${Number(thread.unread_count)}</span>` : ''}
          </span>
          <span class="is-size-7 has-text-grey">${platformEscape(thread.preview || '本文なし')}</span>
          <span class="is-size-7 has-text-grey">${platformEscape(thread.last_message_at || '')}</span>
        </button>
        <button type="button" class="button is-small is-danger is-light platform-thread-delete"
          data-delete-thread-id="${Number(thread.id)}" data-thread-subject="${platformEscape(thread.subject || '（件名なし）')}"
          aria-label="件名「${platformEscape(thread.subject || '（件名なし）')}」を削除">
          <span class="icon is-small"><i class="fa-solid fa-trash"></i></span>
        </button>
      </div>
    `).join('');
    if (openFirst) {
      const selected = platformMessageThreads.find(
        (thread) => Number(thread.id) === activePlatformMessageThreadId
      ) || platformMessageThreads[0];
      await openPlatformMessageThread(Number(selected.id));
    }
  } catch (error) {
    list.innerHTML = `<p class="has-text-danger p-3">${platformEscape(error.message)}</p>`;
    showPlatformError(error.message);
  }
}

async function openPlatformMessageThread(threadId) {
  const conversation = document.getElementById('platform-message-conversation');
  const form = document.getElementById('platform-message-form');
  try {
    const data = await platformApi(`/api/platform/messages/${encodeURIComponent(threadId)}`);
    activePlatformMessageThreadId = Number(data.thread.id);
    document.getElementById('platform-message-subject').value = data.thread.subject || '';
    document.getElementById('platform-message-editor').innerHTML = '';
    document.getElementById('platform-message-subject-field').classList.add('hidden');
    document.getElementById('platform-message-subject').required = false;
    form.classList.remove('hidden');
    conversation.innerHTML = `
      <h3 class="title is-5">${platformEscape(data.thread.tenant_name || '')} ・ ${platformEscape(data.thread.subject || '（件名なし）')}</h3>
      <div class="platform-message-conversation">
        ${(data.messages || []).map((message) => `
          <article class="platform-message-bubble ${message.sender_role === 'superadmin' ? 'is-own' : ''}">
            <div class="is-flex is-justify-content-space-between is-align-items-center mb-2">
              <strong>${message.sender_role === 'superadmin' ? '管理者' : 'クラブadmin'}</strong>
              <div class="is-flex is-align-items-center" style="gap:.5rem;">
                <time class="is-size-7 has-text-grey">${platformEscape(message.created_at || '')}</time>
              </div>
            </div>
            <div class="content">${window.RichEditorCommon?.sanitizeHtml(message.body_html || '') || ''}</div>
          </article>
        `).join('')}
      </div>
    `;
    await loadPlatformMessages(false);
  } catch (error) {
    conversation.innerHTML = `<div class="notification is-danger is-light">${platformEscape(error.message)}</div>`;
    showPlatformError(error.message);
  }
}

function showPlatformMessageComposer(isNew) {
  const form = document.getElementById('platform-message-form');
  const subjectField = document.getElementById('platform-message-subject-field');
  const subject = document.getElementById('platform-message-subject');
  const editor = document.getElementById('platform-message-editor');
  form.classList.remove('hidden');
  subjectField.classList.toggle('hidden', !isNew);
  subject.required = isNew;
  if (isNew) {
    activePlatformMessageThreadId = null;
    subject.value = '';
    editor.innerHTML = '';
    document.getElementById('platform-message-conversation').innerHTML = `
      <div class="notification is-info is-light">
        <strong>宛先：</strong>${platformEscape(document.getElementById('platform-message-tenant')?.selectedOptions[0]?.textContent || '')}<br />
        件名と本文を入力して送信してください。
      </div>
    `;
  }
  editor.focus();
}

function setPlatformLoggedIn(loggedIn) {
  document.getElementById('platform-login-panel').classList.toggle('hidden', loggedIn);
  document.getElementById('platform-app').classList.toggle('hidden', !loggedIn);
  document.getElementById('platform-logout').classList.toggle('hidden', !loggedIn);
}

async function loadTenantOverview() {
  clearPlatformError();
  const data = await platformApi('/api/platform/tenants');
  loadPlatformVersion();
  platformTenantsCache = data.tenants || [];
  document.getElementById('summary-clubs').textContent =
    `${data.summary?.active || 0} / ${data.summary?.total || 0}`;
  document.getElementById('summary-views').textContent =
    Number(data.summary?.totalViews || 0).toLocaleString('ja-JP');
  document.getElementById('summary-works').textContent =
    Number(data.summary?.totalWorks || 0).toLocaleString('ja-JP');
  document.getElementById('summary-recent-views').textContent =
    Number(data.summary?.recentViews || 0).toLocaleString('ja-JP');
  renderPlatformDashboardViews(platformTenantsCache);

  const list = document.getElementById('tenant-list');
  if (!data.tenants?.length) {
    list.innerHTML = '<div class="notification is-light">まだクラブが登録されていません。</div>';
    renderPlatformNoticeTargets([]);
    renderPlatformMessageTenants([]);
    await loadPlatformNotices();
    return;
  }

  list.innerHTML = data.tenants.map((tenant) => {
    const disabled = tenant.is_active !== 1;
    const accentColor = platformColor(tenant.site_main_color);
    const displayedPath = `/${tenant.slug}/`;
    const openUrl = `/${encodeURIComponent(tenant.slug)}/`;
    return `
      <article class="box tenant-card ${disabled ? 'is-disabled' : ''}" data-tenant-id="${platformEscape(tenant.id)}" style="--tenant-color:${accentColor}">
        <div class="columns is-vcentered is-multiline mb-1">
          <div class="column is-5">
            <p class="title is-5 mb-1 tenant-site-name">${platformEscape(tenant.site_name || tenant.name)}</p>
            <p class="is-size-7 has-text-grey slug-value">
              <a href="${platformEscape(openUrl)}" target="_blank" rel="noopener noreferrer">
                ${platformEscape(displayedPath)} <i class="fa-solid fa-arrow-up-right-from-square"></i>
              </a>
            </p>
            ${tenant.site_subtitle ? `<p class="is-size-7 mt-2">${platformEscape(tenant.site_subtitle)}</p>` : ''}
          </div>
          <div class="column is-2 tenant-stat">
            <p class="heading">累計閲覧</p>
            <p class="has-text-weight-semibold">${Number(tenant.total_views || 0).toLocaleString('ja-JP')}</p>
          </div>
          <div class="column is-2 tenant-stat">
            <p class="heading">作品数</p>
            <p class="has-text-weight-semibold">${Number(tenant.works_count || 0).toLocaleString('ja-JP')}</p>
          </div>
          <div class="column is-3 has-text-right-tablet">
            ${tenant.is_default ? '<span class="tag is-info is-light">既定サイト</span>' : ''}
            <span class="tag ${disabled ? 'is-light' : 'is-success is-light'}">${disabled ? '停止中' : '稼働中'}</span>
            <p class="is-size-7 has-text-grey mt-2">最終閲覧: ${platformEscape(tenant.last_view || '記録なし')}</p>
          </div>
        </div>
        <div class="buttons are-small mt-2 mb-1">
          ${disabled ? '' : `
            <button type="button" class="button is-info is-light tenant-access-button"
              data-id="${platformEscape(tenant.id)}" data-target="portal">
              <span class="icon"><i class="fa-solid fa-door-open"></i></span><span>ポータルを管理者として開く</span>
            </button>
            <button type="button" class="button is-link is-light tenant-access-button"
              data-id="${platformEscape(tenant.id)}" data-target="admin">
              <span class="icon"><i class="fa-solid fa-user-shield"></i></span><span>幹部ダッシュボードを開く</span>
            </button>
          `}
        </div>
        <details class="mt-3">
          <summary class="is-size-7 has-text-link" style="cursor:pointer;">クラブ情報・パスワードを管理</summary>
          <div class="columns is-multiline mt-2">
            <div class="column is-6">
              <form class="tenant-edit-form" data-id="${platformEscape(tenant.id)}">
                <h3 class="label">サイト情報</h3>
                <div class="field">
                  <label class="label is-small">クラブ名</label>
                  <input class="input is-small" name="name" maxlength="100" required value="${platformEscape(tenant.name)}" />
                </div>
                <div class="field">
                  <label class="label is-small">URL用クラブ名</label>
                  <input class="input is-small" name="slug" maxlength="40" pattern="[a-z0-9][a-z0-9-]{0,38}[a-z0-9]?" required value="${platformEscape(tenant.slug)}" />
                </div>
                <button class="button is-small is-info" type="submit">情報を保存</button>
                ${tenant.is_default ? '' : `
                  <button class="button is-small ${disabled ? 'is-success' : 'is-warning'} tenant-status-button"
                    type="button" data-id="${platformEscape(tenant.id)}" data-active="${disabled ? '0' : '1'}">
                    ${disabled ? 'クラブサイトを再開' : 'クラブサイトを一時停止'}
                  </button>
                `}
              </form>
            </div>
            <div class="column is-6">
              <form class="tenant-password-form" data-id="${platformEscape(tenant.id)}">
                <h3 class="label">パスワードを再設定</h3>
                <div class="field">
                  <label class="label is-small">新しい管理者パスワード</label>
                  <input class="input is-small" name="adminPassword" type="password" minlength="4" maxlength="256" autocomplete="new-password" />
                </div>
                <div class="field">
                  <label class="label is-small">新しい部員用パスワード</label>
                  <input class="input is-small" name="memberPassword" type="password" minlength="4" maxlength="256" autocomplete="new-password" />
                </div>
                <button class="button is-small is-light" type="submit">入力したパスワードを更新</button>
                <p class="help">空欄のパスワードは変更されません。</p>
              </form>
            </div>
          </div>
          <p class="is-size-7 has-text-grey mt-2">
            管理者PW: ${tenant.admin_password_configured ? '設定済み' : '未設定'} /
            部員PW: ${tenant.member_password_configured ? '設定済み' : '未設定'}
          </p>
          <div class="mt-4">
            <button type="button" class="button is-small is-light tenant-settings-button"
              data-id="${platformEscape(tenant.id)}" aria-expanded="false">
              <span class="icon"><i class="fa-solid fa-list-check"></i></span>
              <span>設定の詳細を表示</span>
            </button>
            <div class="tenant-settings-result mt-3 hidden" data-id="${platformEscape(tenant.id)}"></div>
          </div>
        </details>
      </article>
    `;
  }).join('');
  renderPlatformNoticeTargets(data.tenants);
  renderPlatformMessageTenants(data.tenants);
  await loadPlatformNotices();
  await loadPlatformMessages(false);
  if (currentPlatformPage === 'site-map') await loadPlatformSiteMap();
}

async function loadPlatformVersion() {
  const badge = document.getElementById('platform-build-version');
  if (!badge) return;
  try {
    const data = await platformApi('/api/platform/version');
    badge.textContent = `v${data.semver || '1.0.0'} · ${data.version || 'unknown'}`;
    badge.title = `Git commit: ${data.commit || 'unknown'} / branch: ${data.branch || 'unknown'}`;
    badge.classList.remove('hidden', 'is-warning');
    badge.classList.add('is-info', 'is-light');
  } catch (error) {
    badge.textContent = 'Version 取得失敗';
    badge.title = error.message || '現在のバージョンを取得できませんでした。';
    badge.classList.remove('hidden', 'is-info', 'is-light');
    badge.classList.add('is-warning', 'is-light');
  }
}

async function loadPlatformSiteSettings() {
  const data = await platformApi('/api/platform/settings');
  document.getElementById('platform-clubs-page-title').value =
    data.clubs_page_title || '部活サイト一覧';
}

function renderPlatformDashboardViews(tenants) {
  const container = document.getElementById('platform-dashboard-views');
  if (!container) return;
  const rankedTenants = [...(tenants || [])]
    .sort((left, right) => Number(right.recent_views || 0) - Number(left.recent_views || 0));
  if (!rankedTenants.length) {
    container.innerHTML = '<p class="has-text-grey">登録されているクラブはありません。</p>';
    return;
  }
  const maxValue = Math.max(
    1,
    ...rankedTenants.flatMap((tenant) => tenant.recent_hourly || [])
      .map((value) => Number(value) || 0)
  );
  const magnitude = 10 ** Math.floor(Math.log10(maxValue));
  const normalizedMax = maxValue / magnitude;
  const axisMax = (normalizedMax <= 1 ? 1 : normalizedMax <= 2 ? 2 : normalizedMax <= 5 ? 5 : 10) * magnitude;
  const chartWidth = 760;
  const chartHeight = 300;
  const plot = { left: 48, right: 16, top: 16, bottom: 38 };
  const plotWidth = chartWidth - plot.left - plot.right;
  const plotHeight = chartHeight - plot.top - plot.bottom;
  const pointX = (index) => plot.left + (index / 23) * plotWidth;
  const pointY = (value) => plot.top + plotHeight - ((Number(value) || 0) / axisMax) * plotHeight;
  const gridLines = Array.from({ length: 5 }, (_, index) => {
    const value = axisMax * (4 - index) / 4;
    const y = pointY(value);
    return `<g><line x1="${plot.left}" y1="${y}" x2="${chartWidth - plot.right}" y2="${y}" stroke="currentColor" opacity=".14" />
      <text x="${plot.left - 8}" y="${y + 4}" text-anchor="end" fill="currentColor" opacity=".72" font-size="11">${Math.round(value).toLocaleString('ja-JP')}</text></g>`;
  }).join('');
  const series = rankedTenants.map((tenant) => {
    const values = Array.isArray(tenant.recent_hourly) ? tenant.recent_hourly : Array(24).fill(0);
    const points = values.map((value, index) => `${pointX(index)},${pointY(value)}`).join(' ');
    const color = platformColor(tenant.site_main_color);
    const circles = values.map((value, index) => `
      <circle cx="${pointX(index)}" cy="${pointY(value)}" r="2.5" fill="${color}">
        <title>${platformEscape(tenant.site_name || tenant.name)}・${Number(value || 0)}回</title>
      </circle>
    `).join('');
    return `<g><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />${circles}</g>`;
  }).join('');
  const timeLabels = [0, 6, 12, 18, 23].map((index) => {
    const hour = rankedTenants[0].recent_hour_labels?.[index];
    return `<text x="${pointX(index)}" y="${chartHeight - 10}" text-anchor="middle" fill="currentColor" opacity=".72" font-size="11">${hour === undefined ? `${index}h` : `${hour}時`}</text>`;
  }).join('');
  container.innerHTML = `
    <div class="platform-dashboard-chart-scroll">
      <svg class="platform-dashboard-chart" viewBox="0 0 ${chartWidth} ${chartHeight}" role="img"
        aria-label="直近24時間のクラブ別閲覧数を示す折れ線グラフ">
        ${gridLines}${series}${timeLabels}
      </svg>
    </div>
    <ul class="platform-dashboard-legend" aria-label="グラフの凡例">
      ${rankedTenants.map((tenant) => `
        <li><span class="platform-dashboard-legend-swatch" style="--legend-color:${platformColor(tenant.site_main_color)}"></span>
          <span>${platformEscape(tenant.site_name || tenant.name)}</span>
          <strong>${Number(tenant.recent_views || 0).toLocaleString('ja-JP')}回</strong>
        </li>
      `).join('')}
    </ul>
  `;
}

async function loadPlatformNotices() {
  const container = document.getElementById('platform-notice-list');
  if (!container) return;
  const data = await platformApi('/api/platform/notices');
  if (!data.notices?.length) {
    container.innerHTML = '<p class="has-text-grey">配信済みのお知らせはありません。</p>';
    return;
  }
  container.innerHTML = data.notices.map((notice) => {
    const recipients = (notice.targets || [])
      .map((target) => platformEscape(target.name))
      .join('、');
    const content = window.RichEditorCommon?.sanitizeHtml(notice.content_html || '') || '';
    return `
      <article class="box">
        <div class="is-flex is-justify-content-space-between is-align-items-flex-start" style="gap:1rem;">
          <div class="is-flex-grow-1">
            <h4 class="title is-6 mb-1">${platformEscape(notice.title)}</h4>
            <p class="help mb-3">${platformEscape(notice.created_at)} ・ 配信先: ${recipients || 'なし'}</p>
            <div class="content">${content}</div>
          </div>
          <button type="button" class="button is-small is-danger is-light platform-notice-delete"
            data-id="${Number(notice.id)}" aria-label="お知らせを削除">
            <span class="icon"><i class="fa-solid fa-trash"></i></span>
          </button>
        </div>
      </article>
    `;
  }).join('');
}

async function platformLogout(showMessage = true) {
  const token = platformToken;
  platformToken = '';
  sessionStorage.removeItem(PLATFORM_TOKEN_KEY);
  setPlatformLoggedIn(false);
  if (token) {
    try {
      await fetch('/api/platform/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (_) {}
  }
  if (showMessage) clearPlatformError();
}

document.getElementById('platform-login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  clearPlatformError();
  const passwordInput = document.getElementById('platform-password');
  try {
    const data = await platformApi('/api/platform/login', {
      method: 'POST',
      body: JSON.stringify({ password: passwordInput.value }),
    });
    platformToken = data.token;
    sessionStorage.setItem(PLATFORM_TOKEN_KEY, platformToken);
    passwordInput.value = '';
    setPlatformLoggedIn(true);
    await loadTenantOverview();
  } catch (error) {
    showPlatformError(error.message);
  }
});

document.getElementById('tenant-create-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  clearPlatformError();
  const form = event.currentTarget;
  const payload = {
    name: document.getElementById('tenant-name').value.trim(),
    slug: document.getElementById('tenant-slug').value.trim().toLowerCase(),
    adminPassword: document.getElementById('tenant-admin-password').value,
    memberPassword: document.getElementById('tenant-member-password').value,
  };
  try {
    await platformApi('/api/platform/tenants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    form.reset();
    await loadTenantOverview();
  } catch (error) {
    showPlatformError(error.message);
  }
});

document.getElementById('tenant-list').addEventListener('submit', async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  clearPlatformError();
  const id = form.dataset.id;
  try {
    if (form.classList.contains('tenant-edit-form')) {
      const formData = new FormData(form);
      await platformApi(`/api/platform/tenants/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: formData.get('name'),
          slug: formData.get('slug'),
        }),
      });
    } else if (form.classList.contains('tenant-password-form')) {
      const formData = new FormData(form);
      const payload = {};
      for (const key of ['adminPassword', 'memberPassword']) {
        const value = String(formData.get(key) || '');
        if (value) payload[key] = value;
      }
      if (!Object.keys(payload).length) throw new Error('変更するパスワードを入力してください。');
      await platformApi(`/api/platform/tenants/${encodeURIComponent(id)}/passwords`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }
    await loadTenantOverview();
  } catch (error) {
    showPlatformError(error.message);
  }
});

document.getElementById('tenant-list').addEventListener('click', async (event) => {
  const accessButton = event.target.closest('.tenant-access-button');
  if (accessButton) {
    const tenant = platformTenantsCache.find((item) => item.id === accessButton.dataset.id);
    if (!tenant) {
      showPlatformError('クラブ情報を確認できません。画面を更新してください。');
      return;
    }
    const target = accessButton.dataset.target;
    const accessWindow = window.open('about:blank', '_blank');
    if (!accessWindow) {
      showPlatformError('新しいタブを開けませんでした。ポップアップを許可してください。');
      return;
    }
    accessWindow.opener = null;
    accessWindow.document.title = '管理者アクセスを準備中';
    accessWindow.document.body.textContent = '安全なアクセスリンクを準備しています…';
    accessButton.disabled = true;
    try {
      const data = await platformApi(
        `/api/platform/tenants/${encodeURIComponent(tenant.id)}/access-ticket`,
        { method: 'POST', body: JSON.stringify({ target }) }
      );
      const path = target === 'portal' ? 'portal/' : 'admin';
      accessWindow.location.replace(
        `${window.location.origin}/${encodeURIComponent(data.slug)}/${path}#platform-access=${encodeURIComponent(data.ticket)}`
      );
      clearPlatformError();
    } catch (error) {
      accessWindow.close();
      showPlatformError(error.message || '一時アクセスを開始できませんでした。');
    } finally {
      accessButton.disabled = false;
    }
    return;
  }

  const settingsButton = event.target.closest('.tenant-settings-button');
  if (settingsButton) {
    const result = Array.from(document.querySelectorAll('.tenant-settings-result'))
      .find((element) => element.dataset.id === settingsButton.dataset.id);
    if (!result) return;
    if (!result.innerHTML) {
      settingsButton.classList.add('is-loading');
      try {
        const data = await platformApi(
          `/api/platform/tenants/${encodeURIComponent(settingsButton.dataset.id)}/settings`
        );
        result.innerHTML = data.settings?.length
          ? `<div class="table-container"><table class="table is-fullwidth is-bordered is-striped is-narrow">
              <thead><tr><th>設定項目（key）</th><th>値</th></tr></thead>
              <tbody>${data.settings.map((setting) => `
                <tr><th>${platformEscape(setting.key)}</th><td style="overflow-wrap:anywhere;white-space:pre-wrap;">${platformEscape(setting.value)}</td></tr>
              `).join('')}</tbody>
            </table></div>`
          : '<p class="has-text-grey">設定項目はありません。</p>';
      } catch (error) {
        showPlatformError(error.message);
        return;
      } finally {
        settingsButton.classList.remove('is-loading');
      }
    }
    const expanded = settingsButton.getAttribute('aria-expanded') !== 'true';
    result.classList.toggle('hidden', !expanded);
    settingsButton.setAttribute('aria-expanded', String(expanded));
    settingsButton.querySelector('span:last-child').textContent =
      expanded ? '設定の詳細を隠す' : '設定の詳細を表示';
    return;
  }

  const button = event.target.closest('.tenant-status-button');
  if (!button) return;
  const willDisable = button.dataset.active === '1';
  if (willDisable && !window.confirm('このクラブサイトを一時停止しますか？保存済みデータは削除されず、あとから再開できます。')) return;
  clearPlatformError();
  const card = button.closest('[data-tenant-id]');
  const formData = new FormData(card.querySelector('.tenant-edit-form'));
  try {
    await platformApi(`/api/platform/tenants/${encodeURIComponent(button.dataset.id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: formData.get('name'),
        slug: formData.get('slug'),
        is_active: willDisable ? 0 : 1,
      }),
    });
    await loadTenantOverview();
  } catch (error) {
    showPlatformError(error.message);
  }
});

document.getElementById('platform-notice-select-all').addEventListener('change', (event) => {
  document.querySelectorAll('.platform-notice-target').forEach((input) => {
    input.checked = event.currentTarget.checked;
  });
});

document.getElementById('platform-notice-targets').addEventListener('change', () => {
  const targets = Array.from(document.querySelectorAll('.platform-notice-target'));
  document.getElementById('platform-notice-select-all').checked =
    targets.length > 0 && targets.every((input) => input.checked);
});

document.querySelectorAll('[data-notice-command], [data-notice-action]').forEach((button) => {
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    const action = button.dataset.noticeAction;
    if (action === 'table') {
      window.RichEditorCommon?.insertTable('platform-notice-editor', 3, 2);
      return;
    }
    if (action === 'link') {
      const url = window.prompt('リンク先のURL（https://...）を入力してください：');
      if (!url) return;
      const safeUrl = url.trim();
      if (!/^https?:\/\//i.test(safeUrl)) {
        showPlatformError('有効なHTTPSまたはHTTPのURLを入力してください。');
        return;
      }
      const text = window.prompt('リンクの表示テキストを入力してください：', safeUrl) || safeUrl;
      window.RichEditorCommon?.insertHtml(
        'platform-notice-editor',
        `<a href="${platformEscape(safeUrl)}" target="_blank" rel="noopener noreferrer">${platformEscape(text)}</a>`
      );
      return;
    }
    if (action === 'image') {
      const url = window.prompt('画像のHTTPS URLを入力してください：');
      if (!url) return;
      const safeUrl = url.trim();
      if (!/^https:\/\//i.test(safeUrl)) {
        showPlatformError('画像にはHTTPSのURLを指定してください。');
        return;
      }
      const alt = window.prompt('画像の説明（任意）を入力してください：', 'お知らせの画像') || '';
      window.RichEditorCommon?.insertHtml(
        'platform-notice-editor',
        `<p><img src="${platformEscape(safeUrl)}" alt="${platformEscape(alt.trim())}" /></p><p><br></p>`
      );
      return;
    }
    const command = button.dataset.noticeCommand;
    window.RichEditorCommon?.exec(
      'platform-notice-editor',
      command,
      button.dataset.noticeValue || null
    );
  });
});

document.getElementById('platform-notice-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const title = document.getElementById('platform-notice-title').value.trim();
  const editor = document.getElementById('platform-notice-editor');
  const contentHtml = window.RichEditorCommon?.sanitizeHtml(editor.innerHTML.trim()) || '';
  const tenantIds = Array.from(document.querySelectorAll('.platform-notice-target:checked'))
    .map((input) => input.value);
  if (!title || !editor.textContent.trim() || tenantIds.length === 0) {
    showPlatformError('タイトル・本文・配信先を入力してください。');
    return;
  }
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.classList.add('is-loading');
  try {
    await platformApi('/api/platform/notices', {
      method: 'POST',
      body: JSON.stringify({ title, contentHtml, tenantIds }),
    });
    form.reset();
    editor.innerHTML = '';
    document.getElementById('platform-notice-select-all').checked = false;
    await loadPlatformNotices();
  } catch (error) {
    showPlatformError(error.message);
  } finally {
    submitButton.classList.remove('is-loading');
  }
});

document.getElementById('platform-notice-list').addEventListener('click', async (event) => {
  const button = event.target.closest('.platform-notice-delete');
  if (!button || !window.confirm('この管理者向けお知らせを削除しますか？')) return;
  try {
    await platformApi(`/api/platform/notices/${button.dataset.id}`, { method: 'DELETE' });
    await loadPlatformNotices();
  } catch (error) {
    showPlatformError(error.message);
  }
});

document.getElementById('platform-message-tenant').addEventListener('change', () => {
  activePlatformMessageThreadId = null;
  document.getElementById('platform-message-form').classList.add('hidden');
  document.getElementById('platform-message-conversation').innerHTML =
    '<div class="notification is-light">メッセージを選択するか、新しいメッセージを作成してください。</div>';
  loadPlatformMessages(true);
});

document.getElementById('platform-message-refresh').addEventListener('click', () => {
  loadPlatformMessages(true);
});

document.getElementById('platform-message-new').addEventListener('click', () => {
  showPlatformMessageComposer(true);
});

document.getElementById('platform-message-list').addEventListener('click', (event) => {
  const deleteButton = event.target.closest('[data-delete-thread-id]');
  if (deleteButton) {
    event.preventDefault();
    event.stopPropagation();
    const threadId = Number(deleteButton.dataset.deleteThreadId);
    const subject = deleteButton.dataset.threadSubject || '（件名なし）';
    if (!Number.isSafeInteger(threadId) || !window.confirm(`件名「${subject}」のスレッドと全メッセージを削除します。元に戻せません。よろしいですか？`)) return;
    deleteButton.disabled = true;
    platformApi(`/api/platform/messages/${threadId}`, { method: 'DELETE' })
      .then(async () => {
        if (activePlatformMessageThreadId === threadId) {
          activePlatformMessageThreadId = null;
          document.getElementById('platform-message-form').classList.add('hidden');
          document.getElementById('platform-message-conversation').innerHTML =
            '<div class="notification is-light">メッセージを選択するか、新しいメッセージを作成してください。</div>';
        }
        clearPlatformError();
        await loadPlatformMessages(true);
      })
      .catch((error) => {
        showPlatformError(error.message || '件名を削除できませんでした。');
        deleteButton.disabled = false;
      });
    return;
  }
  const item = event.target.closest('[data-thread-id]');
  if (item) openPlatformMessageThread(Number(item.dataset.threadId));
});

document.getElementById('platform-message-cancel').addEventListener('click', () => {
  document.getElementById('platform-message-form').classList.add('hidden');
  document.getElementById('platform-message-conversation').innerHTML =
    '<div class="notification is-light">メッセージを選択するか、新しいメッセージを作成してください。</div>';
});

document.querySelectorAll('[data-platform-message-command], [data-platform-message-action]')
  .forEach((button) => {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const action = button.dataset.platformMessageAction;
      if (action === 'table') {
        window.RichEditorCommon?.insertTable('platform-message-editor', 3, 2);
      } else if (action === 'link') {
        const url = window.prompt('リンク先URL（https://...）を入力してください：');
        if (!url) return;
        const safeUrl = url.trim();
        if (!/^https:\/\//i.test(safeUrl)) {
          showPlatformError('有効なHTTPS URLを入力してください。');
          return;
        }
        const label = window.prompt('リンクの表示テキストを入力してください：', safeUrl) || safeUrl;
        window.RichEditorCommon?.insertHtml(
          'platform-message-editor',
          `<a href="${platformEscape(safeUrl)}">${platformEscape(label)}</a>`
        );
      } else {
        window.RichEditorCommon?.exec(
          'platform-message-editor',
          button.dataset.platformMessageCommand,
          button.dataset.platformMessageValue || null
        );
      }
    });
  });

document.getElementById('platform-message-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const editor = document.getElementById('platform-message-editor');
  const bodyHtml = window.RichEditorCommon?.sanitizeHtml(editor.innerHTML.trim()) || '';
  const tenantId = document.getElementById('platform-message-tenant').value;
  if (!tenantId || !editor.textContent.trim()) {
    showPlatformError('クラブと本文を入力してください。');
    return;
  }
  const button = document.getElementById('platform-message-send');
  button.classList.add('is-loading');
  try {
    const data = await platformApi('/api/platform/messages', {
      method: 'POST',
      body: JSON.stringify({
        tenantId,
        threadId: activePlatformMessageThreadId,
        subject: document.getElementById('platform-message-subject').value.trim(),
        bodyHtml,
      }),
    });
    clearPlatformError();
    editor.innerHTML = '';
    await loadPlatformMessages(false);
    await openPlatformMessageThread(Number(data.threadId));
  } catch (error) {
    showPlatformError(error.message);
  } finally {
    button.classList.remove('is-loading');
  }
});

document.getElementById('platform-backup-export').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const status = document.getElementById('platform-backup-status');
  button.classList.add('is-loading');
  status.textContent = '全サイトのバックアップを作成しています...';
  try {
    const response = await fetch('/api/platform/backup/export', {
      headers: { Authorization: 'Bearer ' + platformToken },
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || `バックアップに失敗しました（${response.status}）。`);
    }
    const blob = await response.blob();
    const link = document.createElement('a');
    const disposition = response.headers.get('Content-Disposition') || '';
    const filename = disposition.match(/filename="([^"]+)"/i)?.[1] ||
      `it-club-platform-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
    status.textContent = '全サイトのバックアップをダウンロードしました。';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.classList.remove('is-loading');
  }
});

document.getElementById('platform-backup-file').addEventListener('change', (event) => {
  const file = event.currentTarget.files?.[0];
  const restoreButton = document.getElementById('platform-backup-restore');
  const status = document.getElementById('platform-backup-status');
  restoreButton.disabled = !file;
  if (file && file.size > 50 * 1024 * 1024) {
    restoreButton.disabled = true;
    status.textContent = 'ファイルは50MB以下にしてください。';
  } else {
    status.textContent = file ? `${file.name} を選択しました。` : '';
  }
});

document.getElementById('platform-backup-restore').addEventListener('click', async (event) => {
  const fileInput = document.getElementById('platform-backup-file');
  const file = fileInput.files?.[0];
  if (!file) return;
  if (!window.confirm('全クラブの現在の運用データを置き換えて復元します。事前に現在のバックアップを保存しましたか？')) return;
  if (!window.confirm('この操作は取り消せません。バックアップ時点の全サイト状態に置き換えます。続行しますか？')) return;
  const button = event.currentTarget;
  const status = document.getElementById('platform-backup-status');
  button.classList.add('is-loading');
  status.textContent = '全サイトを復元しています...';
  try {
    const backupJson = await file.text();
    const response = await fetch('/api/platform/backup/import', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + platformToken,
        'Content-Type': 'application/json',
      },
      body: backupJson,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || `復元に失敗しました（${response.status}）。`);
    status.textContent = '全サイトを復元しました。クラブ一覧を再読込しています...';
    await loadTenantOverview();
    fileInput.value = '';
    document.getElementById('platform-backup-restore').disabled = true;
    status.textContent = '全サイトを復元しました。';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.classList.remove('is-loading');
  }
});

document.getElementById('platform-refresh').addEventListener('click', () => {
  loadTenantOverview().catch((error) => showPlatformError(error.message));
});

document.querySelectorAll('[data-platform-nav]').forEach((button) => {
  button.addEventListener('click', () => setPlatformPage(button.dataset.platformNav));
});

document.getElementById('platform-site-settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = document.getElementById('platform-site-settings-status');
  const title = document.getElementById('platform-clubs-page-title').value.trim();
  status.className = 'notification is-light';
  status.textContent = '';
  try {
    const data = await platformApi('/api/platform/settings', {
      method: 'PUT',
      body: JSON.stringify({ clubs_page_title: title }),
    });
    document.getElementById('platform-clubs-page-title').value = data.clubs_page_title;
    status.classList.add('is-success', 'is-light');
    status.textContent = 'タイトルを保存しました。';
  } catch (error) {
    status.classList.add('is-danger', 'is-light');
    status.textContent = error.message || 'タイトルを保存できませんでした。';
  }
});

document.getElementById('platform-logout').addEventListener('click', () => {
  platformLogout();
});

if (platformToken) {
  setPlatformLoggedIn(true);
  loadTenantOverview().catch((error) => {
    platformLogout(false);
    showPlatformError(error.message);
  });
}
