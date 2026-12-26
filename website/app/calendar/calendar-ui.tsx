"use client";
import { LectureBox, useLectures } from "../planner/lectures";
import { startTransition, useActionState, useEffect, useOptimistic, useState } from "react";
import { addTodo, makeExamPlan, moveTodo, paintTodo, removeExam, removeTodo, saveExam, tickTodo } from "../calendar-actions";
import { Mark } from "../day-list";
import { shortDay } from "../planner/parts";
import type { Exam, Todo } from "@/lib/calendar";
import { daysText, EVERY_DAY, weekday, WEEKDAYS } from "@/lib/days";
import { COLORS } from "@/lib/named";

const FEELS = [[3, "Hard"], [2, "Okay"], [1, "Easy"]] as const;
const submit = (act: (f: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }; // keeps what was typed if something's wrong

function ExamBoxes({ exam, n, day }: { exam?: Exam; n: number; day?: string }) {
  return <>
    {exam && <input type="hidden" name={`id-${n}`} value={exam.id} />}
    <label><span>Subject</span><input name={`subject-${n}`} required maxLength={60} defaultValue={exam?.subject} placeholder="Maths" autoComplete="off" /></label>
    <div className="pair"><label><span>Date</span><input name={`day-${n}`} type="date" required defaultValue={exam?.day ?? day} /></label><label><span>Time (optional)</span><input name={`at-${n}`} type="time" defaultValue={exam?.at ?? ""} /></label></div>
    <fieldset><legend>How do you find it?</legend><div className="choices">{FEELS.map(([v, name]) => <label key={v}><input type="radio" name={`feel-${n}`} value={v} defaultChecked={v === (exam?.feel ?? 2)} /><span>{name}</span></label>)}</div></fieldset>
    <label><span>What&apos;s hard about it? (optional)</span><input name={`parts-${n}`} maxLength={160} defaultValue={exam?.parts} placeholder="The topics that trip you up" autoComplete="off" /></label>
    <fieldset><legend>Colour in your calendar</legend><div className="choices colors">{COLORS.map((c) => <label key={c} title={c}><input type="radio" name={`color-${n}`} value={c} defaultChecked={c === (exam?.color ?? COLORS[n % 6])} aria-label={c} /><span className={`c-${c}`} /></label>)}</div></fieldset>
  </>;
}
export function ExamForm({ exam, day, onSaved }: { exam?: Exam; day?: string; onSaved?: () => void }) {
  const [state, act, busy] = useActionState(saveExam, undefined);
  useEffect(() => { if (state?.saved) onSaved?.(); }, [state?.saved]);
  return (
    <form className="goal-form" key={exam ? undefined : state?.saved} onSubmit={submit(act)}>
      <ExamBoxes exam={exam} n={0} day={day} />
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button disabled={busy}>{exam ? "Save" : "Add the exam"}</button>
    </form>
  );
}
export function ExamList({ exams }: { exams: (Exam & { when: string })[] }) {
  const [editing, edit] = useState<string>();
  return <ul className="goals">{exams.map((e) => (
    <li key={e.id}>
      <div className="goal"><div><strong><i className={`tint c-${e.color}`} />{e.subject}</strong><small>{[e.when, shortDay(e.day), e.at, FEELS.find(([v]) => v === e.feel)![1]].filter(Boolean).join(" · ")}</small></div>
        {editing !== e.id && <button type="button" className="plain" onClick={() => edit(e.id)} aria-label={`Change the ${e.subject} exam`}>Change</button>}</div>
      {editing === e.id && <div className="edit"><ExamForm exam={e} onSaved={() => edit(undefined)} /><div className="edit-more"><button type="button" className="plain" onClick={() => edit(undefined)}>Cancel</button><button type="button" className="plain warn" onClick={() => startTransition(() => removeExam(e.id))}>Remove</button></div></div>}
    </li>))}</ul>;
}

// Everything the planner needs to know about someone's exams, asked in one go.
export function ExamPlanForm({ exams, start }: { exams: Exam[]; start?: { level?: string; days?: number; minutes?: number } }) {
  const [state, act, busy] = useActionState(makeExamPlan, undefined), [rows, set] = useState<{ n: number; exam?: Exam }[]>(exams.length ? exams.map((exam, n) => ({ n, exam })) : [{ n: 0 }]);
  const files = useLectures("exams", (n) => n.length && set((now) => n.map((n) => ({ n, exam: now.find((r) => r.n === n)?.exam })))), minutes = start?.minutes || undefined, days = start?.days ?? EVERY_DAY;
  return (
    <form className="goal-form" data-lectures="exams" onSubmit={submit(act)}>
      <label><span>What are you studying?</span><input name="level" maxLength={200} defaultValue={start?.level} placeholder="BTech CSE, 3rd semester" autoComplete="off" /></label>
      {rows.map(({ n, exam }, i) => (
        <section className="exam" key={n} aria-label={`Exam ${i + 1}`}>
          <input type="hidden" name="row" value={n} />
          <div className="exam-top"><b>Exam {i + 1}</b>{rows.length > 1 && <button type="button" className="plain" onClick={() => { set(rows.filter((r) => r.n !== n)); if (exam) startTransition(() => removeExam(exam.id)); }}>Remove</button>}</div>
          <ExamBoxes exam={exam} n={n} />
        </section>))}
      {rows.length < 12 && <button type="button" className="small" onClick={() => set([...rows, { n: Math.max(...rows.map((r) => r.n)) + 1 }])}>Add another exam</button>}
      <LectureBox files={files} />
      <fieldset><legend>The most time you have in a day (optional)</legend><div className="length">
        <label><input name="hours" type="number" inputMode="numeric" min={0} max={16} defaultValue={minutes && Math.floor(minutes / 60)} /><span>hours</span></label>
        <label><input name="minutes" type="number" inputMode="numeric" min={0} max={59} defaultValue={minutes && minutes % 60} /><span>minutes</span></label></div><small>Leave it empty and the planner tells you how long to study each day.</small></fieldset>
      <fieldset><legend>Which days can you study?</legend><div className="choices days">{WEEKDAYS.map((d, i) => <label key={d}><input type="checkbox" name="day" value={i} defaultChecked={Boolean(days & (1 << i))} aria-label={d} /><span aria-hidden="true">{d.slice(0, 3)}</span></label>)}</div></fieldset>
      <small>What you type goes to a search service and an AI, so leave out names and anything private.</small>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button disabled={busy || files.reading}>{busy ? "Starting…" : "Plan my exams"}</button>
    </form>
  );
}

function TodoRow({ todo, today }: { todo: Todo; today: string }) {
  const [done, show] = useOptimistic(todo.done), [color, paint] = useOptimistic(todo.color), [problem, setProblem] = useState(false), [asking, ask] = useState(false);
  const late = !done && !todo.days && todo.day !== null && todo.day < today;
  const save = (what: () => Promise<void>) => startTransition(async () => { setProblem(!(await what().then(() => true, () => false))); });
  return (
    <li className={done ? "done" : undefined}>
      <div className="tick-row"><button type="button" className="row" role="checkbox" aria-checked={done} data-cursor={done ? "UNDO" : "TICK IT OFF"} onClick={() => startTransition(async () => { show(!done); setProblem(!(await tickTodo(todo.id, !done, todo.day).then(() => true, () => false))); })}><Mark done={done} /><span>{todo.title}</span></button>
        <span className="todo-more">{!done && <button type="button" className="plain" aria-label={`Colour of ${todo.title}: ${color}. Press for the next one`} data-cursor="NEXT COLOUR" onClick={() => startTransition(async () => { const next = COLORS[(COLORS.indexOf(color) + 1) % COLORS.length]; paint(next); setProblem(!(await paintTodo(todo.id, next).then(() => true, () => false))); })}><i className={`tint c-${color}`} /></button>}{todo.days > 0 && <small>{daysText(todo.days)}</small>}{!done && !todo.days && <label className={late ? "warn" : undefined}><span className="sr">Date for {todo.title}</span><input type="date" defaultValue={todo.day ?? ""} onBlur={(e) => { const day = e.target.value; if (day !== (todo.day ?? "")) save(() => moveTodo(todo.id, day)); }} /></label>}
          <button type="button" className="plain" aria-label={`Delete ${todo.title}`} aria-expanded={todo.days ? asking : undefined} onClick={() => (todo.days ? ask(!asking) : save(() => removeTodo(todo.id)))}>Delete</button></span></div>
      {asking && <div className="sure"><p>It comes back every week. Delete which ones?</p>
        <button type="button" className="small" autoFocus onClick={() => save(() => removeTodo(todo.id, todo.day))}>Only {shortDay(todo.day!)}</button><button type="button" className="small" onClick={() => save(() => removeTodo(todo.id, todo.day, true))}>This and later ones</button><button type="button" className="small danger" onClick={() => save(() => removeTodo(todo.id))}>All of them</button><button type="button" className="plain" onClick={() => ask(false)}>Keep it</button></div>}
      {late && <small className="warn">Was for {shortDay(todo.day!)}</small>}
      {problem && <p className="problem" role="alert">That didn&apos;t save. Check your connection and try again.</p>}
    </li>
  );
}
// "day" is the one new things go on, or "" for no date. "quick" is one line, with the buttons once something's typed.
export function Todos({ todos, today, day, quick }: { todos: Todo[]; today: string; day?: string; quick?: string }) {
  const [state, act, busy] = useActionState(addTodo, undefined), [repeat, set] = useState(false), on = weekday(day || today);
  useEffect(() => { if (state?.saved) set(false); }, [state?.saved]);
  return <>
    {todos.length > 0 && <ul className="day">{todos.map((t) => <TodoRow key={`${t.id} ${t.day}`} todo={t} today={today} />)}</ul>}
    <form className={quick ? "todo-add quick" : "todo-add"} key={state?.saved} onSubmit={submit(act)}>
      <label><span className="sr">Something to do</span><input name="title" required maxLength={120} placeholder={quick ?? "Submit the lab file"} autoComplete="off" autoFocus={Boolean(state?.saved)} /></label>
      {day !== undefined ? <input type="hidden" name="day" value={day} /> : <label><span className="sr">Date (optional)</span><input name="day" type="date" /></label>}
      <button type="button" className="plain" aria-expanded={repeat} onClick={() => set(!repeat)}>{repeat ? "Just once" : "Repeat"}</button>
      <button className="small" disabled={busy}>Add</button>
      {repeat && <fieldset className="every"><legend>Every week on</legend><input type="hidden" name="repeats" value="1" /><div className="choices days">{WEEKDAYS.map((d, i) => <label key={d}><input type="checkbox" name="repeat" value={i} defaultChecked={i === on} aria-label={d} /><span aria-hidden="true">{d.slice(0, 3)}</span></label>)}</div></fieldset>}
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      {Boolean(state?.days) && !repeat && <p className="added" role="status">Added to your calendar: {state!.days === 127 ? "every day" : `every week on ${daysText(state!.days!)}`}.</p>}
    </form>
  </>;
}
