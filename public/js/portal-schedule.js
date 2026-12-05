// =============================================================
// 活動予定ページ専用スクリプト（/portal/schedule/index.html）
// =============================================================

let allSchedules = [];
let currentCalYear = new Date().getFullYear();
let currentCalMonth = new Date().getMonth(); // 0-11
let currentScheduleView = 'calendar';

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  ensureScheduleDetailModal();
  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'schedule-hero-section');
  await loadFullSchedule();
});

// HTML側で切り替えボタン（onclick="switchScheduleView(...)"）から呼ばれる関数
function switchScheduleView(view) {
  currentScheduleView = view === 'list' ? 'list' : 'calendar';

  const calView = document.getElementById('schedule-calendar-view');
  const listView = document.getElementById('schedule-list-view');
  const btnCal = document.getElementById('btn-view-calendar');
  const btnList = document.getElementById('btn-view-list');

  if (calView) {
    calView.classList.toggle('hidden', currentScheduleView !== 'calendar');
  }
  if (listView) {
    listView.classList.toggle('hidden', currentScheduleView !== 'list');
  }

  if (btnCal) {
    btnCal.classList.toggle('is-info', currentScheduleView === 'calendar');
  }
  if (btnList) {
    btnList.classList.toggle('is-info', currentScheduleView === 'list');
  }

  // [data-view] 属性を持つカスタム切替ボタンにも対応
  document.querySelectorAll('[data-view]').forEach((btn) => {
    const isTarget = btn.dataset.view === currentScheduleView;
    btn.classList.toggle('is-info', isTarget);
    btn.classList.toggle('is-active', isTarget);
  });

  if (currentScheduleView === 'calendar') {
    renderScheduleCalendar();
  } else {
    renderScheduleList();
  }
}
window.switchScheduleView = switchScheduleView;

function ensureScheduleDetailModal() {
  if (document.getElementById('schedule-detail-modal')) return;
  const modalHtml = `
    <div id="schedule-detail-modal" class="modal">
      <div class="modal-background" onclick="closeModal('schedule-detail-modal')"></div>
      <div class="modal-card" style="width: min(520px, calc(100vw - 2rem)); max-width: 520px; margin: 0 auto;">
        <header class="modal-card-head">
          <p class="modal-card-title" id="schedule-detail-modal-title">活動予定の詳細</p>
          <button class="delete" aria-label="close" onclick="closeModal('schedule-detail-modal')"></button>
        </header>
        <section class="modal-card-body" id="schedule-detail-modal-body"></section>
        <footer class="modal-card-foot is-justify-content-flex-end">
          <button type="button" class="button is-info is-small" onclick="closeModal('schedule-detail-modal')">閉じる</button>
        </footer>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function loadFullSchedule() {
  const calContainer = document.getElementById('schedule-calendar-view');
  const listContainer = document.getElementById('schedule-page-list');

  try {
    const res = await memberFetch('/api/schedule?all=1');
    const data = await res.json();
    allSchedules = Array.isArray(data.schedules) ? data.schedules : [];

    // 予定がある場合、直近または先頭の予定年月に初期表示を合わせる
    if (allSchedules.length > 0) {
      const firstIso = normalizeIsoDate(allSchedules[0]);
      if (firstIso) {
        const [y, m] = firstIso.split('-').map(Number);
        if (y && m) {
          currentCalYear = y;
          currentCalMonth = m - 1;
        }
      }
    }

    renderScheduleCalendar();
    renderScheduleList();
  } catch (e) {
    const errHtml = `<div class="notification is-danger is-light">予定の読み込みに失敗しました。</div>`;
    if (calContainer) calContainer.innerHTML = errHtml;
    if (listContainer) listContainer.innerHTML = `<div class="column is-12">${errHtml}</div>`;
  }
}

function changeScheduleMonth(delta) {
  currentCalMonth += delta;
  if (currentCalMonth < 0) {
    currentCalMonth = 11;
    currentCalYear -= 1;
  } else if (currentCalMonth > 11) {
    currentCalMonth = 0;
    currentCalYear += 1;
  }
  renderScheduleCalendar();
}
window.changeScheduleMonth = changeScheduleMonth;

function normalizeIsoDate(item) {
  if (!item) return '';
  if (item.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(item.isoDate)) return item.isoDate;

  const raw = String(item.date || '');
  const mFull = raw.match(/(\d{4})[\/\-年](\d{1,2})[\/\-月](\d{1,2})/);
  if (mFull) {
    return `${mFull[1]}-${String(mFull[2]).padStart(2, '0')}-${String(mFull[3]).padStart(2, '0')}`;
  }
  const mShort = raw.match(/(\d{1,2})[\/\-月](\d{1,2})/);
  if (mShort) {
    return `${currentCalYear}-${String(mShort[1]).padStart(2, '0')}-${String(mShort[2]).padStart(2, '0')}`;
  }
  return '';
}

function renderScheduleCalendar() {
  const container =
    document.getElementById('schedule-calendar-view') ||
    document.getElementById('schedule-page-list');
  if (!container) return;

  const year = currentCalYear;
  const month = currentCalMonth;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const eventsByDate = {};
  allSchedules.forEach((item) => {
    const key = normalizeIsoDate(item);
    if (!key) return;
    if (!eventsByDate[key]) eventsByDate[key] = [];
    eventsByDate[key].push(item);
  });

  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  let cellsHtml = '';

  for (let i = 0; i < firstDay; i++) {
    cellsHtml += `<div class="schedule-cal-cell is-empty"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayEvents = eventsByDate[iso] || [];
    const isToday = iso === todayIso;

    // カレンダーマス目には追加項目を出さず、カレンダー名・時間のみ表示
    const badgesHtml = dayEvents
      .map((ev) => {
        const bgColor = ev.color || '#0ea5e9';
        const shortLabel = ev.calendarName
          ? `${ev.calendarName}${ev.time ? ' ' + ev.time : ''}`
          : ev.time || '活動あり';
        return `<span class="schedule-cal-badge" style="background-color: ${escapeHtml(bgColor)};">${escapeHtml(shortLabel)}</span>`;
      })
      .join('');

    cellsHtml += `
      <div class="schedule-cal-cell ${isToday ? 'is-today' : ''}" onclick="openScheduleDayDetail('${iso}')">
        <div class="has-text-weight-bold is-size-7">${d}</div>
        ${badgesHtml}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="box">
      <div class="level is-mobile mb-4">
        <div class="level-left">
          <button type="button" class="button is-small is-light" onclick="changeScheduleMonth(-1)">
            <span class="icon"><i class="fa-solid fa-chevron-left"></i></span>
            <span>前月</span>
          </button>
        </div>
        <div class="level-center">
          <h2 class="title is-4 mb-0">${year}年 ${month + 1}月</h2>
        </div>
        <div class="level-right">
          <button type="button" class="button is-small is-light" onclick="changeScheduleMonth(1)">
            <span>次月</span>
            <span class="icon"><i class="fa-solid fa-chevron-right"></i></span>
          </button>
        </div>
      </div>

      <div class="schedule-cal-grid mb-2 has-text-centered has-text-weight-bold is-size-7">
        ${weekdays
          .map(
            (w, i) =>
              `<div class="${i === 0 ? 'has-text-danger' : i === 6 ? 'has-text-info' : ''}">${w}</div>`
          )
          .join('')}
      </div>

      <div class="schedule-cal-grid">
        ${cellsHtml}
      </div>
    </div>
  `;
}

