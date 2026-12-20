# Deploying World Pulse to Vercel

You do every step here yourself. Do them in order: the database must be closed to the public and
filled before the site goes live. Never put real values in this file, in Git or in chat.

**What you end up with:** one Vercel project with one address. `/api/*` runs the FastAPI backend and
everything else runs Next.js, as described in `vercel.json`. Data lives in your Supabase project.

**Cost:** ₹0 on Vercel Hobby (personal, non-commercial use only) and Supabase Free. Don't start a Pro
trial or add a card.

## 1. Check before you start

- [ ] The newest code, including the certificate check, is on GitHub `main`.
- [ ] In Render, any World Pulse service is deleted or has auto-deploy turned off.
- [ ] You know your Supabase project's **region** (Project Settings → General) and its **database password**.

## 2. Supabase

1. **Close the Data API.** Integrations → Data API → Settings: turn it off. World Pulse doesn't use it,
   and it could otherwise expose accounts. Sign-in codes keep working, because Auth is separate.
2. **Email.** Authentication → Emails → SMTP Settings: custom SMTP must be on. The built-in sender
   allows 2 emails an hour, and only to your own team.
3. **Certificate.** Database Settings → SSL Configuration → **Download certificate**. Save it as
   `backend\certs\prod-ca-2021.crt` (Git ignores it). Check it:

   ```powershell
   & "C:\Program Files\Git\usr\bin\openssl.exe" x509 -in backend\certs\prod-ca-2021.crt -noout -subject -enddate -fingerprint -sha256
   ```

   Expect `Supabase Root 2021 CA` and
   `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`.
   If it differs, stop.
4. **Connection details.** Click **Connect** and note two addresses. Both end in `.pooler.supabase.com`:
   - **Session pooler**, port **5432**: for copying the data from this computer.
   - **Transaction pooler**, port **6543**: for Vercel.

## 3. Copy the database

This only reads the local database; it stays as your fallback. Stop the local API first, so nothing
changes while you copy. Run everything in one PowerShell window, from the project folder.

1. Fresh backup (asks for the local `world_pulse` password):

   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" -Fc -h 127.0.0.1 -U world_pulse -f backend\backups\for-supabase.dump world_pulse
   ```

2. Insist on a verified connection:

   ```powershell
   $env:PGSSLMODE = "verify-full"; $env:PGSSLROOTCERT = "$PWD\backend\certs\prod-ca-2021.crt"
   ```

3. Copy it to Supabase (asks for the Supabase password). Replace `POOLER_HOST` and `PROJECT_REF`:

   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --no-owner --no-privileges --no-comments --exit-on-error --single-transaction -h POOLER_HOST -p 5432 -U postgres.PROJECT_REF -d postgres backend\backups\for-supabase.dump
   ```

   It is all or nothing: on an error, nothing is stored.

4. In Supabase → SQL Editor, lock every table as a second layer behind step 2.1. The app still works,
   because it connects as the tables' owner:

   ```sql
   do $$ declare t text; begin
     for t in select tablename from pg_tables where schemaname = 'public' loop
       execute format('alter table public.%I enable row level security', t);
       execute format('revoke all on public.%I from anon, authenticated', t);
     end loop;
   end $$;
   ```

5. Compare. Run this in Supabase and against the local database; every number must match:

   ```sql
   select tablename, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', tablename), false, true, '')))[1]::text::int as rows
   from pg_tables where schemaname = 'public' order by 1;
   ```

   On 20 December 2026: 25 tables, including 70 `articles` and 10 `users`.

Because the tables arrive complete, you don't need `python -m app.setup_db` now. Run it only after a
later release that changes the schema or the curated stories (see `backend/README.md`).

## 4. Values to prepare

Create two new secrets. Run this **twice** and keep the results in a password manager. Don't reuse the
ones from this computer:

