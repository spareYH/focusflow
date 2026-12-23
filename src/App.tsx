import { useState, useEffect, useCallback } from "react";
import type { Session, User } from "@supabase/supabase-js";
import AuthPage from "./AuthPage";
import { supabase } from "./lib/supabase";

import { usePlan, PlanSummary, removePictures, uploadPictures, Picture, type Plan } from "./TaskPlan";

type Priority = "High" | "Medium" | "Low";
type Category = "Work" | "Personal";
import { deadline, inToday, statuses, statusLabels, workDate, type Status } from "./taskLifecycle";
import { TaskCalendar } from "./TaskCalendar";

interface Task extends Plan {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  category: Category;
  status: Status;
  dueDate?: string;
  followUp?: string;
  waitingFor?: string;
  followUpNote?: string;
  completed?: string;
  archived?: string;
  deleted?: string;
  createdAt: number;
}

type NavItem = "Today" | "All Tasks" | "Work" | "Personal" | "Calendar" | "Unscheduled" | "Overdue" | "Waiting" | "High" | "Archive" | "Trash";

interface Toast {
  id: string;
  message: string;
  type: "success" | "delete" | "update" | "error";
}

interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  priority: Priority;
  category: Category;
  status: Status;
  due_date: string | null;
  follow_up_on: string | null;
  waiting_for: string | null;
  follow_up_note: string | null;
  completed_at: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  planned_start: string | null;
  planned_finish: string | null;
  image_paths: string[];
  created_at: string;
}

const TASK_COLUMNS = "id,user_id,title,description,priority,category,status,due_date,planned_start,planned_finish,image_paths,created_at,follow_up_on,waiting_for,follow_up_note,completed_at,archived_at,deleted_at";
const STORAGE_KEY = "focusflow_tasks";

const priorityConfig: Record<Priority, { label: string; dot: string; badge: string; text: string }> = {
  High: { label: "高", dot: "bg-red-400", badge: "bg-red-50 border-red-100", text: "text-red-600" },
  Medium: { label: "中", dot: "bg-amber-400", badge: "bg-amber-50 border-amber-100", text: "text-amber-600" },
  Low: { label: "低", dot: "bg-emerald-400", badge: "bg-emerald-50 border-emerald-100", text: "text-emerald-600" },
};

const catLabels: Record<Category, string> = { Work: "工作", Personal: "个人" };

function genId() { return Math.random().toString(36).slice(2, 9); }

function taskFromRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    category: row.category,
    status: row.status,
    start: workDate(row.planned_start),
    finish: workDate(row.planned_finish),
    images: row.image_paths ?? [],
    followUp: row.follow_up_on ?? undefined,
    waitingFor: row.waiting_for ?? undefined,
    followUpNote: row.follow_up_note ?? undefined,
    completed: workDate(row.completed_at),
    archived: row.archived_at ?? undefined,
    deleted: row.deleted_at ?? undefined,
    dueDate: row.due_date ?? undefined,
    createdAt: new Date(row.created_at).getTime(),
  };
}

