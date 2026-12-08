-- Local development only. This file is not a migration and must not be run against production.
-- It expects the application's Supabase schema and the six referenced event categories to exist.

begin;

do $seed$
declare
  missing_categories text;
begin
  select string_agg(required.slug, ', ')
  into missing_categories
  from (values
    ('music-concerts'),
    ('festivals'),
    ('arts-culture'),
    ('nightlife'),
    ('sports'),
    ('conferences')
  ) as required(slug)
  where not exists (
    select 1
    from public.event_categories category
    where category.slug = required.slug
  );

  if missing_categories is not null then
    raise exception 'Missing event categories required by local seed: %', missing_categories;
  end if;
end;
$seed$;

insert into public.organizers (
  id,
  display_name,
  legal_name,
  slug,
  organizer_type,
  contact_email,
  contact_phone,
  description,
  is_verified,
  is_active
)
values (
  'f0000000-0000-4000-8000-000000000001',
  'NyasaTickets Local Demo Organizer',
  'NyasaTickets Local Demo Organizer',
  'nyasatickets-local-demo',
  'company',
  'demo@example.invalid',
  '+265000000000',
  'Synthetic organizer record used only for local development seed data.',
  true,
  true
)
on conflict (id) do update set
  display_name = excluded.display_name,
  legal_name = excluded.legal_name,
  slug = excluded.slug,
  organizer_type = excluded.organizer_type,
  contact_email = excluded.contact_email,
  contact_phone = excluded.contact_phone,
  description = excluded.description,
  is_verified = excluded.is_verified,
  is_active = excluded.is_active;

