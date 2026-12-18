-- 主管急救手冊：補上發布及上傳紀錄權限，不改帳號或檔案。
begin;
create or replace function public.handbook_publish(
 p_volume text, p_file text, p_path text, p_pages integer,
 p_start integer, p_size bigint, p_expected text
) returns text language plpgsql security definer set search_path = '' as $$
declare old_path text;
begin
 if not exists(select 1 from public.admin_users where user_id=auth.uid())
 then raise exception 'admin required'; end if;
 if nullif(trim(p_volume),'') is null or p_start not between 1 and p_pages
 or p_pages is null or p_start is null or p_path !~ '^[a-f0-9-]{36}[.]pdf$'
 or not exists(select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
 where o.bucket_id='handbook-pdfs' and not b.public and o.name=p_path
 and o.owner_id=auth.uid()::text and o.metadata->>'mimetype'='application/pdf'
 and (o.metadata->>'size')::bigint=p_size)
 then raise exception 'invalid upload'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_volume)::bigint);
 select file_path into old_path from public.documents where volume_name=p_volume;
 if old_path is distinct from p_expected then raise exception 'refresh required'; end if;
 insert into public.documents(volume_name,file_name,file_path,total_pages,start_page,file_size,uploaded_by)
 values(p_volume,p_file,p_path,p_pages,p_start,p_size,auth.uid())
 on conflict(volume_name) do update set file_name=p_file,file_path=p_path,total_pages=p_pages,
 start_page=p_start,file_size=p_size,uploaded_by=auth.uid(),updated_at=now(),is_active=true;
 insert into public.upload_logs(volume_name,file_name,total_pages,uploaded_by)
 values(p_volume,p_file,p_pages,auth.uid());
 return old_path;
end $$;
revoke all on function public.handbook_publish(text,text,text,integer,integer,bigint,text) from public,anon;
grant execute on function public.handbook_publish(text,text,text,integer,integer,bigint,text) to authenticated;
commit;
select exists(select 1 from public.admin_users) as admin_ready,
exists(select 1 from storage.buckets where id='handbook-pdfs' and not public) as private_bucket,
has_function_privilege('authenticated','public.handbook_publish(text,text,text,integer,integer,bigint,text)','execute') as publish_ready;
