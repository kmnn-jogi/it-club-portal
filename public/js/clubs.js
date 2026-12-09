function escapeClubText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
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
      return `
        <div class="column is-6">
          <a class="club-card-link" href="/${encodeURIComponent(slug)}/">
            <article class="box club-card">
              <span class="icon has-text-info mb-3" aria-hidden="true">
                <i class="fa-solid fa-people-group fa-2x"></i>
              </span>
              <h2 class="title is-4 mb-2">${escapeClubText(name)}</h2>
              <p class="is-size-7 has-text-grey">/${escapeClubText(slug)}/</p>
              <span class="button is-info is-light is-small mt-4">
                部活サイトを見る
                <span class="icon"><i class="fa-solid fa-arrow-right"></i></span>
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
