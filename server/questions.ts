import fs from "node:fs";
import path from "node:path";
import type { Difficulty, League, LeagueMode, Question } from "../shared/types.ts";
import { GAME_CONFIG } from "./config.ts";
import { weeklyTheme } from "../shared/themes.ts";

export type Rng = () => number;

const LEAGUES: League[] = ["NFL", "FBS"];

/** Validate one raw question object; returns a list of problems (empty = valid). */
export function validateQuestion(q: any): string[] {
  const errs: string[] = [];
  if (!q || typeof q !== "object") return ["not an object"];
  if (typeof q.id !== "string" || !q.id) errs.push("missing id");
  if (!LEAGUES.includes(q.league)) errs.push(`bad league ${q.league}`);
  if (typeof q.category !== "string" || !q.category) errs.push("missing category");
  if (![1, 2, 3].includes(q.difficulty)) errs.push(`bad difficulty ${q.difficulty}`);
  if (typeof q.question !== "string" || q.question.length < 10) errs.push("question too short");
  if (!Array.isArray(q.answers) || q.answers.length !== 4) errs.push("needs exactly 4 answers");
  else {
    if (q.answers.some((a: any) => typeof a !== "string" || !a.trim())) errs.push("empty answer");
    const norm = q.answers.map((a: string) => String(a).trim().toLowerCase());
    if (new Set(norm).size !== 4) errs.push("duplicate answers");
  }
  if (![0, 1, 2, 3].includes(q.correctIndex)) errs.push("bad correctIndex");
  if (typeof q.explanation !== "string" || !q.explanation) errs.push("missing explanation");
  return errs;
}

/** Load every *.json file in a directory. Each file holds an array of questions. Throws on any invalid question. */
export function loadQuestionBank(dir: string): Question[] {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const all: Question[] = [];
  const ids = new Set<string>();
  const problems: string[] = [];
  for (const f of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (!Array.isArray(raw)) throw new Error(`${f}: expected an array`);
    for (const q of raw) {
      const errs = validateQuestion(q);
      if (ids.has(q?.id)) errs.push("duplicate id");
      if (errs.length) problems.push(`${f} ${q?.id ?? "?"}: ${errs.join(", ")}`);
      else {
        ids.add(q.id);
        all.push(q as Question);
      }
    }
  }
  if (problems.length) throw new Error("Invalid questions:\n" + problems.join("\n"));
  return all;
}

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick questions for one game. Regular questions follow the difficulty mix;
 * the final question is the hardest available tier. Questions in `used` are
 * avoided while enough fresh ones remain.
 */
export const isClassic = (q: Question) => !!q.tags?.includes("classic");

// ---------------- era: 2004 onward ----------------

/** New content covers the 2004 season onward (Super Bowl 38, played Feb 2004, is the earliest Super Bowl allowed). */
export const ERA_START_YEAR = 2004;
const ERA_FIRST_SUPER_BOWL = 38;
/** First Daily date the 2004-onward rule applies to; earlier sets were written under the old 1990 rule. */
export const ERA_RULE_START = "2026-12-17";

/** Why a question falls before the era: a classic tag, a year before 2004, or a Super Bowl before 38. Empty = fine. */
export function preEraReasons(q: Question): string[] {
  const text = `${q.question} ${q.answers.join(" ")} ${q.explanation}`;
  const out: string[] = [];
  if (isClassic(q)) out.push("classic tag");
  for (const m of text.matchAll(/\b(1[89]\d\d|20\d\d)(s)?\b/g)) if (Number(m[1]) < ERA_START_YEAR) out.push(m[0]);
  for (const m of text.matchAll(/Super Bowl (\d+)/g)) if (Number(m[1]) < ERA_FIRST_SUPER_BOWL) out.push(m[0]);
  return out;
}
export const inEra = (q: Question) => preEraReasons(q).length === 0;

/**
 * Ten random questions for a solo practice game: 3 easy, 4 medium, 3 hard, both leagues,
 * 2004 onward only, played easy to hard.
 */
