// =============================================================
// 作品詳細ページ専用スクリプト（/portal/work/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  const params = new URLSearchParams(window.location.search);
  const workId = Number(params.get('id'));
  if (!workId) {
    window.location.replace('/portal/works');
    return;
  }

  await fetchPortalPublicData();
  renderWorkDetail(workId);
});

function renderWorkDetail(workId) {
  const work = (appData.works || []).find((item) => Number(item.id) === Number(workId));
  if (!work) {
    showToast('指定された作品が見つかりませんでした', 'error');
    setTimeout(() => window.location.replace('/portal/works'), 1200);
    return;
  }

  const hero = document.getElementById('work-detail-hero');
  hero.classList.remove('is-tpl-standard', 'is-tpl-game', 'is-tpl-web', 'is-tpl-tech', 'is-tpl-simple');
  const tpl = work.page_template || 'standard';
  hero.classList.add(`is-tpl-${tpl}`);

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

  document.title = `${work.title} | 作品詳細`;
  document.getElementById('work-detail-title').textContent = work.title || '無題の作品';
  document.getElementById('work-detail-subtitle').textContent = work.description || '部員制作の作品ページ';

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
}
