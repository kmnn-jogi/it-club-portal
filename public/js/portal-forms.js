// =============================================================
// フォーム・アンケート一覧スクリプト（/portal/forms/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'forms-hero-section');
  await loadPortalForms();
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