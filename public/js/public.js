// =============================================================
// 一般公開トップページ専用スクリプト（landing.js）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('landing-hero-section') &&
      !document.getElementById('landing-sns-list')) return;
  await loadLandingInfo();
});

async function loadLandingInfo() {
  try {
    const res = await fetch('/api/landing-info');
    if (!res.ok) return;
    const data = await res.json();

    const s = data.settings || {};
    applyLandingHeroDesign(s);
    applyShowcaseAvailability(s);
    renderLandingSnsLinks(data.snsLinks || []);
  } catch (e) {
    console.error('公開情報の取得に失敗しました:', e);
  }
}

// 管理画面の「トップ見出し背景」設定を反映
function applyLandingHeroDesign(settings) {
  const hero = document.getElementById('landing-hero-section');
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
    hero.style.background = getHeroBackgroundStyle(mode, settings.site_main_color || '#0ea5e9');
  }
}

// 作品展示ギャラリーの公開状態（ON / OFF）をUIに反映
function applyShowcaseAvailability(settings) {
  const isEnabled = settings.showcase_enabled === '1' || settings.showcase_enabled === 'true';
  const customTitle = (settings.showcase_title || '').trim();
  const customDesc = (settings.showcase_description || '').trim();

  const navBtn = document.getElementById('nav-showcase-btn');
  const heroCta = document.getElementById('hero-showcase-cta');
  const heroCtaLabel = document.getElementById('hero-showcase-cta-label');
  const banner = document.getElementById('landing-showcase-banner');
  const bannerTitle = document.getElementById('landing-showcase-title');
  const bannerDesc = document.getElementById('landing-showcase-desc');
  const statusTag = document.getElementById('gateway-showcase-status');
  const gatewayBtn = document.getElementById('gateway-showcase-btn');
  const gatewayBtnLabel = document.getElementById('gateway-showcase-btn-label');

  if (isEnabled) {
    if (navBtn) navBtn.classList.remove('hidden');
    if (heroCta) heroCta.classList.remove('hidden');
    if (heroCtaLabel && customTitle) heroCtaLabel.textContent = `${customTitle}を見る`;

    if (banner) banner.classList.remove('hidden');
    if (bannerTitle && customTitle) bannerTitle.textContent = customTitle;
    if (bannerDesc && customDesc) bannerDesc.textContent = customDesc;

    if (statusTag) {
      statusTag.className = 'tag is-warning has-text-weight-bold';
      statusTag.textContent = '公開中';
    }
    if (gatewayBtn) {
      gatewayBtn.className = 'button is-warning has-text-weight-bold is-fullwidth';
      gatewayBtn.removeAttribute('aria-disabled');
    }
    if (gatewayBtnLabel) {
      gatewayBtnLabel.textContent = '作品展示ギャラリーを開く';
    }
  } else {
    if (navBtn) navBtn.classList.add('hidden');
    if (heroCta) heroCta.classList.add('hidden');
    if (banner) banner.classList.add('hidden');

    if (statusTag) {
      statusTag.className = 'tag is-light';
      statusTag.textContent = '公開期間外';
    }
    if (gatewayBtn) {
      gatewayBtn.className = 'button is-light is-fullwidth';
      gatewayBtn.setAttribute('aria-disabled', 'true');
    }
    if (gatewayBtnLabel) {
      gatewayBtnLabel.textContent = '現在は公開期間外です';
    }
  }
}

// 管理画面で登録したSNS・外部リンクを描画
function renderLandingSnsLinks(links) {
  const wrapper = document.getElementById('landing-sns-wrapper');
  const container = document.getElementById('landing-sns-list');
  if (!wrapper || !container) return;

  if (!links || links.length === 0) {
    container.innerHTML = '';
    wrapper.classList.add('hidden');
    return;
  }

  wrapper.classList.remove('hidden');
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
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined is-fullwidth-mobile">
                <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                <span>サイトを開く</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}
// =============================================================
// 作品展示ギャラリー専用スクリプト（showcase.js）
// =============================================================

const ShowcaseState = {
  config: null,
  breadcrumbs: [], // [{ id: 'root', name: '展示トップ' }, ...]
  folders: [],
  files: [],
  publicWorks: [],
  viewMode: 'grid', // 'grid' | 'list'
  activePluginFilter: 'all',
  searchQuery: '',
};

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('showcase-main-screen')) return;
  renderPluginFilterButtons();
  await initShowcase();
});

