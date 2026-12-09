const PLATFORM_TOKEN_KEY = 'it_club_superadmin_token';
let platformToken = sessionStorage.getItem(PLATFORM_TOKEN_KEY) || '';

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

function setPlatformLoggedIn(loggedIn) {
  document.getElementById('platform-login-panel').classList.toggle('hidden', loggedIn);
  document.getElementById('platform-app').classList.toggle('hidden', !loggedIn);
  document.getElementById('platform-logout').classList.toggle('hidden', !loggedIn);
}

async function loadTenantOverview() {
  clearPlatformError();
  const data = await platformApi('/api/platform/tenants');
  document.getElementById('summary-clubs').textContent =
    `${data.summary?.active || 0} / ${data.summary?.total || 0}`;
  document.getElementById('summary-views').textContent =
    Number(data.summary?.totalViews || 0).toLocaleString('ja-JP');
  document.getElementById('summary-works').textContent =
    Number(data.summary?.totalWorks || 0).toLocaleString('ja-JP');

  const list = document.getElementById('tenant-list');
  if (!data.tenants?.length) {
    list.innerHTML = '<div class="notification is-light">まだクラブが登録されていません。</div>';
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
                    ${disabled ? 'クラブを再開' : 'クラブを停止'}
                  </button>
                `}
              </form>
            </div>
            <div class="column is-6">
              <form class="tenant-password-form" data-id="${platformEscape(tenant.id)}">
                <h3 class="label">パスワードを再設定</h3>
                <div class="field">
                  <label class="label is-small">新しい管理者パスワード</label>
                  <input class="input is-small" name="adminPassword" type="password" minlength="8" maxlength="256" autocomplete="new-password" />
                </div>
                <div class="field">
                  <label class="label is-small">新しい部員用パスワード</label>
                  <input class="input is-small" name="memberPassword" type="password" minlength="8" maxlength="256" autocomplete="new-password" />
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
        </details>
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
  const button = event.target.closest('.tenant-status-button');
  if (!button) return;
  const willDisable = button.dataset.active === '1';
  if (willDisable && !window.confirm('このクラブを停止しますか？停止中はサイトとAPIにアクセスできなくなります。')) return;
  clearPlatformError();
  const card = button.closest('[data-tenant-id]');
  const formData = new FormData(card.querySelector('.tenant-edit-form'));
  try {
    if (willDisable) {
      await platformApi(`/api/platform/tenants/${encodeURIComponent(button.dataset.id)}`, {
        method: 'DELETE',
      });
    } else {
      await platformApi(`/api/platform/tenants/${encodeURIComponent(button.dataset.id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: formData.get('name'),
          slug: formData.get('slug'),
          is_active: 1,
        }),
      });
    }
    await loadTenantOverview();
  } catch (error) {
    showPlatformError(error.message);
  }
});

document.getElementById('platform-refresh').addEventListener('click', () => {
  loadTenantOverview().catch((error) => showPlatformError(error.message));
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
