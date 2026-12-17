[English](README.md) | [简体中文](README_Simplified_Chinese.md) | [繁體中文](README_Classical_Chinese.md)

# Four Years at Nanligong: A College Life Simulator

A 2D campus-life simulation browser game set at Nanyang Institute of Technology (南阳理工学院, short name 南理工 / Nanligong). **Pure front end** (HTML + CSS + vanilla JavaScript): double-click `index.html` and it runs — no backend, no build step, no network.

> **Current status: Stage 6 (testing and number balance)**  
> On top of the fully playable Stage 0–5 build, this stage adds "is it verifiable?": **Stage 6 audits 15 groups / 71 assertions** (test checklist A1–A9 plus risk checks B1–B6), and the **balance table reaches all 10/10 endings** (`node tests/balance-report.cjs 8`). This stage fixes 8 number / event / campus-move issues — the 7 progress stats and social now diminish marginally, 10 ending thresholds were recalibrated, the sophomore campus move really changes dorms, underclassmen no longer fire senior-year events, and breakfast no longer grants fitness.  
> Flow test page `test.html` (Stage 5 flow: 6 groups / 149 assertions, plus Stage 6 audit: 15 groups / 71 assertions); balance table `docs/STAGE6.md`; freshman registration `assign.html`; Stage 2 map archive `map.html`; Stage 0 debug console `dev.html`.

## Project at a Glance

| Aspect       | Content                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Form         | Pure front-end static pages: HTML + CSS + vanilla JS (classic `<script>` tags and a single `NLGG` namespace; no build, no dependencies, no network)                                             |
| Scope        | 8 semesters / 28 weeks / **448 time slots**; 15 colleges · 52 majors · 25 dorms; 3 campuses, 46 nodes, 77 roads; 30 activities · 34 events · 11 NPCs · 13 attributes · 5 paths · **10 endings** |
| One run      | Auto-play takes 1–2 seconds; hand-play is 448 slot-by-slot decisions, saveable at any moment — close the page and resume later                                                                  |
| Verification | Flow tests 6 groups / 149 assertions + Stage 6 audit 15 groups / 71 assertions + balance table 10 routes × 8 seeds, all PASS                                                                    |
| Size         | 49 files, about 19k lines (≈15.9k lines of code, 7 documents at ≈2.6k lines)                                                                                                                    |

**Highlights**

- **Time really gets spent**: being late to the 8 a.m. class depends on the commute minutes from your dorm to the teaching building; work, clubs and the library all come out of a single time slot, and every action costs at least 1 slot.
- **Your dorm decides where you come from**: the 15 colleges and 52 majors are mapped onto building-number pools from two reference sheets; students housed in 22#–25# of the East Campus move back as sophomores — a real dorm change that rewrites your spawn point and commute.
- **Events follow the academic year**: all 34 events hard-code `grade / term / week window`; a key event missed for lack of the right location gets a weekend catch-up trigger; when ctx lacks a field it falls back to `state`, so nothing ever slips into another academic year.
- **All 10 endings have a threshold**: the 7 progress attributes and social fade marginally, so random clicking only ever earns "Steady Employment"; every ending has a clear route, but none of them is easy.
- **Reproducible**: the seed drives every random roll (dorm assignment, event probability, 8 a.m. dice), so the same seed with the same play yields an identical result.
- **Data and logic are separate**: `js/config/*.js` holds data only, `js/systems/*.js` holds logic only, and `js/game/game.js` only runs the time loop and trigger timing; changing numbers or adding events and NPCs never touches the engine.

## Table of Contents

