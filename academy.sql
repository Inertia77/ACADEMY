create table public.academy_archive(
 user_id uuid primary key references auth.users on delete cascade,
 subjects jsonb not null,
 snapshot_date date not null
);
create table public.academy_evidence(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 subject text not null check(subject ~ '^[A-Z]{2,6}$'),
 point text not null check(length(trim(point)) between 1 and 80),
 stage text not null check(stage in ('学习反馈','待复测','独立达标','延迟复测通过')),
 evidence text not null check(length(trim(evidence)) between 1 and 2000),
 recorded_at timestamptz not null default now()
);
create index academy_evidence_owner on public.academy_evidence(user_id,recorded_at desc);
alter table public.academy_archive enable row level security;
alter table public.academy_evidence enable row level security;
revoke all on public.academy_archive,public.academy_evidence from public,anon,authenticated;
grant select on public.academy_archive,public.academy_evidence to authenticated;
grant insert(subject,point,stage,evidence) on public.academy_evidence to authenticated;
create policy archive_read on public.academy_archive for select to authenticated using(user_id=(select auth.uid()));
create policy evidence_read on public.academy_evidence for select to authenticated using(user_id=(select auth.uid()));
create policy evidence_add on public.academy_evidence for insert to authenticated with check(user_id=(select auth.uid()));
create function public.academy_tracks() returns jsonb language sql stable security invoker set search_path='' as $$
with w as (
 select configuration c from public.taskring_workspace where user_id=auth.uid()
), seq as (
 select k,v from w,jsonb_each(c->'sequences') s(k,v) where k in ('LANGUAGE','KNOWLEDGE')
), nodes as (
 select k,i,n from seq,jsonb_array_elements(v->'items') with ordinality t(i,n) where (i->>'enabled')::boolean
), refs as (
 select g->>'title' grp,i->>'id' id,i->>'url' url from w,jsonb_array_elements(c->'refs') g,jsonb_array_elements(g->'items') i
 where g->>'id' like 'ref-group-academy-%' and (i->>'enabled')::boolean
), catalog as (
 select distinct i->>'subjectCode' code,i->>'title' title,i->>'url' url from nodes
), hist as (
 select split_part(state_key,'_',6) k,split_part(state_key,'_',7)::int idx,
 record#>>'{sequence,date}' d,record#>>'{sequence,itemId}' item
 from public.taskring_execution_records where user_id=auth.uid() and checked
 and state_key ~ '^taskring_github_v2_next_sequence_(LANGUAGE|KNOWLEDGE)_[0-9]+$'
)
select jsonb_build_object('date',to_char(now() at time zone 'Asia/Tokyo','YYYY-MM-DD'),
'archiveDate',a.snapshot_date,
'subjects',(select jsonb_object_agg(code,jsonb_build_object('name',title,'group',split_part(r.grp,'｜',2),
'url',c.url,'drive',r.url,'chat',coalesce(h.url,''),'lessons',coalesce(a.subjects->code->'lessons','[]'::jsonb),
'note',coalesce(a.subjects->code->>'note',''))) from catalog c
join refs r on r.id='academy-'||code||'-drive' left join refs h on h.id='academy-'||code||'-chat'),
'tracks',(select jsonb_agg(jsonb_build_object('id',s.k,'paused',s.v->'paused',
'codes',(select jsonb_agg(i->>'subjectCode' order by n) from nodes where k=s.k),
'history',coalesce((select jsonb_agg(jsonb_build_object('k',h.k,'idx',idx,'d',d,'code',i->>'subjectCode') order by idx)
from hist h left join nodes n on n.k=h.k and n.i->>'id'=h.item where h.k=s.k),'[]'::jsonb)) order by s.k desc) from seq s))
from w left join public.academy_archive a on a.user_id=auth.uid()
$$;
revoke all on function public.academy_tracks() from public,anon;
grant execute on function public.academy_tracks() to authenticated;
