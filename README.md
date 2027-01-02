# astrocyte

A personal behavioural instrument. It watches five patterns, F1 Autopilot, F2 Easy belief, F3 Mimicry, F4 Rigidity and F5 Lost exploring, and reports what it observed and how sure it is. Every judgement shows its confidence and evidence and can be challenged. The instrument keeps score of its own accuracy.

Stack: Vite + React 18 + TypeScript + Tailwind v4, installable as a PWA. Android comes later via Capacitor, using the same code.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173/Astrocyte/
npm run typecheck  # optional
```

Preview switches (after signing in):

| URL | Shows |
| --- | --- |
| `?data=thin` | Mirror → Self-model on day 9 (thin data) |

## Deploy to GitHub Pages (celeritas7.github.io/Astrocyte/, capital A)

1. Create a repo named **Astrocyte** under `celeritas7` and push this folder to `main`.
2. In the repo, go to **Settings → Pages → Source** and choose **GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml`, which builds and publishes the site.
4. On a phone, open the URL and use **Add to Home Screen**. It then runs full-screen and works offline.

If you rename the repo, change `base`, `start_url` and `scope` in `vite.config.ts` to match.

## Structure

```
src/
  App.tsx              the four tabs, the pages over them, the Add sheet
  data/mock.ts         sample data for the self-model
  lib/supabase.ts      sign-in client, loaded only when signing in or signed in
  lib/useStays.ts      session, the one read of akatsuki_visits_recent, offline copy
  lib/autopilot.ts     F1 from real stays (pure, tested)
  lib/novelty.ts       novelty from real stays (pure, tested)
  lib/days.ts          one summary per day, first visits, months (pure, tested)
  lib/daysSync.ts      the one-time backfill and later saves (tested)
  lib/budget.ts        the explore budget: number per month, things tried (tested)
  lib/review.ts        the month review: habits, things tried and notes for one month (pure, tested)
  lib/flags.ts         the flag record: right, wrong, open (pure, tested)
  lib/ideas.ts         habit ideas, the month squares and the printed calendar (pure, tested)
  lib/habits.ts        habit storage, one-tap events, streaks and runs
  lib/chart.ts         path builders, interpolation, seeded RNG
  lib/useLists.ts      hooks for the finds, the prompts and the budget, kept up to date with the sync
  lib/store.ts         localStorage
  components/kit.tsx   the shared pieces of the look: page, card, list, buttons, fields
  components/          tab bar, Add sheet, today's habits, finds, neural motifs, trajectory charts
  screens/             SignIn, Today, Habits, Explore (Interests, SavedPrompts, Budget), Log, Mirror (FlagDetail, FlagRecord, LookBack, MonthReview, SelfModel)
```

## Tokens (src/index.css `@theme`)

- Surface: `bg #F7F5F1` (warm white), `panel #FFFFFF`, `line #E9E5DC`, `line-2 #E2DDD3`, `dendrite #DDD5E4`
- Ink: `ink-1 #211D2A`, `ink-2 #625C6D`, `ink-3 #6E6878`, `ink-4 #BDB6C4` (lines only)
- Violet is the instrument: `violet #7A35B0`, `violet-ink #6B2A9E`, `violet-soft #F0E6F8`
- Amber is you (deadlines, lapses, the instrument being wrong): `amber #8F5510`
- Type: IBM Plex Sans everywhere, 16px for text, 14 to 15px for notes, sentence case
- Shape: 16px corners on cards and buttons, 20px gutter, 60px list rows, hit targets of 44px or more
- Flag threshold 0.60. Bands are 80% intervals.

## Motion rules

Every motion effect is driven by data. Edge spike rate shows co-movement, and only a firing node pulses. Settled things, such as withdrawn flags and missing data, don't move. A quiet day is completely still. When the OS reduced-motion setting is on, all motion is removed (`.signal` elements are hidden). Motion must never be used to push compliance.

## Phases

1. **Phase 1 (this):** app shell, all six screens on mock data, PWA on GitHub Pages.
2. **Phase 2: Supabase.** Sign-in, reading stays, and syncing habits, Log entries, the flag record, the explore budget and the lists on Today are done (see below). Still local: print choices.
3. **Phase 3: Judgements.** Read location, mood, weather and health from the shared data layer. Compute F1–F5 strengths, confidence and evidence (e.g. a Supabase Edge Function on a schedule). Write flags and verdicts. Calculate the track record from resolved flags.
4. **Phase 4: Android.** Run `npm i @capacitor/core @capacitor/cli @capacitor/android`, then `npx cap init astrocyte <app.id>` and `npx cap add android`. Native location and health permissions come in here.


## Real data

