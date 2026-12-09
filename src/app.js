// PocketArcade — Vanilla JS controller reading iframe entries from ./games.json

import {
  initFirebase,
  subscribeAuth,
  signInWithGoogle,
  signOutUser,
  fetchUserFavoritesDoc,
  saveUserFavoritesDoc,
  sanitizeFavoriteIds
} from './firebase.js';

const STORAGE_FAVS = 'pa_favorites_v1';
const STORAGE_RECENT = 'pa_recent_v1';

const state = {
  games: [],
  filter: 'All',
  search: '',
  activeGameId: null,
  theaterWide: false,
  favorites: loadStringArray(STORAGE_FAVS),
  recent: loadStringArray(STORAGE_RECENT),
  loading: true,
  error: null,
  user: null,
  authReady: false,
  userDocExists: false,
  cloudSyncReady: false
};

const els = {
  brandLink: document.getElementById('brandLink'),
  navLinks: document.querySelectorAll('[data-nav-category]'),
  filterTabs: document.querySelectorAll('[data-filter]'),
  authSignInBtn: document.getElementById('authSignInBtn'),
  authUserGroup: document.getElementById('authUserGroup'),
  authUserLabel: document.getElementById('authUserLabel'),
  authSignOutBtn: document.getElementById('authSignOutBtn'),
  authNotice: document.getElementById('authNotice'),
  authNoticeText: document.getElementById('authNoticeText'),
  authNoticeClose: document.getElementById('authNoticeClose'),
  randomGameBtn: document.getElementById('randomGameBtn'),
  playFeaturedBtn: document.getElementById('playFeaturedBtn'),
  searchInput: document.getElementById('searchInput'),
  catalogCount: document.getElementById('catalogCount'),
  catalogStatus: document.getElementById('catalogStatus'),
  gamesGrid: document.getElementById('gamesGrid'),
  heroSection: document.getElementById('heroSection'),
  recentSection: document.getElementById('recentSection'),
  recentList: document.getElementById('recentList'),
  clearRecentBtn: document.getElementById('clearRecentBtn'),
  playerSection: document.getElementById('playerSection'),
  backToCatalogBtn: document.getElementById('backToCatalogBtn'),
  playerTitle: document.getElementById('playerTitle'),
  playerMeta: document.getElementById('playerMeta'),
  playerDesc: document.getElementById('playerDesc'),
  playerFavBtn: document.getElementById('playerFavBtn'),
  reloadGameBtn: document.getElementById('reloadGameBtn'),
  theaterModeBtn: document.getElementById('theaterModeBtn'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  iframeStage: document.getElementById('iframeStage'),
  iframeMount: document.getElementById('iframeMount'),
  footerCount: document.getElementById('footerCount'),
  openJsonModalBtn: document.getElementById('openJsonModalBtn'),
  closeJsonModalBtn: document.getElementById('closeJsonModalBtn'),
  jsonModal: document.getElementById('jsonModal'),
  jsonPreview: document.getElementById('jsonPreview')
};

function loadStringArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveStringArray(key, arr) {
  try {
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Safely parses an <iframe> tag string from games.json using DOMParser
 * and returns a clean HTMLIFrameElement with validated attributes.
 */
function buildIframeFromCatalogEntry(game) {
  const iframe = document.createElement('iframe');
  let src = '';
  let title = game.title || 'Game';
  let allow = 'fullscreen; autoplay';
  let sandbox = '';
  let nameAttr = '';

  if (typeof game.iframe === 'string' && game.iframe.trim().startsWith('<')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(game.iframe, 'text/html');
    const parsedFrame = doc.querySelector('iframe');
    if (parsedFrame) {
      src = parsedFrame.getAttribute('src') || '';
      title = parsedFrame.getAttribute('title') || title;
      allow = parsedFrame.getAttribute('allow') || allow;
      sandbox = parsedFrame.getAttribute('sandbox') || '';
      nameAttr = parsedFrame.getAttribute('name') || '';
    }
  } else if (typeof game.src === 'string') {
    src = game.src;
  }

  const isSafeUrl =
    src.startsWith('./') ||
    src.startsWith('/') ||
    src.startsWith('https://') ||
    src.startsWith('http://');

  if (!isSafeUrl) {
    return null;
  }

  iframe.src = src;
  iframe.title = title;
  if (nameAttr) iframe.name = nameAttr;
  if (sandbox) iframe.setAttribute('sandbox', sandbox);
  iframe.setAttribute('allow', allow);
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('loading', 'eager');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  return iframe;
}

/**
 * Custom inline SVG vector artwork for secondary catalog cards.
 */
function createInlineArtSvg(svgKey, title) {
  const wrap = document.createElement('div');
  wrap.className = 'inline-art-wrap';

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 320 240');
  svg.setAttribute('class', 'game-thumb');
  svg.setAttribute('aria-label', title);

  if (svgKey === 'minesweeper') {
    svg.innerHTML = `
      <rect width="320" height="240" fill="#12151C"/>
      <g stroke="#242B38" stroke-width="2">
        <rect x="70" y="30" width="54" height="54" rx="8" fill="#1B212D"/>
        <rect x="133" y="30" width="54" height="54" rx="8" fill="#1B212D"/>
        <rect x="196" y="30" width="54" height="54" rx="8" fill="#141821"/>
        <rect x="70" y="93" width="54" height="54" rx="8" fill="#141821"/>
        <rect x="133" y="93" width="54" height="54" rx="8" fill="#FF6B4A"/>
        <rect x="196" y="93" width="54" height="54" rx="8" fill="#1B212D"/>
        <rect x="70" y="156" width="54" height="54" rx="8" fill="#1B212D"/>
        <rect x="133" y="156" width="54" height="54" rx="8" fill="#141821"/>
        <rect x="196" y="156" width="54" height="54" rx="8" fill="#1B212D"/>
      </g>
      <path d="M153 105v30M153 105l18 8-18 8" stroke="#0F1115" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <circle cx="97" cy="120" r="6" fill="#38BDF8"/>
      <circle cx="223" cy="57" r="6" fill="#10B981"/>
    `;
  } else if (svgKey === 'dino') {
    svg.innerHTML = `
      <rect width="320" height="240" fill="#12151C"/>
      <line x1="24" y1="184" x2="296" y2="184" stroke="#2D3546" stroke-width="3" stroke-linecap="round"/>
      <rect x="64" y="122" width="38" height="62" rx="6" fill="#F3F4F6"/>
      <rect x="82" y="132" width="7" height="7" rx="1.5" fill="#0F1115"/>
      <rect x="182" y="140" width="22" height="44" rx="4" fill="#FF6B4A"/>
      <rect x="242" y="126" width="18" height="58" rx="4" fill="#F59E0B"/>
      <circle cx="264" cy="58" r="16" fill="#232938"/>
    `;
  } else if (svgKey === 'arcade') {
    svg.innerHTML = `
      <rect width="320" height="240" fill="#12151C"/>
      <rect x="64" y="42" width="192" height="156" rx="16" fill="#1A202C" stroke="#2B3345" stroke-width="2"/>
      <rect x="88" y="66" width="144" height="72" rx="8" fill="#0F1115" stroke="#2D3546" stroke-width="2"/>
      <polygon points="150,86 150,118 176,102" fill="#FF6B4A"/>
      <circle cx="112" cy="164" r="10" fill="#2A3244"/>
      <circle cx="144" cy="164" r="7" fill="#FF6B4A"/>
      <circle cx="170" cy="164" r="7" fill="#F59E0B"/>
      <rect x="194" y="158" width="24" height="12" rx="4" fill="#2A3244"/>
    `;
  } else {
    svg.innerHTML = `
      <rect width="320" height="240" fill="#12151C"/>
      <rect x="62" y="34" width="196" height="172" rx="14" fill="#1A202C" stroke="#2B3345" stroke-width="2"/>
      <circle cx="102" cy="80" r="16" fill="#0F1115"/>
      <circle cx="160" cy="80" r="16" fill="#F59E0B"/>
      <circle cx="218" cy="80" r="16" fill="#0F1115"/>
      <circle cx="102" cy="126" r="16" fill="#FF6B4A"/>
      <circle cx="160" cy="126" r="16" fill="#FF6B4A"/>
      <circle cx="218" cy="126" r="16" fill="#F59E0B"/>
      <circle cx="102" cy="172" r="16" fill="#F59E0B"/>
      <circle cx="160" cy="172" r="16" fill="#FF6B4A"/>
      <circle cx="218" cy="172" r="16" fill="#FF6B4A"/>
    `;
  }

  wrap.appendChild(svg);
  return wrap;
}

function getFilteredGames() {
  const q = state.search.trim().toLowerCase();
  return state.games.filter((game) => {
    const matchesCategory =
      state.filter === 'All'
        ? true
        : state.filter === 'Favorites'
          ? state.favorites.includes(game.id)
          : game.category.toLowerCase() === state.filter.toLowerCase();

    if (!matchesCategory) return false;
    if (!q) return true;

    return (
      game.title.toLowerCase().includes(q) ||
      game.category.toLowerCase().includes(q) ||
      game.description.toLowerCase().includes(q)
    );
  });
}

function showAuthNotice(message) {
  if (!els.authNotice || !els.authNoticeText) return;
  els.authNoticeText.textContent = message;
  els.authNotice.classList.remove('hidden');
}

function hideAuthNotice() {
  if (!els.authNotice) return;
  els.authNotice.classList.add('hidden');
}

function renderAuthControls() {
  if (!els.authSignInBtn || !els.authUserGroup || !els.authUserLabel) return;
  if (state.user) {
    const label = state.user.displayName || state.user.email || 'Account';
    els.authUserLabel.textContent = label;
    els.authUserLabel.title = state.user.email || label;
    els.authSignInBtn.classList.add('hidden');
    els.authUserGroup.classList.remove('hidden');
  } else {
    els.authUserGroup.classList.add('hidden');
    els.authSignInBtn.classList.remove('hidden');
  }
}

async function persistFavoritesToCloud(nextFavorites) {
  if (!state.authReady || !state.user || !state.cloudSyncReady) return;
  const uid = state.user.uid;
  try {
    const ok = await saveUserFavoritesDoc(uid, nextFavorites, state.userDocExists);
    if (ok) {
      state.userDocExists = true;
    }
  } catch (err) {
    console.error(err);
    showAuthNotice('Could not sync favorites to your account right now.');
  }
}

function toggleFavorite(gameId) {
  const exists = state.favorites.includes(gameId);
  const next = exists
    ? state.favorites.filter((id) => id !== gameId)
    : sanitizeFavoriteIds([gameId, ...state.favorites]);

  state.favorites = next;
  if (state.user && state.cloudSyncReady) {
    persistFavoritesToCloud(next);
  } else {
    saveStringArray(STORAGE_FAVS, next);
  }
  renderCatalog();
  updatePlayerFavoriteButton();
}

function recordRecent(gameId) {
  state.recent = [gameId, ...state.recent.filter((id) => id !== gameId)].slice(0, 4);
  saveStringArray(STORAGE_RECENT, state.recent);
  renderRecent();
}

function launchGame(gameId) {
  const game = state.games.find((g) => g.id === gameId);
  if (!game) return;

  state.activeGameId = game.id;
  recordRecent(game.id);

  els.playerTitle.textContent = game.title;
  els.playerMeta.textContent = `${game.category} · ${game.controls}`;
  els.playerDesc.textContent = game.description;

  els.iframeMount.innerHTML = '';
  const iframeEl = buildIframeFromCatalogEntry(game);
  if (iframeEl) {
    els.iframeMount.appendChild(iframeEl);
  } else {
    const errBox = document.createElement('div');
    errBox.className = 'iframe-error';
    errBox.textContent = 'Unable to load this game iframe. Check the src URL in games.json.';
    els.iframeMount.appendChild(errBox);
  }

  els.heroSection.classList.add('hidden');
  els.playerSection.classList.remove('hidden');
  updatePlayerFavoriteButton();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closePlayer() {
  state.activeGameId = null;
  els.iframeMount.innerHTML = '';
  els.playerSection.classList.add('hidden');
  els.heroSection.classList.remove('hidden');
}

function updatePlayerFavoriteButton() {
  if (!state.activeGameId) return;
  const isFav = state.favorites.includes(state.activeGameId);
  els.playerFavBtn.textContent = isFav ? 'Saved in Favorites' : 'Save Favorite';
}

function setCategoryFilter(category) {
  state.filter = category;
  els.filterTabs.forEach((btn) => {
    const isActive = btn.getAttribute('data-filter') === category;
    btn.classList.toggle('active', isActive);
  });
  els.navLinks.forEach((btn) => {
    const isActive = btn.getAttribute('data-nav-category') === category;
    btn.classList.toggle('active', isActive);
  });
  renderCatalog();
}

function renderRecent() {
  const validRecent = state.recent
    .map((id) => state.games.find((g) => g.id === id))
    .filter(Boolean);

  if (validRecent.length === 0) {
    els.recentSection.classList.add('hidden');
    els.recentList.innerHTML = '';
    return;
  }

  els.recentSection.classList.remove('hidden');
  els.recentList.innerHTML = '';

  validRecent.forEach((game) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'recent-item';
    btn.addEventListener('click', () => launchGame(game.id));

    const info = document.createElement('div');
    info.className = 'recent-info';

    const title = document.createElement('div');
    title.className = 'recent-title';
    title.textContent = game.title;

    const meta = document.createElement('div');
    meta.className = 'recent-cat';
    meta.textContent = game.category;

    const action = document.createElement('span');
    action.className = 'recent-resume';
    action.textContent = 'Resume';

    info.appendChild(title);
    info.appendChild(meta);
    btn.appendChild(info);
    btn.appendChild(action);
    els.recentList.appendChild(btn);
  });
}

function renderCatalog() {
  if (state.loading) {
    els.gamesGrid.innerHTML = '';
    els.catalogStatus.classList.remove('hidden');
    els.catalogStatus.textContent = 'Loading game catalog...';
    return;
  }

  if (state.error) {
    els.gamesGrid.innerHTML = '';
    els.catalogStatus.classList.remove('hidden');
    els.catalogStatus.textContent = state.error;
    return;
  }

  const list = getFilteredGames();
  els.catalogCount.textContent = `${list.length} ${list.length === 1 ? 'game' : 'games'}`;
  els.footerCount.textContent = `${state.games.length} games in catalog`;

  if (list.length === 0) {
    els.gamesGrid.innerHTML = '';
    els.catalogStatus.classList.remove('hidden');
    els.catalogStatus.innerHTML = '';

    if (state.games.length === 0) {
      const p = document.createElement('p');
      p.style.marginBottom = '16px';
      p.textContent = 'No games in games.json yet. Add game objects with an iframe field to populate your arcade.';
      const inspectBtn = document.createElement('button');
      inspectBtn.type = 'button';
      inspectBtn.className = 'btn btn-primary btn-sm';
      inspectBtn.textContent = 'View games.json Format';
      inspectBtn.addEventListener('click', () => {
        els.jsonModal.classList.remove('hidden');
      });
      els.catalogStatus.appendChild(p);
      els.catalogStatus.appendChild(inspectBtn);
      return;
    }

    const msg =
      state.filter === 'Favorites'
        ? 'No favorite games saved yet. Save any game from the catalog to find it quickly here.'
        : 'No games matched your current filter or search.';
    const p = document.createElement('p');
    p.style.marginBottom = '16px';
    p.textContent = msg;
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-primary btn-sm';
    resetBtn.textContent = 'Show All Games';
    resetBtn.addEventListener('click', () => {
      state.search = '';
      els.searchInput.value = '';
      setCategoryFilter('All');
    });
    els.catalogStatus.appendChild(p);
    els.catalogStatus.appendChild(resetBtn);
    return;
  }

  els.catalogStatus.classList.add('hidden');
  els.gamesGrid.innerHTML = '';

  list.forEach((game) => {
    const isFav = state.favorites.includes(game.id);
    const card = document.createElement('article');
    card.className = 'game-card';

    const mediaBtn = document.createElement('button');
    mediaBtn.type = 'button';
    mediaBtn.className = 'card-media-btn';
    mediaBtn.setAttribute('aria-label', `Play ${game.title}`);
    mediaBtn.addEventListener('click', () => launchGame(game.id));

    if (game.thumbnail) {
      const img = document.createElement('img');
      img.src = game.thumbnail;
      img.alt = game.title;
      img.loading = 'lazy';
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.className = 'game-thumb';
      img.addEventListener('error', () => {
        const rawSrc = img.getAttribute('src') || '';
        if (rawSrc.startsWith('./assets/') && !img.dataset.retriedPublic) {
          img.dataset.retriedPublic = '1';
          img.src = rawSrc.replace('./assets/', './public/assets/');
          return;
        }
        mediaBtn.innerHTML = '';
        mediaBtn.appendChild(createInlineArtSvg(game.svgKey || 'default', game.title));
      });
      mediaBtn.appendChild(img);
    } else {
      mediaBtn.appendChild(createInlineArtSvg(game.svgKey || 'default', game.title));
    }

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = game.title;

    const meta = document.createElement('p');
    meta.className = 'card-meta';
    meta.textContent = `${game.category} · ${game.controls}`;

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = game.description;

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'btn btn-primary btn-sm';
    playBtn.textContent = 'Play Now';
    playBtn.addEventListener('click', () => launchGame(game.id));

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `btn btn-subtle btn-sm${isFav ? ' is-saved' : ''}`;
    favBtn.textContent = isFav ? 'Favorited' : 'Favorite';
    favBtn.addEventListener('click', () => toggleFavorite(game.id));

    actions.appendChild(playBtn);
    actions.appendChild(favBtn);

    body.appendChild(title);
    body.appendChild(meta);
    body.appendChild(desc);
    body.appendChild(actions);

    card.appendChild(mediaBtn);
    card.appendChild(body);
    els.gamesGrid.appendChild(card);
  });
}

async function loadGamesCatalog() {
  state.loading = true;
  renderCatalog();
  try {
    const res = await fetch('./games.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Invalid JSON catalog format');
    const sorted = [...data].sort((a, b) =>
      String(a.title || '').localeCompare(String(b.title || ''), undefined, {
        sensitivity: 'base'
      })
    );
    state.games = sorted;
    state.loading = false;
    state.error = null;
    els.jsonPreview.textContent =
      sorted.length > 0
        ? JSON.stringify(sorted, null, 2)
        : JSON.stringify(
            [
              {
                id: 'example-game',
                title: 'Example Game',
                category: 'Arcade',
                description: 'Short description of the game.',
                controls: 'Arrow Keys or Mouse',
                thumbnail: '',
                featured: true,
                iframe: '<iframe src="https://example.com/game" title="Example Game" loading="lazy" allow="fullscreen"></iframe>'
              }
            ],
            null,
            2
          );
  } catch (err) {
    state.loading = false;
    state.error = 'Failed to load games.json catalog.';
    console.error(err);
  }
  renderRecent();
  renderCatalog();
}

function bindEvents() {
  els.brandLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (state.activeGameId) closePlayer();
    setCategoryFilter('All');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  els.navLinks.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-nav-category') || 'All';
      if (state.activeGameId) closePlayer();
      setCategoryFilter(cat);
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  els.filterTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-filter') || 'All';
      setCategoryFilter(cat);
    });
  });

  els.searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    renderCatalog();
  });

  els.randomGameBtn.addEventListener('click', () => {
    if (!state.games.length) {
      els.jsonModal.classList.remove('hidden');
      return;
    }
    const pool =
      state.games.length > 1
        ? state.games.filter((g) => g.id !== state.activeGameId)
        : state.games;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    launchGame(pick.id);
  });

  els.playFeaturedBtn.addEventListener('click', () => {
    if (!state.games.length) {
      els.jsonModal.classList.remove('hidden');
      return;
    }
    const featured = state.games.find((g) => g.featured) || state.games[0];
    if (featured) launchGame(featured.id);
  });

  els.backToCatalogBtn.addEventListener('click', closePlayer);

  els.playerFavBtn.addEventListener('click', () => {
    if (state.activeGameId) toggleFavorite(state.activeGameId);
  });

  els.reloadGameBtn.addEventListener('click', () => {
    if (state.activeGameId) launchGame(state.activeGameId);
  });

  els.theaterModeBtn.addEventListener('click', () => {
    state.theaterWide = !state.theaterWide;
    els.iframeStage.classList.toggle('theater-wide', state.theaterWide);
    els.theaterModeBtn.textContent = state.theaterWide ? 'Standard View' : 'Expand View';
  });

  els.fullscreenBtn.addEventListener('click', () => {
    const target = els.iframeStage;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {});
    }
  });

  els.clearRecentBtn.addEventListener('click', () => {
    state.recent = [];
    saveStringArray(STORAGE_RECENT, []);
    renderRecent();
  });

  els.openJsonModalBtn.addEventListener('click', () => {
    els.jsonModal.classList.remove('hidden');
  });

  els.closeJsonModalBtn.addEventListener('click', () => {
    els.jsonModal.classList.add('hidden');
  });

  els.jsonModal.addEventListener('click', (e) => {
    if (e.target === els.jsonModal) {
      els.jsonModal.classList.add('hidden');
    }
  });

  if (els.authNoticeClose) {
    els.authNoticeClose.addEventListener('click', hideAuthNotice);
  }

  if (els.authSignInBtn) {
    els.authSignInBtn.addEventListener('click', async () => {
      hideAuthNotice();
      els.authSignInBtn.disabled = true;
      els.authSignInBtn.textContent = 'Signing in...';
      try {
        await signInWithGoogle();
      } catch (err) {
        const code = err && err.code ? String(err.code) : '';
        if (code === 'auth/unauthorized-domain') {
          showAuthNotice(
            'Add this site domain under Firebase Authentication → Settings → Authorized domains to enable sign-in here.'
          );
        } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          showAuthNotice('Sign-in did not complete. Please allow popups and try again.');
        }
      } finally {
        els.authSignInBtn.disabled = false;
        els.authSignInBtn.textContent = 'Sign In';
      }
    });
  }

  if (els.authSignOutBtn) {
    els.authSignOutBtn.addEventListener('click', async () => {
      hideAuthNotice();
      try {
        await signOutUser();
      } catch (err) {
        console.error(err);
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === 'Escape') {
      if (!els.jsonModal.classList.contains('hidden')) {
        els.jsonModal.classList.add('hidden');
      } else if (state.activeGameId && !document.fullscreenElement) {
        closePlayer();
      }
    } else if ((e.key === 'f' || e.key === 'F') && state.activeGameId && tag !== 'INPUT') {
      if (!document.fullscreenElement && els.iframeStage.requestFullscreen) {
        els.iframeStage.requestFullscreen().catch(() => {});
      }
    }
  });
}

