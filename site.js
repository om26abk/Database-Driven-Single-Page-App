// site.js: all the JavaScript for my student wellbeing site.
// The Loader (loaded from GitHub Pages in site.html) builds the in-browser
// database. Everything below asks that database questions with SQL and
// turns the answers into filter buttons, post cards and a pop-up reader.

// The categories shown as big quick-pick buttons at the top of the page.
// These are the ones my persona (James) needs most. Budget comes first
// because cost is his main worry. Change this list to change the quick picks.
const QUICK_PICKS = ['Budget', 'Active Students', 'Fitness', 'Outdoors', 'Wellbeing'];

// The names under which things are kept in Local Storage.
const CONSENT_KEY = 'activeBudgetConsent';
const SAVED_KEY = 'activeBudgetSaved';

// Used by "Near me" when the visitor does not share their location.
const CAMPUS = { latitude: 51.75175, longitude: -0.23997 };

// state remembers what the visitor has chosen. null means "show everything".
// moreOpen remembers whether the "More filters" panel is open.
// savedOnly and nearOnly are true while the Saved or Near me view is showing.
// position is where Near me measures from. It is never stored.
const state = {
  db: null, siteFilter: null, categoryFilter: null, savedOnly: false,
  nearOnly: false, position: null, usingCampus: false, moreOpen: false
};

// The hearted posts, each stored as "site_id:post_id" because post IDs are
// only unique within one site.
let savedPosts = new Set();

// The pop-up (dialog) that shows a full post. It is created in setupDialog().
let dialogEl = null;

// Reads the saved cookie choice. Returns null if there isn't one, or if the
// browser blocks storage.
function readConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch (error) {
    return null;
  }
}

// Saves the cookie choice. If storage is blocked, the site still works and
// the popup will simply ask again on the next visit.
function saveConsent(choice) {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch (error) {
    console.warn('Could not save the cookie choice:', error);
  }
}

// Brings back the hearts from an earlier visit, only if cookies were accepted.
function loadSaved() {
  if (readConsent() !== 'accepted') return;
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_KEY));
    if (Array.isArray(list)) savedPosts = new Set(list);
  } catch (error) {
    console.warn('Could not read saved posts:', error);
  }
}

// Stores the hearts if cookies were accepted. Otherwise makes sure none are kept.
function storeSaved() {
  try {
    if (readConsent() === 'accepted') {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...savedPosts]));
    } else {
      localStorage.removeItem(SAVED_KEY);
    }
  } catch (error) {
    console.warn('Could not store saved posts:', error);
  }
}

// Shows the "won't be remembered" note only when it is relevant.
function updateSaveNote() {
  const note = document.getElementById('save-note');
  if (!note) return;
  note.hidden = readConsent() === 'accepted' || (!savedPosts.size && !state.savedOnly);
}

// Reads a short message aloud to screen reader users. It is invisible.
function announce(message) {
  document.getElementById('announcer').textContent = message;
}

// Shows the cookie popup only if the visitor has not chosen yet.
function setupCookieBanner() {
  const banner = document.getElementById('cookie-banner');
  const choice = readConsent();
  if (choice === 'accepted' || choice === 'declined') return;

  banner.hidden = false;
  banner.querySelectorAll('[data-consent]').forEach((button) => {
    button.addEventListener('click', () => {
      saveConsent(button.dataset.consent);
      // Keep (or remove) any hearts tapped before the choice was made.
      storeSaved();
      updateSaveNote();
      banner.hidden = true;
      // The focused button has gone, so move keyboard focus to the posts.
      document.getElementById('content').focus({ preventScroll: true });
    });
  });
}

// Turns the raw result of a SQL query into a list of ordinary objects.
function rowsToObjects(result) {
  if (!result || !result[0]) return [];
  const { columns, values } = result[0];
  return values.map((row) => {
    const obj = {};
    columns.forEach((col, idx) => { obj[col] = row[idx]; });
    return obj;
  });
}

// Pulls the first <img src="..."> out of a post's raw content, if any,
// so cards get a photo without needing to render the full WordPress markup.
function firstImageSrc(html) {
  if (!html) return null;
  const match = html.match(/<img\b[^>]*\bsrc="([^"]+)"/i);
  return match ? match[1] : null;
}

