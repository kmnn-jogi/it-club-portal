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