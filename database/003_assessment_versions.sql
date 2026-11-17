-- Overall instruments are versioned. Exactly one published version per kind may
-- be exposed to students who do not already have a historical official attempt.
alter table assessments
  add column if not exists active_for_students boolean not null default false;

alter table assessment_questions
  add column if not exists source_question_number smallint
  check (source_question_number between 1 and 60);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'assessment_active_requires_published'
  ) then
    alter table assessments add constraint assessment_active_requires_published
      check (not active_for_students or (session_id is null and status = 'published'));
  end if;
end $$;

create unique index if not exists one_active_overall_assessment_per_kind
  on assessments(kind)
  where session_id is null and active_for_students;

-- Preserve the currently served behavior on existing databases. This only
-- chooses a published version when no version of that kind is active yet.
with kinds(kind) as (values ('pretest'::assessment_kind), ('posttest'::assessment_kind)),
chosen as (
  select kinds.kind, (
    select candidate.id
    from assessments candidate
    where candidate.kind = kinds.kind
      and candidate.session_id is null
      and candidate.status = 'published'
    order by candidate.approved_at desc nulls last, candidate.created_at desc
    limit 1
  ) id
  from kinds
  where not exists (
    select 1 from assessments active
    where active.kind = kinds.kind
      and active.session_id is null
      and active.active_for_students
  )
)
update assessments assessment
set active_for_students = true
from chosen
where assessment.id = chosen.id
  and chosen.id is not null;