// ── Icons ──────────────────────────────────────────────────────────
function IconFocus() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
      <rect x="2" y="2" width="7" height="7" rx="2" fill="currentColor" opacity="0.9" />
      <rect x="11" y="2" width="7" height="7" rx="2" fill="currentColor" opacity="0.4" />
      <rect x="2" y="11" width="7" height="7" rx="2" fill="currentColor" opacity="0.4" />
      <rect x="11" y="11" width="7" height="7" rx="2" fill="currentColor" opacity="0.7" />
    </svg>
  );
}
function IconToday() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="1.5" y="2.5" width="13" height="12" rx="2" stroke="currentColor" strokeWidth="1.3" /><path d="M5 1v3M11 1v3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /><path d="M1.5 6.5h13" stroke="currentColor" strokeWidth="1.3" /><rect x="4.5" y="9" width="2.5" height="2.5" rx="0.5" fill="currentColor" /></svg>;
}
function IconAll() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3" /><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3" /><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3" /><rect x="9" y="9" width="5.5" height="5.5" rx="1.5" stroke="currentColor" strokeWidth="1.3" /></svg>;
}
function IconWork() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="1.5" y="5" width="13" height="9" rx="2" stroke="currentColor" strokeWidth="1.3" /><path d="M5.5 5V3.5A1.5 1.5 0 0 1 7 2h2a1.5 1.5 0 0 1 1.5 1.5V5" stroke="currentColor" strokeWidth="1.3" /><path d="M1.5 9h13" stroke="currentColor" strokeWidth="1.3" /></svg>;
}
function IconPersonal() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="5.5" r="3" stroke="currentColor" strokeWidth="1.3" /><path d="M2 13.5c0-2.5 2.686-4.5 6-4.5s6 2 6 4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>;
}
function IconBell() {
  return <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 2a5.5 5.5 0 0 0-5.5 5.5V11l-1 2h13l-1-2V7.5A5.5 5.5 0 0 0 9 2Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /><path d="M7.5 14a1.5 1.5 0 0 0 3 0" stroke="currentColor" strokeWidth="1.3" /></svg>;
}
function IconPlus() {
  return <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M7.5 2v11M2 7.5h11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>;
}
function IconDots() {
  return <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><circle cx="3" cy="7.5" r="1.2" fill="currentColor" /><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" /><circle cx="12" cy="7.5" r="1.2" fill="currentColor" /></svg>;
}
function IconTrash() {
  return <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1.5 3.5h11M5 3.5V2.5a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 .5.5v1M3 3.5l.75 8a.5.5 0 0 0 .5.5h5.5a.5.5 0 0 0 .5-.5L11 3.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function IconCheck() {
  return <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M2 6.5l3.5 3.5L11 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function IconX() {
  return <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2.5 2.5l9 9M11.5 2.5l-9 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>;
}
function IconEdit() {
  return <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M9 2l2 2-7 7H2v-2l7-7Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></svg>;
}
function IconCheckCircle() {
  return <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><circle cx="7.5" cy="7.5" r="6" stroke="currentColor" strokeWidth="1.3" /><path d="M4.5 7.5l2 2 4-4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function IconInfo() {
  return <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><circle cx="7.5" cy="7.5" r="6" stroke="currentColor" strokeWidth="1.3" /><path d="M7.5 6.5v4M7.5 4.5v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}

// ── Toast ────────────────────────────────────────────────────────────
function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[13px] font-medium shadow-lg"
          style={{
            background: t.type === "delete" || t.type === "error" ? "#fef2f2" : "white",
            border: `1px solid ${t.type === "delete" || t.type === "error" ? "#fecaca" : t.type === "update" ? "#e0e7ff" : "#d1fae5"}`,
            color: t.type === "delete" || t.type === "error" ? "#dc2626" : t.type === "update" ? "#4f46e5" : "#059669",
            boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
            animation: "slideUp 0.2s ease",
          }}
        >
          <span>{t.type === "delete" ? <IconTrash /> : t.type === "update" || t.type === "error" ? <IconInfo /> : <IconCheckCircle />}</span>
          {t.message}
          <button onClick={() => onDismiss(t.id)} className="ml-1 opacity-50 hover:opacity-100 transition-opacity">
            <IconX />
          </button>
        </div>
      ))}
    </div>
  );
}