// Makes a card summary: removes HTML tags and WordPress comments, then, if the
// text is longer than max characters, cuts it back to the last whole word and
// adds "..." so it never ends in the middle of a word like "Here are som".
function tidyDescription(text, max) {
  const clean = (text || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  const wholeWords = lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
  return wholeWords.replace(/[,;:\-–\s]+$/, '') + '…';
}

// Makes WordPress HTML safe to show inside the pop-up. It removes scripts,
// embedded frames, forms and styling, strips event attributes such as
// onclick and any javascript: links, and makes links open in a new tab.
function sanitiseHtml(html) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  doc.querySelectorAll('script, style, iframe, object, embed, form, link, meta, base').forEach((el) => el.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      const isLink = name === 'href' || name === 'src' || name === 'srcset';
      const isUnsafeLink = isLink && (value.startsWith('javascript:') || value.startsWith('vbscript:'));
      if (name.startsWith('on') || name === 'style' || isUnsafeLink) el.removeAttribute(attr.name);
    });
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
    if (el.tagName === 'IMG') el.setAttribute('loading', 'lazy');
  });
  return doc.body.innerHTML;
}

// Builds the SQL query for the posts, adding a condition for each filter
// the visitor has chosen. The ? marks are filled in safely from params.
function buildQuery() {
  const clauses = ['p.isPublic = 1'];
  const params = [];
  if (state.savedOnly) {
    const marks = [...savedPosts].map(() => '?').join(',');
    clauses.push(marks ? `(p.site_id || ':' || p.id) IN (${marks})` : '0');
    params.push(...savedPosts);
  }
  if (state.siteFilter) {
    clauses.push('p.site_id = ?');
    params.push(state.siteFilter);
  }
  if (state.categoryFilter) {
    clauses.push(`p.id IN (
      SELECT pt.post_id FROM post_terms pt
      JOIN terms t ON t.term_id = pt.term_id AND t.site_id = pt.site_id AND t.kind = pt.kind
      WHERE pt.site_id = p.site_id AND t.name = ?
    )`);
    params.push(state.categoryFilter);
  }
  const sql = `
    SELECT p.site_id, p.id, p.title, p.date, p.excerpt, p.content, p.link, s.title AS site_title
    FROM posts p
    JOIN sites s ON s.site_id = p.site_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY p.date DESC
  `;
  return { sql, params };
}

// Makes the HTML for one filter button. It is a real <button> so that
// keyboard and screen reader users can use it, and aria-pressed tells
// them whether it is switched on.
function filterPill(kind, value, label, isActive, extraClasses) {
  return `<button type="button" class="pill ${extraClasses} ${isActive ? 'active' : ''}"
    data-kind="${kind}" data-value="${Loader.escapeHtml(value)}"
    aria-pressed="${isActive}">${Loader.escapeHtml(label)}</button>`;
}

