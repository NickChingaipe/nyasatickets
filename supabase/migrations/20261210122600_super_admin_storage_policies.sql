drop policy if exists "Organizer event image uploads" on storage.objects;
create policy "Organizer event image uploads"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'event-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (
    exists (
      select 1
      from public.user_roles
      where user_id = auth.uid()
        and role::text in ('admin', 'super_admin')
    )
    or exists (
      select 1
      from public.organizer_members
      where user_id = auth.uid()
        and status = 'active'
        and role in ('owner', 'admin', 'event_manager')
    )
  )
);

drop policy if exists "Organizer document reads" on storage.objects;
create policy "Organizer document reads"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'organizer-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1
      from public.user_roles
      where user_id = auth.uid()
        and role::text in ('admin', 'super_admin')
    )
  )
);
