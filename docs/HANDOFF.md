# Mahami 2.1 · Release

Branch `feature/mahami-display-density` from `74b92ba`. Approved for release to tasks.g7logic.com. Offline bundle 51c967150003. The V2 notes below are historical, including the old deployment and rollback procedure.

## Display and scheduling

- Settings → Language & appearance → Display density. A null preference follows the existing 51.25em breakpoint. Narrow screens start in Comfortable and desktops start in Compact. Choosing a mode persists it in IndexedDB and the startup appearance cache. Reset Appearance clears the explicit density. Restore reads the file preference, merge leaves local preferences untouched.
- The desktop tokens in `css/app.css` size navigation, the date strip, controls and content separately. Card height follows content in Compact and Comfortable. Spacious preserves V2 desktop spacing. Touch overrides keep interactive surfaces large. No runtime dependency, browser zoom manipulation or backend was added.
- The stable column ID `later` identifies the global list even when renamed. A task with a null date and this column lives in the shared backlog. A null date and null column still mean Inbox. Other tasks keep a board date. The board and grouped list include the backlog once. Day totals, calendar, daily rollover and automatic day-wide bulk actions exclude it. An explicit selection can archive or trash global cards. Daily pins are removed when a card leaves the day.
- Moving to a daily column schedules the task on the viewed day. Dropping on a date schedules in To do (or the first available open daily column). A dated copy is independent. Completing from Later places the card on the selected day and preserves the existing statistics rule of counting actual completion time. Reopening that card restores Later. Undo restores the previous state. New recurring series need a date. A moved occurrence keeps its series ID and original occurrence date. Future scheduled occurrences of an old Later series use the daily To do fallback.
- The Later column cannot be deleted. A renamed or collapsed column retains its properties. Existing sort options still work.

- Column menu → Change color offers a palette, a custom color and a per-column reset. Confirm with Save. Column colors apply to every date in both board and grouped list views. Backups accept six-digit hex values for columns.

## Upgrade and recovery

IndexedDB version 2 runs `js/data/upgrade.js` inside the browser's atomic versionchange transaction. Existing data stores, indexes and settings are retained. A failed transaction rolls back. Close any old tabs and retry after addressing storage or access errors. Never clear site data.

The migration orders dated Later cards by date, then previous manual rank, creation time and ID. It keeps the same IDs and associated information, including inactive records. It records former dates as history with deterministic identifiers, removes stale pins, and restores a missing built-in Later column. Identical titles remain separate. Backup format 2 uses the same normalization for incoming V2 format 1 files before restore or merge. Existing conflict handling continues to own the resulting records. No daily cloning job is involved.

**Before an approved release** export a V2 backup from each browser holding real tasks. Validate the candidate with isolated profiles. Verify the service worker manifest and the tracked files, preserve CNAME, and merge and push only with explicit owner approval. After publication check the Pages build, reload, migration, offline use and a fresh backup on each device.

**If a rollback is required** preserve current browser storage and export a 2.1 backup first. A direct revert to V2 cannot read IndexedDB version 2 or format 2 backups. Prefer a forward fix retaining version 2 storage. To roll back the interface, ship a compatible build retaining the 2.1 data layer and global Later semantics after testing with a copied backup. A pre-upgrade V2 export can be read by V2 in a separate clean profile but excludes later edits. Never overwrite the only post-upgrade copy.

## Validation

- 73 unit tests passed, including eight new backlog and density cases.
- Edge 159 and Chrome 159 each passed 52 functional tests and 23 layout and contrast tests across runs. The last related checks were rerun after the last edits. Results include retries. Initial runs exposed V2 assumptions about card height, daily rollover, history, pinning and column deletion. The updated tests check the exact source card height and exercise daily-only operations on scheduled tasks. Tablet touch targets were corrected after layout failures. Some parallel runs timed out and passed individually.
- Chrome measured 108 combinations of viewport, language, theme and density. The standalone comparison run initially hit navigation timeouts under load, then used the same local test server with separate browser contexts. Its Wednesday assertion now checks the existing scheduled reading task. The before and after boards use identical fixtures. The daily total fell from 40 to 30 because the ten Later cards are unscheduled.
- The optional `node tests/e2e/verify-release.mjs` script uses MAHAMI_BASE and MAHAMI_SHOTS as described below. Verified a V2-to-2.1 upgrade and second launch with the same test profile, two tasks with matching titles and separate IDs, a separate Inbox item, and retained preferences. Chrome device scale factors 1.25 and 1.5 showed six and five short cards at 1536 × 691 and 1280 × 576.
- Offline tests used a stopped local server, with zero requests during offline operations. No real profile, production deployment, native Windows scaling change, physical phone, installed-icon launch, Safari or Firefox was tested for this candidate.

