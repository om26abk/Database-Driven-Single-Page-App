# Active on a Budget

A database-driven single-page website for University of Hertfordshire students
who want free and low-cost ways to get active and look after their wellbeing.
The content comes from five student WordPress projects, loaded into an
in-browser SQLite database and shown with SQL, HTML, CSS and JavaScript.

## Who it is for

James, 19, a first-year student living in Hatfield with no car and a tight
budget, who uses his phone almost all the time. The full persona is in
`persona.md`.

## What it does

- Filters posts by cost and topic, with Budget as the first quick pick
- A "More filters" panel holds the remaining source sites and categories
- A Read more pop-up shows the full post without leaving the page
- The filter bar stays at the top of the screen while scrolling
- Responsive layout designed for phones first
- Keyboard and screen reader support: skip link, labelled controls, visible focus

## Files

| File | Purpose |
|---|---|
| `persona.md` | The target user and how the site meets his needs |
| `curation.sql` | SQL that hides irrelevant posts and adds a Budget category |
| `site.html` | The page structure |
| `site.css` | The visual design and responsive layout |
| `site.js` | Loads the database, runs the SQL queries and draws the page |
| `site-cache.json` | The supplied dataset (not edited) |
| `sandbox.html` | A tool for practising SQL queries (not part of the site) |

## Running it locally

The page fetches `curation.sql`, so it needs a small local server rather than
being opened directly from the folder.

1. Open a terminal in this folder.
2. Run `python -m http.server 8000`
3. Open `http://localhost:8000/site.html` in a browser.