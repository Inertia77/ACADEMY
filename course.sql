create function public.academy_append_lesson(p_code text,p_title text,p_page text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid();
  saved jsonb;
  prior text;
begin
  if owner_id is null or p_code is null or p_code !~ '^[A-Z]{2,6}$'
    or p_title is null or length(p_title)>200 or p_title !~ ('^[0-9]{4}-[0-9]{2}-[0-9]{2}｜'||p_code||'｜L[0-9]{3,5}[A-Z]?｜.+$')
    or p_page is null or p_page !~ '^[0-9a-f]{32}$' then
    raise exception 'Invalid course reference';
  end if;
  select subjects into strict saved from public.academy_archive where user_id=owner_id for update;
  if jsonb_typeof(saved#>array[p_code,'lessons']) is distinct from 'array' then raise exception 'Unknown subject';end if;
  if exists(select 1 from jsonb_each(saved) s, jsonb_array_elements(s.value->'lessons') l
       where replace(lower(l->>'url'),'-','') like '%'||p_page||'%'
       or (s.key=p_code and split_part(l->>'title','｜',3)=split_part(p_title,'｜',3))) then return false;end if;
  prior:=saved#>>array[p_code,'lessons','-1','title'];
  if prior is not null and left(prior,10)>left(p_title,10) then raise exception 'Only append recent lessons';end if;
  update public.academy_archive set subjects=jsonb_set(saved,array[p_code,'lessons'],
    (saved#>array[p_code,'lessons'])||jsonb_build_array(jsonb_build_object('title',p_title,'url','https://app.notion.com/p/'||p_page)))
    where user_id=owner_id;
  return true;
end $$;
revoke all on function public.academy_append_lesson(text,text,text) from public,anon;
grant execute on function public.academy_append_lesson(text,text,text) to authenticated;
