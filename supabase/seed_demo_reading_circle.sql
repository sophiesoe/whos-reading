begin;

do $$
declare
  mina_id uuid;
  jules_id uuid;
  ari_id uuid;

  pride_id constant uuid := '10000000-0000-4000-8000-000000000001';
  garden_id constant uuid := '10000000-0000-4000-8000-000000000002';
  little_women_id constant uuid := '10000000-0000-4000-8000-000000000003';

  pride_ch1 constant uuid := '20000000-0000-4000-8000-000000000001';
  pride_ch2 constant uuid := '20000000-0000-4000-8000-000000000002';
  pride_ch3 constant uuid := '20000000-0000-4000-8000-000000000003';
  garden_ch1 constant uuid := '20000000-0000-4000-8000-000000000004';
  garden_ch2 constant uuid := '20000000-0000-4000-8000-000000000005';
  garden_ch3 constant uuid := '20000000-0000-4000-8000-000000000006';
  women_ch1 constant uuid := '20000000-0000-4000-8000-000000000007';
  women_ch2 constant uuid := '20000000-0000-4000-8000-000000000008';
  women_ch3 constant uuid := '20000000-0000-4000-8000-000000000009';

  pride_comment_id constant uuid := '30000000-0000-4000-8000-000000000001';
  garden_comment_id constant uuid := '30000000-0000-4000-8000-000000000002';
  women_comment_id constant uuid := '30000000-0000-4000-8000-000000000003';
begin
  select id into mina_id from auth.users where lower(email) = 'mina@example.com';
  select id into jules_id from auth.users where lower(email) = 'jules@example.com';
  select id into ari_id from auth.users where lower(email) = 'ari@example.com';

  if mina_id is null or jules_id is null or ari_id is null then
    raise exception 'Expected auth users mina@example.com, jules@example.com, and ari@example.com. No seed data was committed.';
  end if;

  insert into public.profiles (id, display_name) values
    (mina_id, 'Mina'),
    (jules_id, 'Jules'),
    (ari_id, 'Ari')
  on conflict (id) do update set display_name = excluded.display_name;

  insert into public.sessions (id, creator_id, title, author) values
    (pride_id, mina_id, 'Pride and Prejudice', 'Jane Austen'),
    (garden_id, jules_id, 'The Secret Garden', 'Frances Hodgson Burnett'),
    (little_women_id, ari_id, 'Little Women', 'Louisa May Alcott')
  on conflict (id) do update set
    creator_id = excluded.creator_id,
    title = excluded.title,
    author = excluded.author;

  insert into public.chapters (id, session_id, title, position) values
    (pride_ch1, pride_id, 'The Meryton Assembly', 1),
    (pride_ch2, pride_id, 'A First Impression', 2),
    (pride_ch3, pride_id, 'A Change of Heart', 3),
    (garden_ch1, garden_id, 'A New Home', 1),
    (garden_ch2, garden_id, 'The Locked Garden', 2),
    (garden_ch3, garden_id, 'A Bit of Earth', 3),
    (women_ch1, little_women_id, 'Playing Pilgrims', 1),
    (women_ch2, little_women_id, 'The Laurence Boy', 2),
    (women_ch3, little_women_id, 'Marmee’s Letter', 3)
  on conflict (id) do update set
    session_id = excluded.session_id,
    title = excluded.title,
    position = excluded.position;

  insert into public.memberships (session_id, user_id, current_chapter_id, progress_updated_at) values
    (pride_id, mina_id, pride_ch2, now()),
    (pride_id, jules_id, pride_ch1, now()),
    (pride_id, ari_id, null, null),
    (garden_id, mina_id, garden_ch1, now()),
    (garden_id, jules_id, garden_ch2, now()),
    (garden_id, ari_id, garden_ch1, now()),
    (little_women_id, mina_id, women_ch1, now()),
    (little_women_id, jules_id, null, null),
    (little_women_id, ari_id, women_ch2, now())
  on conflict (session_id, user_id) do update set
    current_chapter_id = excluded.current_chapter_id,
    progress_updated_at = excluded.progress_updated_at;

  insert into public.comments (id, session_id, author_id, body) values
    (pride_comment_id, pride_id, mina_id, 'I love how quickly this story turns a first meeting into a whole debate.'),
    (garden_comment_id, garden_id, jules_id, 'The garden feels like a character of its own. I’m curious what changes next.'),
    (women_comment_id, little_women_id, ari_id, 'This chapter made me want to call my sisters and catch up.')
  on conflict (id) do update set
    session_id = excluded.session_id,
    author_id = excluded.author_id,
    body = excluded.body;

  insert into public.reactions (comment_id, user_id, kind) values
    (pride_comment_id, jules_id, 'love'),
    (pride_comment_id, ari_id, 'insightful'),
    (garden_comment_id, mina_id, 'love'),
    (garden_comment_id, ari_id, 'like'),
    (women_comment_id, mina_id, 'insightful'),
    (women_comment_id, jules_id, 'love')
  on conflict (comment_id, user_id) do update set kind = excluded.kind;
end;
$$;

commit;

select u.email, p.display_name
from auth.users as u
join public.profiles as p on p.id = u.id
where lower(u.email) in ('mina@example.com', 'jules@example.com', 'ari@example.com')
order by lower(u.email);

select s.title, count(distinct m.user_id) as readers, count(distinct c.id) as comments
from public.sessions as s
left join public.memberships as m on m.session_id = s.id
left join public.comments as c on c.session_id = s.id
where s.id in (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003'
)
group by s.id, s.title
order by s.title;