function renderScheduleList() {
  const container = document.getElementById('schedule-page-list');
  if (!container) return;

  if (allSchedules.length === 0) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在予定されている活動日程はありません。</div></div>`;
    return;
  }

  container.innerHTML = allSchedules
    .map((item, idx) => {
      const iso = normalizeIsoDate(item);
      const badgeColor = item.color || '#0ea5e9';
      return `
        <div class="column is-12-tablet is-6-desktop is-4-desktop">
          <div class="box schedule-card" style="border-left-color: ${escapeHtml(badgeColor)}; cursor: pointer;" onclick="openScheduleDayDetail('${escapeHtml(iso)}')">
            <span class="tag is-info is-light mb-2">${escapeHtml(item.calendarName || (idx === 0 ? '次回活動' : `第${idx + 1}回`))}</span>
            <p class="title is-4 mb-1">${escapeHtml(item.date)}</p>
            <p class="subtitle is-6 has-text-grey mb-0">
              <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
              ${escapeHtml(item.time)}
            </p>
          </div>
        </div>
      `;
    })
    .join('');
}

// 日付クリック時の詳細モーダル（追加項目を「名前:そのセルに書いてあること」で表示）
function openScheduleDayDetail(isoDate) {
  const dayEvents = allSchedules.filter((item) => normalizeIsoDate(item) === isoDate);
  const titleEl = document.getElementById('schedule-detail-modal-title');
  const bodyEl = document.getElementById('schedule-detail-modal-body');
  if (!titleEl || !bodyEl) return;

  const [y, m, d] = isoDate.split('-').map(Number);
  titleEl.textContent = y && m && d ? `${y}年${m}月${d}日の予定詳細` : '活動予定の詳細';

  if (dayEvents.length === 0) {
    bodyEl.innerHTML = `<p class="has-text-grey">この日の活動予定はありません。</p>`;
  } else {
    bodyEl.innerHTML = dayEvents
      .map((ev) => {
        const badgeColor = ev.color || '#0ea5e9';
        const extras = Array.isArray(ev.extras) ? ev.extras : [];

        // 追加項目を「名前:そのセルに書いてあること」の形式で描画
        const extrasHtml = extras
          .filter((ex) => ex && ex.label && String(ex.value || '').trim() !== '')
          .map(
            (ex) =>
              `<div class="mb-1"><strong>${escapeHtml(ex.label)}:</strong>${escapeHtml(String(ex.value).trim())}</div>`
          )
          .join('');

        return `
          <div class="box p-4 mb-3" style="border-left: 5px solid ${escapeHtml(badgeColor)};">
            ${
              ev.calendarName
                ? `<span class="tag mb-2 has-text-white" style="background-color: ${escapeHtml(badgeColor)};">${escapeHtml(ev.calendarName)}</span>`
                : ''
            }
            <p class="title is-5 mb-1">${escapeHtml(ev.date || isoDate)}</p>
            ${
              ev.time
                ? `<p class="is-size-6 mb-1"><span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>${escapeHtml(ev.time)}</p>`
                : ''
            }
            ${
              extrasHtml
                ? `<div class="schedule-extra-list">${extrasHtml}</div>`
                : ''
            }
          </div>
        `;
      })
      .join('');
  }

  openModal('schedule-detail-modal');
}
window.openScheduleDayDetail = openScheduleDayDetail;