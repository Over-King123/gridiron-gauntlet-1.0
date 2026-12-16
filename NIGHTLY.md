# Nightly Daily Gauntlet set

Each night a scheduled task writes the next day's Daily Gauntlet: 10 brand-new questions in
`content/daily/YYYY-MM-DD.json`, where the date is **tomorrow in America/Chicago**. These are the
standing rules for that task. Edit this file to change them.

## Steps

1. Work out tomorrow's date in America/Chicago. If `content/daily/<tomorrow>.json` already exists,
   target the next missing date instead, but never more than 3 days ahead. If those all exist, stop.
2. Check which weekday that date falls on and follow its theme (see **Weekday themes** below).
   For Division Friday, find that Friday's division with
   `npx tsx -e "import {divisionFor} from './shared/themes.ts'; console.log(divisionFor('<date>'))"`.
3. Read every existing question (`content/questions/*.json` and `content/daily/*.json`) so nothing
   is repeated or near-repeated: no same fact asked a different way, no same answer for the same feat.
4. Write 10 new questions following the theme and the content rules below.
5. Fact-check every question with web search before keeping it: the correct answer, each
   distractor being wrong, and every number, year and name in the question and explanation.
   Drop or replace anything that can't be confirmed from a reliable source (Pro Football Reference,
   Sports Reference CFB, ESPN, NFL.com, school or conference sites, major outlets).
6. Save the file, then run `npm install` (first time only), `npm run validate` and `npm test`. Fix
   anything they flag.
7. Commit with the message `Daily set for <date>` and push to `main`. Render deploys it automatically.

## Weekday themes

Days are America/Chicago calendar days. `npm run validate` enforces the league and tag rules.

| Day | Theme | Rules |
| --- | --- | --- |
| Monday | NFL Monday | All 10 questions NFL. |
| Tuesday | College Tuesday | All 10 questions FBS. |
| Wednesday | Hodgepodge Wednesday | Anything goes: mixed leagues and topics (at least 4 NFL, 4 FBS), spread across many teams, eras and kinds of questions. |
| Thursday | Throwback Thursday | Everything happened **from 2004 up to the College Football Playoff era**: the 2004 through 2013 seasons (NFL: Super Bowl 38 through Super Bowl 48; college: up to the January 2014 BCS title game). Mixed leagues (at least 4 NFL, 4 FBS). Don't mention any year from 2015 on, or before 2004, even in explanations; the validator rejects both. |
| Friday | Division Friday | All 10 questions NFL, all about that week's division (rotates AFC East, NFC East, AFC North, NFC North, AFC South, NFC South, AFC West, NFC West). Spread across all four teams, and give every question `"tags": ["<division>"]`, e.g. `"tags": ["AFC North"]`. |
| Saturday, Sunday | Standard | Normal mixed set (at least 4 NFL, 4 FBS). |

All the content rules below apply on every day; a theme only narrows which questions fit. The
"at least 4 NFL and 4 FBS" rule applies only to the mixed days.

## Content rules

- **Exactly 10 questions:** 3 at difficulty 1, 4 at difficulty 2, 3 at difficulty 3. The game
  plays them easy to hard.
- **League mix:** on mixed days (Wednesday, Thursday, weekends), at least 4 NFL and at least 4 FBS. College questions are FBS programs only; never
  FCS. (An NFL player's FCS college is fine as an NFL question.)
- **Era (changed Dec 2026): 2004 onward only.** Every question must be about something from 2004 or
  later (NFL: Super Bowl 38 onward). No "classic" questions, and don't mention any year before 2004 or a
  Super Bowl before 38 anywhere, even in explanations or distractors; `npm run validate` rejects it.
  Avoid pre-2004 events even when no year is written (a player's 1990s college career, an old record).
- **Focus:** players first: careers, stat lines, draft slots, college-to-pro paths, awards, records,
  signature plays and big moments. Only an occasional coach, team or niche-rule question.
- **No kicker questions:** don't ask about kickers or punters: no field goals, misses or kicking
  records as the subject, and no kicker or punter as the answer.
- **No Roman numerals:** write "Super Bowl 47", never "Super Bowl XLVII", in questions, answers
  and explanations.
- **Difficulty (raised Oct 2026; the whole set should feel hard):** even the openers must make a
  serious fan stop and think.
  - 1 = serious fan. The second layer of a famous moment or career: who threw the pass, who was
    the backup who took over, where a well-known player was picked. Never the headline fact.
  - 2 = diehard. Runner-ups, supporting players in big games, draft busts and trades, specific
    award winners outside the MVP/Heisman headline.
  - 3 = deep cut. Decoys and intended receivers, junior-college stops, co-leaders, exact numbers.
  - **Too easy, don't use at any level:** No. 1 overall picks from the last 15 years, "which
    college did <star> attend", Heisman, MVP or Super Bowl MVP winners, the obvious name behind a
    famous play, and anything most casual fans would get right.
  - Distractors should be tempting: players who were really involved or did something similar
    (the co-star of the play, the other QB in that draft), not filler names.
- **Exactly one objectively correct answer.** Three plausible distractors from the same world (same
  era, position, team or conference). No "all of the above" or trick answers.
- **Nothing that can change:** avoid "current", "active leader" and "still holds the record" unless
  phrased as of a fixed date ("set in 2019", "at the time").
- **Explanation:** one or two sentences that teach something beyond the answer.

## File format

```json
[
  {
    "id": "d20261008-01",
    "league": "NFL",
    "category": "players and careers",
    "difficulty": 1,
    "question": "...",
    "answers": ["correct answer", "wrong", "wrong", "wrong"],
    "correctIndex": 0,
    "explanation": "...",
    "source": "https://... (the page that confirmed it)"
  }
]
```

IDs are `d<YYYYMMDD>-01` through `-10`. The correct answer is always first with `correctIndex: 0`;
the server shuffles the order.

Once its date has passed, a set also joins the multiplayer question pool automatically.
