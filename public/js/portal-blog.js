// =============================================================
// 部員ポータル内 ブログ一覧・下書き管理スクリプト（/portal/blog/index.html）
// =============================================================

let portalPublishedPosts = [];
let portalDraftPosts = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  populatePortalBlogAttributes();
  await loadPortalBlogData();
});

function populatePortalBlogAttributes() {
  const select = document.getElementById('portal-blog-attr-filter');
  if (!select) return;
  const attrs = appData.attributes || [];
  select.innerHTML =
    '<option value="">すべての属性</option>' +
    attrs.map((a) => `<option value="${escapeHtml(String(a.id))}">${escapeHtml(a.name)}</option>`).join('');
}

async function loadPortalBlogData() {
  try {
    const res = await memberFetch('/api/portal/blog');
    if (res.status === 403) {
      document.getElementById('portal-blog-main')?.classList.add('hidden');
      document.getElementById('portal-blog-disabled-box')?.classList.remove('hidden');
      return;
    }

    const data = await res.json();
    if (!data.enabled) {
      document.getElementById('portal-blog-main')?.classList.add('hidden');
      document.getElementById('portal-blog-disabled-box')?.classList.remove('hidden');
      return;
    }

    // 部員投稿が停止されている場合は新規執筆ボタンを非表示
    if (!data.allowMemberPost) {
      document.getElementById('btn-write-new-blog')?.classList.add('hidden');
      document.getElementById('hero-write-blog-btn')?.classList.add('hidden');
    }

    portalPublishedPosts = data.posts || [];
    portalDraftPosts = data.drafts || [];

    document.getElementById('badge-published-count').textContent = String(portalPublishedPosts.length);
    document.getElementById('badge-drafts-count').textContent = String(portalDraftPosts.length);

    filterPortalBlogPosts();
    renderPortalBlogDrafts();
  } catch (e) {
    showToast('ブログデータの取得に失敗しました', 'error');
  }
}

function switchPortalBlogTab(tab) {
  const tabPub = document.getElementById('tab-portal-blog-published');
  const tabDraft = document.getElementById('tab-portal-blog-drafts');
  const panePub = document.getElementById('pane-portal-blog-published');
  const paneDraft = document.getElementById('pane-portal-blog-drafts');

  if (tab === 'drafts') {
    tabDraft.classList.add('is-active');
    tabPub.classList.remove('is-active');
    paneDraft.classList.remove('hidden');
    panePub.classList.add('hidden');
  } else {
    tabPub.classList.add('is-active');
    tabDraft.classList.remove('is-active');
    panePub.classList.remove('hidden');
    paneDraft.classList.add('hidden');
  }
}