function renderPluginFilterButtons() {
  const container = document.getElementById('showcase-filter-tabs');
  if (!container) return;

  const allBtn = `
    <button type="button" class="button is-small ${ShowcaseState.activePluginFilter === 'all' ? 'is-info' : 'is-light'}" onclick="setShowcasePluginFilter('all')">
      <span class="icon is-small"><i class="fa-solid fa-border-all"></i></span>
      <span>すべて</span>
    </button>
  `;

  const pluginBtns = MediaPlayerRegistry.plugins
    .filter((p) => p.id !== 'other')
    .map((p) => {
      const isActive = ShowcaseState.activePluginFilter === p.id;
      return `
        <button type="button" class="button is-small ${isActive ? 'is-info' : 'is-light'}" onclick="setShowcasePluginFilter('${escapeHtml(p.id)}')">
          <span class="icon is-small"><i class="${escapeHtml(p.icon)}"></i></span>
          <span>${escapeHtml(p.label)}</span>
        </button>
      `;
    })
    .join('');

  container.innerHTML = allBtn + pluginBtns;
}

function setShowcasePluginFilter(pluginId) {
  ShowcaseState.activePluginFilter = pluginId;
  renderPluginFilterButtons();
  renderShowcaseItems();
}

function setShowcaseViewMode(mode) {
  ShowcaseState.viewMode = mode;
  document.getElementById('btn-view-grid')?.classList.toggle('is-info', mode === 'grid');
  document.getElementById('btn-view-list')?.classList.toggle('is-info', mode === 'list');
  renderShowcaseItems();
}

function onShowcaseSearchInput(val) {
  ShowcaseState.searchQuery = (val || '').trim().toLowerCase();
  renderShowcaseItems();
}

async function initShowcase() {
  try {
    const res = await fetch('/api/showcase/browse');
    const data = await res.json();

    if (!res.ok || !data.enabled) {
      document.getElementById('showcase-loading-screen').classList.add('hidden');
      document.getElementById('showcase-closed-screen').classList.remove('hidden');
      if (data.closedMessage) {
        document.getElementById('showcase-closed-msg').textContent = data.closedMessage;
      }
      return;
    }

    ShowcaseState.config = data.config;
    document.getElementById('showcase-header-title').textContent = data.config.title || '情報技術部 作品展示ギャラリー';
    document.getElementById('showcase-header-desc').textContent =
      data.config.description || 'フォルダや作品カードをクリックして、部員の制作作品をご覧ください。';

    ShowcaseState.breadcrumbs = [{ id: data.rootFolderId, name: '展示トップ' }];
    ShowcaseState.folders = data.folders || [];
    ShowcaseState.files = data.files || [];
    ShowcaseState.publicWorks = data.publicWorks || [];

    document.getElementById('showcase-loading-screen').classList.add('hidden');
    document.getElementById('showcase-main-screen').classList.remove('hidden');

    renderBreadcrumbs();
    renderShowcaseItems();
  } catch (e) {
    document.getElementById('showcase-loading-screen').classList.add('hidden');
    document.getElementById('showcase-closed-screen').classList.remove('hidden');
  }
}

async function openShowcaseFolder(folderId, folderName, breadcrumbIndex = -1) {
  const listArea = document.getElementById('showcase-content-area');
  if (listArea) {
    listArea.innerHTML = `
      <div class="has-text-centered py-6">
        <progress class="progress is-small is-info" style="max-width: 280px; margin: 0 auto;" max="100"></progress>
        <p class="is-size-7 has-text-grey mt-2">フォルダを開いています...</p>
      </div>
    `;
  }

  try {
    const res = await fetch(`/api/showcase/browse?folderId=${encodeURIComponent(folderId)}`);
    const data = await res.json();
    if (!res.ok || !data.enabled) {
      showToast(data.error || 'フォルダの読み込みに失敗しました', 'error');
      return;
    }

    if (breadcrumbIndex >= 0) {
      ShowcaseState.breadcrumbs = ShowcaseState.breadcrumbs.slice(0, breadcrumbIndex + 1);
    } else {
      ShowcaseState.breadcrumbs.push({ id: folderId, name: folderName });
    }

    ShowcaseState.folders = data.folders || [];
    ShowcaseState.files = data.files || [];
    ShowcaseState.searchQuery = '';
    const searchInput = document.getElementById('showcase-search-input');
    if (searchInput) searchInput.value = '';

    renderBreadcrumbs();
    renderShowcaseItems();
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  }
}

function renderBreadcrumbs() {
  const nav = document.getElementById('showcase-breadcrumbs');
  if (!nav) return;

  nav.innerHTML = ShowcaseState.breadcrumbs
    .map((crumb, idx) => {
      const isLast = idx === ShowcaseState.breadcrumbs.length - 1;
      if (isLast) {
        return `<li class="is-active"><a href="#" aria-current="page" onclick="return false;"><strong>${escapeHtml(crumb.name)}</strong></a></li>`;
      }
      return `<li><a href="#" onclick="openShowcaseFolder('${escapeHtml(crumb.id)}', '${escapeHtml(crumb.name)}', ${idx}); return false;">${escapeHtml(crumb.name)}</a></li>`;
    })
    .join('');
}

