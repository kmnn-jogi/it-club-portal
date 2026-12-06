// =============================================================
// 作品一覧ページ専用スクリプト（/portal/works/index.html）
// =============================================================

let pendingWorkRequestsCache = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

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

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'works-hero-section');
  populateWorksFilterOptions();
  renderWorks();
});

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
    if (sortMode === 'date_asc') return (a.id || 0) - (b.id || 0);
    if (sortMode === 'attr_asc') {
      const cmp = (a.attribute_name || 'んんん').localeCompare(b.attribute_name || 'んんん', 'ja');
      return cmp !== 0 ? cmp : (b.id || 0) - (a.id || 0);
    }
    if (sortMode === 'attr_desc') {
      const cmp = (b.attribute_name || '').localeCompare(a.attribute_name || '', 'ja');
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
      const detailUrl = `/portal/work?id=${w.id}`;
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
              <a href="${detailUrl}" style="color: inherit;">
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
              <a href="${detailUrl}" class="button is-info" style="flex: 1 1 0;">
                <span class="icon"><i class="fa-solid fa-file-lines"></i></span>
                <span>詳細を見る</span>
              </a>
              ${
                hasUrl
                  ? `<a
                      href="${escapeHtml(ensureAbsoluteUrl(w.url))}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="button is-info is-outlined"
                      style="flex: 1 1 0;"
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

// =============================================================
// 作品詳細ページ作成ツール＆5種類のテンプレート定義（Admin同等）
// =============================================================
function insertReqWorkPageTable() { insertRichTable('req-work-page-rich-editor'); }
function addReqWorkPageTableRow() { addRichTableRow('req-work-page-rich-editor'); }
function addReqWorkPageTableCol() { addRichTableCol('req-work-page-rich-editor'); }
function removeReqWorkPageTableRow() { removeRichTableRow('req-work-page-rich-editor'); }
function removeReqWorkPageTableCol() { removeRichTableCol('req-work-page-rich-editor'); }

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

// カーソルが置かれている表のセル・行・テーブルを取得
function getSelectedReqWorkPageTableCell() {
  const editor = document.getElementById('req-work-page-rich-editor');
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (node && node.nodeType === Node.TEXT_NODE) {
    node = node.parentNode;
  }
  if (!node || !editor.contains(node)) return null;

  const cell = node.closest('td, th');
  const row = cell ? cell.closest('tr') : null;
  const table = row ? row.closest('table') : null;
  if (!cell || !row || !table || !editor.contains(table)) return null;

  return { cell, row, table };
}

// 縦（行）を1つ増やす
function addReqWorkPageTableRow() {
  const target = getSelectedReqWorkPageTableCell();
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colCount = target.row.cells.length;
  const newRow = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.textContent = '詳細を記入';
    newRow.appendChild(td);
  }

  // 見出し行(thead)にカーソルがある場合はデータ部(tbody)の先頭に追加
  if (target.row.parentElement && target.row.parentElement.tagName === 'THEAD') {
    const tbody = target.table.querySelector('tbody');
    if (tbody) {
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      target.table.appendChild(newRow);
    }
  } else {
    target.row.after(newRow);
  }
}

// 横（列）を1つ増やす
function addReqWorkPageTableCol() {
  const target = getSelectedReqWorkPageTableCell();
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  target.table.querySelectorAll('tr').forEach((tr) => {
    const isHeader =
      (tr.parentElement && tr.parentElement.tagName === 'THEAD') || Boolean(tr.querySelector('th'));
    const newCell = document.createElement(isHeader ? 'th' : 'td');
    newCell.textContent = isHeader ? '見出し' : '内容';

    const refCell = tr.cells[colIdx];
    if (refCell) {
      refCell.after(newCell);
    } else {
      tr.appendChild(newCell);
    }
  });
}

// 縦（行）を1つ減らす
function removeReqWorkPageTableRow() {
  const target = getSelectedReqWorkPageTableCell();
  if (!target) {
    showToast('削除したい行のマスをクリックしてから押してください', 'info');
    return;
  }

  if (target.table.querySelectorAll('tr').length <= 1) {
    target.table.remove();
    return;
  }
  target.row.remove();
}

// 横（列）を1つ減らす
function removeReqWorkPageTableCol() {
  const target = getSelectedReqWorkPageTableCell();
  if (!target) {
    showToast('削除したい列のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  if (target.row.cells.length <= 1) {
    target.table.remove();
    return;
  }

  target.table.querySelectorAll('tr').forEach((tr) => {
    if (tr.cells[colIdx]) {
      tr.cells[colIdx].remove();
    }
  });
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
