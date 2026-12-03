-- An older (2.1) client does not know the details field; preserve it on a non-deletion update.
create function public.minddrop_preserve_details()
returns trigger language plpgsql security invoker set search_path=''
as $$
begin
  if not new.deleted and old.payload ? 'details' and not (new.payload ? 'details') then
    new.payload := jsonb_set(new.payload, '{details}', old.payload->'details', true);
  end if;
  return new;
end;
$$;
revoke execute on function public.minddrop_preserve_details() from public, anon, authenticated;
create trigger minddrop_preserve_details before update on public.minddrop_tasks
for each row execute function public.minddrop_preserve_details();
