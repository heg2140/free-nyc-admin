-- Free NYC: demo data so the admin has more to look at.
-- Run in the Free NYC Supabase project: SQL Editor -> New query -> paste the
-- WHOLE file -> Run (with nothing highlighted, or only the highlight runs).
--
-- Adds 10 demo users (emails end in @freenyc-demo.example; they can't sign
-- in), about 6 weeks of searches, 3 suggestions per search, votes and saves.
-- Every place is a real, free NYC spot, because suggestions also show up in
-- the app's Explore feed.
--
-- Running it again adds another batch. To remove all of it, run
-- demo-data-remove.sql.
--
-- The work is all in one block, so it doesn't depend on the editor keeping
-- state between statements.

do $$
declare
  first_names text[] := array['Maya','Jordan','Priya','Leo','Sofia','Marcus','Aisha','Ethan','Lucia','Kenji'];
  last_names text[] := array['Chen','Rivera','Patel','Okafor','Rossi','Johnson','Khan','Kim','Garcia','Tanaka'];
  activities text[] := array['Outdoors / nature','Art / museums','Music / performance','Food / markets','History / walking tour','Views / photo spots'];
  times text[] := array['Morning','Afternoon','Evening','Night'];
  -- Hours (New York time) weighted toward afternoons and evenings.
  hours int[] := array[8,9,10,11,12,13,13,14,14,15,15,16,17,17,18,19,19,20,20,21,21,22,23,0];
  travel int[] := array[15,20,30,30,30,45,45,60];
  users uuid[] := '{}';
  uid uuid;
  batch text := to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS');
  d int;
  n int;
  i int;
  ts timestamptz;
  st record;
  act text;
  tod text;
  gen_id bigint;
  p record;
  sug_id bigint;
