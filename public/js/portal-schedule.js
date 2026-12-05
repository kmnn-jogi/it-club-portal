// =============================================================
// 活動予定ページ専用スクリプト（/portal/schedule/index.html）
// =============================================================

let allSchedules = [];
let currentCalYear = new Date().getFullYear();
let currentCalMonth = new Date().getMonth(); // 0-11

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  ensureScheduleDetailModal();
  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'schedule-hero-section');
  await loadFullSchedule();
});

// 詳細モーダルDOMを自動生成（HTML側に未設置でも動作）
function ensureScheduleDetailModal() {
  if (document.getElementById('schedule-detail-modal')) return;
  const modalHtml = `
    <div id="schedule-detail-modal" class="modal">
      <div class="modal-background" onclick="closeModal('schedule-detail-modal')"></div>
      <div class="modal-card">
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
  const container = document.getElementById('schedule-page-list');
  if (!container) return;
  try {
    const res = await memberFetch('/api/schedule?all=1');
    const data = await res.json();
    allSchedules = data.schedules || [];

    // 予定があれば最初の予定の年月に合わせる
    if (allSchedules.length > 0 && allSchedules[0].isoDate) {
      const [y, m] = allSchedules[0].isoDate.split('-').map(Number);
      if (y && m) {
        currentCalYear = y;
        currentCalMonth = m - 1;
      }
    }

    renderScheduleCalendar();
  } catch (e) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-danger is-light">予定の読み込みに失敗しました。</div></div>`;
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

function normalizeIsoDate(item) {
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
  const container = document.getElementById('schedule-page-list');
  if (!container) return;

  const year = currentCalYear;
  const month = currentCalMonth;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // 日付ごとの予定マップを作成
  const eventsByDate = {};
  allSchedules.forEach((item) => {
    const key = normalizeIsoDate(item);
    if (!key) return;
    if (!eventsByDate[key]) eventsByDate[key] = [];
    eventsByDate[key].push(item);
  });

  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  let cellsHtml = '';

  // 月初の空白セル
  for (let i = 0; i < firstDay; i++) {
    cellsHtml += `<div class="schedule-cal-cell" style="opacity: 0.35; cursor: default;"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayEvents = eventsByDate[iso] || [];

    // カレンダーマス目には「追加項目（extras）」を表示せず、タイトル/時間のみを表示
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
      <div class="schedule-cal-cell" onclick="openScheduleDayDetail('${iso}')">
        <div class="has-text-weight-bold is-size-7">${d}</div>
        ${badgesHtml}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="column is-12">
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
    </div>
  `;
}

// 日付クリック時の詳細モーダル表示（追加項目を「名前: そのセルに書いてあること」で表示）
function openScheduleDayDetail(isoDate) {
  const dayEvents = allSchedules.filter((item) => normalizeIsoDate(item) === isoDate);
  const titleEl = document.getElementById('schedule-detail-modal-title');
  const bodyEl = document.getElementById('schedule-detail-modal-body');
  if (!titleEl || !bodyEl) return;

  const [y, m, d] = isoDate.split('-').map(Number);
  titleEl.textContent = `${y}年${m}月${d}日の予定詳細`;

  if (dayEvents.length === 0) {
    bodyEl.innerHTML = `<p class="has-text-grey">この日の活動予定はありません。</p>`;
  } else {
    bodyEl.innerHTML = dayEvents
      .map((ev) => {
        const badgeColor = ev.color || '#0ea5e9';
        const extras = Array.isArray(ev.extras) ? ev.extras : [];

        // 追加項目を「名前:そのセルに書いてあること」の形式で組み立て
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