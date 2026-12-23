import { useState } from "react";
import { onCalendar, statuses, statusLabels, type Schedule, type Status } from "./taskLifecycle";

type CalendarTask = Schedule & { id: string; title: string; category: "Work" | "Personal" };
const marker: Record<Status, string> = {
  todo: "bg-slate-400", inprogress: "bg-indigo-500", waiting: "bg-amber-500", done: "bg-emerald-500",
};

export function TaskCalendar<T extends CalendarTask>({ tasks, today, onEdit, onCreate }: {
  tasks: T[];
  today: string;
  onEdit: (task: T) => void;
  onCreate: (day: string) => void;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const first = new Date(month + "-01T00:00:00Z");
  const year = first.getUTCFullYear();
  const monthIndex = first.getUTCMonth();
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const shown = tasks.filter(task => (!category || task.category === category) && (!status || task.status === status));
  const selectedTasks = shown.filter(task => onCalendar(task, selected));
  function changeMonth(delta: number) {
    const firstDay = new Date(Date.UTC(year, monthIndex + delta, 1)).toISOString().slice(0, 10);
    setMonth(firstDay.slice(0, 7));
    setSelected(firstDay);
  }
  const control = "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:border-indigo-300";
  return <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem]">
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold text-slate-800">{year}年{monthIndex + 1}月</h2>
        <button className={control} aria-label="上个月" onClick={() => changeMonth(-1)}>‹</button>
        <button className={control} aria-label="下个月" onClick={() => changeMonth(1)}>›</button>
        <button className={control} onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>今天</button>
        <select className={control} aria-label="日历分类" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">全部分类</option><option value="Work">工作</option><option value="Personal">个人</option>
        </select>
        <select className={control} aria-label="日历状态" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">全部状态</option>{statuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {["一","二","三","四","五","六","日"].map(day => <div key={day} className="pb-2 text-center text-xs text-slate-500">周{day}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={i} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = month + "-" + String(i + 1).padStart(2, "0");
          const entries = shown.filter(task => onCalendar(task, date));
          return <button key={date} onClick={() => setSelected(date)} aria-pressed={selected === date}
            aria-label={date + "，" + entries.length + " 项任务"}
            className={"min-h-14 min-w-0 rounded-lg border p-1.5 text-left align-top text-xs hover:border-indigo-300 " +
              (selected === date ? "border-indigo-400 bg-indigo-50" : "border-slate-100 bg-slate-50")}>
            <span className={today === date ? "font-bold text-indigo-600" : "text-slate-700"}>{i + 1}</span>
            {!!entries.length && <span className="mt-1 flex items-center gap-1 text-slate-500">
              {statuses.filter(s => entries.some(task => task.status === s)).map(s =>
                <span key={s} className={"h-1.5 w-1.5 rounded-full " + marker[s]} />)}
              {entries.length}
            </span>}
          </button>;
        })}
      </div>
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{selected}</h3>
      <button className={control} onClick={() => onCreate(selected)}>＋ 新建任务</button>
      <div className="mt-3 space-y-2">
        {selectedTasks.map(task => <button key={task.id} onClick={() => onEdit(task)} className="flex w-full items-center gap-2 rounded-lg bg-slate-50 p-2 text-left text-sm text-slate-700 hover:bg-indigo-50">
          <span className={"h-2 w-2 shrink-0 rounded-full " + marker[task.status]} />
          <span className="break-all">{task.title}</span>
        </button>)}
        {!selectedTasks.length && <p className="text-xs text-slate-500">当天暂无任务</p>}
      </div>
    </div>
  </section>;
}
