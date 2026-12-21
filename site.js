// site.js: all the JavaScript for my student wellbeing site.
// The Loader (loaded from GitHub Pages in site.html) builds the in-browser
// database. Everything below asks that database questions with SQL and
// turns the answers into filter buttons and post cards.

// The categories shown as big quick-pick buttons at the top of the page.
// These are the ones my persona (James) needs most. Budget comes first
// because cost is his main worry. Change this list to change the quick picks.
const QUICK_PICKS = ['Budget', 'Active Students', 'Fitness', 'Outdoors', 'Wellbeing'];

// state remembers what the visitor has chosen. null means "show everything".
// moreOpen remembers whether the "More filters" panel is open.
const state = { db: null, siteFilter: null, categoryFilter: null, moreOpen: false };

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

// Builds the SQL query for the posts, adding a condition for each filter
// the visitor has chosen. The ? marks are filled in safely from params.
function buildQuery() {
  const clauses = ['p.isPublic = 1'];
  const params = [];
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

  const nothingChosen = state.siteFilter === null && state.categoryFilter === null;

  const quickButtons =
    filterPill('reset', '', 'All posts', nothingChosen, 'quick') +
    quickCategories.map((cat) => filterPill(
      'category', cat.name, `${cat.name} (${cat.count})`,
      state.categoryFilter === cat.name,
      cat.name === 'Budget' ? 'quick budget' : 'quick'
    )).join('');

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
    <button type="button" class="more-toggle" id="more-toggle"
      aria-expanded="${state.moreOpen}" aria-controls="more-filters">${moreLabel()}</button>
    <div class="more-filters" id="more-filters" ${state.moreOpen ? '' : 'hidden'}>
      <p class="filter-label">Source site</p>
      <div class="filter-group">${siteButtons}</div>
      <p class="filter-label">More categories</p>
      <div class="filter-group">${otherButtons}</div>
    </div>
    <p class="result-count" id="result-count" aria-live="polite"></p>
  `;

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
      if (kind === 'reset') {
        state.siteFilter = null;
        state.categoryFilter = null;
      }
      if (kind === 'site') state.siteFilter = state.siteFilter === value ? null : value;
      if (kind === 'category') state.categoryFilter = state.categoryFilter === value ? null : value;
      renderFilters(sites, categories);
      renderPosts();

      // The buttons were redrawn, so put keyboard focus back where it was.
      const again = [...document.querySelectorAll('#filters .pill')]
        .find((btn) => btn.dataset.kind === kind && btn.dataset.value === value);
      if (again) again.focus();
    });
  });
}

// Shows how many posts match the current filters.
function updateCount(total) {
  const countEl = document.getElementById('result-count');
  if (countEl) countEl.textContent = total === 1 ? '1 post' : `${total} posts`;
}

// Runs the posts query and draws one card for each result.
function renderPosts() {
  const contentEl = document.getElementById('content');
  const { sql, params } = buildQuery();
  const rows = rowsToObjects(state.db.exec(sql, params));
  updateCount(rows.length);

  if (!rows.length) {
    contentEl.innerHTML = '<p>No posts match this filter.</p>';
    return;
  }

  contentEl.innerHTML = rows.map((row) => {
    const image = firstImageSrc(row.content);
    const description = row.excerpt && row.excerpt.trim()
      ? row.excerpt
      : (row.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

    return `
      <article class="card">
        ${image ? `<img src="${Loader.escapeHtml(image)}" alt="" loading="lazy" />` : ''}
        <div class="badges"><span class="pill site">${Loader.escapeHtml(row.site_title)}</span></div>
        <h2>${Loader.escapeHtml(row.title || '(untitled)')}</h2>
        <div class="meta">${Loader.escapeHtml(Loader.formatDate(row.date))}</div>
        <p>${Loader.escapeHtml(description)}</p>
      </article>
    `;
  }).join('');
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

    renderFilters(sites, categories);
    renderPosts();
  } catch (error) {
    statusEl.textContent = `Failed to load data: ${error.message}`;
    statusEl.classList.add('error');
  }
}

startApp();