with ranked_applications as (
  select
    id,
    first_value(id) over (
      partition by applicant_id
      order by
        case status::text
          when 'approved' then 0
          when 'under_review' then 1
          when 'submitted' then 2
          when 'rejected' then 3
          else 4
        end,
        updated_at desc,
        created_at desc,
        id
    ) as retained_id
  from public.organizer_applications
),
duplicate_applications as (
  select id as duplicate_id, retained_id
  from ranked_applications
  where id <> retained_id
)
update public.organizer_documents as documents
set application_id = duplicates.retained_id
from duplicate_applications as duplicates
where documents.application_id = duplicates.duplicate_id;

with ranked_applications as (
  select
    id,
    first_value(id) over (
      partition by applicant_id
      order by
        case status::text
          when 'approved' then 0
          when 'under_review' then 1
          when 'submitted' then 2
          when 'rejected' then 3
          else 4
        end,
        updated_at desc,
        created_at desc,
        id
    ) as retained_id
  from public.organizer_applications
),
duplicate_applications as (
  select id as duplicate_id, retained_id
  from ranked_applications
  where id <> retained_id
)
update public.organizer_application_reviews as reviews
set application_id = duplicates.retained_id
from duplicate_applications as duplicates
where reviews.application_id = duplicates.duplicate_id;

with ranked_applications as (
  select
    id,
    first_value(id) over (
      partition by applicant_id
      order by
        case status::text
          when 'approved' then 0
          when 'under_review' then 1
          when 'submitted' then 2
          when 'rejected' then 3
          else 4
        end,
        updated_at desc,
        created_at desc,
        id
    ) as retained_id
  from public.organizer_applications
),
duplicate_applications as (
  select id as duplicate_id, retained_id
  from ranked_applications
  where id <> retained_id
)
delete from public.organizer_applications as applications
using duplicate_applications as duplicates
where applications.id = duplicates.duplicate_id;

create unique index if not exists organizer_applications_applicant_id_key
  on public.organizer_applications (applicant_id);

alter table public.organizer_applications
  add column if not exists submitted_at timestamp with time zone;

update public.organizer_applications
set submitted_at = created_at
where submitted_at is null;

alter table public.organizer_applications
  alter column submitted_at set default now(),
  alter column submitted_at set not null;

alter table public.organizer_documents
  drop constraint if exists organizer_documents_document_type_check;

alter table public.organizer_documents
  add constraint organizer_documents_document_type_check
  check (
    document_type = any (
      array[
        'national_id'::text,
        'business_registration'::text,
        'proof_of_address'::text,
        'authorization_letter'::text,
        'other'::text,
        'passport'::text,
        'driving_license'::text
      ]
    )
  );

drop policy if exists "Applicants can read own organizer applications"
  on public.organizer_applications;
drop policy if exists "Applicants can submit own organizer applications"
  on public.organizer_applications;
drop policy if exists "Applicants can resubmit organizer applications"
  on public.organizer_applications;

grant update on table public.organizer_applications to authenticated;

create policy "Applicants can resubmit organizer applications"
on public.organizer_applications
for update
to authenticated
using (
  applicant_id = auth.uid()
  and status::text in ('submitted', 'rejected')
)
with check (
  applicant_id = auth.uid()
  and status::text = 'submitted'
  and reviewed_by is null
  and reviewed_at is null
  and admin_notes is null
);
