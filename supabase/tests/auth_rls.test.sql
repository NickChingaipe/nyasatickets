begin;

select plan(12);

select has_table('public', 'organizer_applications', 'organizer applications table exists');
select has_table('public', 'organizer_documents', 'organizer documents table exists');
select has_table('storage', 'objects', 'storage objects table exists');

select has_policy(
  'public',
  'organizer_applications',
  'Applicants can read own organizer applications',
  'applicant read policy exists'
);
select has_policy(
  'public',
  'organizer_applications',
  'Applicants can submit own organizer applications',
  'applicant insert policy exists'
);
select has_policy(
  'public',
  'organizer_applications',
  'Applicants can resubmit organizer applications',
  'applicant update policy exists'
);

select has_policy(
  'storage',
  'objects',
  'Organizer event image uploads',
  'organizer event image insert policy exists'
);
select has_policy(
  'storage',
  'objects',
  'Organizer document reads',
  'organizer document read policy exists'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-4000-8000-000000000001',
  true
);
select is(
  auth.uid(),
  '10000000-0000-4000-8000-000000000001'::uuid,
  'authenticated JWT subject resolves to auth.uid'
);

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select is(auth.uid(), null::uuid, 'anonymous JWT has no auth.uid');

select is(
  has_table_privilege('authenticated', 'public.organizer_applications', 'SELECT'),
  true,
  'authenticated role has application select grant'
);
select is(
  has_table_privilege('authenticated', 'public.organizer_applications', 'INSERT'),
  true,
  'authenticated role has application insert grant'
);

select * from finish();
rollback;
