insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'event-images',
  'event-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'organizer-documents',
  'organizer-documents',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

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
        and role = 'admin'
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

drop policy if exists "Organizer document uploads" on storage.objects;
create policy "Organizer document uploads"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'organizer-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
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
        and role = 'admin'
    )
  )
);

drop policy if exists "Organizer document deletions" on storage.objects;
create policy "Organizer document deletions"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'organizer-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);