**Stays.** The app opens on a sign-in screen until you sign in with the same account as Akatsuki (Google or an emailed link). A stored session opens the app directly, offline too. The screen is a barrier in the interface: habits and logs in this browser's storage are not encrypted by it. The app reads stays only through two views without coordinates: `akatsuki_visits_recent` (30 days), and `astrocyte_stays` for the daily summaries below. The last read is kept in `astrocyte.stays.v1` for offline use and removed on sign-out. Signing out here does not sign the other apps out. Signed out, the app makes no request to Supabase.

Supabase → Authentication → URL Configuration → Redirect URLs needs `https://celeritas7.github.io/Astrocyte/` (add `http://localhost:5173/Astrocyte/` for local work). The path is case-sensitive.

**F1 Autopilot** (`src/lib/autopilot.ts`), all in Asia/Tokyo:

- Same route: the same stops between the same two places, leaving within ±20 minutes, on the last 7 weekdays. Strength is 0.15 per day, so the 4th day reaches the 0.60 threshold.
- Same trip: the same start, end and leaving window, with stops of 15 minutes or less left out. It is used only when it matches on more days than the exact stops do, or when an exact match would rest on an unnamed short stop. It reads "Office → Home, same window, 5 of 7 days", never "Same stops". Strength is counted the same way.
- Same place: arriving at one place (not home, office or transit) in the same window on more than half of the days. Strength is that share. The stronger of the two is F1.
- Confidence is `days / (days + 4)`, minus 0.10 when the route has a stop with no name. A flag needs both strength and confidence at 0.60 or more. Under 7 days there is no reading and the sample F1 stays.
- New places need 14 days of stays to compare with. They are listed, and don't change the strength.

**Two devices.** Where stays overlap, the place that started last counts. When it ends first, the longer stay goes on.

**A silent phone.** After about 30 minutes without a point the server ends a stay and later starts a new one. For F1, the same place again within 12 hours, with nothing recorded in between, is not a new arrival. It is one stay when at most 2 hours of the silence fall between 06:00 and 24:00; after a longer daytime silence a trip may be missing, so the parts stay apart. The silent time still counts as unrecorded everywhere. Stops without a name are never joined.

**Novelty.** The share of a day's recorded time spent somewhere you usually weren't at that hour (`src/lib/novelty.ts`). 0 is a day like the ones before, 1 is nothing like them. It uses location only.

- Every 10 minutes from 06:00 to 24:00 (Tokyo), the place is compared with the same time, 30 minutes either way, on each of the 14 days before. Weekdays and weekends are compared together.
- A day needs half of that time recorded (9 hours; for today, half of the time so far and at least 4 hours) and 5 earlier days with enough recordings. Otherwise it says "No reading" and its bar is a dashed box.
- Time without a recording is left out, on both sides. A stay that was never closed counts for 12 hours at most.
- All stops without a name count as one place, so a day at new unnamed places can read lower than it was.

**Longer place memory.** Mirror → Look back by month. One summary per Tokyo day in `astrocyte_days`: minutes recorded, novelty, F1's strength and claim, and minutes at each named place. No coordinates. Run `sql/astrocyte_days_R2.sql` once in Supabase → SQL Editor; until then only the last days are shown and nothing is saved.

- The first time, the app reads all of your own stays through `astrocyte_stays` and saves a summary for every day since the oldest one. After that it reads only recent stays.
- After each read of the stays it checks the last 30 finished days again, because a phone can deliver recordings late. A recorded day is never replaced by an empty one, so a summary stays even if the stays behind it are deleted.
- When a fix changes how days are measured, every saved day is worked out again and overwritten, once per browser (`RULES` in `src/lib/daysSync.ts`). Look back lists the days whose numbers changed until you hide the list.
- A first visit is a named place that is not in any earlier summary, by id or by name. Counted after 14 days of records.
- The last copy is kept in `astrocyte.days.v1` for offline use and removed on sign-out.

**Flag record.** Mirror → What Astrocyte noticed. Every F1 flag the app has shown, and whether you said it was right (`src/lib/flags.ts`). It starts empty; nothing from before is filled in.

- A flag is added on the day the app first shows it. The same pattern coming back within 14 days is still the same flag.
- Right means it matches what happened, not that the pattern is good or bad. Wrong takes an optional reason. An answer can be changed, and a flag that no longer shows can still be answered.
- The number at the end is right ÷ (right + wrong). Open flags are not in it.
- An answer does not change F1 itself. A challenge made before this record existed is still shown with its flag, but does not count as an answer.
- Needs `sql/astrocyte_items_extras_R5.sql` (see Sync). Until then habits and logs sync as before and the flag record stays on the device.

**New things (the explore budget).** Explore → the first card. How many unfamiliar things to try each month, and the ones tried (`src/lib/budget.ts`). It starts empty; the sample October numbers are gone.

