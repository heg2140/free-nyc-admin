# Free NYC Admin

Admin area for the Free NYC app (`nextjs-hello-world`). It reads the same Supabase project.

| Section | Table | Access |
|---|---|---|
| Users | `profiles` | Read |
| Searches | `generations` | Read |
| Suggestions | `suggestions` | Read / update / delete |
| Votes | `votes` | Read |
| Prompt chains | `prompt_chains` | Read |
| Prompt chain steps | `prompt_chain_steps` | Read |
| Prompt chain runs | `prompt_chain_runs` | Read |
| Run step outputs | `prompt_chain_run_steps` | Read |

The Stats page (`src/app/page.tsx`) charts searches per day, activity types, times of day, neighborhoods, votes and saves.

Every section is described in `src/lib/resources.ts`. The generic pages in `src/app/[resource]` render the list, detail, create and edit views from that config, and the server actions only write the fields it allows.

## Access

Every route needs a Google login **and** `profiles.is_superadmin = true`. The proxy (`src/proxy.ts`) enforces this on every request, and each page and server action checks it again (`src/lib/auth.ts`).

To avoid locking yourself out, sign in once (this creates your profile), then set the flag from the Supabase SQL Editor, which runs as the database owner:

```sql
update public.profiles set is_superadmin = true
where id = (select id from auth.users where email = 'you@example.com');
```

## Setup

1. Run `supabase/admin-setup.sql` in the Free NYC Supabase project's SQL Editor (superadmin read policies; without it you only see your own rows).
2. Add `https://<your-domain>/auth/callback` (and `http://localhost:3000/auth/callback` for local dev) to that project's Redirect URLs.
3. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env.local` (and in Vercel) to the Free NYC project's values.
4. `npm run dev`
