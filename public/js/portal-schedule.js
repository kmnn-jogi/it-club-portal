// =============================================================
// 活動予定ページ専用スクリプト（/portal/schedule/index.html）
// =============================================================

let allSchedules = [];
let calendarMetas = []; // [{ name, color }]
let visibleCalendarNames = new Set();

let currentCalYear = new Date().getFullYear();
let currentCalMonth = new Date().getMonth(); // 0-11
let currentWeekStart = getSundayOfDate(new Date()); // 週間表示の開始日（日曜日）
let currentScheduleView = 'calendar'; // 'calendar' | 'week' | 'list'

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  ensureScheduleDetailModal();
  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'schedule-hero-section');
  await loadFullSchedule();
});

function getSundayOfDate(d) {
  const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  dt.setDate(dt.getDate() - dt.getDay());
  return dt;
}

function formatLocalIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCalDisplayName(item) {
  const name = String(item?.calendarName || '').trim();
  return name || '活動予定';
}

// カレンダー項目ごとの表示・非表示フィルター構築
function initCalendarFilters() {
  const map = new Map();
  allSchedules.forEach((item) => {
    const name = getCalDisplayName(item);
    if (!map.has(name)) {
      map.set(name, item.color || '#0ea5e9');
    }
  });

  calendarMetas = Array.from(map.entries()).map(([name, color]) => ({ name, color }));
  visibleCalendarNames = new Set(calendarMetas.map((c) => c.name));
  renderCalendarFilters();
}

function renderCalendarFilters() {
  const host = document.getElementById('schedule-calendar-filters');
  if (!host) return;

  if (calendarMetas.length === 0) {
    host.innerHTML = '';
    return;
  }

  const chipsHtml = calendarMetas
    .map((cal) => {
      const isVisible = visibleCalendarNames.has(cal.name);
      return `
        <button
          type="button"
          class="cal-filter-chip ${isVisible ? '' : 'is-off'}"
          onclick="toggleCalendarVisibility(${JSON.stringify(cal.name).replace(/"/g, '&quot;')})"
          title="${isVisible ? 'クリックして非表示' : 'クリックして表示'}"
        >
          <span class="cal-filter-dot" style="background-color: ${escapeHtml(cal.color)};"></span>
          <i class="fa-solid ${isVisible ? 'fa-check' : 'fa-eye-slash'} is-size-7"></i>
          <span>${escapeHtml(cal.name)}</span>
        </button>
      `;
    })
    .join('');

  const showAllBtn =
    visibleCalendarNames.size < calendarMetas.length
      ? `<button type="button" class="button is-small is-light is-rounded" onclick="showAllCalendars()">すべて表示</button>`
      : '';

  host.innerHTML = `
    <div class="box py-3 px-4">
      <div class="cal-filter-bar">
        <span class="is-size-7 has-text-weight-bold has-text-grey mr-1">
          <i class="fa-solid fa-filter mr-1"></i>表示カレンダー:
        </span>
        ${chipsHtml}
        ${showAllBtn}
      </div>
    </div>
  `;
}

function toggleCalendarVisibility(calName) {
  if (visibleCalendarNames.has(calName)) {
    visibleCalendarNames.delete(calName);
  } else {
    visibleCalendarNames.add(calName);
  }
  renderCalendarFilters();
  renderActiveView();
}
window.toggleCalendarVisibility = toggleCalendarVisibility;

function showAllCalendars() {
  visibleCalendarNames = new Set(calendarMetas.map((c) => c.name));
  renderCalendarFilters();
  renderActiveView();
}
window.showAllCalendars = showAllCalendars;

function getFilteredSchedules() {
  if (calendarMetas.length === 0) return allSchedules;
  return allSchedules.filter((item) => visibleCalendarNames.has(getCalDisplayName(item)));
}

