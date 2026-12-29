create function public.academy_mark_day(expected uuid, track text, ordinal integer, day_key text, subject text, done boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid();
 d text:=to_char((now() at time zone 'Asia/Tokyo')-interval '4 hours','YYYY-MM-DD');
 w public.taskring_workspace%rowtype;
 plan_data jsonb; seq jsonb; nodes jsonb; item jsonb;
 prefix text; key_name text; n int; last_day text; stamp text;
begin
 if uid is null or track is null or track not in ('LANGUAGE','KNOWLEDGE') or done is null
    or day_key is distinct from d or ordinal is null or ordinal<0 then
  raise sqlstate 'PT409' using message='Refresh study day';
 end if;
 select * into strict w from public.taskring_workspace where user_id=uid for update;
 select plan into plan_data from public.academy_curriculum where user_id=uid and version_id=expected for update;
 if plan_data is null or plan_data is distinct from public.academy_extract_plan(w.configuration) then
  raise sqlstate 'PT409' using message='Refresh curriculum';
 end if;
 seq:=plan_data#>array['sequences',track];
 nodes:=seq->'items';
 if seq->>'paused' is distinct from 'false' or seq->>'end' is distinct from 'loop'
   or coalesce(jsonb_array_length(nodes),0)=0
   or exists(select from jsonb_array_elements(nodes) i where i->>'enabled' is distinct from 'true') then
  raise sqlstate 'PT409' using message='Unsupported rotation';
 end if;
 prefix:='taskring_github_v2_next_sequence_'||track||'_';
 key_name:=prefix||ordinal;
 item:=nodes->(ordinal%jsonb_array_length(nodes));
 select count(*),max(record#>>'{sequence,date}') into n,last_day
 from public.taskring_execution_records where user_id=uid and checked and state_key ~ ('^'||prefix||'[0-9]+$');
 if item->>'subjectCode' is distinct from subject or item->>'id' is null
    or n<>ordinal+(case when done then 0 else 1 end)
    or (done and last_day>=d) or (not done and last_day is distinct from d)
    or exists(
     select from (
      select row_number() over win-1 idx,state_key,record#>>'{sequence,date}' dt,
       lag(record#>>'{sequence,date}') over win prev,record#>>'{sequence,itemId}' node_id
      from public.taskring_execution_records where user_id=uid and checked and state_key ~ ('^'||prefix||'[0-9]+$')
      window win as (order by substring(state_key from '[0-9]+$')::integer)
     ) h where state_key<>prefix||idx or dt is null or dt<=prev
       or node_id is distinct from (nodes->(idx::int%jsonb_array_length(nodes))->>'id')
    ) then
  raise sqlstate 'PT409' using message='Refresh progress';
 end if;
 stamp:=to_char(greatest(clock_timestamp(),(w.execution#>>array['state_meta',key_name,'updatedAt'])::timestamptz+interval '1 millisecond') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 perform public.save_taskring_execution_delta(w.state_revision,jsonb_build_object(key_name,jsonb_build_object(
   'value',case when done then '1' else '0' end,'deviceId','academy-web','updatedAt',stamp,
   'sequence',jsonb_build_object('itemId',item->>'id','date',d))),null,null);
 if (exists(select from public.taskring_execution_records where user_id=uid and state_key=key_name and checked)) is distinct from done then
  raise exception 'Execution record mismatch';
 end if;
 return done;
end $$;
revoke all on function public.academy_mark_day(uuid,text,integer,text,text,boolean) from public,anon;
grant execute on function public.academy_mark_day(uuid,text,integer,text,text,boolean) to authenticated;