// Draws the quick picks, the "More filters" panel and the post count,
// and makes everything clickable.
function renderFilters(sites, categories) {
  const filtersEl = document.getElementById('filters');

  // Split the categories into the quick picks and everything else.
  const quickCategories = QUICK_PICKS
    .map((name) => categories.find((cat) => cat.name === name))
    .filter(Boolean);
  const otherCategories = categories.filter((cat) => !QUICK_PICKS.includes(cat.name));

  const nothingChosen = state.siteFilter === null && state.categoryFilter === null
    && !state.savedOnly && !state.nearOnly;

  const quickPill = (cat) => filterPill(
    'category', cat.name, `${cat.name} (${cat.count})`,
    state.categoryFilter === cat.name,
    cat.name === 'Budget' ? 'quick budget' : 'quick'
  );

  // Budget goes straight after "All posts" so it is visible on a phone
  // without swiping. Saved and Near me follow it, then the other quick picks.
  const quickButtons =
    filterPill('reset', '', 'All posts', nothingChosen, 'quick') +
    quickCategories.filter((cat) => cat.name === 'Budget').map(quickPill).join('') +
    filterPill('saved', '', `♥ Saved (${savedPosts.size})`, state.savedOnly, 'quick') +
    filterPill('near', '', '📍 Near me', state.nearOnly, 'quick') +
    quickCategories.filter((cat) => cat.name !== 'Budget').map(quickPill).join('');

  const siteButtons = sites.map((site) => filterPill(
    'site', site.site_id, site.title, state.siteFilter === site.site_id, 'site'
  )).join('');

  const otherButtons = otherCategories.map((cat) => filterPill(
    'category', cat.name, `${cat.name} (${cat.count})`, state.categoryFilter === cat.name, ''
  )).join('');

  const hiddenCount = sites.length + otherCategories.length;
  const moreLabel = () => (state.moreOpen ? 'Fewer filters' : `More filters (${hiddenCount})`);

  filtersEl.innerHTML = `
    <div class="filter-group quick-row">${quickButtons}</div>
    <p class="save-note" id="save-note" hidden>Saved posts will be forgotten when you leave, because cookies are not accepted.</p>
    <button type="button" class="more-toggle" id="more-toggle"
      aria-expanded="${state.moreOpen}" aria-controls="more-filters">${moreLabel()}</button>
    <p class="result-count" id="result-count" aria-live="polite"></p>
    <div class="more-filters" id="more-filters" ${state.moreOpen ? '' : 'hidden'}>
      <p class="filter-label">Source site</p>
      <div class="filter-group">${siteButtons}</div>
      <p class="filter-label">More categories</p>
      <div class="filter-group">${otherButtons}</div>
    </div>
  `;
  updateSaveNote();

  // Opening and closing the panel changes the page without redrawing it,
  // so keyboard focus stays on the button.
  const toggle = document.getElementById('more-toggle');
  const panel = document.getElementById('more-filters');
  toggle.addEventListener('click', () => {
    state.moreOpen = !state.moreOpen;
    panel.hidden = !state.moreOpen;
    toggle.setAttribute('aria-expanded', state.moreOpen);
    toggle.textContent = moreLabel();
  });

  // Clicking a filter button chooses it. Clicking the same one again clears it.
  filtersEl.querySelectorAll('.pill').forEach((el) => {
    el.addEventListener('click', () => {
      const kind = el.dataset.kind;
      const value = el.dataset.value;
      // Saved and Near me are separate views, so they clear the other filters.
      if (kind === 'reset' || kind === 'saved' || kind === 'near') {
        state.siteFilter = null;
        state.categoryFilter = null;
      }
      state.savedOnly = kind === 'saved' ? !state.savedOnly : false;
      state.nearOnly = kind === 'near' ? !state.nearOnly : false;
      if (kind === 'site') state.siteFilter = state.siteFilter === value ? null : value;
      if (kind === 'category') state.categoryFilter = state.categoryFilter === value ? null : value;
      if (state.nearOnly) findPosition();
      renderFilters(sites, categories);
      renderPosts();

      // The buttons were redrawn, so put keyboard focus back where it was.
      const again = [...document.querySelectorAll('#filters .pill')]
        .find((btn) => btn.dataset.kind === kind && btn.dataset.value === value);
      if (again) again.focus();

      // The filter bar stays stuck to the top of the screen, so a visitor
      // may have scrolled well down the page when they pick a filter. If the
      // results start above the bar, scroll back up so the new results begin
      // just underneath it instead of leaving the visitor halfway down.
      const bar = document.getElementById('filters');
      const resultsTop = document.getElementById('content').getBoundingClientRect().top;
      if (resultsTop < bar.offsetHeight) {
        window.scrollTo({ top: window.scrollY + resultsTop - bar.offsetHeight - 12 });
      }
    });
  });
}

// Asks the browser where the visitor is. If they refuse, or it cannot be
// found, distances are measured from the College Lane campus instead.
function findPosition() {
  state.position = null;

  const use = (position, usingCampus) => {
    state.position = position;
    state.usingCampus = usingCampus;
    // The visitor may have left Near me while the browser was still looking.
    if (!state.nearOnly) return;
    renderPosts();
    announce(usingCampus ? 'Showing distances from campus.' : 'Showing distances from your location.');
  };

  if (!navigator.geolocation) {
    // Wait a moment so the view is drawn first.
    setTimeout(() => use(CAMPUS, true), 0);
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (result) => use(result.coords, false),
    () => use(CAMPUS, true),
    { timeout: 10000 }
  );
}

// Straight-line distance in miles between two points (the haversine formula).
function milesBetween(a, b) {
  const rad = (degrees) => degrees * Math.PI / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) *
    Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

