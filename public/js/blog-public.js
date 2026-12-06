// =============================================================
// 一般公開ブログ一覧スクリプト（/blog/index.html）
// =============================================================

let allPublicBlogPosts = [];
let selectedPublicBlogTag = '';

document.addEventListener('DOMContentLoaded', async () => {
  await loadPublicSiteBranding();
  await loadPublicBlogPosts();
});

async function loadPublicSiteBranding() {
  try {
    const res = await fetch('/api/site-branding');
    if (!res.ok) return;
    const { branding } = await res.json();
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
          <article class="box p-0 blog-card" onclick="location.href='/blog/post?id=${encodeURIComponent(p.id)}'">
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