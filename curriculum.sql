create table public.academy_curriculum(
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan jsonb not null check(jsonb_typeof(plan)='object'),
 version_id uuid not null default gen_random_uuid());
alter table public.academy_curriculum enable row level security;
revoke all on public.academy_curriculum from public,anon,authenticated;
grant select,insert,update on public.academy_curriculum to authenticated;
create policy own_plan on public.academy_curriculum to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create function public.academy_extract_plan(c jsonb) returns jsonb language sql immutable security invoker set search_path='' as $$
 select jsonb_build_object('sequences',jsonb_build_object('LANGUAGE',c#>'{sequences,LANGUAGE}','KNOWLEDGE',c#>'{sequences,KNOWLEDGE}'),'refs',coalesce((select jsonb_agg(g order by n) from jsonb_array_elements(c->'refs') with ordinality a(g,n) where g->>'id' like 'ref-group-academy-%'),'[]'::jsonb))
$$;
revoke all on function public.academy_extract_plan(jsonb) from public,anon;
grant execute on function public.academy_extract_plan(jsonb) to authenticated;
insert into public.academy_curriculum(user_id,plan) select user_id,public.academy_extract_plan(configuration) from public.taskring_workspace where configuration->'sequences' ?& array['LANGUAGE','KNOWLEDGE'];
create function public.academy_legacy_plan() returns trigger language plpgsql security invoker set search_path='' as $$
declare p jsonb;
begin
 if not coalesce(new.configuration->'sequences' ?& array['LANGUAGE','KNOWLEDGE'],false) then return new;end if;
 p:=public.academy_extract_plan(new.configuration);
 if tg_op='UPDATE' and p=public.academy_extract_plan(old.configuration) then return new;end if;
 insert into public.academy_curriculum as a(user_id,plan) values(new.user_id,p)
 on conflict(user_id) do update set plan=excluded.plan,version_id=gen_random_uuid() where a.plan is distinct from excluded.plan;
 return new;
end $$;
revoke all on function public.academy_legacy_plan() from public,anon;
create trigger academy_legacy_plan after insert or update of configuration on public.taskring_workspace for each row execute function public.academy_legacy_plan();
create or replace function public.academy_tracks() returns jsonb language sql stable security invoker set search_path='' as $$
with w as (
 select plan c,version_id from public.academy_curriculum where user_id=auth.uid()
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
'version',w.version_id,'archiveDate',a.snapshot_date,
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

create function public.academy_plan_edit(expected uuid, track text, slot int, completed int, subject text, resource text, address text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid();cfg jsonb;p jsonb;items jsonb;entry jsonb;gi int;ri int;v uuid;prior text;actual int;path text[];
begin
 select configuration into strict cfg from public.taskring_workspace where user_id=uid for update;
 select plan into p from public.academy_curriculum where user_id=uid and version_id=expected for update;
 if p is null or p is distinct from public.academy_extract_plan(cfg) then raise sqlstate 'PT409' using message='Plan changed';end if;
 if track is null or track not in ('LANGUAGE','KNOWLEDGE') or subject is null or subject !~ '^[A-Z]{2,6}$' then raise exception 'Invalid track';end if;
 items:=p#>array['sequences',track,'items'];
 select i into entry from jsonb_array_elements(items) i where i->>'subjectCode'=subject and i->>'enabled'='true' limit 1;
 if entry is null then raise exception 'Wrong subject';end if;
 if resource='slot' then
 select count(*) into actual from public.taskring_execution_records where user_id=uid and checked and state_key ~ ('^taskring_github_v2_next_sequence_'||track||'_[0-9]+$');
 if actual is distinct from completed or exists(select 1 from public.taskring_execution_records where user_id=uid and checked and state_key ~ ('^taskring_github_v2_next_sequence_'||track||'_[0-9]+$') and split_part(state_key,'_',7)::int>=actual) or slot is null or slot<=actual or slot>=jsonb_array_length(items) or exists(select 1 from jsonb_array_elements(items) i where i->>'enabled' is distinct from 'true') then raise exception 'Protected slot';end if;
 prior:=items->slot->>'subjectCode';
 if prior=subject or (select count(*) from jsonb_array_elements(items) i where i->>'subjectCode'=prior)<2 then raise exception 'Last occurrence';end if;
 path:=array['sequences',track,'items',slot::text];
 cfg:=jsonb_set(cfg,path,(items->slot)||jsonb_build_object('title',entry->>'title','subjectCode',subject,'url',entry->>'url'));
 else
 if address is null or length(address)>2048 or not coalesce(case resource when 'chat' then address='' or address ~ '^https://chatgpt[.]com/[^[:space:]]*$' when 'drive' then address ~ '^https://(drive|docs)[.]google[.]com/[^[:space:]]+$' when 'notion' then address ~ '^https://(app[.]notion[.]com|www[.]notion[.]so)/[^[:space:]]+$' end,false) then raise exception 'Invalid link';end if;
 select gn-1,rn-1 into strict gi,ri from jsonb_array_elements(cfg->'refs') with ordinality a(g,gn),jsonb_array_elements(g->'items') with ordinality b(i,rn)
 where g->>'id' like 'ref-group-academy-%' and i->>'id'='academy-'||subject||'-'||resource;
 cfg:=jsonb_set(cfg,array['refs',gi::text,'items',ri::text,'url'],to_jsonb(address));
 if resource='notion' then
 select jsonb_agg(case when i->>'subjectCode'=subject then jsonb_set(i,'{url}',to_jsonb(address)) else i end order by n) into items from jsonb_array_elements(items) with ordinality a(i,n);
 cfg:=jsonb_set(cfg,array['sequences',track,'items'],items);
 end if;
 end if;
 update public.academy_curriculum set plan=public.academy_extract_plan(cfg),version_id=gen_random_uuid() where user_id=uid returning version_id into v;
 update public.taskring_workspace set configuration=cfg where user_id=uid;
 return v;
end $$;
revoke all on function public.academy_plan_edit(uuid,text,int,int,text,text,text) from public,anon;
grant execute on function public.academy_plan_edit(uuid,text,int,int,text,text,text) to authenticated;