begin;

alter table public.tasks
  drop constraint tasks_status_check,
  add constraint tasks_status_check check (status in ('todo', 'inprogress', 'waiting', 'done')),
  add column completed_at timestamptz,
  add column archived_at timestamptz,
  add column deleted_at timestamptz,
  add column follow_up_on date,
  add column waiting_for text,
  add column follow_up_note text,
  add constraint tasks_archive_requires_completion check (archived_at is null or status = 'done');

-- Existing completed tasks have no recorded completion date. Leave it unknown.
create function public.apply_task_lifecycle()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'todo' and new.archived_at is null and new.deleted_at is null
    and (new.planned_start at time zone 'Asia/Shanghai')::date <= (now() at time zone 'Asia/Shanghai')::date then
    new.status := 'inprogress';
  end if;
  if new.status = 'done' then
    if tg_op = 'INSERT' then
      new.completed_at := now();
    elsif old.status <> 'done' then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger apply_task_lifecycle before insert or update on public.tasks
for each row execute function public.apply_task_lifecycle();

create index tasks_pending_start_idx on public.tasks(planned_start)
where status = 'todo' and archived_at is null and deleted_at is null;

create extension if not exists pg_cron;
select cron.schedule('focusflow-start-tasks', '*/5 * * * *', $job$
  update public.tasks set status = 'inprogress'
  where status = 'todo' and archived_at is null and deleted_at is null
    and planned_start < (date_trunc('day', now() at time zone 'Asia/Shanghai') + interval '1 day') at time zone 'Asia/Shanghai';
$job$);

-- Pick up scheduled tasks already due when this migration runs.
update public.tasks set status = 'inprogress'
where status = 'todo' and archived_at is null and deleted_at is null
  and (planned_start at time zone 'Asia/Shanghai')::date <= (now() at time zone 'Asia/Shanghai')::date;

commit;
