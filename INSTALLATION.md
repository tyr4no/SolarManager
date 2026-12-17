# Installing SolarManager for a business

Each shop has its own deployment, Supabase project, Auth account, PostgreSQL database, private bucket, backup set and environment. Use a separate hostname for each installation. Browser cookies and the cached login mark are scoped to that hostname. The same source release can be installed for every shop.

## One repository, two independent shops

Keep the application in one private GitHub repository. Each installation imports the same repository and uses the same root directory. Vercel stores the project-specific settings outside Git.

| Deployment | Vercel project | Production domain example | Supabase project |
| --- | --- | --- | --- |
| Shop A | solar-shop-a | a.example.com | shop-a |
| Shop B | solar-shop-b | b.example.com | shop-b |

1. Use one Supabase dashboard login to manage separate projects. Under a shared organization billing and quotas are shared. If a customer needs ownership and their own invoice, let them own a separate organization and invite you. A shop owner who only uses SolarManager needs an Auth user in their shop project. Do not share dashboard credentials or grant organization-wide access to customers.
2. Follow steps 1–3 below separately for each shop. Verify the project reference before running SQL or authorizing a user.
3. In Vercel create a new project for Shop A. Import the private repository and leave the root at the repository root. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to Shop A's pair for Production only. Assign its domain. Repeat the import with a different project name and Shop B's own values. Use a commercial Vercel plan. Never assign one shop's production variables to another project or use shared team variables for these values.
4. Keep .env.local for a development project. Keep production records out of previews. If previews are needed, point them at disposable test data. After changing environment values, redeploy the affected Vercel project. Normal code updates reuse the configured values automatically.
5. Before handing over a shop, verify its project reference, logo and authorized account on its own domain. Test cross-shop denial with separate test accounts in a staging environment. Never expose a service-role key or a database password in a client build.
6. A push to a shared production branch can deploy all connected projects. Test first, apply compatible migrations to each database separately, and then release. To stagger releases, set a different production branch for each Vercel project and advance each branch to the tested commit when ready. Avoid diverging shop-specific code.

