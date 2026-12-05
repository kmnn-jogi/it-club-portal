// =============================================================
// 活動予定ページ専用スクリプト（/portal/schedule/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'schedule-hero-section');
  await loadFullSchedule();
});

async function loadFullSchedule() {
  const container = document.getElementById('schedule-page-list');
  if (!container) return;
  try {
    const res = await memberFetch('/api/schedule');
    const data = await res.json();

    if (!data.schedules || data.schedules.length === 0) {
      container.innerHTML = `<div class="column is-12"><div class="notification is-info is-light">現在予定されている活動日程はありません（または未設定です）。</div></div>`;
      return;
    }

    container.innerHTML = data.schedules
      .map(
        (item, idx) => `
      <div class="column is-12-tablet is-6-desktop is-4-desktop">
        <div class="box schedule-card">
          <span class="tag is-info is-light mb-2">${idx === 0 ? '次回活動' : `第${idx + 1}回`}</span>
          <p class="title is-4 mb-1">${escapeHtml(item.date)}</p>
          <p class="subtitle is-6 has-text-grey">
            <span class="icon is-small mr-1"><i class="fa-regular fa-clock"></i></span>
            ${escapeHtml(item.time)}
          </p>
        </div>
      </div>`
      )
      .join('');
  } catch (e) {
    container.innerHTML = `<div class="column is-12"><div class="notification is-danger is-light">予定の読み込みに失敗しました。</div></div>`;
  }
}
