# Supabase and Vercel

Fooder needs a public form and app without keeping a personal server running. We use Supabase for hosted Postgres and photo Storage, and Vercel for the web app, including `/admin`, because both run on demand and the free tiers fit round one. The admin password and Supabase service role key stay in Vercel secrets; Vercel Functions check the password and change **Approval** state.
