// =============================================================
// 部員専用ポータル メインスクリプト（public/js/index.js）
// =============================================================

let currentWorkAttrFilter = 'all';
let currentWorkTagFilter = 'all';
let currentWorkSort = 'newest';

// common.js 側のトークン変数名に依存しない安全ヘルパー
function getStoredMemberToken() {
  return (
    (typeof window.siteMemberToken !== 'undefined' && window.siteMemberToken) ||
    localStorage.getItem('it_club_site_token') ||
    localStorage.getItem('site_member_token') ||
    ''
  );
}

function setStoredMemberToken(token, rememberMode = 'browser') {
  window.siteMemberToken = token || '';
  if (token) {
    if (rememberMode === 'none') {
      sessionStorage.setItem('it_club_site_token', token);
      localStorage.removeItem('it_club_site_token');
      localStorage.removeItem('site_member_token');
    } else {
      localStorage.setItem('it_club_site_token', token);
      localStorage.setItem('site_member_token', token);
    }
  } else {
    sessionStorage.removeItem('it_club_site_token');
    localStorage.removeItem('it_club_site_token');
    localStorage.removeItem('site_member_token');
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await checkSiteLockStatus();
});

// ================= サイトロック状態確認＆解除 =================
async function checkSiteLockStatus() {
  try {
    const res = await memberFetch('/api/site-status');
    const data = await res.json();

    if (data.authorized) {
      if (data.token && !getStoredMemberToken()) {
        setStoredMemberToken(data.token, 'browser');
      }
      await enterMemberPortal();
    } else {
      document.getElementById('site-lock-screen')?.classList.remove('hidden');
    }
  } catch (e) {
    console.error('サイト認証確認エラー:', e);
    document.getElementById('site-lock-screen')?.classList.remove('hidden');
  }
}

async function unlockSite() {
  const passwordInput = document.getElementById('site-password-input');
  const password = passwordInput ? passwordInput.value : '';
  const rememberMode = document.querySelector('input[name="remember-mode"]:checked')?.value || 'browser';
  const errEl = document.getElementById('site-lock-error');

  try {
    const res = await fetch('/api/site-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, rememberMode }),
    });
    const data = await res.json();

    if (res.ok && data.success) {
      setStoredMemberToken(data.token, rememberMode);
      if (passwordInput) passwordInput.value = '';
      if (errEl) errEl.classList.add('hidden');
      await enterMemberPortal();
      showToast('部員ポータルにログインしました', 'success');
    } else {
      if (errEl) {
        errEl.textContent = data.message || 'パスワードが正しくありません。';
        errEl.classList.remove('hidden');
      }
      showToast(data.message || 'パスワードが正しくありません', 'error');
    }
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  }
}

function lockSiteLogout() {
  setStoredMemberToken('');
  document.getElementById('main-app-container')?.classList.add('hidden');
  document.getElementById('site-lock-screen')?.classList.remove('hidden');
  showToast('ポータルをロックしました', 'info');
}

async function enterMemberPortal() {
  document.getElementById('site-lock-screen')?.classList.add('hidden');
  document.getElementById('main-app-container')?.classList.remove('hidden');
  await Promise.all([loadPortalData(), loadSchedules()]);
}

// ================= ビュー切り替え（ホーム ↔ 作品一覧ページ） =================
function showWorksView() {
  document.getElementById('public-view')?.classList.add('hidden');
  document.getElementById('works-view')?.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderWorks();
}

