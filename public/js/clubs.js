function escapeClubText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function getClubColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '#0ea5e9';
}

function getClubLogoUrl(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  if (/^\/(?!\/)/.test(source)) return source;
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(source)) return source;
  try {
    const url = new URL(source, window.location.origin);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch (_) {
    return '';
  }
}

function getClubSetting(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function setSelectedClub(link) {
  const list = document.getElementById('clubs-list');
  const current = list.querySelector('.club-gallery-item.is-selected');
  if (current === link) return;
  current?.classList.remove('is-selected');
  if (link) {
    link.classList.add('is-selected');
  }
}

async function loadClubList() {
  const state = document.getElementById('clubs-state');
  const list = document.getElementById('clubs-list');
  try {
    const response = await fetch('/api/clubs', { headers: { Accept: 'application/json' } });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || `一覧を取得できませんでした（${response.status}）。`);
    }

    const pageTitle = String(data.title || '部活サイト一覧').trim();
    if (pageTitle) {
      document.getElementById('clubs-page-title').textContent = pageTitle;
      document.title = pageTitle;
    }

    const clubs = Array.isArray(data.clubs) ? data.clubs : [];
    if (clubs.length === 0) {
      state.hidden = false;
      state.textContent = '現在、公開中の部活サイトはありません。';
      return;
    }

    const orbitItems = clubs.map((club, index) => {
      const slug = String(club.slug || '');
      const name = String(club.name || slug);
      const color = getClubColor(club.mainColor);
      const theme = getClubSetting(club.themeMode, ['light', 'dark', 'system'], 'system');
      const font = getClubSetting(club.fontStyle, ['sans', 'rounded', 'serif', 'mono'], 'sans');
      const cardStyle = getClubSetting(club.cardStyle, ['standard', 'sharp', 'rounded'], 'rounded');
      const logoImage = club.logoMode === 'image' ? getClubLogoUrl(club.logoImage) : '';
      const logoIcon = String(club.logoIcon || 'fa-solid fa-people-group');
      const logoMarkup = logoImage
        ? `<img src="${escapeClubText(logoImage)}" alt="" loading="lazy" />`
        : `<i class="${escapeClubText(logoIcon)}" aria-hidden="true"></i>`;
      const subtitle = String(club.subtitle || '').trim();
      return `
        <a class="club-gallery-item" href="/${encodeURIComponent(slug)}/"
           aria-label="${escapeClubText(name)}のサイトを開く" style="--club-color:${color};--card-index:${index}">
          <span class="club-gallery-glow" aria-hidden="true"></span>
          <article class="club-card" data-club-theme="${theme}" data-club-font="${font}" data-club-style="${cardStyle}">
            <span class="club-card-logo" aria-hidden="true">${logoMarkup}</span>
            <span class="club-capsule-name">${escapeClubText(name)}</span>
            <div class="club-card-info">
              <h2 class="club-card-title mb-2">${escapeClubText(name)}</h2>
              ${subtitle ? `<p class="club-card-subtitle mb-2">${escapeClubText(subtitle)}</p>` : ''}
              <p class="club-card-path mb-3">/${escapeClubText(slug)}/</p>
              <span class="button is-light is-small club-card-action">
                サイトを開く
                <span class="icon"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>
              </span>
            </div>
          </article>
        </a>
      `;
    }).join('');
    list.innerHTML = orbitItems;
    state.hidden = true;
    list.classList.remove('is-hidden');
  } catch (error) {
    state.hidden = false;
    state.classList.remove('is-light');
    state.classList.add('is-danger', 'is-light');
    state.textContent = error.message || '部活一覧の読み込みに失敗しました。';
  }
}

async function loadAppVersion() {
  const labels = document.querySelectorAll('[data-app-version]');
  try {
    const response = await fetch('/api/version', { headers: { Accept: 'application/json' } });
    const data = await response.json();
    if (!response.ok || !data.appVersion) {
      throw new Error(data.message || `バージョンを取得できませんでした（${response.status}）。`);
    }
    labels.forEach((label) => {
      label.textContent = `v${data.appVersion} · ${data.commit || 'local'}`;
    });
  } catch (error) {
    labels.forEach((label) => {
      label.textContent = 'バージョンを取得できませんでした';
      label.title = error.message || 'バージョンを取得できませんでした。';
    });
  }
}

const clubGalleryList = document.getElementById('clubs-list');

clubGalleryList.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch') return;
  const link = event.target.closest('.club-gallery-item');
  if (link && !link.contains(event.relatedTarget)) setSelectedClub(link);
});

clubGalleryList.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'touch' || window.matchMedia('(hover: none)').matches) return;
  setSelectedClub(null);
});

clubGalleryList.addEventListener('focusin', (event) => {
  const link = event.target.closest('.club-gallery-item');
  if (link) setSelectedClub(link);
});

clubGalleryList.addEventListener('focusout', (event) => {
  if (!event.relatedTarget || !clubGalleryList.contains(event.relatedTarget)) {
    setSelectedClub(null);
  }
});

clubGalleryList.addEventListener('click', (event) => {
  const link = event.target.closest('.club-gallery-item');
  if (!link || event.detail === 0 || !window.matchMedia('(hover: none)').matches) return;
  if (link.classList.contains('is-selected')) return;
  event.preventDefault();
  setSelectedClub(link);
});

document.addEventListener('click', (event) => {
  if (event.target.closest('.club-gallery-item')) return;
  setSelectedClub(null);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  setSelectedClub(null);
});

loadClubList();
loadAppVersion();
