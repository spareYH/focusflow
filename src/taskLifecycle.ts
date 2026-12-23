export type Status = "todo" | "inprogress" | "waiting" | "done";
export const statusLabels: Record<Status, string> = {
  todo: "待开始", inprogress: "进行中", waiting: "待确认", done: "已完成",
};
export const statuses: Status[] = ["todo", "inprogress", "waiting", "done"];

const beijing = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
});
export function workDate(value?: string | null) {
  return value ? beijing.format(new Date(value)) : "";
}

export type Schedule = {
  start?: string;
  finish?: string;
  dueDate?: string;
  followUp?: string;
  completed?: string;
  status: Status;
};

export function deadline(task: Schedule) {
  return task.finish || task.dueDate;
}

export function inToday(task: Schedule, today: string) {
  if (task.status === "done") return task.completed === today;
  if (task.status === "inprogress") return true;
  if (task.status === "waiting" && (!task.followUp || task.followUp <= today)) return true;
  const due = deadline(task);
  return !!due && due <= today && (!task.start || task.start <= today);
}

export function onCalendar(task: Schedule, date: string) {
  const from = task.start || deadline(task);
  const to = deadline(task) || from;
  return !!(from && to && from <= date && date <= to)
    || (task.status === "waiting" && task.followUp === date)
    || task.completed === date;
}