function getFilteredShowcaseData() {
  const q = ShowcaseState.searchQuery;
  const pFilter = ShowcaseState.activePluginFilter;
  const isRootLevel = ShowcaseState.breadcrumbs.length <= 1;

  const folders = ShowcaseState.folders.filter((f) => {
    if (pFilter !== 'all') return false;
    if (!q) return true;
    return (f.name || '').toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q);
  });

  const files = ShowcaseState.files.filter((f) => {
    const plugin = getMatchedPlugin(f);
    if (pFilter !== 'all' && (!plugin || plugin.id !== pFilter)) return false;
    if (!q) return true;
    return (f.name || '').toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q);
  });

  const publicWorks = isRootLevel
    ? (ShowcaseState.publicWorks || []).filter((w) => {
        if (pFilter !== 'all') return false;
        if (!q) return true;
        return (
          (w.title || '').toLowerCase().includes(q) ||
          (w.author || '').toLowerCase().includes(q) ||
          (w.description || '').toLowerCase().includes(q) ||
          (w.attribute_name || '').toLowerCase().includes(q) ||
          (w.tags || '').toLowerCase().includes(q)
        );
      })
    : [];

  return { folders, files, publicWorks };
}

function renderShowcaseItems() {
  const container = document.getElementById('showcase-content-area');
  if (!container) return;

  const { folders, files, publicWorks } = getFilteredShowcaseData();

  if (folders.length === 0 && files.length === 0 && publicWorks.length === 0) {
    container.innerHTML = `
      <div class="notification is-info is-light has-text-centered py-5">
        <span class="icon is-large has-text-info mb-2"><i class="fa-regular fa-folder-open fa-2x"></i></span>
        <p class="has-text-weight-semibold">表示できるフォルダや作品がありません</p>
        <p class="is-size-7 has-text-grey mt-1">検索条件やフィルタをリセットしてお試しください。</p>
      </div>
    `;
    return;
  }

  // 一覧クリック時にプレイヤーへ渡すためグローバル参照保持
  window.__currentShowcaseFiles = files;

  if (ShowcaseState.viewMode === 'list') {
    const folderRows = folders
      .map(
        (folder) => `
        <tr style="cursor: pointer;" onclick="openShowcaseFolder('${escapeHtml(folder.id)}', '${escapeHtml(folder.name)}')">
          <td>
            <span class="icon has-text-warning mr-2"><i class="fa-solid fa-folder fa-lg"></i></span>
            <strong>${escapeHtml(folder.name)}</strong>
          </td>
          <td><span class="tag is-light">フォルダ</span></td>
          <td class="is-size-7 has-text-grey">-</td>
          <td class="is-size-7 has-text-grey">${escapeHtml(folder.description || '')}</td>
        </tr>
      `
      )
      .join('');

    const fileRows = files
      .map((file, idx) => {
        const plugin = getMatchedPlugin(file);
        return `
          <tr style="cursor: pointer;" onclick="openMediaPlayer(window.__currentShowcaseFiles, ${idx}, { allowDownload: ${Boolean(ShowcaseState.config?.allowDownload)}, videoMode: '${escapeHtml(ShowcaseState.config?.videoMode || 'drive_blob')}', r2BaseUrl: '${escapeHtml(ShowcaseState.config?.r2BaseUrl || '')}' })">
            <td>
              <span class="icon mr-2" style="color: ${escapeHtml(plugin?.color || '#0ea5e9')};">
                <i class="${escapeHtml(plugin?.icon || 'fa-solid fa-file')}"></i>
              </span>
              <strong>${escapeHtml(file.name)}</strong>
            </td>
            <td>
              <span class="tag has-text-white is-small" style="background-color: ${escapeHtml(plugin?.color || '#0ea5e9')};">
                ${escapeHtml(plugin?.label || 'ファイル')}
              </span>
            </td>
            <td class="is-size-7 has-text-grey">${formatFileSize(file.size)}</td>
            <td class="is-size-7 has-text-grey">${escapeHtml(file.description || '')}</td>
          </tr>
        `;
      })
      .join('');

    const workRows = publicWorks
      .map((w) => {
        const safeUrl = escapeHtml(ensureAbsoluteUrl(w.url));
        return `
          <tr style="cursor: pointer;" onclick="window.open('${safeUrl}', '_blank', 'noopener,noreferrer')">
            <td>
              <span class="icon has-text-info mr-2"><i class="fa-solid fa-globe"></i></span>
              <strong>${escapeHtml(w.title)}</strong>
              <span class="is-size-7 has-text-grey ml-1">（${escapeHtml(w.author)}）</span>
            </td>
            <td>
              ${
                w.attribute_name
                  ? `<span class="tag has-text-white is-small" style="background-color: ${escapeHtml(w.attribute_color || '#0ea5e9')};">${escapeHtml(w.attribute_name)}</span>`
                  : '<span class="tag is-info is-light is-small">外部作品</span>'
              }
            </td>
            <td class="is-size-7 has-text-grey">Webリンク</td>
            <td class="is-size-7 has-text-grey">${escapeHtml(w.description || '')}</td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="box p-0" style="overflow: hidden;">
        <div class="table-container mb-0">
          <table class="table is-fullwidth is-hoverable mb-0">
            <thead>
              <tr>
                <th>名前</th>
                <th style="width: 150px;">種類</th>
                <th style="width: 110px;">サイズ</th>
                <th>説明・メモ</th>
              </tr>
            </thead>
            <tbody>
              ${folderRows}
              ${fileRows}
              ${workRows}
            </tbody>
          </table>
        </div>
      </div>
    `;
    return;
  }

  // グリッド表示（フォルダ群 ＋ 作品カード群）
  let html = '';

  if (folders.length > 0) {
    html += `
      <h3 class="title is-6 has-text-grey mb-3">
        <span class="icon is-small mr-1"><i class="fa-solid fa-folder"></i></span>
        フォルダ（${folders.length}）
      </h3>
      <div class="columns is-multiline mb-5">
        ${folders
          .map(
            (folder) => `
            <div class="column is-12-mobile is-6-tablet is-3-desktop">
              <div class="box showcase-folder-card" onclick="openShowcaseFolder('${escapeHtml(folder.id)}', '${escapeHtml(folder.name)}')">
                <div style="display: flex; align-items: center; gap: 0.75rem; min-width: 0;">
                  <span class="icon is-medium has-text-warning" style="flex-shrink: 0;">
                    <i class="fa-solid fa-folder fa-2x"></i>
                  </span>
                  <div style="min-width: 0; flex: 1 1 auto;">
                    <p class="has-text-weight-bold" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      ${escapeHtml(folder.name)}
                    </p>
                    <p class="is-size-7 has-text-grey" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      ${escapeHtml(folder.description || 'クリックして開く')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    `;
  }

  if (files.length > 0) {
    html += `
      <h3 class="title is-6 has-text-grey mb-3">
        <span class="icon is-small mr-1"><i class="fa-solid fa-photo-film"></i></span>
        展示作品（${files.length}）
      </h3>
      <div class="columns is-multiline">
        ${files
          .map((file, idx) => {
            const plugin = getMatchedPlugin(file);
            const hasThumb = Boolean(file.thumbnailUrl);
            return `
              <div class="column is-12-mobile is-6-tablet is-4-desktop">
                <div class="box showcase-file-card p-0" onclick="openMediaPlayer(window.__currentShowcaseFiles, ${idx}, { allowDownload: ${Boolean(ShowcaseState.config?.allowDownload)}, videoMode: '${escapeHtml(ShowcaseState.config?.videoMode || 'drive_blob')}', r2BaseUrl: '${escapeHtml(ShowcaseState.config?.r2BaseUrl || '')}' })">
                  <div class="showcase-thumb-box" style="background: linear-gradient(135deg, ${escapeHtml(plugin?.color || '#0ea5e9')}22, #0f172a18);">
                    ${
                      hasThumb
                        ? `<img src="${escapeHtml(file.thumbnailUrl)}" alt="" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />`
                        : ''
                    }
                    <div class="showcase-thumb-fallback" style="${hasThumb ? 'display: none;' : 'display: flex;'} color: ${escapeHtml(plugin?.color || '#0ea5e9')};">
                      <i class="${escapeHtml(plugin?.icon || 'fa-solid fa-file')} fa-3x"></i>
                    </div>
                    <span class="tag has-text-white showcase-type-tag" style="background-color: ${escapeHtml(plugin?.color || '#0ea5e9')};">
                      <i class="${escapeHtml(plugin?.icon || 'fa-solid fa-file')} mr-1"></i>
                      ${escapeHtml(plugin?.label || 'ファイル')}
                    </span>
                    <div class="showcase-play-overlay">
                      <span class="icon is-large has-text-white"><i class="fa-solid fa-circle-play fa-3x"></i></span>
                    </div>
                  </div>
                  <div class="p-4">
                    <p class="title is-5 mb-1" style="line-height: 1.35;">${escapeHtml(file.name)}</p>
                    <p class="is-size-7 has-text-grey mb-2">
                      ${escapeHtml(file.description || 'クリックしてプレイヤーで表示')}
                    </p>
                    <div class="is-flex is-justify-content-space-between is-align-items-center is-size-7 has-text-grey">
                      <span>${formatFileSize(file.size)}</span>
                      <span class="has-text-info has-text-weight-semibold">再生・閲覧 <i class="fa-solid fa-arrow-right ml-1"></i></span>
                    </div>
                  </div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  if (publicWorks.length > 0) {
    html += `
      <h3 class="title is-6 has-text-grey ${folders.length > 0 || files.length > 0 ? 'mt-5' : ''} mb-3">
        <span class="icon is-small mr-1"><i class="fa-solid fa-globe"></i></span>
        部員の公開作品・外部リンク（${publicWorks.length}）
      </h3>
      <div class="columns is-multiline">
        ${publicWorks
          .map((w) => {
            const wTags = (w.tags || '')
              .split(/[,、]/)
              .map((t) => t.trim())
              .filter(Boolean);
            const borderColor = w.attribute_color || '#0ea5e9';
            const safeUrl = escapeHtml(ensureAbsoluteUrl(w.url));
            return `
              <div class="column is-12-mobile is-6-tablet is-4-desktop">
                <div class="box" style="height: 100%; display: flex; flex-direction: column; justify-content: space-between; border-top: 4px solid ${escapeHtml(borderColor)}; border-radius: 12px;">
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
                    <h4 class="title is-5 mb-2" style="line-height: 1.35;">${escapeHtml(w.title)}</h4>
                    <p class="is-size-6 has-text-grey-dark mb-3">${escapeHtml(w.description || '部員制作の公開作品です。')}</p>
                    ${
                      wTags.length > 0
                        ? `<div class="tags mb-3">${wTags
                            .map((t) => `<span class="tag is-small is-info is-light">#${escapeHtml(t)}</span>`)
                            .join('')}</div>`
                        : ''
                    }
                  </div>
                  <div class="pt-2">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined is-fullwidth">
                      <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                      <span>作品を開く</span>
                    </a>
                  </div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  container.innerHTML = html;
}
// =============================================================
// 一般公開ブログ一覧スクリプト（/blog/index.html）
// =============================================================

let allPublicBlogPosts = [];
let selectedPublicBlogTag = '';

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('public-blog-grid')) return;
  await loadPublicSiteBranding();
  await loadPublicBlogPosts();
});

async function loadPublicSiteBranding() {
  try {
    let branding = window.__SITE_BRANDING__;
    if (!branding) {
      const res = await fetch('/api/site-branding');
      if (!res.ok) return;
      ({ branding } = await res.json());
    }
    if (!branding) return;

    if (branding.site_name) {
      const nameEl = document.getElementById('nav-site-name');
      if (nameEl) nameEl.textContent = branding.site_name;
      document.title = `活動ブログ | ${branding.site_name}`;
    }
    if (branding.site_logo_icon) {
      const iconEl = document.getElementById('nav-site-icon');
      if (iconEl) iconEl.className = branding.site_logo_icon;
    }
    if (branding.site_main_color && typeof applySiteMainColor === 'function') {
      applySiteMainColor(branding.site_main_color);
    }
  } catch (_) {}
}

async function loadPublicBlogPosts() {
  const grid = document.getElementById('public-blog-grid');
  try {
    const res = await fetch('/api/blog/public');
    const data = await res.json();

    if (!data.enabled) {
      document.getElementById('blog-main-content')?.classList.add('hidden');
      document.getElementById('blog-disabled-notice')?.classList.remove('hidden');
      return;
    }

    allPublicBlogPosts = data.posts || [];
    buildPublicBlogFilters(allPublicBlogPosts);
    filterPublicBlogPosts();
  } catch (e) {
    if (grid) {
      grid.innerHTML =
        '<div class="column is-12"><div class="notification is-danger is-light">記事の読み込みに失敗しました。</div></div>';
    }
  }
}

function buildPublicBlogFilters(posts) {
  // 属性一覧を構築
  const attrSelect = document.getElementById('public-blog-attr-filter');
  const attrMap = new Map();
  const tagSet = new Set();

  posts.forEach((p) => {
    if (p.attribute_id && p.attribute_name) {
      attrMap.set(String(p.attribute_id), p.attribute_name);
    }
    (p.tags || '')
      .split(/[,、]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => tagSet.add(t));
  });

  if (attrSelect) {
    attrSelect.innerHTML =
      '<option value="">すべての属性・カテゴリ</option>' +
      Array.from(attrMap.entries())
        .map(([id, name]) => `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`)
        .join('');
  }

  // タグバーを構築
  const tagBar = document.getElementById('public-blog-tag-bar');
  if (tagBar && tagSet.size > 0) {
    tagBar.classList.remove('hidden');
    tagBar.innerHTML =
      `<span class="is-size-7 has-text-grey mr-1">タグ絞り込み:</span>` +
      Array.from(tagSet)
        .map(
          (tag) =>
            `<button type="button" class="tag is-light" style="cursor:pointer; border:none;" data-blog-tag="${escapeHtml(
              tag
            )}" onclick="togglePublicBlogTag('${escapeHtml(tag)}')">#${escapeHtml(tag)}</button>`
        )
        .join('');
  }
}

function togglePublicBlogTag(tag) {
  selectedPublicBlogTag = selectedPublicBlogTag === tag ? '' : tag;
  document.querySelectorAll('[data-blog-tag]').forEach((btn) => {
    const isSelected = btn.getAttribute('data-blog-tag') === selectedPublicBlogTag;
    btn.className = isSelected ? 'tag is-info' : 'tag is-light';
  });
  filterPublicBlogPosts();
}

function filterPublicBlogPosts() {
  const kw = (document.getElementById('public-blog-search')?.value || '').trim().toLowerCase();
  const attrId = document.getElementById('public-blog-attr-filter')?.value || '';

  const filtered = allPublicBlogPosts.filter((p) => {
    if (attrId && String(p.attribute_id || '') !== attrId) return false;
    if (selectedPublicBlogTag) {
      const postTags = (p.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (!postTags.includes(selectedPublicBlogTag)) return false;
    }
    if (kw) {
      const hay = `${p.title} ${p.summary} ${p.author} ${p.tags} ${p.attribute_name || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  document.getElementById('public-blog-count').textContent = `${filtered.length} 件の記事`;
  renderPublicBlogCards(filtered);
}

function renderPublicBlogCards(posts) {
  const grid = document.getElementById('public-blog-grid');
  if (!grid) return;

  if (posts.length === 0) {
    grid.innerHTML = `
      <div class="column is-12">
        <div class="box has-text-centered py-6">
          <p class="has-text-grey">該当する公開ブログ記事がありません。</p>
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = posts
    .map((p) => {
      const attrColor = p.attribute_color || '#0ea5e9';
      const dateLabel = p.published_at || p.created_at || '';
      const tagList = (p.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean);

      const thumbHtml = p.cover_image
        ? `<img src="${escapeHtml(p.cover_image)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
        : `<div style="width:100%; height:100%; background: linear-gradient(135deg, ${escapeHtml(
            attrColor
          )}, #1e293b); display:flex; align-items:center; justify-content:center; color:#fff;">
             <i class="fa-solid fa-newspaper fa-3x" style="opacity:0.85;"></i>
           </div>`;

      return `
        <div class="column is-12-mobile is-6-tablet is-4-desktop">
          <article class="box p-0 blog-card" onclick="location.href=window.tenantPath('/blog/post?id=${encodeURIComponent(p.id)}')">
            <div class="blog-card-thumb">
              ${thumbHtml}
              ${
                Number(p.is_pinned) === 1
                  ? `<span class="tag is-warning has-text-weight-bold" style="position:absolute; top:10px; left:10px;">
                       <i class="fa-solid fa-thumbtack mr-1"></i>おすすめ
                     </span>`
                  : ''
              }
            </div>
            <div class="blog-card-body">
              <div class="is-flex is-align-items-center is-justify-content-space-between mb-2" style="gap:0.4rem; flex-wrap:wrap;">
                ${
                  p.attribute_name
                    ? `<span class="tag is-small has-text-white has-text-weight-semibold" style="background-color:${escapeHtml(
                        attrColor
                      )};">${escapeHtml(p.attribute_name)}</span>`
                    : `<span class="tag is-small is-light">活動記録</span>`
                }
                <span class="is-size-7 has-text-grey">${escapeHtml(dateLabel)}</span>
              </div>

              <h2 class="title is-5 mb-2" style="line-height:1.45;">${escapeHtml(p.title)}</h2>
              <p class="is-size-7 has-text-grey-dark blog-card-summary mb-3">
                ${escapeHtml(p.summary || '記事の本文を読む...')}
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
                <div class="is-flex is-align-items-center is-justify-content-space-between pt-2" style="border-top: 1px solid rgba(148,163,184,0.2);">
                  <span class="is-size-7 has-text-grey">
                    <i class="fa-solid fa-pen-nib mr-1"></i>${escapeHtml(p.author)}
                  </span>
                  <span class="is-size-7 has-text-info has-text-weight-semibold">
                    続きを読む <i class="fa-solid fa-arrow-right ml-1"></i>
                  </span>
                </div>
              </div>
            </div>
          </article>
        </div>
      `;
    })
    .join('');
}
// =============================================================
// ブログ記事詳細ページスクリプト（/blog/post/index.html）
// =============================================================

let currentViewingPostId = '';
let siteBrandingName = '情報技術部';

document.addEventListener('DOMContentLoaded', async () => {
  if (!document.getElementById('post-title-heading')) return;
  await loadPostPageBranding();

  const params = new URLSearchParams(window.location.search);
  currentViewingPostId = (params.get('id') || '').trim();
  if (!currentViewingPostId) {
    showPostError('記事が指定されていません', 'URLに記事IDが含まれていません。');
    return;
  }

  await fetchAndRenderBlogPost(currentViewingPostId);
});

async function loadPostPageBranding() {
  try {
    let branding = window.__SITE_BRANDING__;
    if (!branding) {
      const { response: res, data } = await fetchBlogPostJson('/api/site-branding');
      if (!res.ok) return;
      ({ branding } = data);
    }
    if (!branding) return;

    if (branding.site_name) {
      siteBrandingName = branding.site_name;
      const nameEl = document.getElementById('nav-site-name');
      if (nameEl) nameEl.textContent = branding.site_name;
    }
    if (branding.site_logo_icon) {
      const iconEl = document.getElementById('nav-site-icon');
      if (iconEl) iconEl.className = branding.site_logo_icon;
    }
    if (branding.site_main_color && typeof applySiteMainColor === 'function') {
      applySiteMainColor(branding.site_main_color);
    }
  } catch (_) {}
}

function getSavedSiteMemberToken() {
  const scopedToken =
    localStorage.getItem(window.tenantStorageKey?.('it_club_site_token') || 'it_club_site_token') ||
    sessionStorage.getItem(window.tenantStorageKey?.('it_club_site_token') || 'it_club_site_token');
  if (scopedToken || window.__PORTAL_TENANT_PREFIX__) return (scopedToken || '').trim();
  return (
    localStorage.getItem('site_token') ||
    sessionStorage.getItem('site_token') ||
    localStorage.getItem('portal_token') ||
    localStorage.getItem('admin_token') ||
    ''
  ).trim();
}

function getSavedAdminTokenForPost() {
  const scopedToken = sessionStorage.getItem(
    window.tenantStorageKey?.('it_club_token') || 'it_club_token'
  );
  if (scopedToken || window.__PORTAL_TENANT_PREFIX__) return (scopedToken || '').trim();
  return (
    localStorage.getItem('admin_token') ||
    sessionStorage.getItem('admin_token') ||
    localStorage.getItem('adminToken') ||
    ''
  ).trim();
}

async function fetchBlogPostJson(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchAndRenderBlogPost(id) {
  try {
    const { response: res, data } = await fetchBlogPostJson(
      `/api/blog/public/${encodeURIComponent(id)}`
    );

    if (res.ok && data.post) {
      renderBlogPostArticle(data.post);
      return;
    }

    // 部員限定記事の場合：保存済みトークンがあれば自動解除を試みる
    if (res.status === 401 && data.requiresMemberAuth) {
      const savedToken = getSavedSiteMemberToken();
      if (savedToken) {
        const { response: portalRes, data: portalData } = await fetchBlogPostJson(`/api/portal/blog/${encodeURIComponent(id)}`, {
          headers: {
            'X-Site-Token': savedToken,
            Authorization: `Bearer ${savedToken}`,
          },
        });
        if (portalRes.ok) {
          if (portalData.post) {
            renderBlogPostArticle(portalData.post);
            return;
          }
        }
      }

      // 未ログインならパスワード入力画面を表示
      document.getElementById('post-loading-box')?.classList.add('hidden');
      document.getElementById('locked-post-title').textContent = data.title || '部員限定記事';
      document.getElementById('post-member-lock-box')?.classList.remove('hidden');
      return;
    }

    if (res.status === 403) {
      showPostError('ブログ機能は現在停止中です', '公開が再開されるまでお待ちください。');
      return;
    }

    showPostError('記事が見つかりません', data.error || '指定された記事は存在しないか、非公開です。');
  } catch (e) {
    showPostError('通信エラーが発生しました', e.message);
  }
}

async function unlockMemberBlogPost(event) {
  event.preventDefault();
  const pass = document.getElementById('post-member-pass-input').value.trim();
  if (!pass) return;

  const btn = document.getElementById('btn-unlock-member-post');
  btn.classList.add('is-loading');

  try {
    const { response: loginRes, data: loginData } = await fetchBlogPostJson('/api/site-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pass, rememberMode: 'local' }),
    });

    if (!loginRes.ok || !loginData.success || !loginData.token) {
      showToast(loginData.message || '部員用パスワードが違います', 'error');
      return;
    }

    const tokenKey = window.tenantStorageKey?.('it_club_site_token') || 'it_club_site_token';
    localStorage.setItem(tokenKey, loginData.token);
    if (!window.__PORTAL_TENANT_PREFIX__) {
      localStorage.setItem('site_token', loginData.token);
    }

    const { response: portalRes, data: portalData } = await fetchBlogPostJson(`/api/portal/blog/${encodeURIComponent(currentViewingPostId)}`, {
      headers: {
        'X-Site-Token': loginData.token,
        Authorization: `Bearer ${loginData.token}`,
      },
    });
    if (!portalRes.ok) {
      showToast('記事の取得に失敗しました', 'error');
      return;
    }

    const { post } = portalData;
    document.getElementById('post-member-lock-box')?.classList.add('hidden');
    renderBlogPostArticle(post);
    showToast('部員限定記事のロックを解除しました', 'success');
  } catch (error) {
    showToast(error.message || '記事のロック解除に失敗しました', 'error');
  } finally {
    btn.classList.remove('is-loading');
  }
}

function showPostError(title, desc) {
  document.getElementById('post-loading-box')?.classList.add('hidden');
  document.getElementById('post-error-title').textContent = title;
  document.getElementById('post-error-desc').textContent = desc;
  document.getElementById('post-error-box')?.classList.remove('hidden');
}

function renderBlogPostArticle(post) {
  document.getElementById('post-loading-box')?.classList.add('hidden');
  document.getElementById('post-article-view')?.classList.remove('hidden');

  document.title = `${post.title} | ${siteBrandingName}`;

  // 部員限定記事の場合は「一覧へ戻る」リンクをポータルブログ一覧に向ける
  if (post.visibility !== 'public') {
    const navBackLink = document.getElementById('nav-back-blog-link');
    if (navBackLink) navBackLink.href = window.tenantPath('/portal/blog/');
    const footerBackLink = document.getElementById('footer-back-blog-btn');
    if (footerBackLink) footerBackLink.href = window.tenantPath('/portal/blog/');
  }

  // 幹部ログイン済みなら編集ボタンを表示
  if (getSavedAdminTokenForPost()) {
    const editBtn = document.getElementById('btn-edit-this-post');
    editBtn.href = window.tenantPath(`/portal/blog-editor/?id=${encodeURIComponent(post.id)}`);
    editBtn.classList.remove('hidden');
  }

  // アイキャッチ
  if (post.cover_image) {
    const coverWrapper = document.getElementById('post-cover-wrapper');
    const coverImg = document.getElementById('post-cover-img');
    coverImg.src = post.cover_image;
    coverImg.alt = post.title;
    coverWrapper.classList.remove('hidden');
  }

  // バッジ類
  const badgesEl = document.getElementById('post-meta-badges');
  const attrColor = post.attribute_color || '#0ea5e9';
  let badgesHtml = '';
  if (post.visibility === 'public') {
    badgesHtml += `<span class="tag is-success has-text-weight-bold"><i class="fa-solid fa-globe mr-1"></i>一般公開</span>`;
  } else {
    badgesHtml += `<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-lock mr-1"></i>部員限定</span>`;
  }
  if (post.attribute_name) {
    badgesHtml += `<span class="tag has-text-white has-text-weight-semibold" style="background-color:${escapeHtml(
      attrColor
    )};">${escapeHtml(post.attribute_name)}</span>`;
  }
  badgesEl.innerHTML = badgesHtml;

  // 日付・タイトル・執筆者
  const pubDate = post.published_at || post.created_at || '';
  const updDate = post.updated_at && post.updated_at !== pubDate ? `（最終更新: ${post.updated_at}）` : '';
  document.getElementById('post-dates-text').textContent = pubDate ? `公開日: ${pubDate} ${updDate}` : '';
  document.getElementById('post-title-heading').textContent = post.title;
  document.getElementById('post-author-text').textContent = post.author;

  // 本文描画＆目次生成
  const bodyEl = document.getElementById('post-body-content');
  bodyEl.innerHTML = window.RichEditorCommon?.sanitizeHtml(post.content || '') ||
    '<p class="has-text-grey">（本文がありません）</p>';
  buildArticleTableOfContents(bodyEl);

  // タグ表示
  const tagList = (post.tags || '')
    .split(/[,、]/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tagList.length > 0) {
    document.getElementById('post-tags-footer')?.classList.remove('hidden');
    document.getElementById('post-tags-list').innerHTML = tagList
      .map((t) => `<span class="tag is-info is-light is-medium">#${escapeHtml(t)}</span>`)
      .join('');
  }
}

function buildArticleTableOfContents(bodyEl) {
  const headings = bodyEl.querySelectorAll('h2, h3');
  if (headings.length < 2) return; // 見出しが2つ以上ある場合のみ目次ボックスを表示

  const tocContainer = document.getElementById('post-toc-container');
  const tocList = document.getElementById('post-toc-list');
  tocContainer.classList.remove('hidden');

  tocList.innerHTML = Array.from(headings)
    .map((h, idx) => {
      const anchorId = `blog-sec-${idx + 1}`;
      h.id = anchorId;
      const isH3 = h.tagName === 'H3';
      return `
        <li class="${isH3 ? 'is-h3' : 'has-text-weight-semibold'}">
          <a href="#${anchorId}" onclick="event.preventDefault(); document.getElementById('${anchorId}').scrollIntoView({behavior:'smooth'});">
            ${isH3 ? '└ ' : '・'}${escapeHtml(h.textContent.trim())}
          </a>
        </li>
      `;
    })
    .join('');
}

async function copyBlogPostUrl() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    showToast('記事のURLをクリップボードにコピーしました', 'success');
  } catch (_) {
    showToast('URLのコピーに失敗しました', 'error');
  }
}
