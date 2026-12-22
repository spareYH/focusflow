begin;
alter table public.tasks
  add column planned_start timestamptz,
  add column planned_finish timestamptz,
  add column image_paths text[] not null default '{}',
  add constraint task_plan_order check (planned_start <= planned_finish),
  add constraint task_picture_count check (cardinality(image_paths) <= 5);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('task-images','task-images',false,1048576,array['image/webp','image/jpeg']);

create policy task_image_read on storage.objects for select to authenticated
using (bucket_id='task-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy task_image_add on storage.objects for insert to authenticated
with check (bucket_id='task-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy task_image_remove on storage.objects for delete to authenticated
using (bucket_id='task-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
commit;
