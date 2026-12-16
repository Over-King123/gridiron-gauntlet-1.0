import path from "node:path";
import { describe, expect, it } from "vitest";
import { DIVISIONS, divisionFor, seasonFor, superBowlSunday, weeklyTheme } from "../shared/themes.ts";
import { dailyQuestions } from "./daily.ts";
import { loadQuestionBank, preEraReasons, soloQuestions, validateDailySet } from "./questions.ts";
import type { Question } from "../shared/types.ts";

const bank = loadQuestionBank(path.resolve("content/questions"));

const mk = (i: number, d: 1 | 2 | 3, league: "NFL" | "FBS", extra: Partial<Question> = {}): Question => ({
  id: `t-${i}`,
  league,
  category: "test",
  difficulty: d,
  question: `Completely original themed test prompt ${i} zebra${i} quokka${i}?`,
  answers: ["Right", "Wrong A", "Wrong B", "Wrong C"],
  correctIndex: 0,
  explanation: "x",
  ...extra,
});
const tiers = [1, 1, 1, 2, 2, 2, 2, 3, 3, 3] as const;

describe("weekday themes", () => {
  it("maps weekdays to themes and leaves weekends mixed", () => {
    expect(weeklyTheme("2026-10-19")?.key).toBe("nfl"); // Monday
    expect(weeklyTheme("2026-10-20")?.key).toBe("college");
    expect(weeklyTheme("2026-10-14")?.key).toBe("hodgepodge");
    expect(weeklyTheme("2026-10-15")?.key).toBe("throwback");
    expect(weeklyTheme("2026-10-16")?.key).toBe("division");
    expect(weeklyTheme("2026-10-17")).toBeNull(); // Saturday
    expect(weeklyTheme("2026-10-18")).toBeNull(); // Sunday
    expect(weeklyTheme("2026-10-12")).toBeNull(); // before themes started
  });
  it("rotates divisions one per Friday", () => {
    const fridays = Array.from({ length: 9 }, (_, w) => new Date(Date.parse("2026-10-16T00:00:00Z") + w * 7 * 86_400_000).toISOString().slice(0, 10));
    expect(fridays.slice(0, 8).map(divisionFor)).toEqual([...DIVISIONS]);
    expect(divisionFor(fridays[8])).toBe(DIVISIONS[0]);
  });
  it("finds Super Bowl Sunday", () => {
    expect(superBowlSunday(2026)).toBe("2026-02-08"); // Super Bowl 60
    expect(superBowlSunday(2027)).toBe("2027-02-14");
  });
  it("picks the season by month", () => {
    expect(seasonFor("2026-10-31")).toBe("halloween");
    expect(seasonFor("2026-11-01")).toBe("fall");
    expect(seasonFor("2026-12-01")).toBe("christmas");
    expect(seasonFor("2026-12-25")).toBe("christmas");
    expect(seasonFor("2026-12-26")).toBe("newyear");
    expect(seasonFor("2027-01-02")).toBe("newyear");
    expect(seasonFor("2027-01-03")).toBe("playoffs");
    expect(seasonFor("2027-02-14")).toBe("playoffs"); // Super Bowl 61
    expect(seasonFor("2027-02-15")).toBeNull();
    expect(seasonFor("2027-03-01")).toBeNull();
  });
});

describe("themed daily set validation", () => {
  it("requires one league on NFL Monday / College Tuesday", () => {
    const mixed = tiers.map((d, i) => mk(i, d, i % 2 ? "NFL" : "FBS"));
    expect(validateDailySet("2026-10-19", mixed, bank).join(" ")).toMatch(/NFL only/);
    expect(validateDailySet("2026-10-20", mixed, bank).join(" ")).toMatch(/FBS only/);
    expect(validateDailySet("2026-10-19", tiers.map((d, i) => mk(i, d, "NFL")), bank)).toEqual([]);
  });
  it("requires the rotating division tag on Division Friday", () => {
    const div = divisionFor("2026-10-16");
    expect(validateDailySet("2026-10-16", tiers.map((d, i) => mk(i, d, "NFL")), bank).join(" ")).toMatch(/need the tag/);
    expect(validateDailySet("2026-10-16", tiers.map((d, i) => mk(i, d, "NFL", { tags: [div] })), bank)).toEqual([]);
  });
  it("keeps Throwback Thursday before the College Football Playoff era", () => {
    const ok = tiers.map((d, i) => mk(i, d, i % 2 ? "NFL" : "FBS", { explanation: "It happened in 2006." }));
    expect(validateDailySet("2026-10-15", ok, bank)).toEqual([]);
    const late = ok.map((q, i) => (i === 0 ? { ...q, explanation: "That was in 2019." } : i === 1 ? { ...q, question: q.question + " Super Bowl 52" } : q));
    const errs = validateDailySet("2026-10-15", late, bank).join(" ");
    expect(errs).toMatch(/2019/);
    expect(errs).toMatch(/Super Bowl 52/);
  });
});

describe("fallback schedule on themed days", () => {
  it("serves only NFL on NFL Monday and only FBS on College Tuesday", () => {
    expect(new Set(dailyQuestions(bank, "2026-10-19").map((x) => x.q.league))).toEqual(new Set(["NFL"]));
    expect(new Set(dailyQuestions(bank, "2026-10-20").map((x) => x.q.league))).toEqual(new Set(["FBS"]));
  });
});

describe("2004-onward era rule", () => {
  it("flags old years, early Super Bowls and classics", () => {
    expect(preEraReasons(mk(1, 1, "NFL", { explanation: "It happened in 2006 and Super Bowl 41." }))).toEqual([]);
    expect(preEraReasons(mk(2, 1, "NFL", { explanation: "Back in 1998." }))).toEqual(["1998"]);
    expect(preEraReasons(mk(3, 1, "NFL", { question: "Who won Super Bowl 36 in a 2002 upset of the Rams?" }))).toEqual(["2002", "Super Bowl 36"]);
    expect(preEraReasons(mk(4, 1, "FBS", { tags: ["classic"] }))).toEqual(["classic tag"]);
  });
  it("rejects pre-2004 questions in Daily sets from the rule's start date", () => {
    const old = tiers.map((d, i) => mk(i, d, i % 2 ? "NFL" : "FBS", { explanation: i === 0 ? "That was in 1999." : "x" }));
    expect(validateDailySet("2026-12-19", old, bank).join(" ")).toMatch(/2004 onward \(1999\)/);
    expect(validateDailySet("2026-12-12", old, bank)).toEqual([]); // before the rule started
  });
  it("keeps the fallback schedule in the era", () => {
    for (const date of ["2026-12-19", "2026-12-20", "2027-01-09"])
      for (const x of dailyQuestions(bank, date)) expect(preEraReasons(x.q)).toEqual([]);
  });
});

describe("Quick 10 solo questions", () => {
  it("deals 3/4/3, easy to hard, both leagues, all in the era", () => {
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 20; n++) {
      const qs = soloQuestions(bank, rng);
      expect(qs.map((q) => q.difficulty)).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 3, 3]);
      expect(new Set(qs.map((q) => q.id)).size).toBe(10);
      expect(new Set(qs.map((q) => q.league)).size).toBe(2);
      for (const q of qs) expect(preEraReasons(q)).toEqual([]);
    }
  });
});
