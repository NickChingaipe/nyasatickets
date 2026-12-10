alter table public.organizer_applications enable row level security;

grant select, insert on table public.organizer_applications to authenticated;

drop policy if exists "Applicants can read own organizer applications"
  on public.organizer_applications;
create policy "Applicants can read own organizer applications"
on public.organizer_applications
for select
to authenticated
using (applicant_id = auth.uid());

drop policy if exists "Applicants can submit own organizer applications"
  on public.organizer_applications;
create policy "Applicants can submit own organizer applications"
on public.organizer_applications
for insert
to authenticated
with check (
  applicant_id = auth.uid()
  and status = 'submitted'::public.organizer_application_status
  and reviewed_by is null
  and reviewed_at is null
  and admin_notes is null
);
