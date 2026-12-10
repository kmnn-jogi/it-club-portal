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

const CLUB_ORBIT_REVOLUTION_MS = 72000;
let clubOrbitStartTime = 0;
let clubOrbitFrame = 0;

function positionClubOrbitItems(list, timestamp = performance.now()) {
  const items = Array.from(list.querySelectorAll('.club-orbit-item'));
  if (!items.length) return;
  const orbitSize = Math.min(list.clientWidth || list.parentElement?.clientWidth || window.innerWidth, 760);
  const itemWidth = window.innerWidth <= 560
    ? Math.min(148, orbitSize * 0.44)
    : Math.min(180, Math.max(132, orbitSize * 0.23));
  const orbitRadius = Math.max(0, Math.min(orbitSize * 0.39, (orbitSize - itemWidth) / 2 - 8));
  const elapsed = timestamp - clubOrbitStartTime;
  const rotation = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : (elapsed / CLUB_ORBIT_REVOLUTION_MS) * Math.PI * 2;

  items.forEach((item, index) => {
    if (item.classList.contains('is-expanded')) return;
    const angle = (-Math.PI / 2) + (2 * Math.PI * index / items.length) + rotation;
    item.style.setProperty('--orbit-x', `${Math.cos(angle) * orbitRadius}px`);
    item.style.setProperty('--orbit-y', `${Math.sin(angle) * orbitRadius}px`);
  });
}

function animateClubOrbit(timestamp) {
  const list = document.getElementById('clubs-list');
  if (!list || list.classList.contains('is-hidden')) return;
  if (!clubOrbitStartTime) clubOrbitStartTime = timestamp;
  positionClubOrbitItems(list, timestamp);
  clubOrbitFrame = requestAnimationFrame(animateClubOrbit);
}

function setExpandedClub(link) {
  const list = document.getElementById('clubs-list');
  const current = list.querySelector('.club-orbit-item.is-expanded');
  if (current === link) return;
  current?.classList.remove('is-expanded');
  if (link) {
    link.classList.add('is-expanded');
    list.classList.add('has-expanded');
  } else {
    list.classList.remove('has-expanded');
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
           aria-label="${escapeClubText(name)}のサイトを開く" style="--club-color:${color}">
          <span class="club-orbit-glow" aria-hidden="true"></span>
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
    list.innerHTML = `${orbitItems}<span class="club-orbit-center" aria-hidden="true"><i class="fa-solid fa-people-group"></i></span>`;
    state.classList.add('is-hidden');
    list.classList.remove('is-hidden');
    clubOrbitStartTime = performance.now();
    cancelAnimationFrame(clubOrbitFrame);
    clubOrbitFrame = requestAnimationFrame(animateClubOrbit);
  } catch (error) {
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

const clubOrbitList = document.getElementById('clubs-list');

clubOrbitList.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch') return;
  const link = event.target.closest('.club-orbit-item');
  if (link) setExpandedClub(link);
});

clubOrbitList.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'touch' || window.matchMedia('(hover: none)').matches) return;
  setExpandedClub(null);
});

clubOrbitList.addEventListener('focusin', (event) => {
  const link = event.target.closest('.club-orbit-item');
  if (link) setExpandedClub(link);
});

clubOrbitList.addEventListener('focusout', (event) => {
  if (!event.relatedTarget || !clubOrbitList.contains(event.relatedTarget)) {
    setExpandedClub(null);
  }
});

function showClubSelectionRipple(link, event) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const listRect = clubOrbitList.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  const x = event.clientX ? event.clientX - listRect.left : linkRect.left + linkRect.width / 2 - listRect.left;
  const y = event.clientY ? event.clientY - listRect.top : linkRect.top + linkRect.height / 2 - listRect.top;
  const ripple = document.createElement('span');
  ripple.className = 'club-selection-ripple';
  ripple.setAttribute('aria-hidden', 'true');
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.style.setProperty('--ripple-size', `${Math.max(listRect.width, listRect.height) * 1.5}px`);
  ripple.style.setProperty('--ripple-color', link.style.getPropertyValue('--club-color'));
  clubOrbitList.append(ripple);
  ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
}

clubOrbitList.addEventListener('click', (event) => {
  const link = event.target.closest('.club-orbit-item');
  if (!link || event.detail === 0 || !window.matchMedia('(hover: none)').matches) return;
  if (link.classList.contains('is-expanded')) return;
  event.preventDefault();
  showClubSelectionRipple(link, event);
  setExpandedClub(link);
});

document.addEventListener('click', (event) => {
  if (event.target.closest('.club-orbit-item')) return;
  setExpandedClub(null);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  setExpandedClub(null);
});

window.addEventListener('resize', () => {
  const list = document.getElementById('clubs-list');
  if (list && !list.classList.contains('is-hidden')) positionClubOrbitItems(list);
});

loadClubList();
loadAppVersion();