// Draws the venues from the locations table, nearest first.
function renderVenues() {
  const contentEl = document.getElementById('content');
  if (!state.position) {
    updateCount(0, 'venue');
    contentEl.innerHTML = '<p>Finding your location… You can choose Block to measure from campus instead.</p>';
    return;
  }

  const venues = rowsToObjects(state.db.exec(
    'SELECT name, type, price_note, latitude, longitude FROM locations'
  ))
    .map((venue) => ({ ...venue, miles: milesBetween(state.position, venue) }))
    .sort((a, b) => a.miles - b.miles);
  updateCount(venues.length, 'venue');

  const from = state.usingCampus
    ? 'Your location was not available, so distances are from the College Lane campus.'
    : 'Distances are from your location, which is not stored.';

  contentEl.innerHTML = `<p style="grid-column: 1 / -1">${from} They are straight-line distances, so walking will be further.</p>` +
    venues.map((venue) => `
      <article class="card">
        <div class="badges"><span class="pill site">${Loader.escapeHtml(venue.type)}</span></div>
        <h2>${Loader.escapeHtml(venue.name)}</h2>
        <div class="meta">${venue.miles.toFixed(1)} miles away</div>
        <p>${Loader.escapeHtml(venue.price_note)}</p>
        <a class="more-toggle" target="_blank" rel="noopener noreferrer"
          href="https://www.openstreetmap.org/?mlat=${venue.latitude}&mlon=${venue.longitude}#map=17/${venue.latitude}/${venue.longitude}"
          aria-label="View ${Loader.escapeHtml(venue.name)} on a map (opens in a new tab)">View on map</a>
      </article>
    `).join('');
}

// Shows how many posts or venues are listed.
function updateCount(total, word = 'post') {
  const countEl = document.getElementById('result-count');
  if (countEl) countEl.textContent = total === 1 ? `1 ${word}` : `${total} ${word}s`;
}

// Runs the posts query and draws one card for each result.
// Each card has a "Read more" button and a heart button.
function renderPosts() {
  if (state.nearOnly) {
    renderVenues();
    return;
  }
  const contentEl = document.getElementById('content');
  const { sql, params } = buildQuery();
  const rows = rowsToObjects(state.db.exec(sql, params));
  updateCount(rows.length);

  if (!rows.length) {
    contentEl.innerHTML = state.savedOnly
      ? '<p>You have not saved anything yet. Tap the heart on a card to save it.</p>'
      : '<p>No posts match this filter.</p>';
    return;
  }

  contentEl.innerHTML = rows.map((row) => {
    const image = firstImageSrc(row.content);
    const description = tidyDescription(
      row.excerpt && row.excerpt.trim() ? row.excerpt : row.content, 170
    );
    const title = row.title || '(untitled)';
    const key = `${row.site_id}:${row.id}`;
    const isSaved = savedPosts.has(key);

    return `
      <article class="card">
        ${image ? `<img src="${Loader.escapeHtml(image)}" alt="" loading="lazy" />` : ''}
        <div class="badges"><span class="pill site">${Loader.escapeHtml(row.site_title)}</span></div>
        <h2>${Loader.escapeHtml(title)}</h2>
        <div class="meta">${Loader.escapeHtml(Loader.formatDate(row.date))}</div>
        <p>${Loader.escapeHtml(description)}</p>
        <div class="card-actions">
          <button type="button" class="read-more"
            data-site="${Loader.escapeHtml(String(row.site_id))}"
            data-id="${Loader.escapeHtml(String(row.id))}"
            aria-label="Read more: ${Loader.escapeHtml(title)}">Read more</button>
          <button type="button" class="heart" data-key="${Loader.escapeHtml(key)}"
            aria-pressed="${isSaved}"
            aria-label="Save: ${Loader.escapeHtml(title)}">${isSaved ? '♥' : '♡'}</button>
        </div>
      </article>
    `;
  }).join('');
}

// Saves or removes one post when its heart is tapped.
function toggleSaved(button) {
  const key = button.dataset.key;
  const nowSaved = !savedPosts.has(key);
  if (nowSaved) savedPosts.add(key);
  else savedPosts.delete(key);
  storeSaved();

  // Change just this heart and the count, so keyboard focus is not lost.
  button.setAttribute('aria-pressed', nowSaved);
  button.textContent = nowSaved ? '♥' : '♡';
  document.querySelector('#filters [data-kind="saved"]').textContent = `♥ Saved (${savedPosts.size})`;
  updateSaveNote();

  const reminder = readConsent() === 'accepted' ? '' : ' It will not be remembered after you leave.';
  announce(nowSaved ? `Post saved.${reminder}` : 'Post removed from saved.');

  // In the Saved view, a removed post should disappear straight away.
  if (state.savedOnly && !nowSaved) {
    renderPosts();
    const next = document.querySelector('#content .heart') || document.getElementById('content');
    next.focus();
  }
}

