let allScheduleEvents = [];
let allCalendarSources = [];
let hiddenSourceIds = new Set();
let currentViewMode = 'calendar';
let currentYear = new Date().getFullYear();
let currentMonth = new Date().getMonth();

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'schedule-hero-section');
  await loadFullSchedule();
});

async function loadFullSchedule() {
  try {
    const res = await memberFetch('/api/schedule');
    const data = await res.json();
    allScheduleEvents = data.schedules || [];
    allCalendarSources = data.sources || [];
    renderSourceFilterChips();
    renderScheduleViews();
  } catch (_) {
    showToast('活動予定の読み込みに失敗しました', 'error');
  }
}

function renderSourceFilterChips() {
  const host = document.getElementById('schedule-source-filters');
  if (!host) return;
  if (allCalendarSources.length <= 1) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = allCalendarSources
    .map((src) => {
      const active = !hiddenSourceIds.has(src.id);
      const style = active
        ? `background-color: ${escapeHtml(src.color)}; border-color: ${escapeHtml(src.color)}; color: #fff;`
        : 'opacity: 0.55;';
      return `
        <button type="button" class="button is-rounded" style="${style}" onclick="toggleSourceFilter(${src.id})">
          <span class="icon is-small"><i class="fa-solid ${active ? 'fa-check' : 'fa-eye-slash'}"></i></span>
          <span>${escapeHtml(src.name)}</span>
        </button>
      `;
    })
    .join('');
}

function toggleSourceFilter(sourceId) {
  if (hiddenSourceIds.has(sourceId)) hiddenSourceIds.delete(sourceId);
  else hiddenSourceIds.add(sourceId);
  renderSourceFilterChips();
  renderScheduleViews();
}

function switchScheduleView(mode) {
  currentViewMode = mode;
  document.getElementById('btn-view-calendar').classList.toggle('is-info', mode === 'calendar');
  document.getElementById('btn-view-list').classList.toggle('is-info', mode === 'list');
  document.getElementById('schedule-calendar-view').classList.toggle('hidden', mode !== 'calendar');
  document.getElementById('schedule-list-view').classList.toggle('hidden', mode !== 'list');
}

function changeCalMonth(delta) {
  currentMonth += delta;
  if (currentMonth < 0) {
    currentMonth = 11;
    currentYear -= 1;
  } else if (currentMonth > 11) {
    currentMonth = 0;
    currentYear += 1;
  }
  renderCalendarGrid();
}

function resetCalToday() {
  const now = new Date();
  currentYear = now.getFullYear();
  currentMonth = now.getMonth();
  renderCalendarGrid();
}

function getVisibleEvents() {
  return allScheduleEvents.filter((ev) => !hiddenSourceIds.has(ev.sourceId));
}

function renderScheduleViews() {
  renderCalendarGrid();
  renderScheduleListCards();
}

function renderCalendarGrid() {
  const titleEl = document.getElementById('cal-month-title');
  const gridHost = document.getElementById('cal-grid-host');
  if (!titleEl || !gridHost) return;

  titleEl.textContent = `${currentYear}年 ${currentMonth + 1}月`;
  const events = getVisibleEvents();
  const byIso = {};
  for (const ev of events) {
    if (!ev.isoDate) continue;
    if (!byIso[ev.isoDate]) byIso[ev.isoDate] = [];
    byIso[ev.isoDate].push(ev);
  }

  const firstDay = new Date(currentYear, currentMonth, 1);
  const startOffset = firstDay.getDay();
  const gridStart = new Date(currentYear, currentMonth, 1 - startOffset);

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  let html = '<div class="cal-grid">';
  weekdays.forEach((w, idx) => {
    const colorClass = idx === 0 ? 'has-text-danger' : idx === 6 ? 'has-text-info' : '';
    html += `<div class="cal-weekday ${colorClass}">${w}</div>`;
  });

  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const iso = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, '0')}-${String(cellDate.getDate()).padStart(2, '0')}`;
    const isOther = cellDate.getMonth() !== currentMonth;
    const isToday = iso === todayIso;
    const dayEvents = byIso[iso] || [];

    const pills = dayEvents
      .map(
        (ev) => `
          <span class="cal-event-pill" style="background-color: ${escapeHtml(ev.sourceColor)};" title="${escapeHtml(ev.sourceName)}: ${escapeHtml(ev.time)} ${escapeHtml(ev.title || '')}">
            ${escapeHtml(ev.title || ev.time)}
          </span>`
      )
      .join('');

    html += `
      <div class="cal-cell ${isOther ? 'is-other-month' : ''} ${isToday ? 'is-today' : ''}" onclick="openDayDetail('${iso}')">
        <span class="cal-day-num">${cellDate.getDate()}</span>
        ${pills}
      </div>
    `;
  }
  html += '</div>';
  gridHost.innerHTML = html;
}

function openDayDetail(isoDate) {
  const events = getVisibleEvents().filter((ev) => ev.isoDate === isoDate);
  if (events.length === 0) return;

  document.getElementById('day-detail-title').textContent = `${isoDate} の活動予定（${events.length}件）`;
  document.getElementById('day-detail-body').innerHTML = events
    .map(
      (ev) => `
      <div class="box mb-3" style="border-left: 5px solid ${escapeHtml(ev.sourceColor)};">
        <span class="tag has-text-white mb-2" style="background-color: ${escapeHtml(ev.sourceColor)};">
          ${escapeHtml(ev.sourceName)}
        </span>
        <p class="title is-5 mb-1">${escapeHtml(ev.date)}</p>
        <p class="subtitle is-6 has-text-grey mb-2">
          <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
          ${escapeHtml(ev.time)}
        </p>
        ${(ev.extras || [])
          .map(
            (ex) => `
            <p class="is-size-6 mb-1">
              <strong>${escapeHtml(ex.label)}：</strong>${escapeHtml(ex.value)}
            </p>`
          )
          .join('')}
      </div>`
    )
    .join('');
  openModal('day-detail-modal');
}

function renderScheduleListCards() {
  const container = document.getElementById('schedule-page-list');
  if (!container) return;
  const events = getVisibleEvents();
  if (events.length === 0) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">表示できる活動予定はありません。</div></div>`;
    return;
  }
  container.innerHTML = events
    .map(
      (item, idx) => `
      <div class="column is-12-tablet is-6-desktop is-4-desktop">
        <div class="box schedule-card" style="border-top: 4px solid ${escapeHtml(item.sourceColor)};">
          <div class="mb-2">
            <span class="tag has-text-white mr-1" style="background-color: ${escapeHtml(item.sourceColor)};">${escapeHtml(item.sourceName)}</span>
            ${idx === 0 ? '<span class="tag is-info is-light">直近</span>' : ''}
          </div>
          <p class="title is-4 mb-1">${escapeHtml(item.date)}</p>
          <p class="subtitle is-6 has-text-grey mb-2">
            <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
            ${escapeHtml(item.time)}
          </p>
          ${(item.extras || [])
            .map(
              (ex) => `<p class="is-size-7 mb-1"><strong>${escapeHtml(ex.label)}：</strong>${escapeHtml(ex.value)}</p>`
            )
            .join('')}
        </div>
      </div>`
    )
    .join('');
}