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

function positionClubOrbitItems(list) {
  const items = Array.from(list.querySelectorAll('.club-orbit-item'));
  if (!items.length) return;
  const orbitWidth = list.parentElement?.clientWidth || window.innerWidth;
  const orbitHeight = window.innerWidth <= 560
    ? 480
    : Math.min(640, Math.max(440, window.innerWidth * 0.72));
  const radiusX = Math.min(orbitWidth * 0.39, 370);
  const radiusY = Math.min(orbitHeight * 0.37, 235);

  items.forEach((item, index) => {
    const angle = (-Math.PI / 2) + (2 * Math.PI * index / items.length);
    item.style.setProperty('--orbit-x', `${Math.round(Math.cos(angle) * radiusX)}px`);
    item.style.setProperty('--orbit-y', `${Math.round(Math.sin(angle) * radiusY)}px`);
  });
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

    const clubs = Array.isArray(data.clubs) ? data.clubs : [];
    if (clubs.length === 0) {
      state.textContent = '現在、公開中の部活サイトはありません。';
      return;
    }

    const orbitItems = clubs.map((club) => {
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
        <a class="club-orbit-item" href="/${encodeURIComponent(slug)}/"
           aria-label="${escapeClubText(name)}のサイトを開く">
          <article class="club-card" data-club-theme="${theme}" data-club-font="${font}" data-club-style="${cardStyle}" style="--club-color:${color}">
            <span class="club-card-logo" aria-hidden="true">${logoMarkup}</span>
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
    list.innerHTML = `${orbitItems}<span class="club-orbit-center" aria-hidden="true"><i class="fa-solid fa-people-group"></i></span>`;
    positionClubOrbitItems(list);
    state.classList.add('is-hidden');
    list.classList.remove('is-hidden');
  } catch (error) {
    state.classList.remove('is-light');
    state.classList.add('is-danger', 'is-light');
    state.textContent = error.message || '部活一覧の読み込みに失敗しました。';
  }
}

document.getElementById('clubs-list').addEventListener('click', (event) => {
  const link = event.target.closest('.club-orbit-item');
  if (!link || event.detail === 0 || !window.matchMedia('(hover: none)').matches) return;
  if (link.classList.contains('is-expanded')) return;
  event.preventDefault();
  document.querySelectorAll('.club-orbit-item.is-expanded').forEach((item) => {
    item.classList.remove('is-expanded');
  });
  link.classList.add('is-expanded');
});

document.addEventListener('click', (event) => {
  if (event.target.closest('.club-orbit-item')) return;
  document.querySelectorAll('.club-orbit-item.is-expanded').forEach((item) => {
    item.classList.remove('is-expanded');
  });
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('.club-orbit-item.is-expanded').forEach((item) => {
    item.classList.remove('is-expanded');
  });
});

window.addEventListener('resize', () => {
  const list = document.getElementById('clubs-list');
  if (list && !list.classList.contains('is-hidden')) positionClubOrbitItems(list);
});

loadClubList();
