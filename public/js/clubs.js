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

    list.innerHTML = clubs.map((club) => {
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
        <div class="column is-6">
          <a class="club-card-link" href="/${encodeURIComponent(slug)}/">
            <article class="box club-card" data-club-theme="${theme}" data-club-font="${font}" data-club-style="${cardStyle}" style="--club-color:${color}">
              <span class="club-card-logo mb-4">${logoMarkup}</span>
              <h2 class="title is-4 mb-2 club-card-title">${escapeClubText(name)}</h2>
              ${subtitle ? `<p class="is-size-7 mb-3 club-card-subtitle">${escapeClubText(subtitle)}</p>` : ''}
              <p class="is-size-7 club-card-path">/${escapeClubText(slug)}/</p>
              <span class="button is-light is-small mt-4 club-card-action">
                部活サイトを見る
                <span class="icon"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>
              </span>
            </article>
          </a>
        </div>
      `;
    }).join('');
    state.classList.add('is-hidden');
    list.classList.remove('is-hidden');
  } catch (error) {
    state.classList.remove('is-light');
    state.classList.add('is-danger', 'is-light');
    state.textContent = error.message || '部活一覧の読み込みに失敗しました。';
  }
}

loadClubList();
