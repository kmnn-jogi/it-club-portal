// =============================================================
// ポータル画面専用スクリプト（portal.js）
// =============================================================

let pendingWorkRequestsCache = [];

document.addEventListener('DOMContentLoaded', async () => {
  updateAdminButtonState();
  initPublicDropdowns();
  await checkSiteAccess();
});

function initPublicDropdowns() {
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
}

async function checkSiteAccess() {
  try {
    const res = await memberFetch('/api/site-status');
    const status = await res.json();
    if (status.authorized) {
      if (status.token && !siteToken) {
        siteToken = status.token;
        sessionStorage.setItem('it_club_site_token', siteToken);
      }
      enterMainApp();
    } else {
      document.getElementById('site-lock-screen').classList.remove('hidden');
    }
  } catch (e) {
    document.getElementById('site-lock-screen').classList.remove('hidden');
  }
}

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
    enterMainApp();
    showToast('ポータルに入室しました', 'success', 2500);
  } else {
    document.getElementById('site-lock-error').classList.remove('hidden');
    showToast('部員用パスワードが正しくありません', 'error');
  }
}

async function enterMainApp() {
  document.getElementById('site-lock-screen').classList.add('hidden');
  document.getElementById('main-app-container').classList.remove('hidden');
  await loadPublicData();
  await loadSchedule();
  handlePortalHashRoute(false);
}