begin
  -- 0. Places and starting points to draw from.
  create temporary table if not exists demo_places (
    activity_type text, title text, description text, neighborhood text, transit text,
    quality numeric -- 0..1: how likely demo users are to upvote it
  );
  truncate demo_places;
  insert into demo_places values
  -- Outdoors / nature
  ('Outdoors / nature', 'The High Line', 'A park built on an old elevated rail line, with gardens, art and city views for about a mile and a half.', 'Chelsea', 'A/C/E or L to 14 St–8 Av, then walk west to the Gansevoort St entrance.', 0.9),
  ('Outdoors / nature', 'Little Island', 'A park on tulip-shaped pillars over the Hudson with winding paths, lawns and sunset views. Free to walk in.', 'West Village', 'A/C/E or L to 14 St–8 Av, then walk west to Pier 55.', 0.85),
  ('Outdoors / nature', 'Long Meadow in Prospect Park', 'A huge open lawn that is perfect for a picnic, a frisbee game or people watching.', 'Prospect Park', '2/3 to Grand Army Plaza, then walk in through the park entrance.', 0.8),
  ('Outdoors / nature', 'Conservatory Garden', 'Central Park''s only formal garden: fountains, hedges and seasonal flowers, and much quieter than the rest of the park.', 'Central Park', '6 to 103 St, then walk to Fifth Av and 105 St.', 0.75),
  ('Outdoors / nature', 'Inwood Hill Park', 'The last natural forest in Manhattan, with trails, salt marsh and big old trees.', 'Inwood', 'A to Inwood–207 St, then walk west into the park.', 0.6),
  ('Outdoors / nature', 'Brooklyn Bridge Park Pier 1', 'Waterfront lawns and paths with a straight-on view of the Lower Manhattan skyline.', 'DUMBO', 'A/C to High St, then walk down to the waterfront.', 0.9),
  -- Art / museums
  ('Art / museums', 'Chelsea gallery walk', 'Dozens of contemporary art galleries between 18th and 27th Streets, all free to walk into.', 'Chelsea', 'C/E to 23 St, then walk west toward 10th Av.', 0.8),
  ('Art / museums', 'Socrates Sculpture Park', 'An outdoor park full of large sculptures right on the East River.', 'Long Island City', 'N/W to Broadway, then walk west about 15 minutes.', 0.7),
  ('Art / museums', 'The Bronx Museum of the Arts', 'A free museum of contemporary art with a focus on artists from the Bronx and beyond.', 'South Bronx', 'B/D to 167 St, then walk to Grand Concourse and 165 St.', 0.65),
  ('Art / museums', 'National Museum of the American Indian', 'A free Smithsonian museum inside the grand old Custom House at Bowling Green.', 'Financial District', '4/5 to Bowling Green, the museum is right across the street.', 0.75),
  ('Art / museums', 'Street art in Bushwick', 'Block after block of large murals around the Bushwick Collective near Jefferson St.', 'Bushwick', 'L to Jefferson St, then walk around Troutman and St Nicholas Avs.', 0.7),
  -- Music / performance
  ('Music / performance', 'Washington Square Park performers', 'Jazz bands, pianists and acrobats perform around the fountain most afternoons and evenings.', 'Greenwich Village', 'A/B/C/D/E/F/M to W 4 St–Washington Sq, then walk east.', 0.85),
  ('Music / performance', 'Juilliard student recitals', 'Free student concerts at Juilliard, from solo recitals to full ensembles. Check the calendar first.', 'Upper West Side', '1 to 66 St–Lincoln Center.', 0.7),
  ('Music / performance', 'Bryant Park free events', 'Free piano, readings and performances in the park, depending on the season.', 'Midtown', 'B/D/F/M to 42 St–Bryant Park.', 0.6),
  ('Music / performance', 'Union Square street performers', 'Dancers, drummers and musicians perform around the plaza, especially on weekends.', 'Flatiron / Gramercy', '4/5/6, L or N/Q/R/W to 14 St–Union Sq.', 0.5),
  ('Music / performance', 'Subway musicians at Times Sq', 'Music Under New York performers play in the big Times Sq–42 St station hallways.', 'Midtown', '1/2/3, 7, N/Q/R/W or S to Times Sq–42 St.', 0.4),
  -- Food / markets
  ('Food / markets', 'Union Square Greenmarket', 'The city''s biggest farmers market. Browse local produce, flowers and baked goods.', 'Flatiron / Gramercy', '4/5/6, L or N/Q/R/W to 14 St–Union Sq.', 0.8),
  ('Food / markets', 'Chelsea Market browse', 'A food hall in an old cookie factory. Walk through the shops and the building''s history for free.', 'Chelsea', 'A/C/E or L to 14 St–8 Av, then walk west to 9th Av.', 0.6),
  ('Food / markets', 'Arthur Avenue', 'The Bronx''s Little Italy: bakeries, pork stores and the old Retail Market to wander through.', 'Bronx Park / Fordham', 'B/D to Fordham Rd, then the Bx12 bus east to Arthur Av.', 0.75),
  ('Food / markets', 'Grand Army Plaza Greenmarket', 'A Saturday farmers market at the entrance to Prospect Park.', 'Prospect Heights', '2/3 to Grand Army Plaza.', 0.7),
  ('Food / markets', 'Flushing''s Main Street', 'Some of the city''s best food stalls and markets. Walking around and looking is free.', 'Flushing', '7 to Flushing–Main St.', 0.65),
  -- History / walking tour
  ('History / walking tour', 'Federal Hall', 'Where George Washington took the oath of office. The museum inside is free.', 'Financial District', '2/3 to Wall St, or J/Z to Broad St.', 0.7),
  ('History / walking tour', 'Walk the Brooklyn Bridge', 'Cross the 1883 bridge on foot from City Hall to DUMBO for skyline views the whole way.', 'Financial District', '4/5/6 to Brooklyn Bridge–City Hall, then follow signs to the walkway.', 0.95),
  ('History / walking tour', 'African Burial Ground National Monument', 'A memorial and free visitor center on the site of a colonial-era burial ground.', 'Tribeca', '4/5/6 to Brooklyn Bridge–City Hall, then walk to Duane St.', 0.7),
  ('History / walking tour', 'Green-Wood Cemetery', 'A 19th-century cemetery with hills, ponds, gothic gates and famous New Yorkers.', 'Sunset Park', 'R to 25 St, then walk one block east to the main gate.', 0.75),
  ('History / walking tour', 'Stonewall National Monument', 'The site of the 1969 Stonewall uprising, with a small park across the street.', 'West Village', '1 to Christopher St–Stonewall.', 0.7),
  -- Views / photo spots
  ('Views / photo spots', 'Staten Island Ferry', 'A free 25-minute ferry ride past the Statue of Liberty with skyline views both ways.', 'Financial District', '1 to South Ferry, or R/W to Whitehall St.', 0.95),
  ('Views / photo spots', 'Gantry Plaza State Park', 'Old rail gantries and piers with one of the best views of Midtown and the UN.', 'Long Island City', '7 to Vernon Blvd–Jackson Av, then walk west.', 0.85),
  ('Views / photo spots', 'Roosevelt Island waterfront', 'A quiet promenade with close-up views of Manhattan and the Queensboro Bridge.', 'Roosevelt Island', 'F to Roosevelt Island, or take the tram from 59 St and 2nd Av for a subway fare.', 0.7),
  ('Views / photo spots', 'Sunset Park hilltop', 'A hilltop park with a wide view over the harbor to the Statue of Liberty and Manhattan.', 'Sunset Park', 'R to 45 St, then walk uphill to 41st–44th Sts and 6th Av.', 0.75),
  ('Views / photo spots', 'Washington St Manhattan Bridge view', 'The classic photo of the Manhattan Bridge framed by DUMBO''s old brick buildings.', 'DUMBO', 'F to York St, then walk to Washington and Water Sts.', 0.55);

  create temporary table if not exists demo_starts (name text, lat numeric, lon numeric);
  truncate demo_starts;
  insert into demo_starts values
  ('Columbia University, New York, NY', 40.8075, -73.9626),
  ('Washington Square Park, New York, NY', 40.7308, -73.9973),
  ('Union Square, New York, NY', 40.7359, -73.9911),
  ('Barclays Center, Brooklyn, NY', 40.6826, -73.9754),
  ('30 Av station, Astoria, NY', 40.7664, -73.9214),
  ('Bedford Av station, Brooklyn, NY', 40.7174, -73.9566),
  ('125 St, Harlem, New York, NY', 40.8094, -73.9480),
  ('Fordham University, Bronx, NY', 40.8615, -73.8905),
  ('Grand Central Terminal, New York, NY', 40.7527, -73.9772),
  ('74 St–Broadway, Jackson Heights, NY', 40.7472, -73.8914);

  -- 1. Demo users (auth account + profile).
  for i in 1..10 loop
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      lower(first_names[i]) || '.' || batch || '@freenyc-demo.example', '', now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('full_name', first_names[i] || ' ' || last_names[i]),
      now() - interval '45 days', now(),
      '', '', '', ''
    );
    insert into public.profiles (id, first_name, last_name, updated_at)
    values (uid, first_names[i], last_names[i], now())
    on conflict (id) do update
      set first_name = excluded.first_name, last_name = excluded.last_name;
    users := users || uid;
  end loop;

  -- 2. Searches over the last 42 days (more on weekends), 3 suggestions each.
  for d in 0..41 loop
    n := 2 + floor(random() * 4)::int
      + case when extract(isodow from (current_date - d)) >= 6 then 3 else 0 end;
    for i in 1..n loop
      ts := ((current_date - d)::timestamp
              + make_interval(hours => hours[1 + floor(random() * array_length(hours, 1))::int],
                              mins => floor(random() * 60)::int))
            at time zone 'America/New_York';
      continue when ts > now();
      uid := users[1 + floor(random() * 10)::int];
      select * into st from demo_starts order by random() limit 1;
      act := activities[1 + floor(random() * 6)::int];
      tod := times[1 + floor(random() * 4)::int];

      insert into public.generations
        (user_id, starting_point, start_lat, start_lon, activity_type, time_of_day,
         max_travel_minutes, prompt, created_at)
      values
        (uid, st.name, st.lat, st.lon, act, tod,
         travel[1 + floor(random() * array_length(travel, 1))::int],
         '[demo data] Suggest free ' || act || ' activities in NYC for the ' || lower(tod)
           || ', starting from ' || st.name || '.',
         ts)
      returning id into gen_id;

      for p in select * from demo_places where activity_type = act order by random() limit 3 loop
        insert into public.suggestions
          (generation_id, user_id, activity_type, title, description, neighborhood,
           transit_directions, created_at)
        values
          (gen_id, uid, act, p.title, p.description, p.neighborhood,
           p.transit || ' (AI estimate: double check before heading out.)',
           ts + interval '8 seconds')
        returning id into sug_id;

        -- 3. Votes and saves from demo users, based on how good the place is.
        for j in 1..10 loop
          if random() < 0.3 then
            insert into public.votes (suggestion_id, user_id, value, created_at)
            values (sug_id, users[j], case when random() < p.quality then 1 else -1 end,
                    least(now(), ts + make_interval(hours => floor(random() * 72)::int)))
            on conflict do nothing;
          end if;
          if random() < 0.04 * (0.5 + p.quality) then
            insert into public.saved_suggestions (user_id, suggestion_id, created_at)
            values (users[j], sug_id, least(now(), ts + make_interval(hours => floor(random() * 96)::int)))
            on conflict do nothing;
          end if;
        end loop;
      end loop;
    end loop;
  end loop;

  -- 4. A last sign-in shortly before each demo user's most recent search.
  update auth.users u
  set last_sign_in_at = coalesce(
    (select max(g.created_at) from public.generations g where g.user_id = u.id),
    now() - interval '3 days'
  ) - make_interval(mins => 2 + floor(random() * 20)::int)
  where u.id = any(users);

  drop table demo_places;
  drop table demo_starts;
end;
$$;

-- What's in the database from this script now.
select
  (select count(*) from auth.users where email like '%@freenyc-demo.example') as demo_users,
  (select count(*) from public.generations where prompt like '[demo data]%') as demo_searches,
  (select count(*) from public.suggestions s join public.generations g on g.id = s.generation_id
     where g.prompt like '[demo data]%') as demo_suggestions,
  (select count(*) from public.votes v join auth.users u on u.id = v.user_id
     where u.email like '%@freenyc-demo.example') as demo_votes,
  (select count(*) from public.saved_suggestions s join auth.users u on u.id = s.user_id
     where u.email like '%@freenyc-demo.example') as demo_saves;
