document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'forms-hero-section');
  await loadPortalForms();
});

function normalizeGoogleFormEmbedUrl(rawUrl) {
  const u = (rawUrl || '').trim();
  if (!u) return '';
  if (u.includes('embedded=true')) return u;
  if (u.includes('docs.google.com/forms/')) {
    return u.includes('?') ? `${u}&embedded=true` : `${u}?embedded=true`;
  }
  return u;
}

async function loadPortalForms() {
  const container = document.getElementById('forms-list-container');
  if (!container) return;

  try {
    const res = await memberFetch('/api/forms');
    const data = await res.json();
    const forms = data.forms || [];

    if (forms.length === 0) {
      container.innerHTML = `<div class="notification is-info is-light">現在公開中のアンケートはありません。</div>`;
      return;
    }

    container.innerHTML = forms
      .map((f) => {
        const embedUrl = normalizeGoogleFormEmbedUrl(f.form_url);
        const height = Math.max(360, parseInt(f.embed_height, 10) || 680);
        return `
          <div class="box mb-5">
            <div class="level mb-3">
              <div class="level-left">
                <div>
                  <h2 class="title is-4 mb-1">
                    <span class="icon has-text-info mr-1"><i class="fa-solid fa-square-poll-vertical"></i></span>
                    ${escapeHtml(f.title)}
                  </h2>
                  ${f.deadline ? `<p class="is-size-7 has-text-danger has-text-weight-semibold">回答期限：${escapeHtml(f.deadline)}</p>` : ''}
                </div>
              </div>
              <div class="level-right">
                <a href="${escapeHtml(f.form_url)}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined is-small">
                  <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                  <span>新しいタブで開く</span>
                </a>
              </div>
            </div>
            ${f.description ? `<p class="mb-3">${escapeHtml(f.description)}</p>` : ''}
            <div style="border: 1px solid rgba(148, 163, 184, 0.3); border-radius: 10px; overflow: hidden;">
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
// フォーム・アンケート一覧スクリプト（/portal/forms/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'forms-hero-section');
  renderPortalForms();
});

function toEmbedFormUrl(rawUrl) {
  const safe = ensureAbsoluteUrl(rawUrl);
  if (safe.includes('docs.google.com/forms') && safe.includes('/viewform')) {
    return safe.includes('embedded=true')
      ? safe
      : `${safe}${safe.includes('?') ? '&' : '?'}embedded=true`;
  }
  return safe;
}

function renderPortalForms() {
  const container =
    document.getElementById('forms-page-list') ||
    document.getElementById('forms-list');
  if (!container) return;

  const forms = appData.forms || [];
  if (forms.length === 0) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在公開されているフォームはありません。</div></div>`;
    return;
  }

  container.innerHTML = forms
    .map((item) => {
      const safeUrl = ensureAbsoluteUrl(item.url);
      const isButtonOnly = item.display_mode === 'button';

      // ファイル提出系など「ボタンのみ表示」モードの場合
      if (isButtonOnly) {
        return `
          <div class="column is-12-tablet is-6-desktop">
            <div class="box" style="height: 100%; display: flex; flex-direction: column; justify-content: space-between; border-left: 5px solid var(--aqua-primary);">
              <div>
                <span class="tag is-info is-light mb-2">
                  <span class="icon is-small mr-1"><i class="fa-solid fa-file-arrow-up"></i></span>
                  <span>ファイル提出・外部フォーム</span>
                </span>
                <h2 class="title is-4 mb-2">${escapeHtml(item.title)}</h2>
                ${
                  item.description
                    ? `<p class="has-text-grey mb-3" style="white-space: pre-wrap;">${escapeHtml(item.description)}</p>`
                    : ''
                }
              </div>
              <div class="mt-3">
                <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info is-fullwidth">
                  <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                  <span>フォームを開いて回答・提出する</span>
                </a>
              </div>
            </div>
          </div>
        `;
      }

      // 通常埋め込みモード（背景白固定で透けない表示）
      const embedUrl = toEmbedFormUrl(item.url);
      return `
        <div class="column is-12">
          <div class="box">
            <div class="level is-mobile mb-3" style="flex-wrap: wrap; gap: 0.5rem;">
              <div class="level-left">
                <div>
                  <h2 class="title is-4 mb-1">${escapeHtml(item.title)}</h2>
                  ${
                    item.description
                      ? `<p class="is-size-6 has-text-grey mb-0">${escapeHtml(item.description)}</p>`
                      : ''
                  }
                </div>
              </div>
              <div class="level-right">
                <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-small is-info is-light">
                  <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                  <span>別タブで開く</span>
                </a>
              </div>
            </div>
            <div class="form-embed-wrapper">
              <iframe src="${escapeHtml(embedUrl)}" height="680" loading="lazy">読み込んでいます…</iframe>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}