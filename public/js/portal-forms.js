// =============================================================
// アンケート・フォームページ専用スクリプト（/portal/forms/index.html）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  applyHeroDesign(appData.settings || {}, 'forms-hero-section');
});