async function setupOptionalAuth() {
  const ready = await initFirebase();
  if (!ready) {
    state.authReady = true;
    renderAuthControls();
    return;
  }

  subscribeAuth(async (user) => {
    state.authReady = true;
    state.user = user;
    state.cloudSyncReady = false;
    state.userDocExists = false;
    renderAuthControls();

    if (!user) {
      state.favorites = loadStringArray(STORAGE_FAVS);
      renderCatalog();
      updatePlayerFavoriteButton();
      return;
    }

    const uid = user.uid;
    try {
      const localFavs = loadStringArray(STORAGE_FAVS);
      const { exists, favorites: cloudFavs } = await fetchUserFavoritesDoc(uid);
      if (state.user?.uid !== uid) return;

      state.userDocExists = exists;
      const merged = sanitizeFavoriteIds([...cloudFavs, ...localFavs]);
      state.favorites = merged;
      state.cloudSyncReady = true;

      if (!exists || merged.length !== cloudFavs.length) {
        await persistFavoritesToCloud(merged);
      }
      if (localFavs.length > 0) {
        saveStringArray(STORAGE_FAVS, []);
      }

      renderCatalog();
      updatePlayerFavoriteButton();
    } catch (err) {
      console.error(err);
      state.cloudSyncReady = true;
      showAuthNotice('Signed in, but could not load saved favorites from your account.');
    }
  });
}

setCategoryFilter('All');
renderAuthControls();
bindEvents();
loadGamesCatalog();
setupOptionalAuth();