- [Project at a Glance](#project-at-a-glance)
- [Running](#running)
- [Quick Start](#quick-start)
- [What Stage 6 Lets You Verify (Testing and Balance)](#what-stage-6-lets-you-verify-testing-and-balance)
- [What Stage 5 Lets You Play](#what-stage-5-lets-you-play)
- [What Stage 4 Lets You Play (Still Valid)](#what-stage-4-lets-you-play-still-valid)
- [Stage 4 NPCs](#stage-4-npcs)
- [Stage 4 Events](#stage-4-events)
- [Stage 5 Paths, Endings and Saves](#stage-5-paths-endings-and-saves)
- [Stage 3 Capabilities (Still Valid)](#stage-3-capabilities-still-valid)
- [Directory Structure](#directory-structure)
- [Automated Tests](#automated-tests)
- [Stage 1 Data Curation (Two Source Images)](#stage-1-data-curation-two-source-images)
- [Design Notes](#design-notes)
- [How to Extend (change numbers or add content without touching the engine)](#how-to-extend-change-numbers-or-add-content-without-touching-the-engine)
- [FAQ](#faq)
- [Version History](#version-history)
- [Data Notes](#data-notes)
- [Disclaimer](#disclaimer)
- [Known Unimplemented (after Stage 6)](#known-unimplemented-after-stage-6)

## Running

```
Double-click index.html   ← main screen: time bar + HUD + profile/attributes + map + character card + activities + event/settlement/save dialogs
Double-click test.html    ← flow test page (Stage 5 flow: 6 groups / 149 assertions + Stage 6 audit: 15 groups / 71 assertions)
Double-click assign.html  ← Stage 1 archive page: freshman registration (college → major → gender → dorm)
Double-click map.html     ← Stage 2 archive page: campus map and commute demo
Double-click dev.html     ← Stage 0 debug console (optional; revisit the skeleton and self-checks)
```

Or a local static server (optional):

```bash
python3 -m http.server 8080
# open http://localhost:8080/ in a browser
```

Command-line tests (Node required):

```bash
node tests/flow-test.cjs        # Stage 5 flow tests: 6 groups / 149 assertions
node tests/stage6-audit.cjs     # Stage 6 audit: 15 groups / 71 assertions (A1–A9 + B1–B6)
node tests/balance-report.cjs 8 # balance table: 10 routes + random control × 8 seeds
```

Do not use `file://` with ES Modules — every script in this project is a classic `<script>` precisely to get around the browser's `file://` module block.

## Quick Start

Open it for the first time and play in this order for five minutes; that is enough to get it:

1. **Open `index.html`**: with no save it uses the default profile (software-engineering male · seed 2026) and starts in Monday morning of Week 1, semester 1 (freshman fall). To switch characters: go to `assign.html` for the "college → major → gender → seed" freshman registration, or add `?fresh=1` to the address to force a new profile.
2. **Read three panels**: the top time bar (semester / week / slot / campus / path chip); the left column's attributes (6 base + 7 four-year progress) and profile; the right column's "what you can do here" (activity cards for the current location). Lit buildings on the map are clickable and moving costs commute minutes.
3. **One thing per slot**: class raises GPA, the library grinds postgrad-exam and thesis progress, clubs raise social, part-time work earns money, the track builds fitness, the dorm restores energy… Every action costs at least 1 time slot and automatically writes a daily / weekly / semester settlement. On weekends or when conditions are met an event pops up; you must choose an option, and the result immediately affects attributes, favor and flags.
4. **Junior-year fork**: in the evening of Week 1 of semester 5 (dorm / Southeast Library) a "graduation path" dialog appears; pick among postgrad exam / employment / civil service / startup·freelance / undecided. The HUD, profile card and the "·current" highlight among the 7 progress stats all follow it from then on.
5. **Watch the ending at the end of semester 8 (senior spring)**: graduation settlement plus one of 10 endings; the ending dialog lets you look back over four years of attributes. At any time click the top-bar "Save / Load" (4 slots plus autosave after every action); close the page and reopen and it continues where you were.

> To check the numbers directly: run `node tests/balance-report.cjs 8`, or open `test.html` and look at the 15 audit groups in the lower half; UI details and number notes are in `docs/STAGE6.md`.


## What Stage 6 Lets You Verify (Testing and Balance)

**Audit entry point**: lower half of `test.html` / `node tests/stage6-audit.cjs` (`js/dev/stage6Tests.js`, DOM-free, shared by browser and Node).

| Group | Test checklist (9 categories) | Assertions | Result |
| --- | --- | --- | --- |
| A1 | Eight-semester time advance | 448 steps advance +1 per slot; 140 daily / 28 weekly / 8 semester / 1 graduation settlements; semester 1→8; 28 weeks × 16 slots; stops at 448 and graduates; nothing left pending | 7 PASS |
| A2 | Attribute bounds | min/max of all 13; ±9999 clamped; 30 activities × 4 slots at max attributes, 0 out of bounds; a whole run stays in range | 5 PASS |
| A3 | Dorm assignment | 15 colleges × 2 genders = 30 cases; fixed by seed; primary/union pools; `dormHistory` starts with 1 entry | 4 PASS |
| A4 | Changing dorms | allowed while in / not in the dorm; same dorm or nonexistent dorm rejected; the sophomore move applies only to the four East Campus colleges; it really rewrites `dorm/campus/dormHistory` + a log entry | 7 PASS |
| A5 | Map commute | 46 nodes / 77 edges; all 46×45 pairs reachable; commute = shortest path + dorm bias; cross-campus routes pass 2 passages; move validation; late-for-8-a.m. reproducible | 6 PASS |
| A6 | Year-scoped events | 31 key events aligned with semesters; all 34 events declare grade+term; ctx missing fields falls back to state; no drift in a full run's records; every unconditional key event fires | 5 PASS |
| A7 | Path branching | 5 paths ↔ 5 options; each writes `plan`; a full run ends with `plan=kaoyan` | 4 PASS |
| A8 | Save / load | save and load agree; corrupt saves rejected; v1→v2 infers the path; a pending event is restored with the save | 5 PASS |
| A9 | Ending resolution | 10 priorities strictly descending + 1 fallback; each reachable at its threshold; slacker guard; startup needs `plan=startup`; reproducible on the same seed | 6 PASS |

| Group | Risk checks (6 categories) | Assertions | Result |
| --- | --- | --- | --- |
| B1 | Farming attributes without limit | all 30 activities `time≥1`; action time moves strictly forward; skipping 16 slots settles only 5 days + 1 week; talking has a 3-slot cooldown | 4 PASS |
| B2 | Dead ends | all 34 events keep an available option in the worst state; while pending, act/wait/moveTo are all blocked; a broken `pendingEvent` is dropped automatically | 5 PASS |
| B3 | Repeated events | 27 events stay within `maxTimes`; at most 1 random event per week; at most 1 per slot; `once` fires only once | 4 PASS |
| B4 | Negative resources | all 30 activities at 0 energy / ¥0; event choices leave 1 unit of resource; daily/weekly/semester settlements with all-zero attributes | 3 PASS |
| B5 | Cross-campus path anomalies | 2070 shortest paths `maxCross=2`, always via a passage, no backtracking, 54 minutes at the far end; passage nodes offer 0 activities | 3 PASS |
| B6 | Underclassmen firing senior events | under a freshman ctx all 23 senior-year events return false; 29 records in a full run cross no year; `keyEventIds` 0 mismatches | 3 PASS |

**Number changes (the core of Stage 6)**

| Mechanism | Before Stage 6 | After Stage 6 |
| --- | --- | --- |
| 7 progress attributes | linear growth; random clicking still reached 70+ | `progressFactor = max(0.25, 1 - cur/100)` (50 points ×0.5, 80 points ×0.25) |
| Social | `exponent 1.2 / floor 0.05`; 7 non-social activities handed out `social` for free | `exponent 1.8 / floor 0.01`; all side-product `social` removed (contest 3→2) |
| Breakfast | `energy 12 / mood 3 / fitness 1` | `energy 10 / mood 2` (no `fitness`) |
| King of Slacking | looked only at GPA / fitness / social | adds guards `kaoyan/civil/job/startup <40`, `cert <45` |
| Ending thresholds | startup 40 / civil 55 / social star 82+62 / hustler 55+6000 / big-tech 60+30 / postgrad 50 | startup 75 / civil 65 / social star 95+75 / hustler 88+8000 / big-tech 80+30 / postgrad 55 |
| Sophomore campus move | wrong college list (dma/biz/lang); choosing did not change the dorm | now the four East Campus colleges `sci/lang/comm/edu`; `applyEventFollowups` really calls `changeDorm(reason:'reentry')` + a log entry |
| Event grade check | skipped the comparison when ctx lacked grade/termIndex (18 events could leak) | falls back to `state.grade/termIndex`, 0 leaks |
| Part-time dispute event | missing `term` | `term: 5` added |

**Balance table** (`node tests/balance-report.cjs 8`, 8 seeds per route, all 8/8 hits):

| Route | Ending (threshold) | Hits | Key averages |
| --- | --- | --- | --- |
| Top student · library | Academic Star (postgrad ≥70 & GPA ≥3.2) | 8/8 | GPA 4.0 / postgrad 75.6 / thesis 94.3 |
| Middling GPA · postgrad grind only | Postgrad Bound (postgrad ≥55) | 8/8 | GPA 3.1 / postgrad 100 |
| Club star | Social Butterfly (social ≥95 & mood ≥75) | 8/8 | social 99 / mood 100 |
| Startup · freelancing | Startup / Freelancer (plan=startup & startup ≥75) | 8/8 | startup 100 / thesis 73.5 |
| Civil service · system track | Into the System (civil ≥65) | 8/8 | civil 78.6 / GPA 4.0 |
| Certificates + part-time | Hustler King (cert ≥88 & money ≥8000) | 8/8 | cert 97.4 / money 15603 |
| Internships + projects (cert ≤40) | Big-Tech Employee (job ≥80 & cert ≥30) | 8/8 | job 100 / cert 45.3 |
| Campus hiring · straight to work | Steady Employment (job ≥40) | 8/8 | job 100 / cert 5 |
| Slacking · just don't fail | King of Slacking (all 8 low) | 8/8 | GPA 0 / social 27.4 / fitness 0 |
| Balanced growth | Balanced Growth (fallback) | 8/8 | cert 49.3 / social 61 / thesis 65.7 |
| Random clicking (control) | —— | Steady Employment 8/8 | job 65.5 / cert 73.5 / social 86.5; **high-threshold endings 0/8** |

The full issue list (problem → reproduction steps → cause → minimal fix) is in [`docs/STAGE6.md`](docs/STAGE6.md) §5.

## What Stage 5 Lets You Play

| Action | Result |
| --- | --- |
| Open `index.html` (no parameters) | with an autosave it resumes your last session (toast + "Autosave: loaded (…)"); otherwise the default profile, software-engineering male, seed 2026. `?fresh=1` forces a new profile; `#demo=<sample>` uses a Stage 1 test sample |
| Look at the top time bar | semester / week · weekday · slot / clock / progress, with two chips below: `Southeast Campus`, `Path · not chosen` (after branching it is tinted per path: postgrad brown, employment blue, civil service teal, startup purple) |
| Left column "Attributes" | 6 base (GPA / energy / mood / money / social / fitness) + **7 four-year progress stats** (cert / internship / postgrad / job / civil / **startup** / thesis); the progress cell of the current path is highlighted "·current" |
| Left column "My Profile" | adds "Graduation path" (not chosen / postgrad / employment / civil service / startup·freelance / undecided) and "Autosave: Jul 5, 14:20 · written after every action" |
| Right column "What you can do here" | activity cards for the current location: category, cost, gain, runnable / reason it is not; from the junior year "**Startup / freelance trial**" is added (semesters 5–8 · Southeast Service Hall / South Gate / Lab Building; energy -16, ¥-20, startup +4) |
| Evening of Week 1, semester 5 (dorm / Southeast Library) | the "**Graduation path**" dialog with 5 options pops up; after choosing, the result pill shows "Path · Startup / freelance", and the HUD, profile card and progress highlight sync; later saves remember the path |
| "Settlement panel" at the top right of the recent-activity card | a dialog lists the latest 16 daily / weekly / semester / graduation settlements (badge + details + attribute delta pills); semester settlement still pops up automatically at term end |
| Top bar "Save / Load" | 4 slots: autosave + save 1–3; save / load / overwrite / delete (with a second confirmation); keys `nlgg_v2_slot_*`; loading restores time, attributes, event history, NPC favor, path and map position together |
| Top bar "Restart" | the confirmation dialog spells out the impact; confirming restarts from Week 1 of semester 1 with the same college / major / gender / seed, and manual saves are untouched |
| Every action (event choice / chat / run activity / skip / arrive from a move / restart) | writes the `auto` slot; `#demo` demo mode writes no autosave (so real progress is not overwritten) |
| End of semester 8 | graduation settlement → one of 10 endings; the ending dialog adds "graduation path + path progress chip + thesis progress chip" and 12 attribute stats |
| Top bar "Data self-check" | 0 errors / 2 five-year-program notes; footer `5 paths / 30 activities / 34 events / 11 NPCs / 448 time slots / 28 weeks` |


## What Stage 4 Lets You Play (Still Valid)

| Action | Result |
| --- | --- |
| Open the page (default profile: software-engineering male, seed 2026) | spawns in dorm 17# (freshman fall · week 1 · Monday · morning); the right column "You meet here" lists roommate **Xu Jia · roommate · stranger · favor 25**, with tier dialogue and a "Chat" button |
| Click "Chat" | favor +2, mood +1, toast `favor +2 (25 → 27)`, one `kind: npc` log line; for the same NPC the button turns into "Just talked" and is disabled for **3 slots**, so favor cannot be farmed by clicking |
| Walk to the library / activity center / canteen / south gate / track, etc. | you meet Lin Zhixia (top-student classmate), Su Qing (senior club member), Teacher Chen (counselor), Boss Luo (part-time boss), Sister Ma, Zhou Ye and others; from the junior year you meet Engineer Han (internship mentor) at the computing center / lab building, and from the sophomore year Gu Nan (contest partner) |
| Click "Who's Who" at the top right of the character card | a dialog lists all 11 NPCs: role, resident or stage character, bio, favor bar, tier, whether they are "here" |
| Advance to a weekend or a slot whose conditions are met | the **event dialog** pops up (key / random / follow-up badge + NPC badge + catch-up badge + gain and favor preview per option + reason for disabled options); the dialog is locked — clicking the mask or pressing Esc does not close it, and a choice must be made |
| Choose an option in the event dialog | the **event result** appears: your choice, the result text, attribute/favor/flag change pills, `Continue`; attributes and favor are booked on the spot, the log writes `【Event】…`, the history goes to `eventHistory` |
| While an event is pending | activity buttons, skip-slot and moving are all blocked with "handle the event first"; the right column shows "Pending event + go choose" so the dialog can be reopened at any time |
| Skip in the dorm all through week 1 | after the weekend slot the key event "First day of military training" is caught up automatically; the dialog shows the `weekend catch-up` badge, so the main line is not lost for skipping the track |
| Every 3–4 weeks of a semester | a semester settlement dialog is added (as in Stage 3); the end of semester 8 pops the graduation ending (one of 10) |
| Right column "Skip this slot" / map move / run activity | same as Stage 3; only one extra event-resolution step before each slot ends |
| Top bar "Data self-check" | validates 15 colleges / 52 majors / 25 dorms / 46 nodes / 77 edges / 30 activities / 34 events / 11 NPCs / 5 paths / 448 time slots (0 errors, 2 five-year notes) |
| Address `#demo=comm_male&to=se_teach3&act=act_class&instant=1` | uses the Stage 1 media-male sample (22#, East Campus) to walk to Teaching Building 3 and attend a class (for acceptance / screenshots) |

## Stage 4 NPCs

> Config: `js/config/npcs.js` · 11 NPCs / 7 resident.

| id | Name | Role | Gender | Resident | Initial favor | Where · when | Unlocks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `npc_roommate` | Xu Jia | Roommate | any | yes | 25 | own dorm (`@dorm`) · any time | freshman |
| `npc_lin` | Lin Zhixia | Top-student classmate | F | yes | 15 | Southeast Library · weekday morning/afternoon/evening, weekends | freshman |
| `npc_su` | Su Qing | Senior club member | F | yes | 10 | Northwest Activity Center · weekday afternoon/evening, weekend evenings | freshman |
| `npc_chen` | Teacher Chen | Counselor | F | yes | 10 | Service Hall · weekday morning/afternoon | freshman |
| `npc_boss` | Boss Luo | Part-time boss | M | yes | 15 | Southeast Gate · weekday evenings / weekend afternoons; Southeast Canteen 2F · weekend mornings | freshman |
| `npc_zhou` | Zhou Ye | Ball buddy | M | yes | 20 | Southeast Track · weekday afternoon/evening; Northwest Track · weekend afternoons | freshman |
| `npc_ma` | Sister Ma | Canteen auntie | F | yes | 25 | Southeast Canteen 2F · three meals on weekdays | freshman |
| `npc_mentor` | Engineer Han | Internship mentor | M | no | 10 | Southeast Lab Building / Computing Center · weekday afternoon/evening | junior |
| `npc_he` | He Man | Photography buddy | M | no | 20 | East Canteen 3F / East Teaching Building 5 / Southeast Gate | freshman |
| `npc_gu` | Gu Nan | Contest partner | M | no | 10 | Southeast Lab Building · weekday afternoon/evening, weekend evenings | sophomore |
| `npc_yu` | Yu Xiaoman | Part-time ace | F | no | 15 | Southeast Gate / Southeast Canteen 2F | freshman |

- **Favor**: each NPC is recorded separately in `state.npcFavor[npcId]`, range `0 ~ favor.max` (default 100), clamped at the edges.
- **Tiers** (`npcs.favorTiers`): stranger `0~39`, familiar `40~74`, trusted `≥75`; each tier has its own dialogue (`dialogue.low / mid / high`).
- **Presence test**: `unlockGrade <= current grade` and one rule in `schedule` matches `days / slot / nodeId` at the same time; `nodeId: '@dorm'` resolves dynamically to the player's current dorm (so it follows a dorm change).
- **Chat** (`npcs.interaction`): favor `+2`, mood `+1`, cooldown `3` time slots, records `state.npcTalked[npcId]` and a log line.

## Stage 4 Events

> Config: `js/config/events.js` · 34 events (21 key / 11 random / 2 follow-up).

**Metadata**: `meta.defaults` hands out the anti-spam defaults in one place; `meta.coreByGrade` marks the representative events of each academic year (the validator requires ≥ 4 per year); `meta.types` feeds the UI badges; `chains` declares two chain relationships.

| Default | Value | Meaning |
| --- | --- | --- |
| `randomChance` | 0.35 | base probability of a random event (an event may override it with `chance`) |
| `randomMaxTimes` | 2 | default maximum triggers per random event |
| `randomCooldownSlots` | 32 | default cooldown per random event (time slots) |
| `chainMaxTimes` / `chainCooldownSlots` | 1 / 16 | default count / cooldown for follow-up events |
| `maxRandomPerWeek` | 1 | **at most 1 random event per week** (anti-spam) |
| `maxEventsPerSlot` | 1 | at most 1 event per time slot (key > follow-up > random) |

### Key Events (21, by academic year)

| Year | Term | Event | Theme | Trigger |
| --- | --- | --- | --- | --- |
| Freshman | 1 | `ev_g1_military` First day of military training | military training | week 1 morning/afternoon, track / gym; caught up on the weekend if you never go |
| Freshman | 1 | `ev_g1_first8` The first 8 a.m. class | 8 a.m. class | week 2 morning, teaching building |
| Freshman | 1 | `ev_g1_club_fair` Club recruitment fair | clubs | week 3 afternoon, Northwest Activity Center / Southeast Stadium; Su Qing present |
| Freshman | 2 | `ev_g1_homesick` First time homesick | adjusting | weeks 1–3 evening, own dorm |
| Sophomore | 3 | `ev_g2_move_campus` Move-back notice | dorm | any slot of week 1, only for the four East Campus colleges `sci / lang / comm / edu` (living in 22#–25#); choosing really moves you to a same-gender dorm on the Southeast Campus (`dormHistory` records `reason: reentry`) |
| Sophomore | 3 | `ev_g2_major_hell` A head-on blow from major courses | major courses | week 1 morning, teaching building |
| Sophomore | 3 | `ev_g2_cet4` CET-4/6 sign-up | CET-4/6 | week 2 afternoon, service hall / Teaching Building 3; Teacher Chen present; the "sign up for a prep class" option needs `money ≥ 300` |
| Sophomore | 3 | `ev_g2_big_homework` Big major-course project | major courses | week 2 afternoon/evening, dorm / library / teaching building / lab |
| Sophomore | 4 | `ev_g2_contest_invite` Contest team-up | contest | weeks 1–2 evening, library / lab; `require.minAttrs.gpa: 2.5`; Gu Nan present |
| Sophomore | 4 | `ev_g2_club_election` Club leadership election | clubs | weeks 1–2 afternoon/evening, Northwest Activity Center / service hall / stadium; Su Qing present |
| Junior | 5 | `ev_g3_branch` Graduation path branching | branching | week 1 evening, dorm / Southeast Library; Teacher Chen present; writes `plan_kaoyan / plan_job / plan_civil / plan_startup / plan_undecided` |
| Junior | 5 | `ev_g3_lab_recruit` Lab recruitment | lab | weeks 2–3 afternoon/evening, lab building / computing center |
| Junior | 6 | `ev_g3_intern` Internship interview | internship | weeks 1–2 morning/afternoon, service hall / gate; writes `intern_big / intern_small` |
| Junior | 6 | `ev_g3_kaoyan_sprint` Study room in the sprint | postgrad | week 3 evening, library; needs `plan_kaoyan` |
| Senior | 7 | `ev_g4_thesis` Thesis topic selection | thesis | week 1 morning/afternoon, teaching building / lab |
| Senior | 7 | `ev_g4_autumn` Autumn hiring | autumn hiring | week 2 morning/afternoon, service hall / gate; writes `autumn_hunt / skip_autumn` |
| Senior | 7 | `ev_g4_interview` Final interview | autumn hiring | weeks 3–4 morning/afternoon, service hall / gate; needs `autumn_hunt` |
| Senior | 8 | `ev_g4_defense` Thesis defense | defense | week 1 morning/afternoon, teaching building / lab |
| Senior | 8 | `ev_g4_move_out` Moving out before graduation | dorm | week 2 morning/afternoon, own dorm |
| Senior | 8 | `ev_g4_final_offer` Two offers in hand | employment | week 3 evening, dorm / canteen / gate |
| Senior | 8 | `ev_g4_farewell` Graduation farewell dinner | graduation | week 3 evening, Southeast Canteen 2F / Southeast Gate / dorm; roommate present; options raise roommate / Su Qing / Lin Zhixia favor |


### Random Events (11)

| Year | Event | Theme | Key conditions |
| --- | --- | --- | --- |
| Freshman | `ev_g1_rollcall` Roll call | roll call | weeks 2–4 morning/afternoon, teaching building; `chance 0.32`, max 2, cooldown 24 slots |
| Freshman | `ev_g1_quiz` Surprise quiz | quiz | weeks 3–4 morning/afternoon, teaching building; `chance 0.30`, max 2, cooldown 24 slots |
| Freshman | `ev_g1_borrow_notes` Roommate borrows notes | roommate | weeks 2–4 evening, dorm; `chance 0.45`, once only; unlocks a follow-up event |
| Freshman | `ev_g1_late` Late for the 8 a.m. class | 8 a.m. class | weeks 1–4 morning, teaching building; `require.minLate: 1`, `chance 0.8`, once only |
| Freshman | `ev_g1_roommate_night` Roommate's late-night five-stack | dorm | weeks 2–4 evening, dorm; `chance 0.35`, max 2 |
| Freshman | `ev_g1_money_short` Allowance running short | living | weeks 3–4 evening, any location; `chance 0.30`, max 2 |
| Sophomore | `ev_g2_failing_edge` On the edge of failing | academics | weeks 2–3 evening, dorm / library; `require.maxAttrs.gpa: 2.4` |
| Sophomore | `ev_g2_crush` A little crush | social | weeks 1–3 evening, Southeast Library / Southeast Track / Northwest Activity Center; `chance 0.3`, once only (purely social; no romance system is added) |
| Junior | `ev_g3_groupwork` Group project | academics | weeks 2–4 evening, dorm / library / teaching building; max 2 |
| Junior | `ev_g3_burnout` Suddenly can't be bothered | mood | weeks 1–3 evening, dorm / track; `require.maxAttrs.mood: 55` |
| Junior | `ev_g3_parttime_dispute` Part-time dispute | part-time | weeks 1–4 evening/weekend, gate / canteen / dorm; `chance 0.4`, max 2, cooldown 24 slots |

### Follow-up Events (chained, 2)

| Event | Prerequisite | Key conditions |
| --- | --- | --- |
| `ev_chain_roommate_tea` Milk tea on the roommate | `ev_g1_borrow_notes` | freshman fall, weeks 2–4 evening, dorm; `chance 1` |
| `ev_chain_contest_result` Contest result | `ev_g2_contest_invite` + flag `contest_joined` | sophomore spring, weeks 2–3 evening, library / lab; `chance 1` |

### Trigger Rules (`js/systems/eventSystem.js`)

1. **Order**: `EventSystem.trigger` runs once before each time slot ends, in the order "key events planned for the term → follow-up events whose prerequisites are met → draw from the random pool"; the first hit wins (`maxEventsPerSlot = 1`).
2. **Conditions (all AND)**:
   - `grade` must equal the current year; `term`, if set, must equal the current semester (unset = both semesters of the year); `weekRange` is measured in representative weeks `[from, to]`;
   - `slots` (time of day) and `locationIds` (location; `@dorm` resolves to the current dorm) must match; either left empty means any;
   - `require`: `colleges / gender / minAttrs / maxAttrs / flags / notFlags / minFavor / maxFavor / minLate / maxLate / preEvents / notEvents`;
   - probability: `chance` (mandatory for random events, 0–1) is rolled deterministically from `seed|chance|eventId|slot`, so the same seed reproduces;
   - option-level gates: `choice.require.minAttrs / maxAttrs / flags / notFlags`; unsatisfied options are disabled with a reason (e.g. `Not enough money (need ¥300, have ¥240)`).
3. **Anti-spam / anti-unlimited firing**:
   - `once: true` equals `maxTimes: 1`; random events use `maxTimes + cooldownSlots` (`firedEvents[id].lastSlot` stores the last trigger slot);
   - `state.eventWeek` counts this week's events and random events; when `randomCountThisWeek >= maxRandomPerWeek` the random pool is skipped outright;
   - the same event is never resolved twice in the same slot, and `resolve` re-checks the cap.
4. **No confusion across academic years**: `timeline.terms[].keyEventIds` whitelists key events per semester; `matches` compares `grade` first, then `term`; the validator also rejects configs where `term` and `grade` belong to different years; `eventHistory` records `grade / termIndex / weekIndex` per entry and the tests assert none of them goes out of bounds.
5. **No dead ends**:
   - when a key event's strict conditions are never met (say you never went to the track), and every condition would hold if location were ignored, and "slots left this week < key events still pending this week", it fires early (`forced: true`); the UI badges it `weekend catch-up`, and it still never fires across a week, semester or year;
   - in manual mode an event stays pending in `state.pendingEvent`; `act / wait / moveTo` all return `pendingEvent` so the UI opens the dialog, and `resolveEvent` books the result and clears it;
   - if the last slot of semester 8 happens to carry an event: `pendingFinal = true`, and after the choice `resolveEvent` performs the graduation settlement so the ending is never skipped;
   - a stale or lost `pendingEvent` (e.g. a save whose event config is missing) is dropped automatically in `ensureStats`.
6. **Auto / manual mode**: the engine's `autoEvents` defaults to `true` (headless tests and 4-year auto runs simply take the first available option); after initialization the UI calls `engine.setAutoEvents(false)` and lets the dialog take over.

### Trackable Fields (`state`)

| Field | Shape | Purpose |
| --- | --- | --- |
| `npcFavor` | `{ npcId: 0~100 }` | current favor of each NPC |
| `npcTalked` | `{ npcId: slot index }` | last chat time, for the 3-slot cooldown |
| `firedEvents` | `{ eventId: { count, firstSlot, lastSlot, lastChoice, lastTerm, lastWeek } }` | trigger count and latest record |
| `eventHistory[]` | `{ id, title, type, grade, termIndex, termLabel, weekIndex, slot, nodeId, position, choiceIndex, choiceText, result, effects, requested, clamped, favor[], flags[], forced, npc }` | full event ledger; both UI and tests check against it |
| `eventWeek` | `{ key, total, random, chain }` | this week's event counters, reset every week |
| `pendingEvent` | `{ eventId, ctx, triggeredAt, forced }` | an event awaiting the player's choice in manual mode |
| `pendingFinal` | `boolean` | a pending event in the last slot triggers the graduation settlement after the choice |

## Stage 5 Paths, Endings and Saves

### Paths (`timeline.plans` · 5)

| id | Label | Flag | Progress stat | Notes |
| --- | --- | --- | --- | --- |
| `kaoyan` | Postgrad exam | `plan_kaoyan` | `kaoyan` | Reserve a library seat, run past papers three times, walk into the exam room in December |
| `job` | Employment | `plan_job` | `job` | Polish the résumé, send applications, run interviews, hold an offer before graduation |
| `civil` | Civil service | `plan_civil` | `civil` | Aptitude and essay tests, job lists, written exam and interview |
| `startup` | Startup / freelance | `plan_startup` | `startup` | No résumé and no exam hall; you hand yourself a badge |
| `undecided` | Undecided | `plan_undecided` | — | One step at a time; leave the answer to the senior year |

- Branching event `ev_g3_branch` (junior fall, week 1 evening · dorm / Southeast Library): postgrad / employment / civil service·public institution / startup·freelance / not yet decided.
- `state.plan` is the single path field: `EventSystem.resolve` writes the flag and then `syncPlan(state)`; `engine.ensureStats` syncs once more; `settleFinal` falls back to `SettlementSystem.planFromFlags(flags)` when empty; the v1→v2 save migration infers it the same way.

### Endings (`timeline.endings` · 10)

| Priority | Ending | Condition (all must hold, recalibrated in Stage 6) |
| --- | --- | --- |
| 95 | King of Slacking | GPA < 1.9 and fitness < 45 and social < 35 and postgrad < 40 and civil < 40 and job < 40 and startup < 40 and cert < 45 |
| 92 | Academic Star | postgrad ≥ 70 and GPA ≥ 3.2 |
| 88 | Postgrad Bound | postgrad ≥ 55 |
| 86 | Social Butterfly | social ≥ 95 and mood ≥ 75 |
| **85** | **Startup / Freelancer** | **path = startup and startup ≥ 75** |
| 84 | Into the System | civil ≥ 65 |
| 83 | Hustler King | cert ≥ 88 and money ≥ 8000 |
| 82 | Big-Tech Employee | job ≥ 80 and cert ≥ 30 |
| 78 | Steady Employment | job ≥ 40 |
| 10 | Balanced Growth | fallback (no `when`) |

- `evaluateEndings` accepts all three condition shapes `{ attr, op, value }`, `{ flag }` and `{ plan }`, ordered by `priority` from high to low.
- Endings are reproducible: saving mid-run and continuing versus playing straight through gives exactly the same ending and attributes; the same seed with the same strategy yields the same result (`flowTests` asserts `end_balanced`, GPA 3.485 / money 7997).
- All 10 endings are reachable within four years, but none of them is easy: see the Stage 6 balance table above (`node tests/balance-report.cjs 8`).

### Saves (`js/systems/saveSystem.js` · v2)

| Item | Rule |
| --- | --- |
| Keys | `nlgg_v2_slot_auto` (autosave), `nlgg_v2_slot_slot1 ~ slot3` (manual) |
| Record | `{ version: 2, savedAt, meta, state }`; `meta` holds college and major, semester, week and slot, progress, GPA, money, path label, ending |
| Autosave | written after event choice / chat / activity / skip / arriving from a move / restart; not written under `#demo`; a graduate writes a final copy |
| Startup | with no parameters the autosave wins; `?fresh=1` skips it; `#demo=<sample>` uses a test sample |
| Loading | restores time / attributes / event history / favor / path / position; if graduated it pops the ending, if an event is pending it reopens the event dialog |
| Deleting | manual slots need a second confirmation ("Delete" → "Confirm delete?"); the autosave cannot be deleted |
| Migration | v1 → v2: fill in `state.plan` (inferred from flags) and make sure `flags` is an array |
| Fallback | if localStorage is disabled it degrades to in-memory storage (this session only) and the UI says so |


## Stage 3 Capabilities (Still Valid)

- **Time**: 8 semesters × (4/4/3/3/4/3/4/3 representative weeks) = 28 weeks; each week has 5 weekdays × 3 slots + 1 weekend slot = 16 slots; **448 slots** in total.
- **30 activities, 6 categories**: study 9, living 4, sport 3, social 3, rest 6, development 5 (Stage 5 added "Startup / freelance trial"); each is gated by semester / grade / slot / location / unlock / attributes / college / flags.
- **13 attributes**: 6 base `gpa / energy / mood / money / social / fitness` and 7 extended `cert / internship / kaoyan / job / civil / startup / thesis`; positive gains diminish marginally (GPA `gpaFactor`, social `socialFactor`, the 7 progress stats `progressFactor`), every change is clamped.
- **Automatic settlement**: weekday evening daily settlement → weekend weekly settlement → an extra semester settlement in the last week of each term → an extra graduation settlement in semester 8; lateness at the 8 a.m. class is rolled from the "dorm → teaching building" commute minutes.
- **10 endings** (by priority): King of Slacking → Academic Star → Postgrad Bound → Social Butterfly → Startup / Freelancer → Into the System → Hustler King → Big-Tech Employee → Steady Employment → Balanced Growth.

## Directory Structure

```
nanligong-four-years/
├── index.html            main screen: time bar + HUD + profile/attributes + map + character card + activities + event/settlement/save dialogs
├── test.html             flow tests + Stage 6 audit page (Stage 5: 6 groups / 149 assertions + Stage 6: 15 groups / 71 assertions)
├── assign.html           Stage 1 archive page: freshman registration
├── map.html              Stage 2 archive page: campus map and commute
├── dev.html              Stage 0 debug console
├── css/
│   ├── main.css          base styles (paper background, cards, buttons, forms, map)
│   ├── game.css          Stage 1 styles
│   ├── map.css           Stage 2 styles (three-column layout, commute card, route bar, arrival panel)
│   ├── stage3.css        Stage 3 styles (time bar, attribute bars, activity cards, settlement summary, dialogs, responsive)
│   ├── stage4.css        Stage 4 styles (character card, three-tier favor bar, event dialog/badges/options/result, who's who)
│   └── stage5.css        Stage 5 styles (campus/path HUD chips, current-path highlight, settlement panel, save dialog, restart confirm, ending path row)
├── docs/
│   ├── DESIGN.md         Stage 0: fields / interfaces / MVP breakdown / acceptance criteria
│   ├── STAGE1.md         Stage 1: source sheets / conflict handling / fields and interfaces / samples / acceptance
│   ├── STAGE2.md         Stage 2: map abstraction / nodes and edges / commute and 8 a.m. class / interfaces / acceptance
│   ├── STAGE3.md         Stage 3: 448 time slots / 29 activities / settlement rules / 8 a.m. class / interfaces / acceptance
│   ├── STAGE4.md         Stage 4: NPC favor / 34 events / triggers and anti-spam / manual pending / interfaces / acceptance
│   ├── STAGE5.md         Stage 5: UI wireframes / 5 paths / 10 endings / save v2 / interfaces / data flow / acceptance
│   └── STAGE6.md         Stage 6: test checklist A1–A9 / risk checks B1–B6 / balance table / issue list (issue→repro→cause→fix) / acceptance
├── js/
│   ├── core/ns.js        namespace and helpers (incl. reproducible random mulberry32, attribute labels)
│   ├── config/           7 data files: colleges / dorms / mapData / activities / events / npcs / timeline
│   ├── systems/          10 systems: time / dorm / map / move / assign / activity / settlement / npc / event / save
│   ├── game/
│   │   ├── state.js      runtime profile (position / time / attributes / stats / log / favor / events / path / ending)
│   │   ├── game.js       engine: 448-slot loop, actions, skip, pending events, auto settlement, unlocks, 8 a.m., NPC chat, save and load
│   │   ├── gameUI.js     main screen logic (HUD, character card, event dialog, settlement panel, save dialog, restart, ending)
│   │   ├── mapUI.js      Stage 2 UI logic (archive page)
│   │   └── assignUI.js   Stage 1 UI logic
│   └── dev/              validator, console debug console, flowTests, stage6Tests
├── tests/
│   ├── flow-test.cjs     Node flow-test entry (node tests/flow-test.cjs, 6 groups / 149 assertions)
│   ├── stage6-audit.cjs  Node Stage 6 audit entry (node tests/stage6-audit.cjs, 15 groups / 71 assertions)
│   └── balance-report.cjs balance reproduction tool (node tests/balance-report.cjs 8, 10 routes × 8 seeds)
└── README.md
```

## Automated Tests

| Entry | Content | Current result |
| --- | --- | --- |
| `node tests/flow-test.cjs` | 6 groups: 1 day (19) / 1 semester (16) / 8 semesters × 5 strategies (46) / event rules (30) / NPCs and favor (16) / Stage 5 paths, endings, saves (22) | **PASS**, all 149 assertions pass, 5 strategies produce 5 endings |
| `node tests/stage6-audit.cjs` | 15 groups: checklist A1–A9 (49) + risk checks B1–B6 (22) | **PASS**, 15/15 groups, 71/71 assertions |
| `node tests/balance-report.cjs 8` | 10 routes + random control × 8 seeds (448 slots per run, real engine) | **PASS**, 10/10 endings covered, 8/8 hits per route; random clicking 8/8 only gets the baseline, high-threshold 0/8 |
| Double-click `test.html` | upper half Stage 5 flow in 6 groups + lower half Stage 6 audit in 15 groups, item by item | **all pass** (no console errors in the browser) |
| `index.html` top bar "Data self-check" | config integrity check (incl. 5 paths / 30 activities) | 0 errors / 2 expected notes (five-year programs) |
| Browser acceptance (Playwright + Chromium) | HUD / map occlusion / save dialog / autosave / `?fresh=1` / `#demo` / restart / settlement panel / 448-slot graduation / path sync / 4 widths / other pages / `file://` | **all 73 items pass**, 0 JS errors (Stage 5 acceptance; Stage 6 regressions still pass) |

Results of 8-semester auto runs (seed 2026, software-engineering male; events take the first available option automatically → the path always ends up postgrad; latest numbers under Stage 6):

| Strategy | Ending | Path | GPA | Mood | Money | Social | Fitness | Postgrad/Job/Cert | Event records | Key events |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top student | Academic Star | postgrad | 3.884 | 19 | ¥7769 | 30 | 0 | 100 / 30 / 7 | 30 | 20 |
| Social star | Social Butterfly | postgrad | 3.491 | 100 | ¥5188 | 100 | 100 | 10 / 30 / 5 | 27 | 20 |
| Worker | Big-Tech Employee | postgrad | 1.15 | 57 | ¥22788 | 24 | 0 | 10 / 100 / 37.2 | 25 | 19 |
| Slacker | King of Slacking | postgrad | 0 | 94 | ¥10235 | 27 | 0 | 10 / 30 / 3 | 29 | 19 |
| Balanced | Balanced Growth | postgrad | 3.485 | 84 | ¥7997 | 70.4 | 93 | 10 / 30 / 5 | 24 | 20 |

> Every event record of the 5 strategies is asserted: no leftover pending event, nothing across year / semester / week, nothing over `maxTimes`, weekly random events within the cap, all main-line key events fired, and every NPC favor inside `0~max`. After Stage 6 the 5 strategies still reliably produce 5 endings (end-to-end regression); for full reachability per ending see the 10 routes × 8 seeds balance table above.

### Stage 4 Acceptance Checklist

| Check | How to verify | Result |
| --- | --- | --- |
| ≥ 3 resident NPCs (roommate / top-student classmate / senior club member) with favor | Who's Who / home character card / flow test "NPCs and favor" | 11 NPCs, 7 resident, the core 3 start at favor 25 / 15 / 10, chat +2, 3-slot cooldown, three-tier dialogue |
| Key events complete for every year | `events.meta.coreByGrade` + `timeline.terms[].keyEventIds` + self-check | freshman 4 / sophomore 6 / junior 4 / senior 7 = 21 key events; all 16 set themes across 4 years covered |
| Only fires when conditions hold | flow test "event trigger rules" + actual browser play | year / term / week window / slot / location / attributes / lateness / favor / probability boundaries checked one by one; no trigger when unmet |
| Prerequisite events | `ev_g1_borrow_notes → ev_chain_roommate_tea`, `ev_g2_contest_invite + contest_joined → ev_chain_contest_result` | follow-ups do not appear until the prerequisite fires; once fired they become triggerable |
| No cross-year confusion | per-record assertions on 5 strategies × 4 years of eventHistory + config validation | no record crosses year / semester / week; a `term` that disagrees with `grade` is reported by self-check |
| Traceable results | `firedEvents / eventHistory / eventWeek` + log + result dialog | every record has time, place, choice, result text, attributes, favor, flags, catch-up flag |
| No spam / no unlimited firing | `maxTimes / cooldownSlots / maxRandomPerWeek` tests | the 2nd note-borrowing is rejected, cooldown blocks, after 2 times it is blocked forever, a 2nd random event in a week returns null |
| No dead ends | manual pending tests + browser event dialog + `pendingFinal` fallback test | while pending, act / skip / move are blocked and the dialog opens; the dialog is locked; after choosing, time continues; an event pending in the final slot still triggers graduation settlement |


### Stage 5 Acceptance Checklist

| Check | How to verify | Result |
| --- | --- | --- |
| HUD: year / semester / week / slot, current campus, attributes, path progress | browser A2–A5, I2–I4 + screenshots | time bar + two chips; 6 attributes + 7 four-year progress stats, the current path cell highlighted "·current" |
| Location activity panel | right-column activity cards; `act_startup` disabled for freshmen, available for juniors | category / cost / gain / reason all present; a startup trial moves `startup` 0→4 |
| Event dialog | event rule group + browser event flow | locked, gain preview, result booking, path flag shown as "Path · xx" |
| Weekly / semester settlement panel | browser G1–G3 | empty state → daily / weekly / semester / graduation settlements, each inspectable |
| Junior-year path branching (postgrad / employment / civil service / startup·freelance) | flowTests group 6 + browser I | 5 options → `state.plan` takes the five values correctly; HUD / profile / highlight / save summary all follow |
| Seniors get an ending from total attributes and path progress | flowTests: all 10 reachable one by one + browser H | 10 endings; "Startup / Freelancer" needs path = startup and startup ≥ 75 (recalibrated in Stage 6); the same attributes with plan=job fall to Balanced Growth |
| localStorage save / load / restart | flowTests group 6 + browser B/C/D/E/F | save / load / roll back / overwrite / delete with second confirmation / autosave refresh recovery / `?fresh=1` / `#demo` not written / restart reset / v1→v2 migration |
| Can save and load | as above + manual: play two steps → refresh → load | yes, restored automatically after refresh; 3 manual slots save and load |
| 8-semester run completes | 5 strategies × 448 slots + browser H auto-running 448 slots | yes, 5 strategies → 5 endings; the browser pops the ending after a refresh |
| Reproducible endings | flowTests: save-and-continue vs straight through + same seed replay | `end_balanced / end_balanced`, GPA 3.485 / 3.485, money 7997 / 7997 |
| UI does not cover the map, desktop fit | browser A7 + J1440~J430 | map centre hits `CANVAS`; 1440 / 1180 / 900 / 430 all have 0 horizontal overflow |

### Stage 6 Acceptance Checklist

| Check | How to verify | Result |
| --- | --- | --- |
| Test checklist in 9 categories (time advance / attribute bounds / dorm assignment / dorm change / map commute / year events / path branching / save and load / ending resolution) | `node tests/stage6-audit.cjs` A1–A9 / lower half of `test.html` | 9/9 groups pass, 49 assertions |
| Risk checks in 6 categories (unlimited attribute farming / dead ends / repeated events / negative resources / cross-campus path anomalies / underclassmen firing senior events) | the same, B1–B6 | 6/6 groups pass, 22 assertions |
| Balance table: every ending reachable in four years, none easy | `node tests/balance-report.cjs 8` | 10/10 endings covered; 10 routes × 8 seeds all 8/8 hits; random clicking 8/8 Steady Employment, high-threshold 0/8 |
| Issue list (issue → reproduction → cause → minimal fix) | `docs/STAGE6.md` §5 | 8 product issues + 1 test-metric issue, all fixed and regressed |
| Stage 5 not broken | `node tests/flow-test.cjs` | 6 groups / 149 assertions pass, 5 strategies → 5 endings |

## Stage 1 Data Curation (Two Source Images)

- **Main sheet** *Nanyang Institute of Technology Class of 2026 Freshman Housing Allocation List* (white background): 15 colleges, male and female building pools — used as the default `primary` pool.
- **Auxiliary sheet** *Campus Plan Diagram · Student Housing by College* (black background): colleges with their majors and housing distribution — used to fill in the major lists; building numbers that disagree with the main sheet go into the `compat` compatibility pool.
- **Conflict handling**: the main sheet wins; `compat` does not take part in random draws by default (`mode: 'primary'`), and only joins when switched to `mode: 'union'`; the auxiliary sheet lists 5# as both a civil-engineering male building and a bio-chemistry female building, and it is treated as female (`dropped` keeps a record).
- **Building number → campus**: `1#-10# northwest`, `11#-21# southeast`, `22#-25# east`, written in `dorms.campusRanges`; the validator checks no gaps or duplicates and agreement with each building's `campus`.
- **Building gender**: inferred from the building pools in both sheets (13 male / 12 female); 2#/5#/15#/24# do not appear in the main sheet and are filled from the auxiliary sheet: 2# male, 5#/15#/24# female.
- **Major list**: 52 majors, arranged from the auxiliary sheet; the auxiliary sheet merges "electrical + intelligent manufacturing" into "intelligent", while this project follows the main sheet and splits them into electrical, artificial intelligence and intelligent manufacturing; the AI college has no major list in the sources, so it temporarily lists "Artificial Intelligence" and "Robotics Engineering" (a splitting assumption, see `colleges.sourceNotes`).
- **Numbering reminder**: building numbers on the diagram (1-50) and dorm numbers (1#-25#) are two different systems; "Teaching Building 14" on the map is `se_teach14`, not the same object as dorm 14# (`d14`).

## Design Notes

- **Data and logic separated**: `js/config/*.js` holds data only, `js/systems/*.js` holds logic only, `js/game/game.js` only runs the time loop and trigger timing; changing numbers or adding events and NPCs never touches the engine.
- **One single entry for time**: every action goes through `engine.finishSlot`, and the UI never calls `TimeSystem.next()` directly; event resolution hangs at the front of `finishSlot`, so "act / skip / auto-play" all pass through the same event rules.
- **The event system does not touch the DOM**: `npcSystem.js / eventSystem.js` are pure logic shared by the browser and Node tests; a dialog is only a render layer over `state.pendingEvent`.
- **The dorm decides everything**: a dorm's `id` equals its map node `id` (`d11` ↔ 11#); spawn point, commute minutes, 8 a.m. risk, `@dorm` NPCs and events are all computed from the current dorm in real time.
- **Reproducible randomness**: dorm assignment, the 8 a.m. dice, event probability and random-event draws all use `seed`, so loading a save or re-running a test gives the same result.
- **De-identified**: only building numbers, functional zones and relative positions; no real names, room numbers or security-access points; map coordinates are virtual; all NPCs are fictional.

## How to Extend (change numbers or add content without touching the engine)

| What you want to change | Where | Notes |
| --- | --- | --- |
| Activity gains, costs, gates | `js/config/activities.js` | positive `effects` pass through the three diminishing factors `gpaFactor / socialFactor / progressFactor`; `cost.time` must be ≥ 1 |
| Event text and options | `js/config/events.js` | every event needs `grade` + `term`; random events need `chance`; `once` equals `maxTimes: 1`; option gates go in `choice.require` |
| Ending thresholds / priority | `js/config/timeline.js` → `endings` | `priority` strictly descending, the last entry must be a fallback with no `when`; after editing run `balance-report.cjs 8` |
| Settlement parameters (GPA / social / progress diminishing) | `js/config/timeline.js` → `settlement` | `social.exponent / floor`, `progress.floor`; after editing run `stage6-audit.cjs` |
| Dorm pools / campus assignment | `js/config/dorms.js`, `js/config/colleges.js` | the validator checks 1#–25# for gaps and duplicates and agreement with `campusRanges` |
| Map nodes / roads | `js/config/mapData.js` | node `id` must line up with dorm `id` (`d11` ↔ 11#); crossing campuses only via `road` passages |
| NPCs and favor | `js/config/npcs.js` | `schedule.nodeId: '@dorm'` follows the current dorm; `unlockGrade` controls the year they appear |
| UI styles | `css/main.css` and `css/stage3~5.css` | no build; edit and refresh |

Standard regression order after changing numbers (all three PASS before committing):

```bash
node tests/flow-test.cjs        # 6 groups / 149 assertions: flow does not regress
node tests/stage6-audit.cjs     # 15 groups / 71 assertions: bounds / risks / gates
node tests/balance-report.cjs 8 # 10 routes × 8 seeds: every ending still reachable
```

> Config self-check: open `index.html` and click "Data self-check" in the top bar, or call `NLGG.dev.validator.run()` (0 errors / 2 five-year-program notes is normal).


## FAQ

**Q: Do I need to install anything?**
A: No. Double-click `index.html` and play; only the command-line tests need Node (≥ 18 recommended). Every script is a classic `<script>` — ES Modules were deliberately avoided so that `file://` opens without the browser blocking it.

**Q: If I close the page halfway through, do I lose progress?**
A: No. Every action (event choice / chat / run activity / skip / arriving from a move) writes the autosave, and the next open restores it; you can also click "Save / Load" in the top bar to keep 3 manual slots. Saves live in the browser's `localStorage` (keys `nlgg_v2_slot_*`), so another browser or cleared site data loses them.

**Q: Why is it stuck on an event dialog after loading?**
A: That is normal. If the save still holds an unhandled event, `pendingEvent` is restored with it and the dialog reopens; you must choose before continuing. When an event is pending in the last slot of semester 8, the choice triggers the graduation settlement (`pendingFinal`), so the ending is never skipped.

**Q: Why does "Data self-check" show 2 notes?**
A: Architecture and Chinese medicine are five-year programs, while the main line settles on a uniform 4 years / 8 semesters (448 slots); the validator gives an expected note, not an error.

**Q: Why do the map / dorms / events not match the real school?**
A: Map coordinates, road durations, building genders and college assignments, activity gains and event numbers are all game-design settings or de-identified data from the two reference sheets, and do not reflect the school's latest arrangements — see "Data Notes" below.

**Q: Why does the same play give different results each time?**
A: Every random roll uses `seed` for deterministic dice (dorm assignment, event probability, 8 a.m. lateness). The same seed plus the same action sequence gives an identical result; only changing the seed changes it.

**Q: I just want to see the endings / verify the numbers — what do I do?**
A: `node tests/balance-report.cjs 8` (10 routes + random control × 8 seeds); or open `test.html` and look at the 15 Stage 6 audit groups; thresholds and averages for each are in `docs/STAGE6.md` §4.

## Version History

| Version | Stage | Content | Document |
| --- | --- | --- | --- |
| 0.7.0 | Stage 6 | testing and number balance: audit 15 groups / 71 assertions, balance table 10 routes, 8 issue fixes (progress / social diminishing, ending thresholds recalibrated, real dorm change on the sophomore move, event grade fallback) | [docs/STAGE6.md](docs/STAGE6.md) |
| 0.6.0 | Stage 5 | graduation paths / 10 endings / save v2 / web UI (HUD, activity panel, event and settlement dialogs, restart) | [docs/STAGE5.md](docs/STAGE5.md) |
| 0.5.0 | Stage 4 | 11 NPCs with favor, 34 events, anti-spam, manual pending and weekend catch-up | [docs/STAGE4.md](docs/STAGE4.md) |
| 0.4.0 | Stage 3 | 448 time slots, 29 activities, 13 attributes, daily/weekly/semester settlement, 8 a.m. lateness, first endings | [docs/STAGE3.md](docs/STAGE3.md) |
| 0.3.0 | Stage 2 | three-campus map with 46 nodes and 77 edges, shortest-path commute, 8 a.m. lateness, spawn point | [docs/STAGE2.md](docs/STAGE2.md) |
| 0.2.0 | Stage 1 | 15 colleges, 52 majors, 25 dorms, assignment from the source sheets (`primary / compat`) | [docs/STAGE1.md](docs/STAGE1.md) |
| 0.1.0 | Stage 0 | project skeleton, namespace, config fields, interfaces and MVP breakdown | [docs/DESIGN.md](docs/DESIGN.md) |

## Data Notes

- College names, major names, degree categories, program lengths, building ranges (northwest 1#-10# / southeast 11#-21# / east 22#-25#), four- or six-person rooms, lofted bed over desk or bunk beds, private or shared bathrooms are compiled from public school information and the two sheets.
- **Which building houses men or women, and which colleges live where, follow the two sheets and are gameplay settings only; they do not represent the school's latest official arrangements.**
- Road `cost`, floor coordinates, the 8 a.m. formula, activity gains, settlement parameters, event numbers and favor changes are all gameplay values, not real commute times or measured distances.
- Architecture and Chinese medicine are five-year programs while the main line settles on 4 years / 8 semesters (the self-check gives 2 notes, which is expected).

## Disclaimer

- This is a fan-made simulation game for personal study and practice, **not an official work of Nanyang Institute of Technology**, and it is unaffiliated with the school.
- The colleges, majors, buildings, roads, characters and events in the text are de-identified settings or fiction; no real names, room numbers or access points are included.
- In-game numbers (commute minutes, activity gains, event probabilities, ending thresholds and so on) are balance parameters and do not represent real commute times, grades or employment outcomes.
- For study and exchange only; no commercial use.

## Known Unimplemented (after Stage 6)

Save export / import UI (`SaveSystem.exportText / importText` already expose the interface), full-screen transitions at academic-year boundaries, event portraits or illustrations, an ending gallery / achievement system, mobile drawer layout, and more year events with NPC-specific side stories.
See `docs/STAGE6.md` §8 and the MVP breakdown in `docs/DESIGN.md` §4.


---

## License

[MIT](LICENSE)
