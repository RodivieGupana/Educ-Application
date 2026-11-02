create extension if not exists pgcrypto;

do $$ begin create type learning_mode as enum ('A', 'B', 'C'); exception when duplicate_object then null; end $$;
do $$ begin create type publication_status as enum ('draft', 'approved', 'published', 'archived'); exception when duplicate_object then null; end $$;
do $$ begin create type assessment_kind as enum ('pretest', 'session', 'posttest'); exception when duplicate_object then null; end $$;
do $$ begin create type progress_status as enum ('not_started', 'in_progress', 'completed'); exception when duplicate_object then null; end $$;
do $$ begin create type media_kind as enum ('audio', 'video', 'caption', 'pronunciation', 'image'); exception when duplicate_object then null; end $$;

alter table users add column if not exists research_id text unique;
alter table users add column if not exists learning_mode learning_mode;

create sequence if not exists research_id_seq start 1;

create or replace function assign_research_id() returns trigger language plpgsql as $$
begin
  if new.role = 'student' and new.research_id is null then
    new.research_id := 'SCI-' || lpad(nextval('research_id_seq')::text, 4, '0');
  end if;
  return new;
end $$;

drop trigger if exists users_assign_research_id on users;
create trigger users_assign_research_id before insert or update of role on users
for each row execute function assign_research_id();

update users set research_id = 'SCI-' || lpad(nextval('research_id_seq')::text, 4, '0')
where role = 'student' and research_id is null;

create table if not exists mode_assignment_audit (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references users(id) on delete cascade,
  previous_mode learning_mode,
  assigned_mode learning_mode not null,
  assigned_by uuid not null references users(id),
  reason text,
  assigned_at timestamptz not null default now()
);

create table if not exists content_versions (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_file text not null,
  source_version text not null,
  checksum text,
  status publication_status not null default 'draft',
  approved_by uuid references users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source_name, source_version)
);

create table if not exists learning_sessions (
  id uuid primary key default gen_random_uuid(),
  session_number smallint not null unique check (session_number between 1 and 8),
  title text not null,
  objective text,
  content_version_id uuid references content_versions(id),
  status publication_status not null default 'draft'
);

create table if not exists lesson_parts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references learning_sessions(id) on delete cascade,
  mode learning_mode not null,
  part_number smallint not null,
  title text not null,
  body text,
  required boolean not null default true,
  source_locator text,
  unique (session_id, mode, part_number)
);

create table if not exists vocabulary_terms (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references learning_sessions(id) on delete cascade,
  term text not null,
  simple_meaning text not null,
  example text,
  bisaya text,
  tagalog text,
  pronunciation_asset_id uuid,
  source_locator text
);

create unique index if not exists vocabulary_session_term_idx on vocabulary_terms(session_id, lower(term));

create table if not exists story_checks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references learning_sessions(id) on delete cascade,
  position smallint not null,
  prompt text not null,
  source_locator text,
  unique (session_id, position)
);

create table if not exists assessments (
  id uuid primary key default gen_random_uuid(),
  kind assessment_kind not null,
  session_id uuid references learning_sessions(id) on delete cascade,
  title text not null,
  status publication_status not null default 'draft',
  content_version_id uuid references content_versions(id),
  approved_by uuid references users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'session' and session_id is not null) or (kind <> 'session' and session_id is null)),
  unique (kind, session_id, content_version_id)
);

delete from assessments duplicate
using assessments keeper
where duplicate.kind = keeper.kind
  and duplicate.session_id is null and keeper.session_id is null
  and duplicate.content_version_id = keeper.content_version_id
  and duplicate.created_at > keeper.created_at;

create unique index if not exists one_overall_assessment_per_version
on assessments(kind, content_version_id) where session_id is null;

create table if not exists assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references assessments(id) on delete cascade,
  position smallint not null,
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_option smallint check (correct_option between 0 and 3),
  explanation text,
  source_locator text,
  unique (assessment_id, position)
);

create table if not exists assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references users(id) on delete cascade,
  assessment_id uuid not null references assessments(id),
  official boolean not null default true,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score smallint,
  total_items smallint,
  percentage numeric(5,2),
  content_version_id uuid references content_versions(id)
);