// ── Shared form fields ────────────────────────────────────────────────
function TaskFormFields({
  title, setTitle,
  description, setDescription,
  priority, setPriority,
  category, setCategory,
  status, setStatus,
  titleError,
}: {
  title: string; setTitle: (v: string) => void;
  description: string; setDescription: (v: string) => void;
  priority: Priority; setPriority: (v: Priority) => void;
  category: Category; setCategory: (v: Category) => void;
  status: Status; setStatus: (v: Status) => void;
  titleError: boolean;
}) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-500 mb-1.5 tracking-wide uppercase">
          标题 <span className="text-red-400">*</span>
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="需要完成什么？"
          className={`w-full px-3.5 py-2.5 text-[14px] text-slate-800 bg-slate-50 border rounded-xl outline-none placeholder-slate-300 transition-all ${
            titleError
              ? "border-red-300 ring-2 ring-red-100"
              : "border-slate-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          }`}
        />
        {titleError && <p className="text-[11px] text-red-500 mt-1">请输入任务标题</p>}
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 mb-1.5 tracking-wide uppercase">描述</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="添加简短描述…"
          rows={2}
          className="w-full px-3.5 py-2.5 text-[14px] text-slate-800 bg-slate-50 border border-slate-200 rounded-xl outline-none placeholder-slate-300 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all resize-none"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1.5 tracking-wide uppercase">优先级</label>
          <div className="flex gap-1.5">
            {(["High", "Medium", "Low"] as Priority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                  priority === p
                    ? `${priorityConfig[p].badge} ${priorityConfig[p].text} border-current`
                    : "bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300"
                }`}
              >
                {priorityConfig[p].label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1.5 tracking-wide uppercase">分类</label>
          <div className="flex gap-1.5">
            {(["Work", "Personal"] as Category[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                  category === c
                    ? "bg-indigo-50 border-indigo-200 text-indigo-600"
                    : "bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300"
                }`}
              >
                {catLabels[c]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 mb-1.5 tracking-wide uppercase">状态</label>
        <div className="flex gap-1.5">
          {statuses.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                status === s
                  ? "bg-indigo-600 border-indigo-600 text-white"
                  : "bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300"
              }`}
            >
              {statusLabels[s]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function useFollowUp(task: Task | undefined, status: Status) {
  const [followUp, setFollowUp] = useState(task?.followUp ?? "");
  const [waitingFor, setWaitingFor] = useState(task?.waitingFor ?? "");
  const [followUpNote, setFollowUpNote] = useState(task?.followUpNote ?? "");
  const input = "mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-2";
  return { values: { followUp, waitingFor, followUpNote }, fields: status === "waiting" && (
    <div className="mt-4 grid gap-3 text-xs text-slate-600 sm:grid-cols-2">
      <label>下次跟进日期<input className={input} type="date" value={followUp} onChange={e => setFollowUp(e.target.value)} /></label>
      <label>等待对象<input className={input} value={waitingFor} onChange={e => setWaitingFor(e.target.value)} /></label>
      <label className="sm:col-span-2">跟进备注<textarea className={input} value={followUpNote} onChange={e => setFollowUpNote(e.target.value)} /></label>
    </div>
  ) };
}

// ── Create Task Modal ─────────────────────────────────────────────────
function CreateTaskModal({ onClose, onCreate, day }: {
  onClose: () => void;
  day: string;
  onCreate: (task: Omit<Task, "id" | "createdAt"> & { files: Blob[] }) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [category, setCategory] = useState<Category>("Work");
  const [status, setStatus] = useState<Status>("todo");
  const plan = usePlan({ start: day, images: [] });
  const followUp = useFollowUp(undefined, status);
  const [titleError, setTitleError] = useState(false);
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { requestAnimationFrame(() => setVisible(true)); }, []);

  function close() {
    if (submitting) return;
    setVisible(false);
    setTimeout(onClose, 180);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (plan.blocked) return;
    if (!title.trim()) { setTitleError(true); return; }
    if (submitting) return;
    setSubmitting(true);
    const saved = await onCreate({ title: title.trim(), description: description.trim(), priority, category, status, ...plan.draft, ...followUp.values });
    setSubmitting(false);
    if (saved) close();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        background: `rgba(15,20,40,${visible ? 0.35 : 0})`,
        backdropFilter: "blur(4px)",
        transition: "background 0.18s ease",
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-[560px] mx-4 max-h-[92dvh] overflow-y-auto"
        style={{
          boxShadow: "0 24px 60px rgba(99,102,241,0.12), 0 4px 16px rgba(0,0,0,0.08)",
          transform: visible ? "translateY(0) scale(1)" : "translateY(12px) scale(0.97)",
          opacity: visible ? 1 : 0,
          transition: "transform 0.18s ease, opacity 0.18s ease",
        }}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-800">新建任务</h2>
            <p className="text-xs text-slate-400 mt-0.5">将任务添加到你的看板</p>
          </div>
          <button onClick={close} className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
            <IconX />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-6 py-5">
          <fieldset disabled={submitting} className="min-w-0">
            <TaskFormFields
            title={title} setTitle={(v) => { setTitle(v); if (v.trim()) setTitleError(false); }}
            description={description} setDescription={setDescription}
            priority={priority} setPriority={setPriority}
            category={category} setCategory={setCategory}
            status={status} setStatus={setStatus}
            titleError={titleError}
          />
            {plan.fields}
            {followUp.fields}
            </fieldset>
          <div className="flex gap-2 mt-5">
            <button type="button" onClick={close} className="flex-1 py-2.5 text-[13px] font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors">取消</button>
            <button type="submit" disabled={submitting || plan.blocked} className="flex-1 py-2.5 text-[13px] font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 active:scale-[0.98] transition-all shadow-sm shadow-indigo-200 disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "正在创建…" : "创建任务"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Edit Task Modal ───────────────────────────────────────────────────
function EditTaskModal({ task, onClose, onSave, onDelete, onArchive }: {
  task: Task;
  onClose: () => void;
  onSave: (updated: Task & { files: Blob[] }) => Promise<boolean>;
  onArchive: (id: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [category, setCategory] = useState<Category>(task.category);
  const [status, setStatus] = useState<Status>(task.status);
  const plan = usePlan(task);
  const followUp = useFollowUp(task, status);
  const [titleError, setTitleError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { requestAnimationFrame(() => setVisible(true)); }, []);

  function close() {
    if (submitting) return;
    setVisible(false);
    setTimeout(onClose, 180);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (plan.blocked) return;
    if (!title.trim()) { setTitleError(true); return; }
    if (submitting) return;
    setSubmitting(true);
    const saved = await onSave({ ...task, title: title.trim(), description: description.trim(), priority, category, status, ...plan.draft, ...followUp.values });
    setSubmitting(false);
    if (saved) close();
  }

  async function handleDelete() {
    if (submitting) return;
    setSubmitting(true);
    const deleted = await onDelete(task.id);
    setSubmitting(false);
    if (deleted) close();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        background: `rgba(15,20,40,${visible ? 0.35 : 0})`,
        backdropFilter: "blur(4px)",
        transition: "background 0.18s ease",
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-[560px] mx-4 max-h-[92dvh] overflow-y-auto"
        style={{
          boxShadow: "0 24px 60px rgba(99,102,241,0.12), 0 4px 16px rgba(0,0,0,0.08)",
          transform: visible ? "translateY(0) scale(1)" : "translateY(12px) scale(0.97)",
          opacity: visible ? 1 : 0,
          transition: "transform 0.18s ease, opacity 0.18s ease",
        }}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-800 flex items-center gap-2">
              <IconEdit /> 编辑任务
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">修改后立即同步到看板</p>
          </div>
          <button onClick={close} className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
            <IconX />
          </button>
        </div>

        {confirmDelete ? (
          <div className="px-6 py-6 text-center">
            <div className="w-11 h-11 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
              <span className="text-red-500"><IconTrash /></span>
            </div>
            <p className="text-[14px] font-semibold text-slate-700 mb-1">确认删除任务？</p>
            <p className="text-[12px] text-slate-400 mb-5">「{task.title}」{task.images.length ? "及附带的图片" : ""}将移入回收站，可以恢复。</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(false)} className="flex-1 py-2.5 text-[13px] font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors">取消</button>
              <button onClick={handleDelete} disabled={submitting} className="flex-1 py-2.5 text-[13px] font-semibold text-white bg-red-500 rounded-xl hover:bg-red-600 active:scale-[0.98] transition-all disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "正在删除…" : "确认删除"}</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="px-6 py-5">
            <fieldset disabled={submitting} className="min-w-0">
            <TaskFormFields
              title={title} setTitle={(v) => { setTitle(v); if (v.trim()) setTitleError(false); }}
              description={description} setDescription={setDescription}
              priority={priority} setPriority={setPriority}
              category={category} setCategory={setCategory}
              status={status} setStatus={setStatus}
              titleError={titleError}
            />
            {plan.fields}
            {followUp.fields}
            </fieldset>
            <div className="flex items-center gap-2 mt-5">
              <button
                type="button"
                disabled={submitting} onClick={() => setConfirmDelete(true)}
                className="w-9 h-9 flex items-center justify-center rounded-xl text-red-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-200 transition-all flex-shrink-0"
                title="删除任务"
              >
                <IconTrash />
              </button>
              {task.status === "done" && <button type="button" disabled={submitting} onClick={async () => {
                setSubmitting(true);
                if (await onArchive(task.id)) close();
                setSubmitting(false);
              }} className="rounded-xl border border-indigo-100 px-3 py-2 text-xs text-indigo-600">归档</button>}
              <button type="button" onClick={close} className="flex-1 py-2.5 text-[13px] font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors">取消</button>
              <button type="submit" disabled={submitting || plan.blocked} className="flex-1 py-2.5 text-[13px] font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 active:scale-[0.98] transition-all shadow-sm shadow-indigo-200 disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "正在保存…" : "保存更改"}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ── Task Card ─────────────────────────────────────────────────────────
function TaskCard({ task, onStatusChange, onEdit, disabled, today }: {
  task: Task;
  onStatusChange: (id: string, status: Status) => void;
  onEdit: (task: Task) => void;
  today: string;
  disabled: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const isDone = task.status === "done";
  const p = priorityConfig[task.priority];

  return (
    <div
      draggable={!disabled}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
        setIsDragging(true);
      }}
      onDragEnd={() => setIsDragging(false)}
      className={`group relative bg-white border rounded-[11px] p-4 transition-all ${disabled ? "cursor-wait opacity-60" : "cursor-grab active:cursor-grabbing hover:shadow-md hover:-translate-y-0.5"} ${
        isDone ? "border-slate-100 opacity-75" : "border-slate-200/80 hover:border-indigo-200"
      } ${isDragging ? "opacity-40 scale-[0.98]" : ""}`}
      style={{ boxShadow: isDone ? "none" : "0 1px 3px rgba(0,0,0,0.04)" }}
      onClick={() => { if (!disabled) onEdit(task); }}
    >
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <h4 className={`text-[13.5px] font-semibold leading-snug flex-1 ${isDone ? "line-through text-slate-400" : "text-slate-800"}`}>
          {task.title}
        </h4>
        <div className="relative flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="w-6 h-6 flex items-center justify-center text-slate-300 hover:text-slate-500 hover:bg-slate-100 rounded-md opacity-0 group-hover:opacity-100 transition-all"
          >
            <IconDots />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-7 z-20 bg-white border border-slate-200 rounded-xl shadow-lg py-1 min-w-[160px]" style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.1)" }}>
                {statuses.map((s) => (
                  <button
                    key={s}
                    onClick={() => { onStatusChange(task.id, s); setMenuOpen(false); }}
                    className={`w-full text-left px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-slate-50 flex items-center gap-2 ${task.status === s ? "text-indigo-600" : "text-slate-600"}`}
                  >
                    {task.status === s ? <IconCheck /> : <span className="w-3.5" />}
                    {statusLabels[s]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {task.description && (
        <p className={`text-[12px] leading-relaxed mb-3 ${isDone ? "text-slate-300" : "text-slate-400"}`}>
          {task.description}
        </p>
      )}

      <PlanSummary plan={task} />
      {!isDone && deadline(task) && deadline(task)! <= today && <span className="mb-2 mr-2 inline-block rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-700">{deadline(task) === today ? "今日截止" : "已逾期"}</span>}
      {task.status === "waiting" && task.followUp && <span className="mb-2 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700">{task.followUp <= today ? "需要跟进" : "跟进"} · {task.followUp}</span>}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${p.badge} ${p.text}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${p.dot}`} />
          {p.label}
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-50 border border-slate-100 text-slate-400">
          {catLabels[task.category]}
        </span>
        {task.dueDate && !isDone && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-50 border border-slate-100 text-slate-400 ml-auto">
            {task.dueDate}
          </span>
        )}
        {isDone && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 border border-emerald-100 text-emerald-500 ml-auto">
            <IconCheck /> 已完成
          </span>
        )}
      </div>
    </div>
  );
}