function handlePortalHashRoute(updateHash = false) {
  const hash = window.location.hash || '';
  const params = new URLSearchParams(window.location.search);
  const queryNewsId = params.get('news');
  const hashNewsMatch = hash.match(/^#news\/(\d+)$/);
  const targetNewsId = queryNewsId ? Number(queryNewsId) : hashNewsMatch ? Number(hashNewsMatch[1]) : null;

  const workMatch = hash.match(/^#work\/(\d+)$/);
  if (workMatch) {
    showWorkDetailView(Number(workMatch[1]), updateHash);
  } else if (hash === '#works') {
    showWorksView(updateHash);
  } else {
    showPublicView(updateHash, targetNewsId);
  }
}

window.addEventListener('hashchange', () => {
  handlePortalHashRoute(false);
});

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

function hideAllViews() {
  document.getElementById('public-view')?.classList.add('hidden');
  document.getElementById('works-view')?.classList.add('hidden');
  document.getElementById('work-detail-view')?.classList.add('hidden');
}

function returnToHome(event) {
  if (event) event.preventDefault();
  showPublicView();
}

function showWorksView(updateHash = true) {
  hideAllViews();
  document.getElementById('works-view').classList.remove('hidden');
  if (updateHash) history.pushState(null, '', '#works');
  populateWorksFilterOptions();
  renderWorks();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function showPublicView(updateHash = true, focusNewsId = null) {
  hideAllViews();
  document.getElementById('public-view').classList.remove('hidden');
  if (updateHash && (window.location.hash === '#works' || window.location.hash.startsWith('#work/'))) {
    history.pushState(null, '', window.location.pathname);
  }
  await loadPublicData();
  loadSchedule();

  if (focusNewsId) {
    focusAnnouncementCard(focusNewsId);
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

function applyHeroDesign(settings) {
  const hero = document.getElementById('main-hero-section');
  if (!hero) return;

  const mode = settings.hero_bg_mode || 'default';
  const color = settings.hero_bg_color || '#0ea5e9';
  const image = settings.hero_bg_image || '';
  const mainColor = settings.site_main_color || '#0ea5e9';

  hero.classList.remove('is-default-theme', 'has-bg-image');
  hero.style.background = '';
  hero.style.backgroundImage = '';

  if (mode === 'color') {
    hero.style.background = color;
  } else if (mode === 'image' && image) {
    hero.classList.add('has-bg-image');
    hero.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
  } else {
    hero.style.background = `linear-gradient(135deg, var(--aqua-light, ${mainColor}) 0%, ${mainColor} 55%, var(--aqua-deep, ${mainColor}) 100%)`;
  }
}

// 公開データ取得＆描画
async function loadPublicData() {
  try {
    const res = await memberFetch('/api/public-data');
    if (res.status === 401) return;
    appData = await res.json();

    const s = appData.settings || {};
    document.getElementById('card-drive-link').href = s.drive_url || '#';
    document.getElementById('works-count-badge').textContent = (appData.works || []).length;

    applyHeroDesign(s);
    if (typeof applySiteBrandingAndTheme === 'function') {
      applySiteBrandingAndTheme(s);
      try {
        if (typeof SITE_BRANDING_CACHE_KEY !== 'undefined') {
          localStorage.setItem(SITE_BRANDING_CACHE_KEY, JSON.stringify(s));
        }
      } catch (_) {}
    }

    renderAnnouncements();
    renderSnsLinks();
    populateWorksFilterOptions();
    renderWorks();
  } catch (e) {
    console.error('データ取得エラー:', e);
  }
}

// ホーム画面の登録済み外部リンク・SNS描画（スマホ・長文対応）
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
                  <p class="is-size-7 has-text-grey">
                    ${escapeHtml(item.url)}
                  </p>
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

// 活動予定取得＆描画
async function loadSchedule() {
  const container = document.getElementById('schedule-list');
  try {
    const res = await memberFetch('/api/schedule');
    const data = await res.json();

    if (!data.schedules || data.schedules.length === 0) {
      container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在予定されている活動日程はありません（またはスプレッドシート未設定です）。</div></div>`;
      return;
    }

    container.innerHTML = data.schedules
      .map(
        (item, idx) => `
      <div class="column is-4">
        <div class="box schedule-card">
          <span class="tag is-info is-light mb-2">${idx === 0 ? '次回活動' : `第${idx + 1}回`}</span>
          <p class="title is-4 mb-1">${escapeHtml(item.date)}</p>
          <p class="subtitle is-6 has-text-grey">
            <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
            ${escapeHtml(item.time)}
          </p>
        </div>
      </div>`
      )
      .join('');
  } catch (e) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-danger is-light">予定の読み込みに失敗しました。</div></div>`;
  }
}

// お知らせ一覧描画
// 投稿日から指定日数以内かどうかを判定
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

// お知らせ一覧描画
function renderAnnouncements() {
  const list = document.getElementById('announcement-list');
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
  if (!card) return;
  card.classList.toggle('is-expanded');
}

// 作品一覧ページのカスタムドロップダウン選択肢を更新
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

// 作品一覧描画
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
    if (sortMode === 'date_asc') {
      return (a.id || 0) - (b.id || 0);
    }
    if (sortMode === 'attr_asc') {
      const attrA = a.attribute_name || 'んんん';
      const attrB = b.attribute_name || 'んんん';
      const cmp = attrA.localeCompare(attrB, 'ja');
      return cmp !== 0 ? cmp : (b.id || 0) - (a.id || 0);
    }
    if (sortMode === 'attr_desc') {
      const attrA = a.attribute_name || '';
      const attrB = b.attribute_name || '';
      const cmp = attrB.localeCompare(attrA, 'ja');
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
              <a href="#work/${w.id}" onclick="event.preventDefault(); showWorkDetailView(${w.id});" style="color: inherit;">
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
              <button
                type="button"
                class="button is-info"
                style="flex: 1 1 0;"
                onclick="showWorkDetailView(${w.id})"
              >
                <span class="icon"><i class="fa-solid fa-file-lines"></i></span>
                <span>詳細を見る</span>
              </button>
              ${
                hasUrl
                  ? `<a
                      href="${escapeHtml(ensureAbsoluteUrl(w.url))}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="button is-info is-outlined"
                      style="flex: 1 1 0;"
                      onclick="event.stopPropagation()"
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

// 作品詳細ページ表示
function showWorkDetailView(workId, updateHash = true) {
  const work = (appData.works || []).find((item) => Number(item.id) === Number(workId));
  if (!work) {
    showToast('指定された作品が見つかりませんでした', 'error');
    showWorksView(updateHash);
    return;
  }

  hideAllViews();
  const detailView = document.getElementById('work-detail-view');
  detailView.classList.remove('hidden');
  if (updateHash) {
    history.pushState(null, '', `#work/${work.id}`);
  }

  // テンプレートに応じたヒーロー装飾
  const hero = document.getElementById('work-detail-hero');
  hero.classList.remove('is-tpl-standard', 'is-tpl-game', 'is-tpl-web', 'is-tpl-tech', 'is-tpl-simple');
  const tpl = work.page_template || 'standard';
  hero.classList.add(`is-tpl-${tpl}`);

  // バッジ類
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

  document.getElementById('work-detail-title').textContent = work.title || '無題の作品';
  document.getElementById('work-detail-subtitle').textContent = work.description || '部員制作の作品ページ';

  // サイドバー情報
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

  // 本文描画（カスタムページ本文が未作成の場合は概要を自動表示）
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

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =============================================================
// 作品詳細ページ作成ツール＆5種類のテンプレート定義（Admin同等）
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
};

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
  const editor = document.getElementById('req-work-page-rich-editor');
  if (!editor) return;
  editor.focus();
  document.execCommand(command, false, value);
}

function insertReqWorkPageSnippet(htmlSnippet) {
  const editor = document.getElementById('req-work-page-rich-editor');
  if (!editor) return;
  editor.focus();
  document.execCommand('insertHTML', false, htmlSnippet);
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
    if (profile.email) {
      document.getElementById('req-email').value = profile.email;
    }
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

function updateAdminButtonState() {
  const label = document.getElementById('nav-admin-label');
  if (label) label.textContent = adminToken ? '管理画面へ' : '幹部ログイン';
}