create unique index if not exists one_official_assessment_attempt
on assessment_attempts(student_id, assessment_id) where official;

create table if not exists assessment_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references assessment_attempts(id) on delete cascade,
  question_id uuid not null references assessment_questions(id),
  selected_option smallint not null check (selected_option between 0 and 3),
  is_correct boolean,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create table if not exists session_progress (
  student_id uuid not null references users(id) on delete cascade,
  session_id uuid not null references learning_sessions(id) on delete cascade,
  status progress_status not null default 'not_started',
  started_at timestamptz,
  learning_completed_at timestamptz,
  completed_at timestamptz,
  last_part_number smallint not null default 0,
  primary key (student_id, session_id)
);

create table if not exists lesson_part_progress (
  student_id uuid not null references users(id) on delete cascade,
  lesson_part_id uuid not null references lesson_parts(id) on delete cascade,
  completed_at timestamptz not null default now(),
  playback_seconds numeric(10,2),
  primary key (student_id, lesson_part_id)
);

create table if not exists story_check_responses (
  student_id uuid not null references users(id) on delete cascade,
  story_check_id uuid not null references story_checks(id) on delete cascade,
  response_text text not null,
  submitted_at timestamptz not null default now(),
  primary key (student_id, story_check_id)
);

create table if not exists media_assets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references learning_sessions(id) on delete cascade,
  lesson_part_id uuid references lesson_parts(id) on delete cascade,
  kind media_kind not null,
  original_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  caption_path text,
  duration_seconds numeric(10,2),
  status publication_status not null default 'draft',
  uploaded_by uuid not null references users(id),
  uploaded_at timestamptz not null default now()
);

create unique index if not exists media_part_kind_idx on media_assets(lesson_part_id, kind) where lesson_part_id is not null;

alter table vocabulary_terms drop constraint if exists vocabulary_terms_pronunciation_asset_id_fkey;
alter table vocabulary_terms add constraint vocabulary_terms_pronunciation_asset_id_fkey
foreign key (pronunciation_asset_id) references media_assets(id) on delete set null;

create table if not exists saved_vocabulary (
  student_id uuid not null references users(id) on delete cascade,
  vocabulary_id uuid not null references vocabulary_terms(id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (student_id, vocabulary_id)
);

create index if not exists attempts_student_idx on assessment_attempts(student_id, submitted_at);
create index if not exists progress_student_idx on session_progress(student_id, status);
create index if not exists audit_student_idx on mode_assignment_audit(student_id, assigned_at desc);

insert into content_versions (source_name, source_file, source_version, status)
values
  ('SCISENSE sequencing and assessments', 'references/chunking.docx', '2026-10-25-import-1', 'draft'),
  ('SCISENSE Read & Explore story', 'references/storyscript.docx', '2026-10-25-import-1', 'draft')
on conflict (source_name, source_version) do nothing;

insert into learning_sessions (session_number, title, objective, status) values
  (1, 'Understanding Homeostasis', 'Explain homeostasis and its importance in maintaining a relatively stable internal environment.', 'draft'),
  (2, 'How the Body Coordinates Responses', 'Describe how receptors, the control center, and effectors work together in a body response.', 'draft'),
  (3, 'Understanding Feedback Mechanisms', 'Explain feedback mechanisms and distinguish negative feedback from positive feedback.', 'draft'),
  (4, 'Negative Feedback in Homeostasis', 'Explain how negative feedback counteracts change and supports homeostasis.', 'draft'),
  (5, 'Positive Feedback in the Body', 'Explain how positive feedback strengthens an ongoing process using childbirth as an example.', 'draft'),
  (6, 'Comparing Positive and Negative Feedback', 'Compare the effects and examples of positive and negative feedback.', 'draft'),
  (7, 'Applying Feedback Mechanisms', 'Identify feedback mechanisms in situations and justify answers using evidence.', 'draft'),
  (8, 'Integrating Homeostasis and Feedback', 'Connect homeostasis, coordinated responses, and feedback mechanisms.', 'draft')
on conflict (session_number) do update set title = excluded.title, objective = excluded.objective;