function filterPortalBlogPosts() {
  const kw = (document.getElementById('portal-blog-search')?.value || '').trim().toLowerCase();
  const attrId = document.getElementById('portal-blog-attr-filter')?.value || '';
  const vis = document.getElementById('portal-blog-vis-filter')?.value || '';

  const filtered = portalPublishedPosts.filter((p) => {
    if (attrId && String(p.attribute_id || '') !== attrId) return false;
    if (vis && (p.visibility || 'member') !== vis) return false;
    if (kw) {
      const hay = `${p.title} ${p.summary} ${p.author} ${p.tags} ${p.attribute_name || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  renderPortalPublishedGrid(filtered);
}

function renderPortalPublishedGrid(posts) {
  const grid = document.getElementById('portal-blog-published-grid');
  if (!grid) return;

  if (posts.length === 0) {
    grid.innerHTML = `
      <div class="column is-12">
        <div class="box has-text-centered py-6">
          <p class="has-text-grey mb-3">表示できる公開記事がまだありません。</p>
          <a href="/portal/blog-editor" class="button is-info is-small">最初の記事を書いてみる</a>
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = posts
    .map((p) => {
      const attrColor = p.attribute_color || '#0ea5e9';
      const isPublic = p.visibility === 'public';
      const dateLabel = p.published_at || p.created_at || '';
      const tagList = (p.tags || '')
        .split(/[,、]/)
        .map((t) => t.trim())
        .filter(Boolean);

      const thumbHtml = p.cover_image
        ? `<img src="${escapeHtml(p.cover_image)}" alt="${escapeHtml(p.title)}" loading="lazy" />`
        : `<div style="width:100%; height:100%; background: linear-gradient(135deg, ${escapeHtml(
            attrColor
          )}, #0f172a); display:flex; align-items:center; justify-content:center; color:#fff;">
             <i class="fa-solid fa-newspaper fa-3x" style="opacity:0.85;"></i>
           </div>`;

      return `
        <div class="column is-12-mobile is-6-tablet is-4-desktop">
          <article class="box p-0 portal-blog-card">
            <div class="portal-blog-thumb" onclick="location.href='/blog/post?id=${encodeURIComponent(p.id)}'">
              ${thumbHtml}
              <div style="position:absolute; top:10px; left:10px; display:flex; gap:0.35rem; flex-wrap:wrap;">
                ${
                  isPublic
                    ? `<span class="tag is-success has-text-weight-bold"><i class="fa-solid fa-globe mr-1"></i>一般公開</span>`
                    : `<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-lock mr-1"></i>部員限定</span>`
                }
                ${
                  Number(p.is_pinned) === 1
                    ? `<span class="tag is-info has-text-weight-bold"><i class="fa-solid fa-thumbtack mr-1"></i>おすすめ</span>`
                    : ''
                }
              </div>
            </div>

            <div class="portal-blog-body">
              <div class="is-flex is-align-items-center is-justify-content-space-between mb-2" style="gap:0.4rem;">
                ${
                  p.attribute_name
                    ? `<span class="tag is-small has-text-white has-text-weight-semibold" style="background-color:${escapeHtml(
                        attrColor
                      )};">${escapeHtml(p.attribute_name)}</span>`
                    : `<span class="tag is-small is-light">活動記録</span>`
                }
                <span class="is-size-7 has-text-grey">${escapeHtml(dateLabel)}</span>
              </div>

              <h2 class="title is-5 mb-2" style="cursor:pointer; line-height:1.45;" onclick="location.href='/blog/post?id=${encodeURIComponent(
                p.id
              )}'">
                ${escapeHtml(p.title)}
              </h2>
              <p class="is-size-7 has-text-grey-dark mb-3" style="line-height:1.6;">
                ${escapeHtml(p.summary || '記事を読む...')}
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
                <div class="is-flex is-align-items-center is-justify-content-space-between pt-2" style="border-top:1px solid rgba(148,163,184,0.2);">
                  <span class="is-size-7 has-text-grey">
                    <i class="fa-solid fa-pen-nib mr-1"></i>${escapeHtml(p.author)}
                  </span>
                  <a href="/blog/post?id=${encodeURIComponent(p.id)}" class="button is-small is-info is-light">
                    <span>記事を読む</span>
                    <span class="icon is-small"><i class="fa-solid fa-arrow-right"></i></span>
                  </a>
                </div>
              </div>
            </div>
          </article>
        </div>
      `;
    })
    .join('');
}

function renderPortalBlogDrafts() {
  const container = document.getElementById('portal-blog-drafts-list');
  if (!container) return;

  if (portalDraftPosts.length === 0) {
    container.innerHTML = `
      <div class="box has-text-centered py-6">
        <p class="has-text-grey mb-3">現在、下書きや承認待ちの記事はありません。</p>
        <a href="/portal/blog-editor" class="button is-info is-small">新しい記事を執筆する</a>
      </div>
    `;
    return;
  }

  container.innerHTML = portalDraftPosts
    .map((p) => {
      const isPending = p.status === 'pending';
      return `
        <div class="box p-4 mb-3">
          <div class="level is-mobile" style="flex-wrap:wrap; gap:0.75rem;">
            <div class="level-left" style="max-width:72%;">
              <div>
                <div class="tags mb-1">
                  ${
                    isPending
                      ? `<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-hourglass-half mr-1"></i>幹部の承認待ち</span>`
                      : `<span class="tag is-light has-text-weight-bold"><i class="fa-solid fa-file-lines mr-1"></i>下書き保存中</span>`
                  }
                  ${
                    p.attribute_name
                      ? `<span class="tag is-small has-text-white" style="background-color:${escapeHtml(
                          p.attribute_color || '#0ea5e9'
                        )};">${escapeHtml(p.attribute_name)}</span>`
                      : ''
                  }
                  <span class="is-size-7 has-text-grey ml-1">執筆者: ${escapeHtml(p.author)} / 更新: ${escapeHtml(
        p.updated_at || p.created_at || '-'
      )}</span>
                </div>
                <h3 class="title is-5 mb-1">${escapeHtml(p.title)}</h3>
                <p class="is-size-7 has-text-grey mb-0">${escapeHtml(p.summary || '（概要未入力）')}</p>
              </div>
            </div>
            <div class="level-right">
              <a href="/portal/blog-editor?id=${encodeURIComponent(p.id)}" class="button is-info is-small">
                <span class="icon is-small"><i class="fa-solid fa-pen"></i></span>
                <span>編集を続ける</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}