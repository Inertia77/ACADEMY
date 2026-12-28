create table public.academy_lab_access(
 user_id uuid primary key references auth.users on delete cascade,
 repository text not null check(repository ~ '^https://github[.]com/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$')
);
create table public.academy_experiments(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null check(length(trim(title)) between 1 and 120),
 phase text not null check(phase in ('构想','调研','方案','原型','验证','专利审查','暂缓','归档')),
 checkpoint text not null default '' check(length(checkpoint)<=500),
 next_step text not null default '' check(length(next_step)<=500),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 unique(user_id,title)
);
alter table public.academy_lab_access enable row level security;
alter table public.academy_experiments enable row level security;
revoke all on public.academy_lab_access, public.academy_experiments from public, anon, authenticated;
grant select on public.academy_lab_access, public.academy_experiments to authenticated;
grant insert(title,phase,checkpoint,next_step), update(title,phase,checkpoint,next_step) on public.academy_experiments to authenticated;
create policy lab_owner on public.academy_lab_access for select to authenticated using(user_id=(select auth.uid()));
create policy experiment_owner on public.academy_experiments for all to authenticated
 using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create trigger experiment_revision before update on public.academy_experiments for each row execute function public.academy_stamp();