Use the test setup below. Run `node --test "tests/unit/*.test.mjs"`, `node tools/precache.mjs --check`, and `node tests/e2e/run.mjs` in Edge and Chrome. `node tests/e2e/density.mjs` captures the nine viewport sizes across both languages, themes and all three densities. Set MAHAMI_BASE to an extracted copy of 74b92ba for the before image and MAHAMI_SHOTS to a separate output directory. Browser tests use throwaway data. The current offline bundle includes 51 files.

| Viewport | Header | Date row | Week | Short card | Fully visible To do cards |
|---|---:|---:|---:|---:|---:|
| 1280 × 575, V2 | 62.4 | 64.5 | 98.8 | 124.2 | 1 |
| 1280 × 575 | 54.4 | 48.6 | 73.2 | 50.2 | 5 |
| 1280 × 720 | 54.4 | 48.6 | 73.2 | 50.2 | 6 |
| 1366 × 768 | 55.2 | 49.4 | 74.3 | 51.0 | 7 |
| 1440 × 900 | 56.0 | 50.0 | 75.3 | 51.6 | 8 |
| 1536 × 864 | 56.9 | 50.9 | 76.6 | 52.5 | 8 |
| 1920 × 1080 | 58.2 | 52.1 | 78.4 | 53.6 | 10 |
| 2560 × 1440 | 58.2 | 52.1 | 78.4 | 53.6 | 10 |

Measurements use CSS pixels at 100% with 10 cards per lane, including longer titles and optional details. Compact, Comfortable and Spacious showed 5, 3 and 1 full cards respectively at 1280 × 575. Real counts depend on content, pins and open notices.

---

# V2 release history

