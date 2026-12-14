-- Make one place show up under "Needs attention" on the Stats page.
--
-- Stats flags a place when it has at least 5 votes and at least half are
-- downvotes. This finds the demo place closest to that line (the worst-rated
-- one that isn't flagged yet) and turns enough of its demo users' upvotes into
-- downvotes to put it at about 60% down. Only votes by the demo accounts
-- (@freenyc-demo.example) are changed; real users' votes are left alone.
--
-- Run in the Free NYC project's SQL editor. To undo, run demo-data-remove.sql
-- and then demo-data.sql again.

do $$
declare
  target text;
  n_up int;
  n_down int;
  to_flip int;
  flipped int;
begin
  select key, up, down into target, n_up, n_down
  from (
    select lower(regexp_replace(trim(s.title), '\s+', ' ', 'g')) as key,
           count(*) filter (where v.value > 0) as up,
           count(*) filter (where v.value < 0) as down
    from public.suggestions s
    join public.votes v on v.suggestion_id = s.id
    group by 1
  ) places
  where up + down >= 5
    and down < up -- not flagged yet
    -- has enough demo upvotes to flip
    and (
      select count(*) from public.votes v
      join public.suggestions s on s.id = v.suggestion_id
      join auth.users u on u.id = v.user_id
      where lower(regexp_replace(trim(s.title), '\s+', ' ', 'g')) = places.key
        and v.value > 0 and u.email like '%@freenyc-demo.example'
    ) >= ceil(0.6 * (up + down)) - down
  order by down::numeric / (up + down) desc, up + down desc
  limit 1;

  if target is null then
    raise exception 'No demo place can be flagged. Load demo-data.sql first.';
  end if;

  to_flip := ceil(0.6 * (n_up + n_down)) - n_down;

  -- Flip the most recent upvotes, so the drop shows up in the latest weeks too.
  update public.votes set value = -1
  where id in (
    select v.id from public.votes v
    join public.suggestions s on s.id = v.suggestion_id
    join auth.users u on u.id = v.user_id
    where lower(regexp_replace(trim(s.title), '\s+', ' ', 'g')) = target
      and v.value > 0 and u.email like '%@freenyc-demo.example'
    order by v.created_at desc
    limit to_flip
  );
  get diagnostics flipped = row_count;

  raise notice 'Flagged "%": was % up / % down, changed % upvotes to downvotes.',
    target, n_up, n_down, flipped;
end $$;

-- What Stats will now flag (places with 5+ votes, at least half down).
select min(s.title) as place,
       count(*) filter (where v.value > 0) as up,
       count(*) filter (where v.value < 0) as down
from public.suggestions s
join public.votes v on v.suggestion_id = s.id
group by lower(regexp_replace(trim(s.title), '\s+', ' ', 'g'))
having count(*) >= 5
   and count(*) filter (where v.value < 0) * 2 >= count(*)
order by 3 desc;
