import { useCallback, useEffect, useState } from "react";
import { chicagoDate } from "../shared/themes.ts";

const LETTERS = ["A", "B", "C", "D"];
const DONE_KEY = "gg-daily-done";

interface SoloQuestion {
  league: "NFL" | "FBS";
  difficulty: 1 | 2 | 3;
  question: string;
  answers: string[];
  correctIndex: number;
  explanation: string;
}

/** Remember that this device finished today's Daily (unlocks Quick 10). */
export function markDailyDone(date: string) {
  try {
    localStorage.setItem(DONE_KEY, date);
  } catch {}
}

/** Has this device finished today's Daily? */
export function dailyDoneToday(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === chicagoDate();
  } catch {
    return false;
  }
}

async function fetchSolo(): Promise<SoloQuestion[]> {
  const res = await fetch("/api/solo").catch(() => {
    throw new Error("Can't reach the server. Check your connection.");
  });
  const json = await res.json().catch(() => ({ ok: false, error: "The server is waking up. Try again in a moment." }));
  if (!json.ok) throw new Error(json.error ?? "Something went wrong");
  return json.data.questions as SoloQuestion[];
}

/** Quick 10: a solo game of 10 random questions, unlimited replays, no leaderboard. */
export function SoloApp({ onExit, onDaily, logo }: { onExit: () => void; onDaily: () => void; logo: React.ReactNode }) {
  const unlocked = dailyDoneToday();
  const [qs, setQs] = useState<SoloQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setErr("");
    setLoading(true);
    try {
      setQs(await fetchSolo());
      setIndex(0);
      setChoices([]);
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (unlocked) load();
  }, [unlocked, load]);

  let body: React.ReactNode;
  if (!unlocked)
    body = (
      <section className="daily-intro">
        <span className="label">Quick 10</span>
        <p className="intro-line">Finish today's Daily Gauntlet to unlock unlimited solo games of 10 random questions.</p>
        <button className="btn primary big" onClick={onDaily}>
          Play the Daily
        </button>
      </section>
    );
  else if (!qs) body = <p className="muted pulse center-text">{loading ? "Loading…" : ""}</p>;
  else if (choices.length === qs.length && index >= qs.length) body = <SoloResults qs={qs} choices={choices} onAgain={load} busy={loading} />;
  else
    body = (
      <SoloPlay
        key={index}
        qs={qs}
        index={index}
        choices={choices}
        onPick={(c) => setChoices([...choices, c])}
        onNext={() => {
          setIndex(index + 1);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    );

  return (
    <main className="screen">
      <header className="topbar">
        {logo}
        <button className="btn link" onClick={onExit}>
          Home
        </button>
      </header>
      {err && <p className="error">{err}</p>}
      {body}
    </main>
  );
}

function SoloPlay({
  qs,
  index,
  choices,
  onPick,
  onNext,
}: {
  qs: SoloQuestion[];
  index: number;
  choices: number[];
  onPick: (c: number) => void;
  onNext: () => void;
}) {
  const q = qs[index];
  const choice = choices[index];
  const answered = choice !== undefined;
  const score = choices.filter((c, i) => c === qs[i].correctIndex).length;
  const isLast = index === qs.length - 1;

  return (
    <section className="play daily-play">
      <div className="row between">
        <span className="qnum">
          {index + 1}
          <span className="muted">/{qs.length}</span>
        </span>
        <div className="dots" aria-label={`Question ${index + 1} of ${qs.length}`}>
          {qs.map((x, i) => {
            const c = choices[i];
            const cls = c !== undefined ? (c === x.correctIndex ? "dot good" : "dot bad") : i === index ? "dot now" : "dot";
            return <span key={i} className={cls} />;
          })}
        </div>
      </div>
      <span className="theme-pill solo-pill">Quick 10 · {q.league === "FBS" ? "College" : "NFL"}</span>
      <h1 className="question">{q.question}</h1>
      <div className="answers">
        {q.answers.map((a, i) => {
          let cls = "answer";
          if (answered) {
            if (i === q.correctIndex) cls += " correct";
            else if (i === choice) cls += " wrong";
            else cls += " faded";
          }
          return (
            <button
              key={i}
              className={cls}
              disabled={answered}
              onClick={() => {
                navigator.vibrate?.(15);
                onPick(i);
              }}
            >
              <span className="letter">{LETTERS[i]}</span>
              <span className="atext">{a}</span>
            </button>
          );
        })}
      </div>
      {answered && (
        <>
          <div className={`result ${choice === q.correctIndex ? "good" : "bad"}`}>
            <div className="result-head">
              <span>{choice === q.correctIndex ? "Correct" : "Incorrect"}</span>
              <span className="pts">
                {score}/{index + 1}
              </span>
            </div>
            <p className="explain">{q.explanation}</p>
          </div>
          <button className="btn primary big" onClick={onNext}>
            {isLast ? "View results" : "Next"}
          </button>
        </>
      )}
    </section>
  );
}

function SoloResults({ qs, choices, onAgain, busy }: { qs: SoloQuestion[]; choices: number[]; onAgain: () => void; busy: boolean }) {
  const score = choices.filter((c, i) => c === qs[i].correctIndex).length;
  const squares = choices.map((c, i) => (c === qs[i].correctIndex ? "🟩" : "🟥")).join("");
  return (
    <>
      <section className="daily-score">
        <span className="label">Quick 10</span>
        <h1>
          {score}
          <span className="muted">/{qs.length}</span>
        </h1>
        <p className="squares">{squares}</p>
        <button className="btn primary big" onClick={onAgain} disabled={busy}>
          {busy ? "Loading…" : "Play another 10"}
        </button>
      </section>
      <section className="card">
        <h3>Answer review</h3>
        <ol className="review">
          {qs.map((q, i) => {
            const good = choices[i] === q.correctIndex;
            return (
              <li key={i} className={`review-item ${good ? "good" : "bad"}`}>
                <div className="review-head">
                  <span className="review-num">Question {i + 1}</span>
                  <span className={`review-badge ${good ? "good" : "bad"}`}>{good ? "Correct" : "Incorrect"}</span>
                </div>
                <p className="rq">{q.question}</p>
                <dl className="review-answers">
                  <div className={`ans-row ${good ? "good" : "bad"}`}>
                    <dt>Your answer</dt>
                    <dd>{q.answers[choices[i]]}</dd>
                  </div>
                  {!good && (
                    <div className="ans-row right">
                      <dt>Correct answer</dt>
                      <dd>{q.answers[q.correctIndex]}</dd>
                    </div>
                  )}
                </dl>
                <p className="review-explain">{q.explanation}</p>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
