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

- Filters posts by cost and topic, with Budget as the first category quick pick
- A "More filters" panel holds the remaining source sites and categories
- A Read more pop-up shows the full post without leaving the page
- A heart on each card saves a post, and a Saved view shows the shortlist
- Light and dark mode: follows the device setting, with a button to change it
- The filter bar stays at the top of the screen while scrolling
- A cookie consent popup with Accept and Decline, which remembers the choice
  in Local Storage and does not appear again once chosen
- Saved posts and the colour choice are kept in Local Storage only if cookies
  are accepted. Otherwise they are forgotten when the page is closed or
  refreshed
- Responsive layout designed for phones first
- Keyboard and screen reader support: skip link, labelled controls, visible focus

## Files

| File | Purpose |
|---|---|
| `persona.md` | The target user and how the site meets his needs |
| `curation.sql` | SQL that hides irrelevant posts and adds a Budget category |
| `site.html` | The page structure and the light and dark mode script |
| `site.css` | The visual design, both colour themes and responsive layout |
| `site.js` | Loads the database, runs the SQL queries and draws the page |
| `site-cache.json` | The supplied dataset (not edited) |
| `sandbox.html` | A tool for practising SQL queries (not part of the site) |

## Testing

- **Accessibility scan:** WAVE reported 0 errors, 0 contrast errors and 0
  alerts. A later scan found one error, an empty heading in the pop-up, which
  I fixed by giving the heading default text. The next scan was clean again.
  These scans were run before the cookie popup, hearts and dark mode were added.
- **Keyboard:** every filter button, the More filters link and each Read more
  button can be reached with Tab and used with Enter. The pop-up closes with
  Escape. A skip link jumps past the filters to the posts, and focus spacing
  stops the sticky filter bar covering the item being focused. The cookie
  popup's Accept and Decline buttons can also be reached with Tab and used
  with Enter.
- **Phone-sized screen:** checked in Chrome's device mode on an iPhone 12 Pro
  size (390 pixels wide). The layout is one column, the quick picks form a
  swipeable strip, and the filter bar stays at the top while scrolling. This
  was checked before the hearts and dark mode were added.
- **Desktop:** checked at normal laptop width with three columns of cards.
- **Not tested:** a real phone and screen readers. These checks used browser
  tools only.

## Running it locally

The page fetches `curation.sql`, so it needs a small local server rather than
being opened directly from the folder.

1. Open a terminal in this folder.
2. Run `python -m http.server 8000`
3. Open `http://localhost:8000/site.html` in a browser.