- The number counts for its month and every later one until it is changed. Earlier months keep theirs. What is left does not carry over.
- Set up with a week or less left in a month, it starts on the 1st of the next. Things logged before that stay in their own month.
- A day or note can be corrected later, also in earlier months. Trying more than planned is recorded too.
- A Log entry with "Spend unit" adds one here with the same id, and undoing it in Log takes it back. Log entries from before this are not counted.
- Needs `sql/astrocyte_items_extras_R5.sql` (see Sync). Until then everything else syncs as before and the budget stays on the device.

**Month review.** Mirror or Habits → Month review. Each habit's month next to the month before, weekdays next to weekends, the things tried and the notes written that month (`src/lib/review.ts`). It only reads what is already saved, and gives no score.

**One small change.** Today shows one small suggestion a day (`src/lib/breaks.ts`), the same one until it is answered. Done adds it to the explore budget as one new thing, with Undo; Another passes it over; Not today closes the day. Nothing is counted against skipping. When F1 flags a repeated route or place, a change to that comes first, at most every fourth day. Something answered rests for 14 days. Own suggestions can be added and the general ones switched off. Choices and answers are in `astrocyte.breaks.v1` and sync. This replaces the weekly "Suggest a change" switch in the location panel.

**Found for you.** Explore (`src/lib/around.ts`). A list of events and courses with dates, application deadlines and links, the nearest first. The question in My interests asks the AI for a fixed list at the end of its answer; paste the whole answer there and the lines are read, shown, and added only after a second tap. Things can also be added by hand. Going, Applied, Not for me; once something is over, "I went" adds it to the explore budget. Today shows deadlines within a week and plans for today or tomorrow. The latest eight Going and Not for me titles are written into the prompt. The list is in `astrocyte.around.v1`, syncs, and drops things about 6 months after their date. Only http and https links are kept.

Akatsuki can add finds to this list by itself. It inserts rows into `astrocyte_items` with kind `around`, an id that starts with `akatsuki|`, and `data` holding `id`, `title` and `added`, and when known `date`, `end`, `deadline` (YYYY-MM-DD), `place`, `price` and `link`. It never sets `say`, `applied` or `went`, and never updates or deletes: a find removed here leaves a deleted row, so inserting it again does nothing. These are marked New; Today counts them until Explore is opened on that device (`astrocyte.around-seen`).

**My interests and saved prompts.** Explore → My interests, and Explore → Saved prompts. A standard prompt for finding things nearby fills itself in from a place, interests, travel time, free days and budget (`src/lib/prompts.ts`), ready to copy into an AI app that can search the web. A typed interest is added when the field is left, without tapping Add. Own prompts can be added, edited, copied and removed. It is in `astrocyte.prompts.v1` and syncs; it is not in the JSON backup, and the app sends it to no AI service.

- A habit counts from its first record. Building: days done or partly done, out of all days except rest days, an unfinished today, and blank weekends of a weekdays-only plan. Breaking: days held off, out of the days with an outcome.
- A day without an answer is shown as "not logged", not as missed. A weekly idea shows a number of days, without "out of".
- While a month is running, the month before is counted for the same first days.
- In the first three days of a month it opens on the month that just ended.
- Habits with no record in either month are left out. Location and Log entries are not in it.

## Sync

Habits, Log entries, the flag record, the explore budget, Around you, Prompts and daily suggestions sync through one table, `astrocyte_items`. Run `sql/astrocyte_items_R1.sql` once in Supabase → SQL Editor; until then everything stays on the device and Habits says so.

- The device copy is the working copy, so the app works offline. A sync runs on sign-in, 1.5 seconds after a change, and when the app comes to the front or back online.
- One row per habit, day outcome, tap and Log entry (`src/lib/sync.ts`). Taps from two devices add up. For a flag, the latest answer wins, and two copies of the same flag become one. If the same item was changed on both, the last device to sync wins. Deleting a habit wins over changes to it.
- Around you, Prompts and daily suggestions need `sql/astrocyte_items_extras_R5.sql`, run once after R1; it includes R3 and R4. Until then they stay on the device and everything else syncs as before. If one of these lists goes missing or unreadable on a device, the next sync brings it back from the account (`src/lib/extras.ts`).
- Unnamed habits with no record, print choices and challenges of sample flags are not synced.
- Before a device's first sync, its habits and log are copied to `astrocyte.before-sync` in localStorage.
- Row-level security lets each account reach only its own rows. The content is not end-to-end encrypted: whoever administers the Supabase project can read it.

## Personal habits and printable sheets

The Habits tab is the month, your habits with their last 7 days, and links to everything else: one page per habit, New habit, Print a calendar, Month review, Backup and sync. A habit file can be brought in from Backup and sync, which keeps private wording out of public source. The app does not control hardware or issue scheduled notifications.

