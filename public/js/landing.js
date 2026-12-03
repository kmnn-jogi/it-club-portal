// =============================================================
// 一般公開トップページ専用スクリプト（landing.js）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  await loadLandingInfo();
});

async function loadLandingInfo() {
  try {
    const res = await fetch('/api/landing-info');
    if (!res.ok) return;
    const data = await res.json();

    const s = data.settings || {};
    applyLandingHeroDesign(s);
    applyShowcaseAvailability(s);
    renderLandingSnsLinks(data.snsLinks || []);
  } catch (e) {
    console.error('公開情報の取得に失敗しました:', e);
  }
}

// 管理画面の「トップ見出し背景」設定を反映
function applyLandingHeroDesign(settings) {
  const hero = document.getElementById('landing-hero-section');
  if (!hero) return;

  const mode = settings.hero_bg_mode || 'default';
  const color = settings.hero_bg_color || '#0ea5e9';
  const image = settings.hero_bg_image || '';

  hero.classList.remove('is-default-theme', 'has-bg-image');
  hero.style.background = '';
  hero.style.backgroundImage = '';

  if (mode === 'color') {
    hero.style.background = color;
  } else if (mode === 'image' && image) {
    hero.classList.add('has-bg-image');
    hero.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
  } else {
    hero.classList.add('is-default-theme');
  }
}

// 作品展示ギャラリーの公開状態（ON / OFF）をUIに反映
function applyShowcaseAvailability(settings) {
  const isEnabled = settings.showcase_enabled === '1' || settings.showcase_enabled === 'true';
  const customTitle = (settings.showcase_title || '').trim();
  const customDesc = (settings.showcase_description || '').trim();

  const navBtn = document.getElementById('nav-showcase-btn');
  const heroCta = document.getElementById('hero-showcase-cta');
  const heroCtaLabel = document.getElementById('hero-showcase-cta-label');
  const banner = document.getElementById('landing-showcase-banner');
  const bannerTitle = document.getElementById('landing-showcase-title');
  const bannerDesc = document.getElementById('landing-showcase-desc');
  const statusTag = document.getElementById('gateway-showcase-status');
  const gatewayBtn = document.getElementById('gateway-showcase-btn');
  const gatewayBtnLabel = document.getElementById('gateway-showcase-btn-label');

  if (isEnabled) {
    if (navBtn) navBtn.classList.remove('hidden');
    if (heroCta) heroCta.classList.remove('hidden');
    if (heroCtaLabel && customTitle) heroCtaLabel.textContent = `${customTitle}を見る`;

    if (banner) banner.classList.remove('hidden');
    if (bannerTitle && customTitle) bannerTitle.textContent = customTitle;
    if (bannerDesc && customDesc) bannerDesc.textContent = customDesc;

    if (statusTag) {
      statusTag.className = 'tag is-warning has-text-weight-bold';
      statusTag.textContent = '公開中';
    }
    if (gatewayBtn) {
      gatewayBtn.className = 'button is-warning has-text-weight-bold is-fullwidth';
      gatewayBtn.removeAttribute('aria-disabled');
    }
    if (gatewayBtnLabel) {
      gatewayBtnLabel.textContent = '作品展示ギャラリーを開く';
    }
  } else {
    if (navBtn) navBtn.classList.add('hidden');
    if (heroCta) heroCta.classList.add('hidden');
    if (banner) banner.classList.add('hidden');

    if (statusTag) {
      statusTag.className = 'tag is-light';
      statusTag.textContent = '公開期間外';
    }
    if (gatewayBtn) {
      gatewayBtn.className = 'button is-light is-fullwidth';
      gatewayBtn.setAttribute('aria-disabled', 'true');
    }
    if (gatewayBtnLabel) {
      gatewayBtnLabel.textContent = '現在は公開期間外です';
    }
  }
}

// 管理画面で登録したSNS・外部リンクを描画
function renderLandingSnsLinks(links) {
  const wrapper = document.getElementById('landing-sns-wrapper');
  const container = document.getElementById('landing-sns-list');
  if (!wrapper || !container) return;

  if (!links || links.length === 0) {
    container.innerHTML = '';
    wrapper.classList.add('hidden');
    return;
  }

  wrapper.classList.remove('hidden');
  container.innerHTML = links
    .map((item) => {
      const meta = detectSnsIcon(item.name, item.url);
      const safeUrl = ensureAbsoluteUrl(item.url);
      return `
        <div class="box sns-link-box mb-3" style="border-left-color: ${escapeHtml(meta.color)};">
          <div class="columns is-vcentered">
            <div class="column is-8">
              <div style="display: flex; align-items: center; gap: 0.85rem; min-width: 0;">
                <span class="site-icon-wrapper ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
                  ${renderSiteIconHtml(meta, 'fa-lg', false)}
                </span>
                <div style="min-width: 0; flex: 1 1 auto;">
                  <h3 class="title is-5 mb-1">${escapeHtml(item.name)}</h3>
                  <p class="is-size-7 has-text-grey">${escapeHtml(item.url)}</p>
                </div>
              </div>
            </div>
            <div class="column is-4 has-text-right-tablet">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="button is-info is-outlined is-fullwidth-mobile">
                <span class="icon"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
                <span>サイトを開く</span>
              </a>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}