// Creates the pop-up once. It uses the browser's built-in <dialog> element,
// which keeps keyboard focus inside the pop-up and closes with the Escape key.
// The title starts as the word "Post" (not empty) so accessibility checkers
// never find an empty heading; openPost() replaces it with the real title.
function setupDialog() {
  dialogEl = document.createElement('dialog');
  dialogEl.className = 'post-dialog';
  dialogEl.setAttribute('aria-labelledby', 'dialog-title');
  dialogEl.innerHTML = `
    <div class="dialog-header">
      <div>
        <h2 id="dialog-title">Post</h2>
        <p class="dialog-meta" id="dialog-meta"></p>
      </div>
      <button type="button" class="dialog-close" aria-label="Close">&times;</button>
    </div>
    <div class="dialog-body" id="dialog-body"></div>
  `;
  document.body.appendChild(dialogEl);

  // The close button closes it.
  dialogEl.querySelector('.dialog-close').addEventListener('click', () => dialogEl.close());

  // Clicking the dark area outside the pop-up closes it too.
  dialogEl.addEventListener('click', (event) => {
    if (event.target === dialogEl) dialogEl.close();
  });
}

// Looks up one post and shows it in the pop-up.
// CAST makes the id comparison work whether the id is stored as a number or text.
function openPost(siteId, postId) {
  const rows = rowsToObjects(state.db.exec(`
    SELECT p.title, p.date, p.content, s.title AS site_title
    FROM posts p
    JOIN sites s ON s.site_id = p.site_id
    WHERE p.site_id = ? AND CAST(p.id AS TEXT) = ?
  `, [siteId, String(postId)]));
  if (!rows.length) return;

  const post = rows[0];
  dialogEl.querySelector('#dialog-title').textContent = post.title || '(untitled)';
  dialogEl.querySelector('#dialog-meta').textContent =
    `${post.site_title} · ${Loader.formatDate(post.date)}`;
  dialogEl.querySelector('#dialog-body').innerHTML =
    sanitiseHtml(post.content) || '<p>This post has no further content.</p>';

  dialogEl.showModal();
  dialogEl.scrollTop = 0;
}

// Creates the invisible area that announce() writes into.
function setupAnnouncer() {
  const el = document.createElement('div');
  el.id = 'announcer';
  el.className = 'visually-hidden';
  el.setAttribute('role', 'status');
  document.body.appendChild(el);
}

// Starts everything: loads the database, applies curation.sql,
// then draws the filters and the posts.
async function startApp() {
  const statusEl = document.getElementById('status-line');
  try {
    const { db, curation } = await Loader.initializeDatabase();
    state.db = db;

    if (curation.error) {
      statusEl.textContent = `Loaded, but curation.sql failed to run: ${curation.error}`;
      statusEl.classList.add('error');
    } else {
      statusEl.textContent = curation.applied
        ? 'Loaded site-cache.json and applied curation.sql.'
        : 'Loaded site-cache.json (no curation.sql applied).';
    }

    const sites = rowsToObjects(db.exec('SELECT site_id, title FROM sites ORDER BY site_order'));
    const categories = rowsToObjects(db.exec(`
      SELECT t.name AS name, COUNT(DISTINCT pt.site_id || ':' || pt.post_id) AS count
      FROM terms t
      JOIN post_terms pt ON pt.term_id = t.term_id AND pt.site_id = t.site_id AND pt.kind = t.kind
      JOIN posts p ON p.id = pt.post_id AND p.site_id = pt.site_id
      WHERE t.kind = 'category' AND p.isPublic = 1
      GROUP BY t.name
      ORDER BY count DESC, t.name
    `));

    setupDialog();

    // One listener on the card area handles every "Read more" and heart
    // button, even though the cards are redrawn whenever a filter changes.
    document.getElementById('content').addEventListener('click', (event) => {
      const button = event.target.closest('.read-more');
      if (button) openPost(button.dataset.site, button.dataset.id);
      const heart = event.target.closest('.heart');
      if (heart) toggleSaved(heart);
    });

    renderFilters(sites, categories);
    renderPosts();
  } catch (error) {
    statusEl.textContent = `Failed to load data: ${error.message}`;
    statusEl.classList.add('error');
  }
}

loadSaved();
setupAnnouncer();
setupCookieBanner();
startApp();