function showPublicView() {
  document.getElementById('works-view')?.classList.add('hidden');
  document.getElementById('public-view')?.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function returnToHome(event) {
  if (event) event.preventDefault();
  showPublicView();
}

// ================= ポータル公開データ取得＆描画 =================
async function loadPortalData() {
  try {
    const res = await memberFetch('/api/public-data');
    if (!res.ok) {
      if (res.status === 401) {
        lockSiteLogout();
      }
      return;
    }
    const data = await res.json();
    window.appData = data;

    applyPortalHeroDesign(data.settings || {});
    applyDriveUrl(data.settings || {});
    renderAnnouncements(data.announcements || []);
    renderSnsLinks(data.snsLinks || []);

    const works = data.works || [];
    const countBadge = document.getElementById('works-count-badge');
    if (countBadge) countBadge.textContent = String(works.length);

    initWorkFilterControls(data.attributes || [], works);
    renderWorks();
  } catch (e) {
    console.error('ポータルデータ取得エラー:', e);
    showToast('データの読み込みに失敗しました', 'error');
  }
}

// ヒーロー背景デザイン反映
function applyPortalHeroDesign(settings) {
  const heroes = document.querySelectorAll('.hero-aqua');
  if (!heroes.length) return;

  const mode = settings.hero_bg_mode || 'default';
  const color = settings.hero_bg_color || '#0ea5e9';
  const image = settings.hero_bg_image || '';

  heroes.forEach((hero) => {
    hero.classList.remove('is-default-theme', 'has-bg-image');
    hero.style.background = '';
    hero.style.backgroundImage = '';

    if (mode === 'color') {
      hero.style.background = color;
    } else if (mode === 'image' && image) {
      hero.classList.add('has-bg-image');
      hero.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
    } else {
      hero.classList.add('is-default-theme');
    }
  });
}

// Google Drive URL反映
function applyDriveUrl(settings) {
  const driveBtn = document.getElementById('card-drive-link');
  if (!driveBtn) return;
  const url = (settings.drive_url || '').trim();
  if (url) {
    driveBtn.href = ensureAbsoluteUrl(url);
    driveBtn.onclick = null;
  } else {
    driveBtn.href = '#';
    driveBtn.onclick = (e) => {
      e.preventDefault();
      showToast('共有DriveのURLがまだ設定されていません', 'info');
    };
  }
}

// ================= 直近の活動スケジュール =================
async function loadSchedules() {
  const container = document.getElementById('schedule-list');
  if (!container) return;

  try {
    const res = await memberFetch('/api/schedule');
    if (!res.ok) return;
    const data = await res.json();
    const list = data.schedules || [];

    if (list.length === 0) {
      container.innerHTML = `
        <div class="column is-12">
          <div class="notification is-info is-light">
            ${escapeHtml(data.error || '直近の予定データは登録されていません。')}
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map(
        (item, idx) => `
        <div class="column is-4">
          <div class="box schedule-card">
            <span class="tag is-info is-light has-text-weight-bold mb-2">次回予定 #${idx + 1}</span>
            <h3 class="title is-4 mb-2">${escapeHtml(item.date)}</h3>
            <p class="is-size-6 has-text-grey">
              <span class="icon is-small has-text-info mr-1"><i class="fa-regular fa-clock"></i></span>
              ${escapeHtml(item.time)}
            </p>
          </div>
        </div>
      `
      )
      .join('');
  } catch (e) {
    container.innerHTML = `
      <div class="column is-12">
        <div class="notification is-warning is-light">活動予定の取得中にエラーが発生しました。</div>
      </div>
    `;
  }
}

// ================= お知らせ一覧（アコーディオン展開） =================
function renderAnnouncements(list) {
  const container = document.getElementById('announcement-list');
  if (!container) return;

  if (!list || list.length === 0) {
    container.innerHTML = '<div class="notification is-light">現在公開されているお知らせはありません。</div>';
    return;
  }

  container.innerHTML = list
    .map((item) => {
      const safeDetailHtml =
        typeof sanitizeRichHtml === 'function' ? sanitizeRichHtml(item.content || '') : item.content || '';
      return `
        <div class="box news-card ${item.is_pinned ? 'is-pinned' : ''} mb-3" onclick="toggleNewsCard(this, event)">
          <div class="is-flex is-justify-content-space-between is-align-items-flex-start" style="gap: 0.75rem;">
            <div style="min-width: 0; flex: 1 1 auto;">
              <div class="tags mb-1">
                ${
                  item.is_pinned
                    ? '<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-thumbtack mr-1"></i>重要・ピン留め</span>'
                    : ''
                }
                <span class="is-size-7 has-text-grey">
                  投稿日: ${escapeHtml(item.created_at || '')}
                  ${item.updated_at ? `（更新: ${escapeHtml(item.updated_at)}）` : ''}
                </span>
              </div>
              <h3 class="title is-5 mb-1">${escapeHtml(item.title)}</h3>
              ${item.subtitle ? `<p class="is-size-6 has-text-grey">${escapeHtml(item.subtitle)}</p>` : ''}
            </div>
            <span class="icon has-text-info news-chevron" style="flex-shrink: 0;">
              <i class="fa-solid fa-chevron-down"></i>
            </span>
          </div>
          <div class="news-detail-body" onclick="event.stopPropagation()">
            ${safeDetailHtml || '<p class="has-text-grey is-size-7">詳細内容はありません。</p>'}
          </div>
        </div>
      `;
    })
    .join('');
}

function toggleNewsCard(cardEl, event) {
  if (event && event.target && event.target.closest('a, button, iframe')) return;
  cardEl.classList.toggle('is-expanded');
}

// ================= 外部リンク・SNS一覧 =================
function renderSnsLinks(links) {
  const container = document.getElementById('sns-links-section');
  const wrapper = document.getElementById('sns-links-wrapper');
  if (!container) return;

  if (!links || links.length === 0) {
    if (wrapper) wrapper.classList.add('hidden');
    container.innerHTML = '';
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
              <div style="display: flex; align-items: center; gap: 0.85rem; min-width: 0;">
                <span class="site-icon-wrapper ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
                  ${renderSiteIconHtml(meta, 'fa-lg', false)}
                </span>
                <div style="min-width: 0; flex: 1 1 auto;">
                  <h3 class="title is-5 mb-1">${escapeHtml(item.name)}</h3>
                  <p class="is-size-7 has-text-grey">${escapeHtml(item.url)}</p>
                </div>
              </div>
            </div>
            <div class="column is-4 has-text-right-tablet">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined sns-open-btn">
                <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                <span>開く</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

// ================= 作品アーカイブ検索・フィルタ・並び替え・描画 =================
function initWorkFilterControls(attributes, works) {
  // 属性フィルタ
  const attrOptions = [{ value: 'all', label: 'すべての属性', icon: 'fa-solid fa-layer-group' }].concat(
    (attributes || []).map((a) => ({ value: String(a.id), label: a.name, color: a.color }))
  );
  renderCustomDropdown('dd-works-filter-attr', attrOptions, currentWorkAttrFilter, (val) => {
    currentWorkAttrFilter = val;
    renderWorks();
  });

  // 申請モーダル内の属性選択
  const reqAttrOptions = [{ value: '', label: '（属性なし）', icon: 'fa-regular fa-circle' }].concat(
    (attributes || []).map((a) => ({ value: String(a.id), label: a.name, color: a.color }))
  );
  renderCustomDropdown('dd-req-work-attr', reqAttrOptions, '', null);

  // タグフィルタ
  const tagSet = new Set();
  (works || []).forEach((w) => {
    (w.tags || '')
      .split(/[,、]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => tagSet.add(t));
  });
  const tagOptions = [{ value: 'all', label: 'すべてのタグ', icon: 'fa-solid fa-tags' }].concat(
    Array.from(tagSet).map((t) => ({ value: t, label: `#${t}`, icon: 'fa-solid fa-hashtag' }))
  );
  renderCustomDropdown('dd-works-filter-tag', tagOptions, currentWorkTagFilter, (val) => {
    currentWorkTagFilter = val;
    renderWorks();
  });

  // 並び替え
  renderCustomDropdown(
    'dd-works-sort',
    [
      { value: 'newest', label: '新しい順（登録順）', icon: 'fa-solid fa-arrow-down-wide-short' },
      { value: 'oldest', label: '古い順', icon: 'fa-solid fa-arrow-up-short-wide' },
      { value: 'attr', label: '属性順', icon: 'fa-solid fa-swatchbook' },
    ],
    currentWorkSort,
    (val) => {
      currentWorkSort = val;
      renderWorks();
    }
  );
}

function renderWorks() {
  const container = document.getElementById('works-list');
  if (!container) return;

  const works = (window.appData && window.appData.works) || [];
  const searchQuery = (document.getElementById('works-search-input')?.value || '').trim().toLowerCase();

  let filtered = works.filter((w) => {
    if (currentWorkAttrFilter !== 'all' && String(w.attribute_id || '') !== currentWorkAttrFilter) {
      return false;
    }
    if (currentWorkTagFilter !== 'all') {
      const workTags = (w.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (!workTags.includes(currentWorkTagFilter)) return false;
    }
    if (searchQuery) {
      const hay = `${w.title || ''} ${w.author || ''} ${w.description || ''} ${w.tags || ''} ${w.attribute_name || ''}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    return true;
  });

  if (currentWorkSort === 'oldest') {
    filtered = [...filtered].sort((a, b) => (a.id || 0) - (b.id || 0));
  } else if (currentWorkSort === 'attr') {
    filtered = [...filtered].sort((a, b) => (a.attribute_name || 'ん').localeCompare(b.attribute_name || 'ん', 'ja'));
  } else {
    filtered = [...filtered].sort((a, b) => (b.id || 0) - (a.id || 0));
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="column is-12">
        <div class="notification is-light has-text-centered">条件に一致する作品が見つかりませんでした。</div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((w) => {
      const tagsHtml = (w.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => `<span class="tag is-info is-light is-small">#${escapeHtml(t)}</span>`)
        .join('');

      return `
        <div class="column is-12-mobile is-6-tablet is-4-desktop">
          <div class="box work-card">
            <div class="mb-3">
              <div class="tags mb-2">
                ${
                  w.attribute_name
                    ? `<span class="tag has-text-white has-text-weight-semibold" style="background-color: ${escapeHtml(
                        w.attribute_color || '#0ea5e9'
                      )};">${escapeHtml(w.attribute_name)}</span>`
                    : ''
                }
                <span class="tag is-light">制作: ${escapeHtml(w.author)}</span>
              </div>
              <h3 class="title is-5 mb-2">${escapeHtml(w.title)}</h3>
              <p class="is-size-6 has-text-grey mb-3">${escapeHtml(w.description || '作品の説明はありません。')}</p>
              ${tagsHtml ? `<div class="tags mb-2">${tagsHtml}</div>` : ''}
            </div>
            <div>
              <a href="${escapeHtml(ensureAbsoluteUrl(w.url))}" target="_blank" rel="noopener noreferrer" class="button is-info is-fullwidth">
                <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                <span>作品を開く</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

// ================= モーダル起動＆各種申請送信 =================
function openDriveModal() {
  openModal('drive-modal');
}

function openWorkRequestModal() {
  openModal('work-request-modal');
}

async function submitDriveRequest() {
  const emailEl = document.getElementById('req-email');
  const noteEl = document.getElementById('req-note');
  const email = emailEl ? emailEl.value.trim() : '';
  const note = noteEl ? noteEl.value.trim() : '';

  if (!email || !email.includes('@')) {
    showToast('有効なメールアドレスを入力してください', 'error');
    return;
  }

  try {
    const res = await memberFetch('/api/drive-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, note }),
    });
    const data = await res.json();

    if (res.ok && data.success) {
      if (emailEl) emailEl.value = '';
      if (noteEl) noteEl.value = '';
      closeModal('drive-modal');
      showToast('Drive閲覧権限の申請を送信しました！幹部の承認をお待ちください。', 'success', 4500);
    } else {
      showToast(data.message || '申請の送信に失敗しました', 'error');
    }
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  }
}

async function submitWorkRequest() {
  const title = (document.getElementById('req-work-title')?.value || '').trim();
  const author = (document.getElementById('req-work-author')?.value || '').trim();
  const attribute_id = getCustomDropdownValue('dd-req-work-attr') || '';
  const tags = (document.getElementById('req-work-tags')?.value || '').trim();
  let url = (document.getElementById('req-work-url')?.value || '').trim();
  const description = (document.getElementById('req-work-desc')?.value || '').trim();

  if (!title || !author || !url) {
    showToast('作品タイトル・制作者・作品URLは必須です', 'error');
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  try {
    const res = await memberFetch('/api/work-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, author, attribute_id, tags, url, description }),
    });
    const data = await res.json();

    if (res.ok && data.success) {
      document.getElementById('req-work-title').value = '';
      document.getElementById('req-work-author').value = '';
      setCustomDropdownValue('dd-req-work-attr', '');
      document.getElementById('req-work-tags').value = '';
      document.getElementById('req-work-url').value = '';
      document.getElementById('req-work-desc').value = '';
      closeModal('work-request-modal');
      showToast('作品登録申請を送信しました！幹部の承認後に一覧へ掲載されます。', 'success', 4500);
    } else {
      showToast(data.message || '申請の送信に失敗しました', 'error');
    }
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  }
}