export function soloQuestions(pool: Question[], rng: Rng, mix: [number, number, number] = [3, 4, 3]): Question[] {
  const eligible = pool.filter(inEra);
  const out: Question[] = [];
  for (let tier = 1; tier <= 3; tier++) {
    const want = mix[tier - 1];
    const byLeague = LEAGUES.map((l) => shuffle(eligible.filter((q) => q.difficulty === tier && q.league === l), rng));
    let turn = rng() < 0.5 ? 0 : 1;
    const got: Question[] = [];
    while (got.length < want && (byLeague[0].length || byLeague[1].length)) {
      const q = byLeague[turn].shift() ?? byLeague[1 - turn].shift();
      if (q) got.push(q);
      turn = 1 - turn;
    }
    out.push(...shuffle(got, rng));
  }
  return out;
}

export function selectQuestions(
  bank: Question[],
  mode: LeagueMode,
  used: Set<string>,
  rng: Rng,
  total = GAME_CONFIG.questionsPerGame,
  mix = GAME_CONFIG.regularMix,
  maxClassic = GAME_CONFIG.maxClassicPerGame,
): Question[] {
  const leagues: League[] = mode === "MIXED" ? ["NFL", "FBS"] : [mode];
  const eligible = bank.filter((q) => leagues.includes(q.league));
  if (eligible.length < total) throw new Error(`Not enough ${mode} questions (${eligible.length})`);

  const picked: Question[] = [];
  const pickedIds = new Set<string>();

  // take n from a filtered pool, fresh first, then previously-used, balancing leagues in MIXED
  let classics = 0;
  const take = (filter: (q: Question) => boolean, n: number) => {
    const pool = eligible.filter((q) => filter(q) && !pickedIds.has(q.id) && (!isClassic(q) || classics < maxClassic));
    const fresh = shuffle(pool.filter((q) => !used.has(q.id)), rng);
    const stale = shuffle(pool.filter((q) => used.has(q.id)), rng);
    const ordered = [...fresh, ...stale];
    const out: Question[] = [];
    if (leagues.length === 2) {
      // alternate leagues so MIXED is roughly half/half
      let turn: League = rng() < 0.5 ? "NFL" : "FBS";
      while (out.length < n) {
        let idx = ordered.findIndex((q) => q.league === turn && !out.includes(q));
        if (idx === -1) idx = ordered.findIndex((q) => !out.includes(q));
        if (idx === -1) break;
        out.push(ordered[idx]);
        turn = turn === "NFL" ? "FBS" : "NFL";
      }
    } else {
      out.push(...ordered.slice(0, n));
    }
    // enforce the classic cap within this batch too
    const capped: Question[] = [];
    for (const q of out) {
      if (isClassic(q)) {
        if (classics >= maxClassic) continue;
        classics++;
      }
      capped.push(q);
      pickedIds.add(q.id);
    }
    if (capped.length < out.length && capped.length < n) capped.push(...take((q) => filter(q) && !isClassic(q), n - capped.length));
    return capped;
  };

  // final question: hardest tier available
  const finalQ =
    take((q) => q.difficulty === 3, 1)[0] ??
    take((q) => q.difficulty === 2, 1)[0] ??
    take(() => true, 1)[0];

  const regularCount = total - 1;
  const scaled = mix.map((m) => Math.round((m / (mix[0] + mix[1] + mix[2])) * regularCount));
  scaled[0] += regularCount - (scaled[0] + scaled[1] + scaled[2]);
  for (let d = 3 as Difficulty; d >= 1; d = (d - 1) as Difficulty) {
    picked.push(...take((q) => q.difficulty === d, scaled[d - 1]));
    if (d === 1) break;
  }
  // backfill if a tier ran short
  if (picked.length < regularCount) picked.push(...take(() => true, regularCount - picked.length));

  // gentle ramp: shuffle, then stable-sort so harder questions drift later
  const ordered = shuffle(picked, rng)
    .map((q, i) => ({ q, key: i + (q.difficulty - 1) * 4 + rng() * 3 }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.q);
  return [...ordered, finalQ];
}

// ---------------- dated Daily sets (content/daily/YYYY-MM-DD.json) ----------------

export const DAILY_MIX = [3, 4, 3] as const;

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
function similarity(a: string, b: string) {
  const A = new Set(norm(a).split(" ").filter((w) => w.length > 3));
  const B = new Set(norm(b).split(" ").filter((w) => w.length > 3));
  // too few meaningful words to judge overlap; only exact matches count
  if (Math.min(A.size, B.size) < 4) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / Math.min(A.size, B.size);
}

/** Problems with one day's hand-written set: shape, mix, classic cap, duplicates of earlier questions. */
export function validateDailySet(date: string, set: Question[], others: Question[]): string[] {
  const errs: string[] = [];
  if (set.length !== 10) errs.push(`${date}: needs exactly 10 questions, has ${set.length}`);
  const tiers = [1, 2, 3].map((d) => set.filter((q) => q.difficulty === d).length);
  if (tiers.join() !== DAILY_MIX.join()) errs.push(`${date}: difficulty mix ${tiers.join("/")} should be ${DAILY_MIX.join("/")}`);
  if (set.filter(isClassic).length > 1) errs.push(`${date}: more than one classic question`);
  const leagues = new Set(set.map((q) => q.league));
  const theme = weeklyTheme(date);
  if (theme?.league) {
    for (const q of set) if (q.league !== theme.league) errs.push(`${date} ${q.id}: ${theme.name} is ${theme.league} only`);
  } else if (leagues.size < 2) errs.push(`${date}: should mix NFL and FBS`);
  if (theme?.division) {
    for (const q of set)
      if (!q.tags?.includes(theme.division)) errs.push(`${date} ${q.id}: ${theme.name} questions need the tag "${theme.division}"`);
  }
  if (date >= ERA_RULE_START) {
    for (const q of set) {
      const why = preEraReasons(q);
      if (why.length) errs.push(`${date} ${q.id}: questions must be from ${ERA_START_YEAR} onward (${why.join(", ")})`);
    }
  }
  if (theme?.key === "throwback") {
    // Throwback Thursday: nothing from the College Football Playoff era (2014 season onward)
    for (const q of set) {
      const text = `${q.question} ${q.answers.join(" ")} ${q.explanation}`;
      const late = [...text.matchAll(/\b(19|20)\d\d\b/g)].map((m) => Number(m[0])).filter((y) => y >= 2015);
      const lateSB = [...text.matchAll(/Super Bowl (\d+)/g)].map((m) => Number(m[1])).filter((n) => n >= 49);
      if (late.length || lateSB.length || /College Football Playoff|\bCFP\b/.test(text))
        errs.push(`${date} ${q.id}: Throwback Thursday must be before the College Football Playoff era (${[...late, ...lateSB.map((n) => "Super Bowl " + n)].join(", ") || "CFP"})`);
    }
  }
  for (const q of set) {
    for (const o of others) {
      if (o.id === q.id) continue;
      if (norm(o.question) === norm(q.question) || similarity(o.question, q.question) >= 0.8)
        errs.push(`${date} ${q.id}: too similar to ${o.id} ("${o.question.slice(0, 60)}")`);
    }
  }
  return errs;
}

/** Load content/daily/*.json. Throws if any file is invalid. */
export function loadDailySets(dir: string, base: Question[]): Map<string, Question[]> {
  const sets = new Map<string, Question[]>();
  if (!fs.existsSync(dir)) return sets;
  const ids = new Set(base.map((q) => q.id));
  const problems: string[] = [];
  const all: Question[] = [...base];
  for (const f of fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()) {
    const date = f.slice(0, 10);
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (!Array.isArray(raw)) {
      problems.push(`${f}: expected an array`);
      continue;
    }
    for (const q of raw) {
      const errs = validateQuestion(q);
      if (ids.has(q?.id)) errs.push("duplicate id");
      if (errs.length) problems.push(`${f} ${q?.id ?? "?"}: ${errs.join(", ")}`);
      ids.add(q?.id);
    }
    problems.push(...validateDailySet(date, raw, all));
    all.push(...raw);
    // play order: easy -> hard
    sets.set(date, (raw as Question[]).slice().sort((a, b) => a.difficulty - b.difficulty));
  }
  if (problems.length) throw new Error("Invalid daily sets:\n" + problems.join("\n"));
  return sets;
}

/** Everything multiplayer may draw from: the base bank plus Daily sets from days already past. */
export function multiplayerPool(base: Question[], sets: Map<string, Question[]>, today: string): Question[] {
  const out = base.slice();
  for (const [date, qs] of sets) if (date < today) out.push(...qs);
  return out;
}