- Import setup or backup JSON without overwriting matching habit IDs; app/team labels are editable locally. Print inclusion choices are preserved when importing.
- **New habit:** type a name for a habit to build or to break, or tap any of the 18 ideas (`src/lib/ideas.ts`) on or off. Wording, printed name and the office-screen option are under Edit this habit.
- **One habit:** the streak, one day at a time with its answer, taps and note, the 7 to 28-day plan, earlier days and its own paper sheet. Clear this day has an Undo. The answers are saved in the old words (`Full`, `Partial`, `Lapse`, …) and shown in plain ones (`say` in `src/lib/habits.ts`).
- A new habit is saved once it has a name. One without a name or a record is listed as "No name yet", and left out of Today and the calendar.
- A tick on Today saves the habit with the time, and a second tap takes it back. For a habit being broken, a tick means held off; cravings are behind the dots. A tap with a time is stored as `events` inside that day's entry. A tap fills the day's outcome only while none was chosen by hand: did it → Full, held off → Resisted, gave in → Lapse. "Gave in" always sets Lapse. Tap notes are never printed, but are in the JSON backup.
- **Month:** one square per day. Filled = every habit done or partly done, soft = some, outlined = today. A habit counts from its first record (and today from the start); rest days, planned weekends off and weekly ideas are not waited for. Tap a day, then a habit, to tick or untick it; future days are closed. A tick is the ordinary answer (`Full`, or `Resisted` for a habit being broken). Days that hold more than a plain tick open instead, so nothing is replaced.
- **Look:** five looks for the printed pages. They no longer recolour the app.
- **Paper calendar:** one A4 landscape page for the month, to tick with a pen: either habits down and days across, or a wall calendar with numbered boxes in each day. Choose from your habits and the ideas that are not habits yet; 7 mindset notes can go at the bottom. Printing an idea logs nothing and does not make it a habit. A weekly idea has one box per week. The choices stay in `astrocyte.sheet.v1` on this device. Five themes and five paper sizes (A3, A4, B5 JIS, A5, or this month and the next as two A5 halves of an A4) come from `THEMES` and `SIZES` there; any other paper can be typed in as width and height in mm. Weekends can be shown, printed lightly, or left off the page. In the last week of a month the next month is chosen first.
- For one habit on its own (with the same themes, sizes and weekend choice), preview a blank monthly sheet or include recorded check-ins, then use **Print / Save as PDF**. App/team names and the real habit name are excluded by default. Personal notes are excluded separately. Issue/action text is included by default; turn off details if it contains private wording.
- Disable browser print headers/footers to omit its URL. The preview uses a neutral document title. Print privacy is not encryption or a public-repository privacy feature.
- Data and print preferences use `astrocyte.habits.v1` in localStorage. Signed in, they also sync (see "Sync"). A JSON backup is still worth keeping. Backups contain private details.

Validation: `npm run typecheck`, `npm run build`, `npm run test:habits`, `npm run test:autopilot`, `npm run test:quick-log`, `npm run test:sign-in`, `npm run test:sync`, `npm run test:novelty`, `npm run test:days`, `npm run test:flags`, `npm run test:month-sheet`, `npm run test:budget`, `npm run test:review`, `npm run test:prompts`, `npm run test:breaks`, `npm run test:around`, `npm run test:extras`. The DOM tests cover local persistence, remounting, creation, making/breaking outcomes and printable privacy. Physical mobile and print-layout checks remain necessary.

### Visual program format

The plan of a habit follows the weekly day-card format of Dojo: start date, 7/14/21/28-day planning windows, optional weekday scheduling, progress strip and weekly completion counts. Select an eligible card to open its check-in. Future dates cannot be marked via the program. Changing the window never deletes dated records. Rest/away days are not successful actions; partial, missed and lapse outcomes are not counted as completed actions.

`src/components/HabitPlan.tsx` is the reusable Astrocyte-owned format. It receives a plan, title, action, dated outcomes and an optional selection callback; it owns no storage or app-specific data. `planDays` expands calendar days using local noon to avoid daylight-saving midnight shifts. A future Dojo integration can adapt its plan data to these props; no Dojo changes or live integration are included here.

Paper sheets offer **Weekly day cards** (the program window) or **Monthly table**. Both use the same confidential-label controls. Program and weekly print grids use fixed Monday–Sunday columns, with blank cells outside the date span. Narrow screens scroll each calendar horizontally rather than wrapping weekdays. Longer action text can increase page count. These are planning periods, not claims about how long habit formation takes.


Calendar alignment regression: `node tests/calendar-alignment.mjs` covers every starting weekday, supported duration, leap dates and month/year boundaries. A partial first or last calendar week does not add days to the plan or modify check-ins.
