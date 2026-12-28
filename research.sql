create table public.academy_research (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 140),
 question text not null default '' check(length(question)<=3000),
 phase text not null default '待整理' check(phase in ('待整理','研究中','暂缓','已归档')),
 next_step text not null default '' check(length(next_step)<=1000),
 chat text not null default '' check(chat='' or chat ~ '^https://chatgpt[.]com/'),
 sources text not null default '' check(length(sources)<=12000),
 findings text not null default '' check(length(findings)<=12000),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 unique(user_id,title)
);
alter table public.academy_research enable row level security;
revoke all on public.academy_research from public,anon,authenticated;
grant select on public.academy_research to authenticated;
grant insert(title,question,phase,next_step,chat,sources,findings),update(title,question,phase,next_step,chat,sources,findings) on public.academy_research to authenticated;
create policy own_research on public.academy_research for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create function public.academy_stamp() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision:=old.revision+1;
 new.updated_at:=now();
 return new;
end $$;
revoke all on function public.academy_stamp() from public,anon,authenticated;
create trigger academy_revise before update on public.academy_research for each row execute function public.academy_stamp();
