# Bakeri Community

The forum at **community.bakeriapp.com**. Guests read everything; a free account is needed to post, comment, vote or join.

- React 18 + Vite + supabase-js, same Supabase project as Bakeri (`aqhebjxaynvtvurwedrl`).
- Data: the `community_*` tables. Schema changes live in `db/` and are applied with `supabase db query --linked -f`.
- Deploy: push to `main`; GitHub Actions builds and publishes to Pages. `public/CNAME` sets the domain.
- Forum-only accounts sign up with `signup_source = 'community'` in user metadata.
- `index.html` has `noindex` while testing. Remove it at launch.

Dev: `npm install && npm run dev` (http://localhost:5180).
