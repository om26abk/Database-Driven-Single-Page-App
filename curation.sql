-- curation.sql: editorial decisions for my student wellbeing site
--
-- Persona (see persona.md): a first-year University of Hertfordshire
-- student on a tight budget who wants cheap or free ways to stay active
-- and look after their wellbeing. They do not need WordPress boilerplate,
-- legal pages, empty navigation pages or demo content, so those are
-- hidden below.

-- WordPress adds the same default "About" page to every new site.
UPDATE posts SET isPublic = 0 WHERE post_name = 'about';

-- Default and legal pages found by searching the data in the sandbox.
-- IDs are only unique within a site, so each rule uses site_id and id.
UPDATE posts SET isPublic = 0
WHERE (site_id = 'site1' AND id = 690)       -- About Us
   OR (site_id = 'site2' AND id IN (1, 3, 146)) -- What we are about, Hello World!, Privacy and Cookies
   OR (site_id = 'site3' AND id IN (3, 15))     -- Hello World!, About us
   OR (site_id = 'site4' AND id = 531)          -- Privacy Policy
   OR (site_id = 'site5' AND id = 9);           -- About

-- These four site2 posts are WordPress demo content, not about fitness
-- or Hertfordshire, so they would confuse a student looking for activities.
UPDATE posts SET isPublic = 0
WHERE site_id = 'site2'
  AND post_name IN ('the-art-of-connection', 'beyond-the-obstacle',
                    'growth-unlocked', 'collaboration-magic');

-- These pages only held WordPress "page list" blocks, which render as
-- blank cards outside WordPress, so they are hidden rather than shown empty.
UPDATE posts SET isPublic = 0
WHERE post_type = 'page'
  AND post_name IN ('social-groups', 'by-region', 'walking', 'welwyn-and-hatfield',
                    'st-albans', 'tring', 'parks', 'gyms', 'outdoors', 'free');

-- The homepage slideshow post had no title, so a card would show a blank
-- heading. Left switched off until I decide whether to show it at all.
-- UPDATE posts SET title = 'Home page highlights' WHERE site_id = 'site1' AND id = 88;

-- The starter hid posts with "food" in the title. A student on a budget
-- may want cheap and healthy eating tips, so this rule is switched off.
-- UPDATE posts SET isPublic = 0 WHERE LOWER(title) LIKE '%food%';

-- Enrichment: a new "Budget" category that gathers every post about free
-- activities, pay as you go options and student discounts. My persona's main
-- worry is cost, and this cost information was spread across three separate
-- tags, so grouping it makes it easy to find in one click.
INSERT INTO terms (site_id, term_id, kind, name, slug, description, parent)
VALUES ('site4', 9001, 'category', 'Budget', 'budget',
        'Free activities, pay as you go options and student discounts', 0);

INSERT INTO post_terms (site_id, post_id, term_id, kind)
SELECT DISTINCT 'site4', p.id, 9001, 'category'
FROM posts p
JOIN post_terms pt ON pt.site_id = p.site_id AND pt.post_id = p.id
JOIN terms t ON t.site_id = pt.site_id AND t.term_id = pt.term_id AND t.kind = pt.kind
WHERE p.site_id = 'site4'
  AND t.name IN ('Free Activities', 'Pay As You Go', 'Student Discounts');

-- Widening the Budget category: posts from the other sites that are about
-- free, cheap or affordable activities. Each site has its own list of terms,
-- so the Budget term is created for site1, site3 and site5 as well.
-- Left out on purpose: post 2396 on site1 (aimed at families), post 1137
-- on site1 (only matched because it contains a pound sign), and the gym
-- posts for Lutton, St Albans and Borehamwood (too far from Hatfield for
-- a student without a car).
-- Included after checking the content: post 154 on site5 (NRG Gym Hatfield,
-- memberships from 24.95 pounds a month) and post 1298 on site1 (a student
-- discount banner offering 30% off gym memberships).
INSERT INTO terms (site_id, term_id, kind, name, slug, description, parent)
VALUES
  ('site1', 9001, 'category', 'Budget', 'budget',
   'Free activities, pay as you go options and student discounts', 0),
  ('site3', 9001, 'category', 'Budget', 'budget',
   'Free activities, pay as you go options and student discounts', 0),
  ('site5', 9001, 'category', 'Budget', 'budget',
   'Free activities, pay as you go options and student discounts', 0);

INSERT INTO post_terms (site_id, post_id, term_id, kind)
VALUES
  ('site1', 2537, 9001, 'category'),
  ('site1', 2524, 9001, 'category'),
  ('site1', 2388, 9001, 'category'),
  ('site1', 2060, 9001, 'category'),
  ('site1', 1171, 9001, 'category'),
  ('site1', 76,   9001, 'category'),
  ('site1', 1298, 9001, 'category'),
  ('site3', 458,  9001, 'category'),
  ('site4', 433,  9001, 'category'),
  ('site5', 154,  9001, 'category');

-- The Basic, Premium and Exclusive Workout Package posts quote "illustrative
-- project prices" from the original student prototype. They are not real
-- offers, so they are hidden to avoid misleading a student on a budget.
UPDATE posts SET isPublic = 0
WHERE site_id = 'site2' AND id IN (256, 257, 258);

-- Enrichment: Hatfield venues for the "Near me" view. The supplied data has
-- no map coordinates, so I added them. Prices are only given where I know
-- them (parks are free, NRG's price comes from the supplied site5 post).
CREATE TABLE locations (
  location_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  price_note TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL
);

INSERT INTO locations (name, type, price_note, latitude, longitude)
VALUES
  ('Hertfordshire Sports Village', 'Sports centre', 'Check prices online', 51.76062, -0.25012),
  ('Hatfield Swim Centre', 'Swimming pool', 'Check prices online', 51.76202, -0.23148),
  ('Hatfield Leisure Centre', 'Leisure centre', 'Check prices online', 51.75027, -0.22632),
  ('Birchwood Leisure Centre', 'Leisure centre', 'Check prices online', 51.77427, -0.22185),
  ('NRG Gym Hatfield', 'Gym', 'From £24.95 a month', 51.76654, -0.21709),
  ('PureGym Hatfield', 'Gym', 'Check prices online', 51.76142, -0.24008),
  ('Ellenbrook Recreation Ground', 'Park', 'Free', 51.75607, -0.24878),
  ('Roe Hill Park', 'Park', 'Free', 51.75653, -0.23122),
  ('Millwards Park', 'Park', 'Free', 51.74644, -0.22181),
  ('Cherry Way Park', 'Park', 'Free', 51.74549, -0.22964);