See [Supabase billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [Supabase access control](https://supabase.com/docs/guides/platform/access-control), [Vercel project variables](https://vercel.com/docs/environment-variables), [multiple projects per repository](https://vercel.com/docs/monorepos) and [Vercel limits](https://vercel.com/docs/limits).

## 1. Prepare an installation

1. Record the shop's owner, release version, intended hostname and Supabase project reference in a private deployment register. Keep passwords in a password manager.
2. Create a fresh Supabase project. Set a strong database password. Use email/password authentication, disable public signups, and set the site's URL to the final HTTPS address. Keep the public schema available through the Data API. Leave automatic grants disabled and automatic RLS enabled. The application uses Asia/Beirut regardless of server timezone.
3. Use the project URL and publishable key from the dashboard's Connect panel. Keep each deployment's environment separate. No database password or service-role key is required by the application.
4. Install Node.js 24 LTS or compatible newer Node.js, npm and Git. Open the release directory in VS Code. In PowerShell run the following commands.

```powershell
npm.cmd ci
if (!(Test-Path -LiteralPath .env.local)) { Copy-Item -LiteralPath .env.example -Destination .env.local }
```

Set these two values in .env.local for local development, or in the hosting project's build and runtime settings for deployment.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REFERENCE.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Keep .env.local out of source control. Do not copy it from another business. Leave SHOP_SUPABASE_URL and SHOP_SUPABASE_PUBLISHABLE_KEY unset in deployed environments. The isolated browser tests use those server-side overrides for their local API.

## 2. Initialize the empty project

1. Check the project reference. Run the full [setup script](supabase/setup.sql) once in Supabase SQL Editor as the project database owner. Use one execution so the transaction commits as a unit. It creates the schema, policies, explicit grants, private storage configuration and version record. If it fails, read the first error, roll back any open transaction, fix the cause and retry on the empty project. Do not also run migration 001.
2. In Authentication → Users add the email/password account, mark the email confirmed and copy its UUID. Use a unique password and deliver it privately. Authorize exactly that account by running the following SQL with the actual UUID.

```sql
insert into public.admin_profiles (id) values ('REPLACE_WITH_AUTH_USER_UUID'::uuid);
select id, created_at from public.admin_profiles;
select * from shop_private.schema_versions order by version;
```

3. Confirm shop-images is private in Storage. Setup grants the authenticated role limited image operations, with [Storage policies](https://supabase.com/docs/guides/storage/security/access-control) checking the administrator. Each upload gets a new path. Leave previous logos in place because invoices refer to them.
4. The app verifies both the user's session and the administrator record. An authenticated user without that record must not see business data. To remove access, delete only the departing user's row from admin_profiles by exact UUID and revoke their Auth sessions. Keep at least one authorized owner. The browser can retain already displayed records until the tab is closed, and issued image links expire after two hours.
5. For training, provision a separate disposable installation. Run supabase/seed.sql there once after authorizing the account. It writes fictional catalog items, customers, purchases, sales, payments and expenses. Never load the seed into a customer's installation.

## 3. Verify and brand

Run these commands from the application directory.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
npm.cmd start
```

The browser suite expects installed Google Chrome. The README describes the Chromium alternative. It uses disposable fixtures. For editing use `npm.cmd run dev` with the production server stopped.

- Sign in at http://localhost:3000. In Settings configure both names, logo, business phone numbers, email and address, a readable primary color, invoice prefix, currency code, stock threshold, both receipt footers, default languages and paper. The owner can change their password in Account.
- Supply both product names when available. Mixed-language product descriptions and personal details are retained. Category and customer names are displayed as entered.
- Verify image upload, sign-out, sign-in, default languages, private browsing access denial and both print sizes. Validate the complete credit sale, payment, refund and inventory workflow in the training installation before first use. Use only genuine records in production. A draft receipt does not affect inventory.
- Set the printer driver to A4 or 80 mm roll, disable browser headers and footers, and inspect a sample Arabic print. Thermal print width and margins depend on the hardware. Select a long enough roll length for the order.

## 4. Deploy

Use a separate Node-capable Next.js deployment for each business. A static export cannot validate server sessions. From a private repository import the same release into a separate hosting project for this shop. Set the two environment variables before building. Use `npm ci`, `npm run build` and the provider's standard Next.js runtime. For self-hosting, run `npm start` in a service behind HTTPS with automatic restart. Keep the application and Supabase reachable over HTTPS, bypass shared caching for authenticated routes and restrict access to hosting logs.

Check that the hostname, site URL and Supabase project reference agree. Never connect a public preview deployment to live customer data. Smoke-test access, settings, reads and draft printing in production. Record release, schema version, installation date and backup location. No application source changes are needed.

## 5. Backups and recovery

Review [Supabase database backups](https://supabase.com/docs/guides/platform/backups) for the project's plan and retention window. Choose a recovery point target with the owner. A practical starting point is a daily database backup and a backup before every release. If provider backups are unavailable use a scheduled PostgreSQL logical backup with a protected connection, including business tables, permissions, functions, sequences and the private schema. For Auth recovery use a supported project backup or plan for account recreation and explicit reauthorization.

Back up Storage files separately. Copy every object in shop-images with its original path to encrypted storage using a trusted administrative backup process. A database dump alone cannot restore file contents. Preserve deployment configuration in a separate secure store. Keep backups away from the application repository and restrict access. Test recovery periodically on an isolated project, including original invoice logos and the next invoice number. Reconcile counts, sales, outstanding balances and inventory valuation before resuming operations.

## 6. Updating an existing shop

### Release 002 — Settings

On an existing version 001 installation, back up the shop and run [002_settings_where.sql](supabase/migrations/002_settings_where.sql) once in Supabase SQL Editor. The migration replaces the save function with one that targets the single settings row explicitly. Existing business data stays in place. Reload Settings, save an intended change, then refresh to verify it persisted. Leave database update safeguards enabled. Fresh installations using the current setup.sql already include version 002.

### General upgrade procedure

1. Release maintainers add a consecutively numbered SQL migration in supabase/migrations. Published migrations stay immutable. Use a transaction and insert that version into shop_private.schema_versions inside it. Include explicit grants, RLS and administrator checks for new objects. Update setup.sql to represent all migrations in order and test both a fresh install and an upgrade from the preceding release.
2. Run `select * from shop_private.schema_versions order by version;` in the correct project's SQL Editor. Keep a list of the exact migration filenames for this release. Skip every recorded version. Never run setup.sql or seed.sql as an upgrade.
3. Take and verify a pre-update backup. Rehearse against an isolated restored copy. Record starting row counts, stock, balances and sample invoice totals. Pause postings during incompatible changes.
4. Apply each missing migration in numeric order, once, in SQL Editor. Verify each version before continuing. Prefer adding columns, backfilling, and switching code in separate steps. Preserve history, identities, object paths and invoice sequences.
5. Deploy the matching application release with the existing shop environment. Recheck access, reports, stock, old receipts and printing. Resume sales and log the result.
6. If a migration fails, roll back its transaction and stop the rollout. Revert to the previous application release if the schema remains compatible. Otherwise apply the reviewed corrective migration or recover the verified backup to an isolated project. Reconcile any intervening sales before switching traffic. Never reset a live shop to fix an upgrade.