```powershell
backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

A new `WP_SECRET_KEY` signs everyone out once. Accounts and saved stories stay.

Set all of these for **Production only**, so test deployments can't reach live data:

| Name | Value | Type |
|---|---|---|
| `DATABASE_URL` | The **transaction pooler** string, port 6543, with your password | Secret |
| `WP_DB_CA_CERT` | Everything in `prod-ca-2021.crt`, including the BEGIN and END lines | Config |
| `WP_SECRET_KEY` | First new secret | Secret |
| `WP_INGEST_TOKEN` | Second new secret (n8n will use it later) | Secret |
| `WP_ENV` | `production` | Config |
| `WP_SERVERLESS` | `true` | Config |
| `WP_COOKIE_SECURE` | `true` | Config |
| `WP_CLIENT_IP_HEADER` | `x-real-ip` | Config |
| `WP_FRONTEND_ORIGIN` | `https://YOUR-PROJECT.vercel.app` (no slash at the end) | Config |
| `WP_AUTH_PROVIDER` | `supabase` | Config |
| `SUPABASE_URL` | `https://PROJECT_REF.supabase.co` | Config |
| `SUPABASE_PUBLISHABLE_KEY` | The publishable key. Never the secret or `service_role` key | Config |

- In `DATABASE_URL`, percent-encode special characters in the password (`@` → `%40`, `#` → `%23`,
  `/` → `%2F`, `?` → `%3F`, `%` → `%25`) and leave out `?sslmode=…`; the app enforces this itself.
- **Don't** add `WP_API_ORIGIN` (Vercel creates it from `vercel.json`), `WP_DEV_OUTBOX_DIR` (refused in
  production) or `BREVO_*` (not used with Supabase).

## 5. Create the Vercel project

Pressing Deploy puts the site live, so enter every value first.

1. Vercel → **Add New → Project** → import `AnveshJaladi5276/WorldPulse`.
2. **Root Directory:** the repository root (`./`), not `backend`.
3. **Framework:** keep what Vercel detects from `vercel.json` (services `web` and `api`). Leave the build,
   install and output settings empty.
4. **Environment variables:** add the table above.
5. Press **Deploy**. The build log should show both `web` and `api`, and Python 3.14.
6. **Settings → Functions → Function Regions:** choose the one nearest your database, for example
   Mumbai (`bom1`) or Singapore (`sin1`). The default is in the USA and would be slow.
7. If the real address differs from `WP_FRONTEND_ORIGIN`, correct it.
8. **Redeploy**, because region and variable changes only apply to new deployments.
9. In Supabase → Authentication → URL Configuration, set **Site URL** to the live address. Codes are
   typed in, so no redirect or callback addresses are needed.

## 6. Check the live site

| Check | Expected |
|---|---|
| `/api/health` | `{"status":"ok"}` |
| `/api/news/search?q=apollo` | At least one story. Proves the verified database connection works |
| `/api/docs` and `/preview/dashboard` | Not found |
| `/dashboard` in a private window | Returns to the sign-in page |
| `/api/ingest/runs` | 401, no token |
| Sign in with your own email | A six-digit code arrives; a wrong code is refused; the right one opens the dashboard |
| Use the same code again | Refused |
| Ask for a second code at once | Refused for 60 seconds |
| Dashboard, globe, search, a saved story, sign out | All work, also on a phone |
| Sign-in limits, after codes are requested from home and from mobile data | `select distinct request_ip from otp_codes order by 1` in Supabase shows two real addresses, not one shared one |
| First visit after 30 quiet minutes | Opens within about 5 seconds |

## 7. If something goes wrong

| What you see | Likely cause |
|---|---|
| `WP_DB_CA_CERT is required` | The variable is missing, or not set for Production |
| `certificate verify failed` | Wrong certificate or wrong host. Never switch checking off |
| `password authentication failed` | Password not percent-encoded, or user isn't `postgres.PROJECT_REF` |
| Every `/api` address fails | Open Logs → the `api` function. A missing variable is named there |
| No email | SMTP settings, spam folder, or Supabase's email rate limit |
| Build fails because of Services (beta) | Keep the log. Two separate projects are the fallback |

**Undo a release:** Deployments → previous one → **Instant Rollback** (Hobby can go back one). It doesn't
change the database. **Undo everything:** delete the Vercel project; your local copy is untouched.

**Afterwards:** back up Supabase regularly with the `pg_dump` command above and the pooler address. Free
projects pause after about a week with little use; resume them in the Supabase dashboard.