// 表示形式の切り替え（月間 / 週間タイムグリッド / リスト）
function switchScheduleView(view) {
  if (view === 'week' || view === 'list') {
    currentScheduleView = view;
  } else {
    currentScheduleView = 'calendar';
  }

  const calView = document.getElementById('schedule-calendar-view');
  const weekView = document.getElementById('schedule-week-view');
  const listView = document.getElementById('schedule-list-view');

  if (calView) calView.classList.toggle('hidden', currentScheduleView !== 'calendar');
  if (weekView) weekView.classList.toggle('hidden', currentScheduleView !== 'week');
  if (listView) listView.classList.toggle('hidden', currentScheduleView !== 'list');

  document.querySelectorAll('[data-view]').forEach((btn) => {
    const isTarget = btn.dataset.view === currentScheduleView;
    btn.classList.toggle('is-info', isTarget);
    btn.classList.toggle('is-active', isTarget);
  });

  renderActiveView();
}
window.switchScheduleView = switchScheduleView;

function renderActiveView() {
  if (currentScheduleView === 'week') {
    renderScheduleWeekGrid();
  } else if (currentScheduleView === 'list') {
    renderScheduleList();
  } else {
    renderScheduleCalendar();
  }
}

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

    const now = new Date();
    currentCalYear = now.getFullYear();
    currentCalMonth = now.getMonth();
    currentWeekStart = getSundayOfDate(now);

    initCalendarFilters();
    renderActiveView();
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

function changeScheduleWeek(deltaWeeks) {
  const next = new Date(currentWeekStart);
  next.setDate(next.getDate() + deltaWeeks * 7);
  currentWeekStart = next;
  renderScheduleWeekGrid();
}
window.changeScheduleWeek = changeScheduleWeek;

function jumpScheduleWeekToday() {
  currentWeekStart = getSundayOfDate(new Date());
  renderScheduleWeekGrid();
}
window.jumpScheduleWeekToday = jumpScheduleWeekToday;

