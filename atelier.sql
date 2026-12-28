create table public.academy_works(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null check(length(trim(title)) between 1 and 140),
 kind text not null check(kind in ('文章','图解','设计','工具','其他')),
 phase text not null check(phase in ('灵感','制作中','待修改','已完成','已归档')),
 research_id uuid references public.academy_research(id) on delete set null,
 brief text not null default '' check(length(brief)<=4000),
 next_step text not null default '' check(length(next_step)<=1000),
 resources text not null default '' check(length(resources)<=12000),
 outcome text not null default '' check(length(outcome)<=12000),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 unique(user_id,title)
);
alter table public.academy_works enable row level security;
revoke all on public.academy_works from public,anon,authenticated;
grant select on public.academy_works to authenticated;
grant insert(title,kind,phase,research_id,brief,next_step,resources,outcome),
 update(title,kind,phase,research_id,brief,next_step,resources,outcome) on public.academy_works to authenticated;
create policy work_owner on public.academy_works for all to authenticated
using(user_id=(select auth.uid()))
with check(user_id=(select auth.uid()) and (research_id is null or exists(
 select 1 from public.academy_research r where r.id=research_id and r.user_id=(select auth.uid())
)));
create trigger work_revision before update on public.academy_works for each row execute function public.academy_stamp();
