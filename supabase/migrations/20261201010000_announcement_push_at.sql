-- A notice Hamza posts at night with "Also send to their phones" waits for the
-- morning instead of never reaching phones (quiet hours are 10 pm to 8 am,
-- Pakistan time). push_at is when the morning run should send it; it is
-- cleared once sent. Null for every notice that isn't waiting.
alter table public.announcements add column if not exists push_at timestamptz;
create index if not exists announcements_push_at_idx on public.announcements (push_at) where push_at is not null;