function normalizeIsoDate(item) {
  if (!item) return '';
  if (item.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(item.isoDate)) return item.isoDate;

  const raw = String(item.date || '').trim();
  const mCompact = raw.match(/^(\d{4})(\d{2})(\d{2})/);
  if (mCompact) {
    return `${mCompact[1]}-${mCompact[2]}-${mCompact[3]}`;
  }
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

// 予定テキストから時間帯（分単位）を抽出（週間タイムグリッド配置用）
function parseEventTimeRange(ev) {
  if (ev.isAllDay) return { isTimed: false };
  const raw = String(ev.time || '').trim();
  if (!raw || raw.startsWith('終日')) return { isTimed: false };

  const mRange = raw.match(/(\d{1,2}):(\d{2})\s*[〜~\-–－]\s*(\d{1,2}):(\d{2})/);
  if (mRange) {
    const sh = parseInt(mRange[1], 10);
    const sm = parseInt(mRange[2], 10);
    const eh = parseInt(mRange[3], 10);
    const em = parseInt(mRange[4], 10);
    if (sh <= 23 && eh <= 24) {
      const startMin = sh * 60 + sm;
      const endMin = Math.max(startMin + 30, eh * 60 + em);
      const label = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}〜${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
      return { isTimed: true, startMin, endMin, timeLabel: label };
    }
  }

  const mSingle = raw.match(/(\d{1,2}):(\d{2})/);
  if (mSingle) {
    const sh = parseInt(mSingle[1], 10);
    const sm = parseInt(mSingle[2], 10);
    if (sh <= 23) {
      const startMin = sh * 60 + sm;
      const label = `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`;
      return { isTimed: true, startMin, endMin: startMin + 60, timeLabel: label };
    }
  }

  return { isTimed: false };
}

// 1. 月間カレンダー描画
function renderScheduleCalendar() {
  const container = document.getElementById('schedule-calendar-view');
  if (!container) return;

  const filtered = getFilteredSchedules();
  const year = currentCalYear;
  const month = currentCalMonth;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayIso = formatLocalIso(new Date());

  const eventsByDate = {};
  filtered.forEach((item) => {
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

// 2. 週間タイムグリッド描画（横＝日付、縦＝時間）
function renderScheduleWeekGrid() {
  const container = document.getElementById('schedule-week-view');
  if (!container) return;

  const filtered = getFilteredSchedules();
  const todayIso = formatLocalIso(new Date());
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

  // 7日分の配列を生成
  const weekDays = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(currentWeekStart);
    dt.setDate(dt.getDate() + i);
    weekDays.push({
      dateObj: dt,
      iso: formatLocalIso(dt),
      month: dt.getMonth() + 1,
      day: dt.getDate(),
      dowIdx: i,
      dowLabel: weekdays[i],
    });
  }

  const startDay = weekDays[0];
  const endDay = weekDays[6];
  const weekTitle = `${startDay.dateObj.getFullYear()}年${startDay.month}月${startDay.day}日 〜 ${endDay.month}月${endDay.day}日`;

  // 表示する時間範囲を決定（基本 7:00〜22:00、早朝・深夜の予定があれば自動拡張）
  let minHour = 7;
  let maxHour = 22;

  const allDayByIso = {};
  const timedByIso = {};
  weekDays.forEach((wd) => {
    allDayByIso[wd.iso] = [];
    timedByIso[wd.iso] = [];
  });

  filtered.forEach((ev) => {
    const iso = normalizeIsoDate(ev);
    if (!iso || !timedByIso[iso]) return;

    const parsed = parseEventTimeRange(ev);
    if (parsed.isTimed) {
      minHour = Math.min(minHour, Math.floor(parsed.startMin / 60));
      maxHour = Math.max(maxHour, Math.min(24, Math.ceil(parsed.endMin / 60)));
      timedByIso[iso].push({ ev, ...parsed });
    } else {
      allDayByIso[iso].push(ev);
    }
  });

  const HOUR_HEIGHT = 44; // 1時間あたりの高さ(px)
  const totalHours = Math.max(1, maxHour - minHour);
  const gridHeightPx = totalHours * HOUR_HEIGHT;

  // 時間軸ラベル＆横罫線生成
  let timeTicksHtml = '';
  let hourLinesHtml = '';
  for (let h = minHour; h <= maxHour; h++) {
    const topPx = (h - minHour) * HOUR_HEIGHT;
    if (h < maxHour) {
      timeTicksHtml += `<div class="week-grid-hour-tick" style="top: ${topPx}px;">${h}:00</div>`;
      hourLinesHtml += `<div class="week-grid-hour-line" style="top: ${topPx}px;"></div>`;
    }
  }

  // 日付ヘッダー列
  const headerColsHtml = weekDays
    .map((wd) => {
      const isToday = wd.iso === todayIso;
      const colorClass = wd.dowIdx === 0 ? 'has-text-danger' : wd.dowIdx === 6 ? 'has-text-info' : '';
      return `
        <div class="week-grid-day-head ${isToday ? 'is-today' : ''}" onclick="openScheduleDayDetail('${wd.iso}')">
          <div class="is-size-7 ${colorClass}">${wd.dowLabel}</div>
          <div class="is-size-6 has-text-weight-bold ${colorClass}">${wd.month}/${wd.day}</div>
        </div>
      `;
    })
    .join('');

  // 終日・時間未定行
  const allDayColsHtml = weekDays
    .map((wd) => {
      const badges = (allDayByIso[wd.iso] || [])
        .map((ev) => {
          const bg = ev.color || '#0ea5e9';
          const label = ev.title || ev.time || ev.calendarName || '予定';
          return `<span class="schedule-cal-badge" style="background-color: ${escapeHtml(bg)};">${escapeHtml(label)}</span>`;
        })
        .join('');
      return `<div class="week-grid-allday-cell" onclick="openScheduleDayDetail('${wd.iso}')">${badges}</div>`;
    })
    .join('');

  // 時間指定イベント列
  const dayColsHtml = weekDays
    .map((wd) => {
      const isToday = wd.iso === todayIso;
      const items = (timedByIso[wd.iso] || []).sort((a, b) => a.startMin - b.startMin);

      const blocksHtml = items
        .map((item, idx) => {
          const topPx = ((item.startMin - minHour * 60) / 60) * HOUR_HEIGHT;
          const heightPx = Math.max(24, ((item.endMin - item.startMin) / 60) * HOUR_HEIGHT);
          const bg = item.ev.color || '#0ea5e9';
          const titleText = item.ev.title || item.ev.calendarName || item.ev.time || '予定';

          // 同日に複数予定がある場合にわずかに横位置をずらして重なりを視認可能にする
          const overlapCount = items.filter(
            (other, oIdx) =>
              oIdx < idx && other.startMin < item.endMin && other.endMin > item.startMin
          ).length;
          const leftPct = Math.min(36, overlapCount * 14);
          const widthPct = 100 - leftPct - 2;

          return `
            <div
              class="week-timed-event"
              style="top: ${topPx}px; height: ${heightPx}px; left: ${leftPct + 1}%; width: ${widthPct}%; background-color: ${escapeHtml(bg)};"
              onclick="event.stopPropagation(); openScheduleDayDetail('${wd.iso}')"
            >
              <div class="has-text-weight-bold" style="font-size: 0.68rem; opacity: 0.95;">${escapeHtml(item.timeLabel)}</div>
              <div style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(titleText)}</div>
            </div>
          `;
        })
        .join('');

      return `
        <div
          class="week-grid-day-col ${isToday ? 'is-today' : ''}"
          style="height: ${gridHeightPx}px;"
          onclick="openScheduleDayDetail('${wd.iso}')"
        >
          ${hourLinesHtml}
          ${blocksHtml}
        </div>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="box">
      <div class="level is-mobile mb-3" style="flex-wrap: wrap; gap: 0.5rem;">
        <div class="level-left">
          <div class="buttons has-addons mb-0">
            <button type="button" class="button is-small is-light" onclick="changeScheduleWeek(-1)">
              <span class="icon"><i class="fa-solid fa-chevron-left"></i></span>
              <span>前週</span>
            </button>
            <button type="button" class="button is-small is-light" onclick="jumpScheduleWeekToday()">今週</button>
            <button type="button" class="button is-small is-light" onclick="changeScheduleWeek(1)">
              <span>次週</span>
              <span class="icon"><i class="fa-solid fa-chevron-right"></i></span>
            </button>
          </div>
        </div>
        <div class="level-right">
          <h2 class="title is-5 mb-0">${weekTitle}</h2>
        </div>
      </div>

      <div class="week-grid-scroll">
        <div class="week-grid-board">
          <div class="week-grid-row week-grid-header">
            <div class="week-grid-axis-label">日時</div>
            ${headerColsHtml}
          </div>
          <div class="week-grid-row week-grid-allday">
            <div class="week-grid-axis-label">終日/他</div>
            ${allDayColsHtml}
          </div>
          <div class="week-grid-row week-grid-body">
            <div class="week-grid-time-col" style="height: ${gridHeightPx}px;">
              ${timeTicksHtml}
            </div>
            ${dayColsHtml}
          </div>
        </div>
      </div>
    </div>
  `;
}

// 3. リスト描画
function renderScheduleList() {
  const container = document.getElementById('schedule-page-list');
  if (!container) return;

  const filtered = getFilteredSchedules();
  if (filtered.length === 0) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">表示対象の活動予定はありません。</div></div>`;
    return;
  }

  container.innerHTML = filtered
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

// 日付クリック時の詳細モーダル（表示中のカレンダーのみ対象・追加項目は「名前:そのセルに書いてあること」）
function openScheduleDayDetail(isoDate) {
  const filtered = getFilteredSchedules();
  const dayEvents = filtered.filter((item) => normalizeIsoDate(item) === isoDate);
  const titleEl = document.getElementById('schedule-detail-modal-title');
  const bodyEl = document.getElementById('schedule-detail-modal-body');
  if (!titleEl || !bodyEl) return;

  const [y, m, d] = isoDate.split('-').map(Number);
  titleEl.textContent = y && m && d ? `${y}年${m}月${d}日の予定詳細` : '活動予定の詳細';

  if (dayEvents.length === 0) {
    bodyEl.innerHTML = `<p class="has-text-grey">この日の表示中の活動予定はありません。</p>`;
  } else {
    bodyEl.innerHTML = dayEvents
      .map((ev) => {
        const badgeColor = ev.color || '#0ea5e9';
        const extras = Array.isArray(ev.extras) ? ev.extras : [];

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