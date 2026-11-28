# Second Brain — web app

The browser version of Second Brain. It syncs with the Android app through your **private** GitHub repo
(`secondbrain-data`). This folder is only code: it holds none of your data, so it's safe to publish.

## Put it online (free, GitHub Pages)

1. On GitHub: **New repository** → name it `secondbrain` → **Public** → Create.
   (Free GitHub Pages needs a public repo. Your data stays in the separate private repo.)
2. In the new repo: **Add file → Upload files** → drag in everything inside this folder
   (`index.html`, `styles.css`, `icon.svg`, `manifest.webmanifest` and the `js` folder; `test` is optional) → **Commit changes**.
3. **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → **Save**.
4. After a minute the page shows your link: `https://YOUR-USERNAME.github.io/secondbrain/`.

## Log in

- First time on a browser: your **repo** (`yourname/secondbrain-data`), your **GitHub token** and your **sync passphrase**
  — the same three you used in the phone app (Settings → 🔄 Sync across devices). Set up the phone first.
- After that: just the passphrase. The token is stored in that browser, locked with your passphrase.
- **Lock** forgets the passphrase until you type it again; **Log out** removes the token and data from that browser.
- On a shared or public computer, always **Log out** when you're done.

## Updating

Upload the new files over the old ones in the `secondbrain` repo (Add file → Upload files). GitHub Pages updates
within a few minutes; refresh the page.

## What's in it (v5.1)

Today · Tasks (PC tags, subjects, repeats) · Calendar · Timer (projects, suggestions, track a class) · Classes (schedule,
add / edit, duplicates, attendance with the 13-session / >50% rule, your courses and credits) · PC (log calls, stages,
process dates, contacts, .vcf, company tasks, move chases) · Deadline radar · Health (water, food with the ICMR–NIN
healthometer and photos, fasting plans, sleep, mood, habits, routines, Couch-to-5K) · Thai (daily lesson + quiz, tracing,
guide, letters, my words; audio through the browser's Thai voice) · Shelf (Open Library / TVmaze search) · Bookmarks ·
Notes (subjects) · Money (accounts, money in, transfers, splits, who owes you, settling up, categories, places) ·
Journal · Games (the same daily Word, Sudoku, Crossword and Chess as the phone) · Weekly review · Settings (goals, the
phone's reminder switches, newspaper minutes, backup download).

**Phone only:** reminders / notifications, widgets and the quick-settings tile, fingerprint lock, voice notes, the
guided run, Record class, importing the timetable PDF, Excel export, the news feed, opening Edzter, sharing into the app.

## Checking it works

Open `/test/` on the site: every line should be ✓. It checks the merge rules, encryption, and that the browser can read
a file written by the Android app.