// ── Kanban Column ─────────────────────────────────────────────────────
function KanbanColumn({ status, tasks, onStatusChange, onEdit, disabled, today, onArchiveAll }: {
  onArchiveAll: () => void;
  status: Status;
  tasks: Task[];
  onStatusChange: (id: string, status: Status) => void;
  onEdit: (task: Task) => void;
  today: string;
  disabled: boolean;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const accents: Record<Status, string> = { todo: "bg-slate-400", inprogress: "bg-indigo-500", waiting: "bg-amber-500", done: "bg-emerald-500" };
  const bgs: Record<Status, string> = { todo: "bg-slate-50", inprogress: "bg-indigo-50/50", waiting: "bg-amber-50/50", done: "bg-emerald-50/40" };

  return (
    <div className="flex flex-col min-w-0">
      <div className="flex items-center gap-2.5 mb-3 px-0.5">
        <span className={`w-2 h-2 rounded-full ${accents[status]}`} />
        <span className="text-[12px] font-semibold text-slate-500 tracking-widest uppercase">{statusLabels[status]}</span>
        {status === "done" && tasks.length > 0 && <button disabled={disabled} onClick={onArchiveAll} className="rounded px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-50">全部归档</button>}
        <span className="ml-auto text-[11px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-md">{tasks.length}</span>
      </div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          setIsDragOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setIsDragOver(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          const taskId = event.dataTransfer.getData("text/plain");
          setIsDragOver(false);
          if (taskId && !disabled) onStatusChange(taskId, status);
        }}
        className={`flex-1 rounded-[13px] p-2.5 min-h-[280px] transition-all ${bgs[status]} ${
          isDragOver ? "ring-2 ring-indigo-300 ring-offset-2" : ""
        }`}
      >
        <div className="space-y-2">
          {tasks.map((task) => (
            <TaskCard today={today} key={task.id} task={task} onStatusChange={onStatusChange} onEdit={onEdit} disabled={disabled} />
          ))}
          {tasks.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center mb-2.5">
                <span className="text-slate-300 text-lg">·</span>
              </div>
              <p className="text-[12px] text-slate-300 font-medium">暂无任务</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────
// Retained for Issue #6. Logged-in task rendering never calls this reader.
function loadLocalTasksForMigration(userId: string): Task[] {
  try {
    const storageKey = `${STORAGE_KEY}_${userId}`;
    const raw = localStorage.getItem(storageKey);
    if (raw) return JSON.parse(raw) as Task[];

    const legacyRaw = localStorage.getItem(STORAGE_KEY);
    if (legacyRaw) {
      const legacyTasks = JSON.parse(legacyRaw) as Task[];
      return legacyTasks;
    }
  } catch { /* ignore */ }
  return [];
}

function Dashboard({ user, onSignOut }: { user: User; onSignOut: () => Promise<void> }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);
  const [activeNav, setActiveNav] = useState<NavItem>("Today");
  const [createDay, setCreateDay] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<string | null>(null);
  const [archiveMonth, setArchiveMonth] = useState("");
  const [archiveSearch, setArchiveSearch] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type: Toast["type"]) => {
    const id = genId();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000);
  }, []);

  function dismissToast(id: string) { setToasts((prev) => prev.filter((t) => t.id !== id)); }

  const loadCloudTasks = useCallback(async (background = false) => {
    if (!background) {
      setLoadError(null);
      setLoadingTasks(true);
    }

    const { data, error } = await supabase
      .from("tasks")
      .select(TASK_COLUMNS)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      if (!background) setLoadError("任务加载失败，请检查网络后重试。");
    } else {
      setTasks((data as TaskRow[]).map(taskFromRow));
    }
    if (!background) setLoadingTasks(false);
  }, [user.id]);

  useEffect(() => { void loadCloudTasks(); }, [loadCloudTasks]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refreshClock = () => setNow(new Date());
    const timer = window.setInterval(refreshClock, 30000);
    window.addEventListener("focus", refreshClock);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshClock);
    };
  }, []);
  const today = workDate(now.toISOString());
  useEffect(() => {
    if (mutating || loadingTasks || editingTask || createDay !== null || !tasks.some(task => task.status === "todo" && task.start && task.start <= today && !task.deleted && !task.archived)) return;
    const timer = window.setTimeout(() => { void loadCloudTasks(true); }, 10000);
    return () => window.clearTimeout(timer);
  }, [tasks, today, mutating, loadingTasks, editingTask, createDay, loadCloudTasks]);

  const activeTasks = tasks.filter(t => !t.deleted && !t.archived);
  const todayTasks = activeTasks.filter(t => inToday(t, today));
  const overdueTasks = activeTasks.filter(t => t.status !== "done" && (deadline(t) ?? today) < today);
  const archivedTasks = tasks.filter(t => t.archived && !t.deleted);
  const trashedTasks = tasks.filter(t => t.deleted);
  const views: Record<NavItem, Task[]> = {
    Today: todayTasks,
    Calendar: activeTasks,
    "All Tasks": activeTasks,
    Unscheduled: activeTasks.filter(t => t.status === "todo" && !t.start),
    Overdue: overdueTasks,
    Waiting: activeTasks.filter(t => t.status === "waiting"),
    High: activeTasks.filter(t => t.priority === "High" && t.status !== "done"),
    Work: activeTasks.filter(t => t.category === "Work"),
    Personal: activeTasks.filter(t => t.category === "Personal"),
    Archive: archivedTasks,
    Trash: trashedTasks,
  };
  const totalCount = todayTasks.length;
  const completedCount = todayTasks.filter(t => t.status === "done").length;
  const inProgressCount = todayTasks.filter(t => t.status === "inprogress").length;
  const progress = totalCount ? Math.round(completedCount / totalCount * 100) : 0;
  const columns = activeNav === "Today" && !todayTasks.some(t => t.status === "todo")
    ? statuses.filter(status => status !== "todo") : statuses;

  async function persistTask(task: Omit<Task, "id" | "createdAt"> & {files: Blob[]}, original?: Task) {
    if (mutating) return false;
    setMutating(true);
    const id = original?.id ?? crypto.randomUUID();
    try {
      const uploaded = await uploadPictures(user.id, id, task.files);
      const values = {
        title: task.title, description: task.description, priority: task.priority,
        category: task.category, status: task.status, due_date: task.dueDate ?? null,
        // Keep legacy timestamps untouched when editing only other task fields.
        ...(original && original.start === task.start && original.finish === task.finish ? {} : {
          planned_start: task.start ? task.start + "T00:00:00+08:00" : null,
          planned_finish: task.finish ? task.finish + "T00:00:00+08:00" : null,
        }),
        follow_up_on: task.followUp || null, waiting_for: task.waitingFor || null, follow_up_note: task.followUpNote || null,
        image_paths: [...task.images, ...uploaded],
      };
      const query = original
        ? supabase.from("tasks").update(values).eq("id", id).eq("user_id", user.id).is("deleted_at", null).is("archived_at", null)
        : supabase.from("tasks").insert({...values, id, user_id: user.id});
      const {data, error, status} = await query.select(TASK_COLUMNS).single();
      if (error) {
        if (status >= 400 && status < 500) await removePictures(uploaded);
        addToast("保存失败，请检查网络后重试", "error");
        return false;
      }
      const saved = taskFromRow(data as TaskRow);
      setTasks(prev => original ? prev.map(t => t.id === id ? saved : t) : [saved,...prev]);
      const removed = original?.images.filter(path => !saved.images.includes(path)) ?? [];
      if (!await removePictures(removed)) addToast("任务已保存，旧图片未能清理", "error");
      else if (activeNav === "Today" && !inToday(saved,today)) addToast("已保存，可在「全部任务」中查看", "success");
      else addToast(original ? "任务已更新" : "任务已创建", "success");
      return true;
    } catch {
      addToast("图片上传或任务保存失败，请检查网络后重试", "error");
      return false;
    } finally { setMutating(false); }
  }

  async function changeVisibility(ids: string[], action: "archive" | "trash" | "restore") {
    if (mutating || !ids.length) return false;
    setMutating(true);
    try {
      const stamp = new Date().toISOString();
      const patch = action === "archive" ? { archived_at: stamp }
        : action === "trash" ? { deleted_at: stamp }
        : activeNav === "Trash" ? { deleted_at: null } : { archived_at: null };
      let query = supabase.from("tasks").update(patch).eq("user_id", user.id).in("id", ids);
      if (action === "archive") query = query.eq("status", "done").is("deleted_at", null).is("archived_at", null);
      const { data, error } = await query.select(TASK_COLUMNS);
      if (error || !data?.length) throw error ?? new Error("Task changed");
      const updated = new Map((data as TaskRow[]).map(row => [row.id, taskFromRow(row)]));
      setTasks(prev => prev.map(task => updated.get(task.id) ?? task));
      setEditingTask(null);
      addToast(action === "archive" ? "已归档" : action === "trash" ? "已移入回收站" : "任务已恢复", "update");
      return true;
    } catch {
      addToast("操作失败，请刷新后重试", "error");
      return false;
    } finally {
      setMutating(false);
    }
  }

  async function handleStatusChange(id: string, status: Status) {
    const task = tasks.find((item) => item.id === id);
    if (!task || task.status === status || mutating) return;
    setMutating(true);
    const { data, error } = await supabase.from("tasks").update({ status })
      .eq("id", id).eq("user_id", user.id).is("deleted_at", null).is("archived_at", null)
      .select(TASK_COLUMNS).single();
    setMutating(false);
    if (error) {
      addToast("状态更新失败，任务未移动", "error");
      return;
    }
    const saved = taskFromRow(data as TaskRow);
    setTasks((prev) => prev.map((t) => (t.id === id ? saved : t)));
    const label = statusLabels[saved.status];
    addToast(`已移至「${label}」`, "update");
  }

  const navItems: { label: NavItem; display: string; icon: React.ReactNode }[] = [
    { label: "Today", display: "今天", icon: <IconToday /> },
    { label: "Unscheduled", display: "待安排", icon: <IconAll /> },
    { label: "Calendar", display: "月度日历", icon: <IconToday /> },
    { label: "Overdue", display: "已逾期", icon: <IconBell /> },
    { label: "Waiting", display: "待确认", icon: <IconInfo /> },
    { label: "High", display: "高优先级", icon: <IconCheckCircle /> },
    { label: "All Tasks", display: "全部任务", icon: <IconAll /> },
    { label: "Work", display: "工作", icon: <IconWork /> },
    { label: "Personal", display: "个人", icon: <IconPersonal /> },
    { label: "Archive", display: "已归档", icon: <IconCheck /> },
    { label: "Trash", display: "回收站", icon: <IconTrash /> },
  ];

  return (
    <div
      className="flex h-full overflow-hidden"
      style={{ background: "#f3f4f8", fontFamily: '"PingFang SC", "苹方", "PingFang TC", "Microsoft YaHei", "微软雅黑", system-ui, sans-serif' }}
    >
      {/* Sidebar */}
      <aside className="flex flex-col flex-shrink-0 h-full" style={{ width: "232px", background: "white", borderRight: "1px solid #e8eaf0" }}>
        <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ background: "linear-gradient(135deg, #6366f1 0%, #818cf8 100%)" }}>
            <IconFocus />
          </div>
          <span className="text-[15px] font-bold text-slate-800 tracking-tight">FocusFlow</span>
        </div>

        <div className="mx-4 h-px bg-slate-100 mb-4" />

        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          <p className="text-[10px] font-semibold text-slate-400 tracking-widest uppercase px-2.5 mb-2">视图</p>
          {navItems.map(({ label, display, icon }) => {
            const isActive = activeNav === label;
            const count = views[label].length;
            return (
              <button
                key={label}
                onClick={() => setActiveNav(label)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] font-medium transition-all text-left ${
                  isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className={isActive ? "text-indigo-500" : "text-slate-400"}>{icon}</span>
                {display}
                <span className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isActive ? "bg-indigo-100 text-indigo-600" : "bg-slate-100 text-slate-400"}`}>
                  {label === "Calendar" ? "" : count}
                </span>
              </button>
            );
          })}

          <div className="h-px bg-slate-100 my-3" />

          <div className="px-2.5 py-3">
            <p className="text-[10px] font-semibold text-slate-400 tracking-widest uppercase mb-2.5">今日进度</p>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-[11px] font-semibold text-slate-500">{progress}%</span>
            </div>
            <p className="text-[11.5px] text-slate-400">{totalCount} 项中已完成 {completedCount} 项</p>
          </div>
        </nav>

        <div className="p-4">
          <button
            onClick={() => setCreateDay(today)}
            disabled={loadingTasks || mutating}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-[13px] font-semibold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            style={{ background: "linear-gradient(135deg, #6366f1 0%, #818cf8 100%)", boxShadow: "0 2px 8px rgba(99,102,241,0.3)" }}
          >
            <IconPlus /> 新建任务
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="flex items-center justify-between px-8 py-4 flex-shrink-0">
          <div>
            <h1 className="text-[22px] font-bold text-slate-800 tracking-tight leading-none">{activeNav === "Today" ? "今天" : navItems.find(item => item.label === activeNav)?.display}</h1>
            <p className="text-[13px] text-slate-400 mt-1 font-medium">专注当下，把今天过得充实。</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[13px] font-medium text-slate-400">{now.toLocaleDateString("zh-CN", {dateStyle:"long", timeZone:"Asia/Shanghai"})}</span>
            <div className="w-px h-4 bg-slate-200" />
            <span className="hidden max-w-44 truncate text-[12px] font-medium text-slate-500 lg:block" title={user.email}>{user.email}</span>
            <button
              onClick={onSignOut}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-semibold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-600"
            >
              退出
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-8 pb-8">
          {loadError && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700" role="alert">
              <span>{loadError}</span>
              <button onClick={() => void loadCloudTasks()} className="rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold hover:bg-red-100">重试</button>
            </div>
          )}
          {/* Progress surface */}
          {activeNav === "Today" && <div className="rounded-2xl mb-6 p-5" style={{ background: "white", border: "1px solid #e8eaf0", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <p className="text-[13px] font-semibold text-slate-700">今日进度</p>
                <p className="text-[12px] text-slate-400 mt-0.5">共 {totalCount} 项任务，已完成 {completedCount} 项</p>
              </div>
              <span className="text-[28px] font-bold tracking-tight leading-none" style={{ color: "#6366f1" }}>{progress}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden mb-4">
              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${progress}%`, background: "linear-gradient(90deg, #6366f1 0%, #818cf8 100%)" }} />
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                <span className="text-[12px] text-slate-500 font-medium"><span className="text-slate-700 font-semibold">{totalCount}</span> 项任务</span>
              </div>
              <div className="w-px h-3 bg-slate-100" />
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                <span className="text-[12px] text-slate-500 font-medium"><span className="text-slate-700 font-semibold">{inProgressCount}</span> 进行中</span>
              </div>
              <div className="w-px h-3 bg-slate-100" />
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span className="text-[12px] text-slate-500 font-medium"><span className="text-slate-700 font-semibold">{completedCount}</span> 已完成</span>
              </div>
            </div>
          </div>}

          {/* Kanban */}
          {loadingTasks ? (
            <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white" role="status" aria-live="polite">
              <div className="flex flex-col items-center gap-3 text-[13px] font-medium text-slate-500">
                <span className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                正在加载云端任务…
              </div>
            </div>
          ) : activeNav === "Calendar" ? (
            <TaskCalendar tasks={activeTasks} today={today} onEdit={setEditingTask} onCreate={setCreateDay} />
          ) : activeNav === "Archive" || activeNav === "Trash" ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              {activeNav === "Archive" && <div className="mb-4 flex flex-wrap gap-2 text-xs">
                <input type="search" aria-label="搜索已归档任务" placeholder="搜索任务" className="rounded-lg border border-slate-200 p-2" value={archiveSearch} onChange={e => setArchiveSearch(e.target.value)} />
                <input type="month" aria-label="实际完成月份" className="rounded-lg border border-slate-200 p-2" value={archiveMonth} onChange={e => setArchiveMonth(e.target.value)} />
                {archiveMonth && <button onClick={() => setArchiveMonth("")} className="text-indigo-600">清除月份</button>}
              </div>}
              {views[activeNav].filter(task => activeNav === "Trash" ||
                ((!archiveMonth || task.completed?.startsWith(archiveMonth)) &&
                 (task.title + " " + task.description).toLowerCase().includes(archiveSearch.trim().toLowerCase()))).map(task => (
                <article key={task.id} className="flex items-start gap-4 border-b border-slate-100 py-3 last:border-0">
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-sm font-semibold text-slate-700">
                      <button className="text-left hover:text-indigo-600" aria-expanded={historyOpen === task.id} onClick={() => setHistoryOpen(historyOpen === task.id ? null : task.id)}>{task.title}</button>
                    </h3>
                    {task.description && <p className="my-1 break-words text-xs text-slate-500">{task.description}</p>}
                    <PlanSummary plan={task} />
                    {historyOpen === task.id && <div className="my-2 space-y-2 text-xs text-slate-600">
                      <p>{statusLabels[task.status]} · {catLabels[task.category]} · {priorityConfig[task.priority].label}优先级</p>
                      {task.followUp && <p>跟进日期 {task.followUp}</p>}
                      {task.waitingFor && <p>等待 {task.waitingFor}</p>}
                      {task.followUpNote && <p>{task.followUpNote}</p>}
                      <div className="flex flex-wrap gap-2">{task.images.map(path => <Picture key={path} source={path} />)}</div>
                    </div>}
                    <p className="text-xs text-slate-500">{task.deleted ? "删除于 " + workDate(task.deleted) : task.completed ? "完成于 " + task.completed : "完成日期未记录"}</p>
                  </div>
                  <button disabled={mutating} onClick={() => void changeVisibility([task.id], "restore")} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-700">恢复</button>
                </article>
              ))}
              {!views[activeNav].length && <p className="text-sm text-slate-500">暂无任务</p>}
            </div>
          ) : (
            <div className={"grid grid-cols-1 gap-5 lg:grid-cols-2 " + (columns.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
              {columns.map(status => {
                const items = views[activeNav].filter(task => task.status === status);
                return <KanbanColumn key={status} status={status} tasks={items} today={today}
                  onStatusChange={handleStatusChange} onEdit={setEditingTask} disabled={mutating}
                  onArchiveAll={() => void changeVisibility(items.map(task => task.id), "archive")} />;
              })}
            </div>
          )}
        </div>
      </main>

      {/* Modals */}
      {createDay !== null && <CreateTaskModal day={createDay} onClose={() => setCreateDay(null)} onCreate={task => persistTask(task)} />}
      {editingTask && <EditTaskModal task={editingTask} onClose={() => setEditingTask(null)} onSave={task => persistTask(task, editingTask)} onDelete={id => changeVisibility([id], "trash")} onArchive={id => changeVisibility([id], "archive")} />}

      {/* Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <style>{`
        @keyframes slideUp {
          from { transform: translateY(8px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

function SessionLoading() {
  return (
    <div className="flex min-h-full items-center justify-center bg-slate-50" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3 text-sm font-medium text-slate-500">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
        正在恢复登录状态…
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error("Unable to restore Supabase session", error);
      setSession(data.session);
      setInitializing(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setInitializing(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();
    if (error) console.error("Unable to sign out", error);
  }

  if (initializing) return <SessionLoading />;
  if (!session?.user) return <AuthPage />;
  return <Dashboard key={session.user.id} user={session.user} onSignOut={handleSignOut} />;
}
