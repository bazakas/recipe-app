# Recipe Book

Save recipes from any link, organize them into shared recipe books, scale them up
or down, and convert volume measurements to grams using the King Arthur ingredient
weight chart.

## Features

- **Add from a link** — paste any recipe URL; the app reads the page's
  `schema.org/Recipe` data and pulls out ingredients, steps, times, and image.
- **Recipe book** — every recipe is saved automatically; delete any time.
- **Shared books** — books work like a shared photo album. Invite people with a
  revocable share link; everyone shares the same recipes. Owners can make other
  members owners too, and leave once someone else is one. Roles are `owner` and
  `member` today (a read-only `viewer` role can be added with no migration).
- **Search** — find recipes by title, ingredient, tag or note, in one book or all of them.
- **Tags** — label recipes ("weeknight", "dessert") one at a time or in bulk, then filter
  a book by tag. Tags are shared with everyone in the book.
- **Photos** — choose a photo from your phone or computer for a recipe, a book cover or
  your profile, or paste an image link. Uploads are shrunk in the browser, which also
  drops location data, and deleted once nothing uses them.
- **Scaling** — pick a multiplier (½× … 3×) or step servings up/down; all
  amounts recompute live and render as clean fractions (¾, 1 ½).
- **Amounts under each step** — every step lists how much of each ingredient it
  uses, following the scale and unit buttons. Anything the wording leaves unclear
  is left out rather than guessed.
- **Grams conversion** — toggle grams and volume amounts are replaced by weights,
  matched to the King Arthur chart by ingredient name. Times/temperatures are
  never scaled.
- **Custom weights** — for ingredients not on the chart, save your own
  grams-per-cup value; it follows you across all your books.
- **Light + dark theme**, following your system preference or a manual toggle.

## iPhone app

The app is in [`mobile/`](mobile/README.md). It shares this site's accounts, recipes and
conversion code, and signs in through `/app-sign-in` or with an email and password.

## Tests

```
npm test            # logic, then the server against a throwaway database (no setup needed)
npm run test:e2e    # builds the site and uses it in a real browser
cd mobile && npm test
```

None of them touch the database in `.env` or call a paid service. The browser tests need
`npx playwright install chromium` once. Tests named `KNOWN BUG` describe what should
happen and are expected to fail; once you fix one, change its `it.fails` to `it`.

## Tech

- Next.js (App Router) + TypeScript + Tailwind CSS v4
- Prisma 6 ORM — SQLite for local dev (swap to Postgres for deploy)
- Vercel Blob for uploaded photos: connect a **public** Blob store to the Vercel project,
  then redeploy. Without one, only image links are offered.
- Auth.js v5 (email + password and Google sign-in, JWT sessions)

Sign up with Google is enabled. The first Google sign-in creates the user and their 
personal "My Recipes" book, just like email signup. If someone later signs in with 
Google using the same email as an existing account, it maps to that same account.

