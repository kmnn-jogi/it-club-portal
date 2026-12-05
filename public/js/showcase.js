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
        <tr style="cursor: pointer;" onclick="openMediaPlayer(window.__currentShowcaseFiles, ${idx}, { allowDownload: ${Boolean(ShowcaseState.config?.allowDownload)}, videoMode: '${escapeHtml(ShowcaseState.config?.videoMode || 'drive_blob')}', r2BaseUrl: '${escapeHtml(ShowcaseState.config?.r2BaseUrl || '')}' })">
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