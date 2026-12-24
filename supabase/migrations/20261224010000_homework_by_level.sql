-- Homework follows the subjects a student takes at each level. Before this, a
-- student on two levels (A2 Business with AS Accounting) was also shown A2
-- Accounting homework, because level and subject were checked separately.
-- Each student's choice per level is kept on their sign-in account
-- (app_metadata.levels: level id to subject ids). No choice saved for a level
-- means all of their subjects, as in site/lib/levels.ts.
-- Hand-ins need no change: their rule already looks the homework up through this one.
create or replace function public.student_takes_homework(
  p_cohort_id  uuid,
  p_class_id   uuid,
  p_subject_id uuid
) returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    public.student_can_access_note_assignment(p_cohort_id, p_class_id, p_subject_id)
    and coalesce((
      select case
        when p_class_id is null or p_subject_id is null then true
        when jsonb_typeof(u.raw_app_meta_data #> array['levels', p_class_id::text]) is distinct from 'array' then true
        when u.raw_app_meta_data #> array['levels', p_class_id::text] = '[]'::jsonb then true
        else (u.raw_app_meta_data #> array['levels', p_class_id::text]) ? p_subject_id::text
      end
      from auth.users u
      where u.id = auth.uid()
    ), true);
$$;
revoke execute on function public.student_takes_homework(uuid, uuid, uuid) from public, anon;
grant execute on function public.student_takes_homework(uuid, uuid, uuid) to authenticated;

drop policy if exists assignments_read on public.assignments;
create policy assignments_read on public.assignments for select to authenticated
  using (public.is_admin() or public.student_takes_homework(cohort_id, class_id, subject_id));

-- To undo:
-- drop policy if exists assignments_read on public.assignments;
-- create policy assignments_read on public.assignments for select to authenticated
--   using (public.is_admin() or public.student_can_access_note_assignment(cohort_id, class_id, subject_id));