insert into public.venues (id, organizer_id, name, address, city, country, capacity)
values
  ('10000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'Lilongwe Demo Hall', 'Area 3', 'Lilongwe', 'Malawi', 1500),
  ('10000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'Blantyre Demo Grounds', 'Mandala', 'Blantyre', 'Malawi', 2500),
  ('10000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001', 'Salima Lakeside Demo Venue', 'Senga Bay', 'Salima', 'Malawi', 1800),
  ('10000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000001', 'Mzuzu Demo Grounds', 'Mzuzu City Centre', 'Mzuzu', 'Malawi', 1200)
on conflict (id) do update set
  organizer_id = excluded.organizer_id,
  name = excluded.name,
  address = excluded.address,
  city = excluded.city,
  country = excluded.country,
  capacity = excluded.capacity;

with seed_events (
  seed_number,
  slug,
  title,
  category_slug,
  venue_id,
  short_description,
  description,
  cover_image_path,
  days_ahead,
  start_hour
) as (
  values
    (1, 'local-demo-sound-of-the-city', '[DEMO] Sound of the City', 'music-concerts', '10000000-0000-4000-8000-000000000002'::uuid, 'A sample live music night in Blantyre.', 'Local-only sample event for testing event discovery, details, and checkout.', null, 14, 18),
    (2, 'local-demo-lakefront-culture-day', '[DEMO] Lakefront Culture Day', 'festivals', '10000000-0000-4000-8000-000000000003'::uuid, 'A sample celebration of lakeshore culture.', 'Local-only sample festival with a full day of performances and community activities.', null, 21, 10),
    (3, 'local-demo-stories-on-stage', '[DEMO] Stories on Stage', 'arts-culture', '10000000-0000-4000-8000-000000000001'::uuid, 'A sample evening of theatre and spoken word.', 'Local-only sample theatre event for testing category browsing and ticket selection.', null, 28, 19),
    (4, 'local-demo-blantyre-after-dark', '[DEMO] Blantyre After Dark', 'nightlife', '10000000-0000-4000-8000-000000000002'::uuid, 'A sample late-night DJ showcase.', 'Local-only sample nightlife event with general and VIP ticket options.', null, 35, 20),
    (5, 'local-demo-city-run', '[DEMO] City Run and Wellness Day', 'sports', '10000000-0000-4000-8000-000000000001'::uuid, 'A sample community run and outdoor fitness event.', 'Local-only sample sports event for testing event details and ticket availability.', null, 42, 7),
    (6, 'local-demo-small-business-forum', '[DEMO] Small Business Forum', 'conferences', '10000000-0000-4000-8000-000000000001'::uuid, 'A sample networking day for local entrepreneurs.', 'Local-only sample conference for testing search, category filters, and checkout.', null, 49, 9),
    (7, 'local-demo-acoustic-by-the-lake', '[DEMO] Acoustic by the Lake', 'music-concerts', '10000000-0000-4000-8000-000000000003'::uuid, 'A sample sunset acoustic concert.', 'Local-only sample music event with multiple ticket tiers.', null, 56, 17),
    (8, 'local-demo-harvest-and-heritage', '[DEMO] Harvest and Heritage Festival', 'festivals', '10000000-0000-4000-8000-000000000003'::uuid, 'A sample festival of food, dance, and heritage.', 'Local-only sample festival for testing category coverage and ticket inventory.', null, 63, 11),
    (9, 'local-demo-lilongwe-stage-night', '[DEMO] Lilongwe Stage Night', 'arts-culture', '10000000-0000-4000-8000-000000000001'::uuid, 'A sample theatre and dance showcase.', 'Local-only sample performance event for testing event cards and details.', null, 70, 18),
    (10, 'local-demo-lilongwe-dance-session', '[DEMO] Lilongwe Dance Session', 'nightlife', '10000000-0000-4000-8000-000000000001'::uuid, 'A sample dance night with local DJs.', 'Local-only sample nightlife event for testing the full discovery-to-checkout flow.', null, 77, 19),
    (11, 'local-demo-blantyre-music-night', '[DEMO] Blantyre Music Night', 'music-concerts', '10000000-0000-4000-8000-000000000002'::uuid, 'A sample live music event in Blantyre.', 'Local-only music event using the supplied Blantyre event photo.', 'https://ozykoejzeozdlqsyuuqv.supabase.co/storage/v1/object/public/event-images/10.jpg', 84, 18),
    (12, 'local-demo-lilongwe-music-live', '[DEMO] Lilongwe Music Live', 'music-concerts', '10000000-0000-4000-8000-000000000001'::uuid, 'A sample live music event in Lilongwe.', 'Local-only music event using the supplied Lilongwe event photo.', 'https://ozykoejzeozdlqsyuuqv.supabase.co/storage/v1/object/public/event-images/11.jpg', 91, 18),
    (13, 'local-demo-mzuzu-music-sessions', '[DEMO] Mzuzu Music Sessions', 'music-concerts', '10000000-0000-4000-8000-000000000004'::uuid, 'A sample live music event in Mzuzu.', 'Local-only music event using the supplied Mzuzu event photo.', 'https://ozykoejzeozdlqsyuuqv.supabase.co/storage/v1/object/public/event-images/111.jpg', 98, 18)
),
resolved_events as (
  select
    seed_events.*,
    category.id as category_id,
    (
      (
        (now() at time zone 'Africa/Blantyre')::date + seed_events.days_ahead
      )::timestamp
      + make_interval(hours => seed_events.start_hour)
    ) at time zone 'Africa/Blantyre' as starts_at
  from seed_events
  join public.event_categories category on category.slug = seed_events.category_slug
)
insert into public.events (
  id,
  organizer_id,
  category_id,
  venue_id,
  title,
  slug,
  short_description,
  description,
  cover_image_path,
  event_type,
  starts_at,
  ends_at,
  timezone,
  doors_open_at,
  status,
  approved_at,
  approved_by,
  published_at,
  created_by
)
select
  ('20000000-0000-4000-8000-' || lpad(seed_number::text, 12, '0'))::uuid,
  'f0000000-0000-4000-8000-000000000001'::uuid,
  category_id,
  venue_id,
  title,
  slug,
  short_description,
  description,
  cover_image_path,
  'physical',
  starts_at,
  starts_at + interval '4 hours',
  'Africa/Blantyre',
  starts_at - interval '1 hour',
  'published',
  now(),
  'c8749d9b-4f8c-48fa-9ca2-80f0574022a7'::uuid,
  now(),
  'c8749d9b-4f8c-48fa-9ca2-80f0574022a7'::uuid
from resolved_events
on conflict (id) do update set
  organizer_id = excluded.organizer_id,
  category_id = excluded.category_id,
  venue_id = excluded.venue_id,
  title = excluded.title,
  slug = excluded.slug,
  short_description = excluded.short_description,
  description = excluded.description,
  cover_image_path = excluded.cover_image_path,
  event_type = excluded.event_type,
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at,
  timezone = excluded.timezone,
  doors_open_at = excluded.doors_open_at,
  status = excluded.status,
  approved_at = excluded.approved_at,
  approved_by = excluded.approved_by,
  published_at = excluded.published_at,
  created_by = excluded.created_by;

with seed_tiers (event_number, tier_number, name, description, price, quantity_total) as (
  values
    (1, 1, 'General', 'Standard admission.', 12000, 300),
    (1, 2, 'VIP', 'Priority entry and reserved viewing area.', 25000, 60),
    (2, 1, 'General', 'Standard festival admission.', 10000, 500),
    (2, 2, 'VIP', 'Reserved lakeside area.', 30000, 80),
    (3, 1, 'General', 'Standard theatre seating.', 8000, 250),
    (3, 2, 'Premium', 'Front-row theatre seating.', 15000, 50),
    (4, 1, 'General', 'Standard entry.', 10000, 400),
    (4, 2, 'VIP', 'Priority entry and lounge access.', 30000, 75),
    (5, 1, 'General', 'Standard participant entry.', 5000, 700),
    (5, 2, 'Supporter', 'Participant entry and event shirt.', 12000, 100),
    (6, 1, 'General', 'Standard forum access.', 15000, 300),
    (6, 2, 'Business', 'Forum access and networking lunch.', 30000, 80),
    (7, 1, 'General', 'Standard concert admission.', 12000, 350),
    (7, 2, 'VIP', 'Reserved lakeside seating.', 28000, 70),
    (8, 1, 'General', 'Standard festival admission.', 10000, 500),
    (8, 2, 'VIP', 'Priority access and reserved seating.', 25000, 90),
    (9, 1, 'General', 'Standard performance seating.', 8000, 220),
    (9, 2, 'Premium', 'Front-row seating.', 15000, 45),
    (10, 1, 'General', 'Standard entry.', 10000, 400),
    (10, 2, 'VIP', 'Priority entry and reserved area.', 25000, 80),
    (11, 1, 'General', 'Standard admission.', 12000, 300),
    (11, 2, 'VIP', 'Priority entry and reserved viewing area.', 25000, 60),
    (12, 1, 'General', 'Standard admission.', 10000, 350),
    (12, 2, 'VIP', 'Priority entry and reserved viewing area.', 22000, 70),
    (13, 1, 'General', 'Standard admission.', 9000, 300),
    (13, 2, 'VIP', 'Priority entry and reserved viewing area.', 20000, 50)
)
insert into public.event_ticket_types (
  id,
  event_id,
  name,
  description,
  price,
  quantity_total,
  quantity_sold,
  quantity_reserved,
  min_per_order,
  max_per_order,
  sales_start_at,
  sales_end_at,
  is_active
)
select
  (
    '30000000-0000-4000-8000-'
    || lpad((seed_tiers.event_number * 2 - 2 + seed_tiers.tier_number)::text, 12, '0')
  )::uuid,
  ('20000000-0000-4000-8000-' || lpad(seed_tiers.event_number::text, 12, '0'))::uuid,
  seed_tiers.name,
  seed_tiers.description,
  seed_tiers.price,
  seed_tiers.quantity_total,
  0,
  0,
  1,
  8,
  now(),
  event.starts_at - interval '1 hour',
  true
from seed_tiers
join public.events event
  on event.id = ('20000000-0000-4000-8000-' || lpad(seed_tiers.event_number::text, 12, '0'))::uuid
on conflict (id) do update set
  event_id = excluded.event_id,
  name = excluded.name,
  description = excluded.description,
  price = excluded.price,
  quantity_total = excluded.quantity_total,
  quantity_sold = excluded.quantity_sold,
  quantity_reserved = excluded.quantity_reserved,
  min_per_order = excluded.min_per_order,
  max_per_order = excluded.max_per_order,
  sales_start_at = excluded.sales_start_at,
  sales_end_at = excluded.sales_end_at,
  is_active = excluded.is_active;

commit;
