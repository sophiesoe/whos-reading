create or replace function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate text;
begin
  candidate := coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, 'reader'), '@', 1)
  );
  candidate := left(trim(candidate), 40);
  if char_length(trim(candidate)) < 2 then
    candidate := 'Reader';
  end if;

  insert into public.profiles (id, display_name)
  values (new.id, candidate)
  on conflict (id) do nothing;

  return new;
end;
$$;