**Live at [tasks.g7logic.com](https://tasks.g7logic.com/) since 23 December 2026.** Built on `feature/mahami-v2` and merged into `main` as `81d734d`, with the owner's approval. The version before it is `40745a3`.

## What it is

A static app in Arabic (right to left, the default) and English (left to right): HTML, CSS and native ES modules. There is no build step, no runtime dependency, no account and no server. Data lives in IndexedDB (`mahami`) in the user's browser. The font (Readex Pro, OFL) and both languages are bundled.

| Folder | Role |
|---|---|
| `js/i18n` | The two dictionaries, `ar.js` and `en.js`. Every interface string lives here |
| `js/core` | Pure rules: language, dates, ordering, recurrence, search, statistics, numbers and plurals |
| `js/data` | IndexedDB, import of the previous list, backup and restore, images |
| `js/app` | Operations on tasks, columns, series and focus sessions. Each one is a single atomic transaction with its own undo |
| `js/ui` | Screens, dialogs, drag and drop |
| `js/boot.js` | Sets language, direction and theme before the first paint |
| `service-worker.js` | Offline copy. The file list and hashes are generated by `tools/precache.mjs` |

## Features

- **Board:** one board per date, weekly strip, drag and drop between columns and onto days, by mouse, touch and keyboard, plus menu actions for the same moves.
- **Day tools:** list view, bulk actions, manual rollover, moved-task history, daily summary, up to three pinned tasks, focus timer.
- **Task details:** description, checklist, labels, project, priority, deadline and in-app reminder, estimate, recurrence, links, cover color or image, history.
- **Columns:** rename, recolor, collapse, reorder, sort, add, duplicate, move or archive cards, protected deletion.
- **Other screens:** calendar (month and week), inbox, search and filters, statistics and streak, archive, trash, templates.
- **Language and appearance:** Arabic, English or the device language; light, dark or the device appearance; backgrounds, accents, default day view. The two choices are independent and apply at once, without a reload.
- **Data:** backup, merge or replace, import of the previous list, offline use, update prompt.

## Languages

| Topic | How it works |
|---|---|
| Default | Arabic and dark for new users. People who already use the app keep their appearance and stay in Arabic until they choose |
| Device language | Arabic if the device's first language is Arabic, otherwise English. It follows changes while the app is open |
| Stored choice | `language` (`ar`, `en` or `system`) in the preferences record. `localStorage` holds a copy (`mahami.look`) that `js/boot.js` reads before the first paint; IndexedDB wins if they differ |
| User content | Never translated or changed. Values are inserted into sentences as they are, isolated when they run in the opposite direction |
| Built-in columns | Stored with their original Arabic names and translated only when shown, by `columnName` in `js/core/schema.js`. Renaming a column stores the exact name and sets `renamed`, so it reads the same in both languages |
| Backups | Same format, version 1. New files carry the language. A file made before this change keeps the language in use. Merging never touches preferences |
| Direction | CSS logical properties. Icons that point somewhere are mirrored by the `turns` class |

To change or add text, edit both dictionaries and use `tr('key', { value })`, or `tx` for text that stays on screen and must follow a language change. Counts use `count.*` entries with the plural forms of each language. The unit tests fail on a missing, unused or mismatched key, and on any interface text written outside the dictionaries.

To add a language, add its dictionary and list it in `js/core/i18n.js`, `js/boot.js` and the cards in `js/ui/settings.js`. Dates and numbers come from the browser's `Intl`.

## Merging a backup

When a task differs between the file and the device, the user picks one policy for all such tasks. Everything attached to a task follows that choice (`mergeBackup` in `js/data/backup.js`):

| | Keep mine | Keep both | Use the file's version |
|---|---|---|---|
| Your task | Unchanged | Unchanged | Replaced |
| The file's version | Not imported | Added as a separate task, outside any repeating series | Takes the place of yours |
| History | Yours only | Yours is untouched. The copy gets the file's full history | Both histories, each event once |
| Focus sessions | Yours only | Sessions found only in the file go to the copy | Both, each session once |
| Pins | Yours only | The file's pin goes to the copy | Added on the task's day. A pin on a day the task has left, or on a finished task, is removed |

- **New and identical tasks** bring their history, sessions and pins under every policy.
- **Repeated imports** write nothing. A copy's ID, and the IDs of its events, are derived from the file's content.
- **Focus time** is never counted twice. A session already on the device stays with the task it belongs to, so a copy doesn't repeat it.
- **Pins** keep the limit of three a day. Yours stay first, and the file's take the free places.
- **Undo** removes everything the merge added, so the same file can be imported again in full.
- **Images** are stored only if a task or template uses them after the merge.

## Run and test

Any static server works for the app, for example `python -m http.server`.

```powershell
cd tests; npm install          # playwright-core only, used by the tests
npm run unit                   # rules and storage
npm run e2e                    # browser tests in installed Edge
$env:MAHAMI_BROWSER='chrome'; npm run e2e
```

After changing any app file, run `node tools/precache.mjs`. The offline tests fail if this is forgotten.

## Acceptance tests (PRD section 12)

Run on 23 December 2026, Windows 11, on a local static server with isolated test data. Desktop Edge 159.0.4402.78 and Chrome 159.0.8154.110 ran everything. **Mobile was emulated, not a physical phone.** Unit tests: 65 of 65, including 17 for merging in `tests/unit/merge.test.mjs`.

| ID | Edge | Chrome | Evidence |
|---|---|---|---|
| 01 | Pass | Pass | Local date, RTL column order, one card, survives reload; also just after midnight in Riyadh time |
| 02 | Pass | Pass | Week, month and year boundaries, **اليوم**, day change at midnight without moving tasks |
| 03 | Pass | Pass | Drag, placeholder, single save, empty column, first and last position, automatic sorting |
| 04 | Pass | Pass | Esc, drop outside, touch scroll, long press, touch cancel, **نقل** by keyboard and emulated touch |
| 05 | Pass | Pass | Tuesday to Wednesday, history, undo |
| 06 | Pass | Pass | Only selected unfinished tasks move |
| 07 | Pass | Pass | One completion counted after complete, reopen, complete |
| 08 | Pass | Pass | Quotation marks, mixed languages, cancel |
| 09 | Pass | Pass | 50% kept on move; the copy starts unchecked |
| 10 | Pass | Pass | Undo restores only the deleted items; the new task stays |
| 11 | Pass | Pass | Calendar, label, project, overdue, distinct empty states |
| 12 | Pass | Pass | The 31st across February, one moved occurrence, no duplicates |
| 13 | Pass | Pass | Missing ID, identical titles, opened twice, deferred import, damaged list |
| 14 | Pass | Pass | Restore in a separate browser profile, damaged files rejected, merge conflicts shown. 14ج, 14د and 14هـ: history, focus sessions and pins under each merge policy, repeated imports, reload |
| 15 | Pass | Pass | Real quota refusal by the browser, simulated write failures, two-tab conflict, unreadable storage |
| 16 | Pass | Pass | Server shut down and network off: reopen and all operations; zero requests |
| 17 | Pass | Pass | Failed update and 404, then a healthy release; upgrade from the published version and rollback |
| 18 | Pass | Pass | Three pins, timer across reload, summary |
| 19 | Pass | Pass | Collapse, rename, archive, restore, permanent delete |
| 20 | Pass | Pass | 23 screens and dialogs in both languages and both themes at 11 sizes, from 360 px to 2560 px, including 200% zoom and 20 and 32 px browser fonts: overflow, clipping, covered controls, contrast, names in the right language, 44 px touch targets |

### Fixed after an independent review

| Problem in a merge with conflicting tasks | Now |
|---|---|
| **Keep both** attached the file's history and focus sessions to the original task, and lost or misplaced its pins | They belong to the copy |
| **Keep mine** still added the file's history, focus sessions and pins to your task | Nothing about your task changes |
| **Use the file's version** left the task pinned on its previous day, using one of the three places | The old pin is removed |
| Undoing a merge and importing the same file again brought tasks back without their history | The history returns |
| **Keep mine** stored cover images that nothing used, and could report that the file matched your data | Unused images are skipped, and the message says how many tasks were kept |

The tests were also run on the code before the fix. There, 12 of the 17 new unit tests, one older test made stricter, and all three new browser tests failed.

The repeated regression run also found an older contrast flaw: in the light theme, the text of a notice's button dropped to 3.8 against its hover shade. The shade is lighter now, and the hover check always includes a notice.

### Language and appearance tests

| ID | Edge | Chrome | Evidence |
|---|---|---|---|
| 16ب | Pass | Pass | Offline start in English, switching to Arabic offline, update prompt in English |
| 22 | Pass | Pass | The six language and theme combinations, independence, reload, reset |
| 22ب | Pass | Pass | Device language: Arabic, English, unsupported language, change while open |
| 22ج | Pass | Pass | First paint already in the right language and theme; earlier users keep their appearance |
| 22د | Pass | Pass | Switching with a half-written task, an unsaved description and its cursor, the scrolled board, an open dialog in a second window, a visible notice and an open menu |
| 23, 23ب | Pass | Pass | Left-to-right drag, keyboard and emulated touch, then back to Arabic with the data unchanged |
| 24 | Pass | Pass | Calendar and day arrows in both directions |
| 25 | Pass | Pass | Mixed Arabic and English content, custom column names, identical data after switching |
| 26, 26ب | Pass | Pass | Backups across languages, files from before this change, import of the old list from the English interface |
| 28, 28ب, 28ج | Pass | Pass | No Arabic interface text in English, and no English text in Arabic, including accessible names |

Tests that wait on the service worker now poll the real state. Playwright's `waitForFunction` does not wait for an async condition, so earlier versions of these waits passed by timing. The runner repeats a failed test once on its own and says so, because several browsers at once can stall drawing.

Speed with 10,000 tasks on the development computer: opens in about 0.9 s, saves a change in 14 ms, searches in about 0.1 s.

## Comparison with the approved design

Compared at 1586×992 with the same tasks and the same drag in progress. Layout, spacing, colors, type and the drag state match closely. Remaining differences:

- Columns are equal in width. In the picture they differ by a few pixels.
- Added where the PRD asks for them: **المزيد**, list, filter and day-options buttons, column counts, daily progress text.
- The lifted card keeps its real height, slightly taller than in the picture.
- **لاحقًا** is spelled with the standard position of the tanween, and some digit shapes follow the bundled font.

The bilingual work left the Arabic screens unchanged, compared pixel by pixel with the version before it. Only two small icons differ: list and description now start on the right. (The order of a day's label dots also varies between test runs, as before.)

## Screenshots

| | Arabic | English |
|---|---|---|
| Desktop, dark | [board](screenshots/ar-desktop-board-dark.png), [drag](screenshots/ar-desktop-drag.png), [calendar](screenshots/ar-desktop-calendar.png) | [board](screenshots/en-desktop-board-dark.png), [drag](screenshots/en-desktop-drag.png), [calendar](screenshots/en-desktop-calendar.png) |
| Desktop, light | [board](screenshots/ar-desktop-board-light.png) | [board](screenshots/en-desktop-board-light.png) |
| Desktop settings | [dark](screenshots/ar-desktop-settings-dark.png), [light](screenshots/ar-desktop-settings-light.png) | [dark](screenshots/en-desktop-settings-dark.png), [light](screenshots/en-desktop-settings-light.png) |
| Mobile, dark | [board](screenshots/ar-mobile-board-dark.png), [calendar](screenshots/ar-mobile-calendar.png), [details](screenshots/ar-mobile-details.png), [drag](screenshots/ar-mobile-drag.png) | [board](screenshots/en-mobile-board-dark.png), [calendar](screenshots/en-mobile-calendar.png), [details](screenshots/en-mobile-details.png) |
| Mobile, light | [board](screenshots/ar-mobile-board-light.png) | [board](screenshots/en-mobile-board-light.png) |
| Mobile settings | [dark](screenshots/ar-mobile-settings-dark.png), [light](screenshots/ar-mobile-settings-light.png) | [dark](screenshots/en-mobile-settings-dark.png), [light](screenshots/en-mobile-settings-light.png) |

## Not tested, and known limits

| Item | Impact |
|---|---|
| Physical phones, iOS Safari, desktop Safari, Firefox | Touch dragging, the on-screen keyboard and installation may behave differently. Try a real phone soon |
| Launching from the installed icon | Chromium reports no manifest or installability errors apart from the test's private window. The launch itself was not tried |
| Screen reader software | Names, roles and announcements are in place and checked in code, not by listening |
| System notifications | Optional, and not exercised with a real permission. They work only while the app is running; the in-app reminder is tested |
| Touch size exceptions | On a 360 px phone the seven chart bars are 42 px wide. Links inside cards are as wide as their text |
| Installed app name | The manifest is a static file, so the name under the installed icon stays **مهامي** in both languages. The window title follows the language |
| Language of dates and numbers | Arabic uses Arabic-Indic digits and English uses Western digits. Neither can be set separately |
| Data is per browser and device | No sync. Clearing site data removes it, so the app explains backups |
| The old `github.io` address | Its storage is separate. Tasks saved only there need a manual import |

No agreed feature was deferred. The proposed defaults were followed (Sunday start, manual rollover, legacy open tasks to **للإنجاز**, streak rules). Additions beyond them: phones up to 400 px wide show the list switch inside **خيارات اليوم**, and small screens show one notification at a time.

## Deployment

GitHub Pages publishes the root of `main`; keep `CNAME`. Every push to `main` goes live after a short build, plus up to 10 minutes for the cache.

Checked on the live site on 23 December 2026, in desktop Edge and Chrome with temporary profiles:

- All 50 app files matched the tested version.
- Importing the previous list worked, and the original list was unchanged.
- Adding, dragging to another day, switching language and theme, and downloading a backup worked.
- With the network off, the app reopened and saved a task.
- There were no page errors and no requests to other sites. A phone-sized window was checked in emulation only.

To publish a later change: run `node tools/precache.mjs` if any app file changed, run the tests, then push `main`. Open pages offer the update.

## Roll back

1. Download a backup from **الإعدادات** first, if V2 still opens.
2. Put back the files of the previous version as a new commit, then push:

```powershell
git switch main
git read-tree -u -m HEAD 40745a3
git commit -m "Roll back to the version before V2"
git push origin main
```

3. Allow up to 10 minutes. Devices may need to open the site twice.

To return to V2, revert that commit with `git revert HEAD` and push. Don't use `git revert -m 1 81d734d`: it stops on a conflict because this document changed after the merge.

The previous version shows its own list as it was before the upgrade. Tasks created in V2 are not visible there, but they stay in IndexedDB and return when V2 is published again. This whole cycle was run locally against the real published version. **Do not clear site data during a rollback**, because that deletes both copies.
