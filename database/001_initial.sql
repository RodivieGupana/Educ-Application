create extension if not exists pgcrypto;

do $$ begin
  create type app_role as enum ('student', 'teacher');
exception when duplicate_object then null;
end $$;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  full_name text not null check (char_length(full_name) between 2 and 100),
  role app_role not null default 'student',
  grade_level text,
  section text,
  teacher_authorized boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (role = 'teacher' or teacher_authorized = false)
);

create index if not exists users_section_idx on users (grade_level, section);

-- The public API never accepts a role during registration. Authorize teachers
-- only through a trusted local database administration workflow.
