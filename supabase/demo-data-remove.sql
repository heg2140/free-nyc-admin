-- Removes everything demo-data.sql added: the demo users (emails ending in
-- @freenyc-demo.example) and their searches, suggestions, votes and saves.
-- Real users' data is not touched.

delete from public.saved_suggestions
where user_id in (select id from auth.users where email like '%@freenyc-demo.example')
   or suggestion_id in (
     select s.id from public.suggestions s
     join public.generations g on g.id = s.generation_id
     where g.prompt like '[demo data]%'
   );

delete from public.votes
where user_id in (select id from auth.users where email like '%@freenyc-demo.example')
   or suggestion_id in (
     select s.id from public.suggestions s
     join public.generations g on g.id = s.generation_id
     where g.prompt like '[demo data]%'
   );

delete from public.suggestions
where generation_id in (select id from public.generations where prompt like '[demo data]%');

delete from public.generations where prompt like '[demo data]%';

delete from public.profiles
where id in (select id from auth.users where email like '%@freenyc-demo.example');

delete from auth.users where email like '%@freenyc-demo.example';
