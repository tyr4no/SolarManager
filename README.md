# SolarManager

Single-shop inventory, POS, customer accounts and financial reporting for a physical store. English and Arabic are supported independently on screen and on printed receipts. This project uses Next.js App Router, strict TypeScript, Tailwind, shadcn-style source components, Radix UI, React Hook Form, Zod, Supabase, Recharts and Sonner. Inter and Cairo are served from local npm packages.

## Existing installation with a missing WHERE clause error

Run [migration 002](supabase/migrations/002_settings_where.sql) in the existing project's SQL Editor after taking a backup. Reload Settings and save again. Do not rerun setup.sql on an existing database.

## Getting started on Windows

1. Install Node.js 24 LTS or a compatible newer Node.js with npm, Git, VS Code and Chrome. Open this folder in VS Code. In its PowerShell terminal run `npm.cmd ci`. The .cmd suffix works with PowerShell policies that restrict npm.ps1.
2. In the [Supabase dashboard](https://supabase.com/dashboard) create a project for this shop or use its existing empty project. Enable email/password login and disable public signup. Keep the Data API enabled for public. Automatic grants can stay disabled and automatic RLS can stay enabled.
3. If missing, create .env.local with `Copy-Item .env.example .env.local`. Enter NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the project's Connect panel. Never put a service-role key, secret key or database password here. Restart after local changes.
4. Open [supabase/setup.sql](supabase/setup.sql) in VS Code. Copy the entire script to the project's SQL Editor and run it once. The script is transactional and includes migrations 001 and 002. Do not run both copies.
5. Under Authentication → Users create the owner's email/password user. Mark the email confirmed. Copy the user's UUID.
6. In SQL Editor replace the placeholder and run the following statement.

```sql
insert into public.admin_profiles (id) values ('REPLACE_WITH_AUTH_USER_UUID'::uuid);
```

7. Under Storage confirm that shop-images exists and is private. Setup already installs the policies. Upload a product image and a business logo through the app. The app converts images to WebP and uses signed read URLs. A small copy of the logo is cached for subsequent logins on that browser. First-time visitors see the application mark.
8. For a disposable demo project only, run [supabase/seed.sql](supabase/seed.sql) once after authorizing an administrator. It posts real sample transactions to that project. Skip it for a working business.
9. Start with `npm.cmd run dev`. Open [localhost](http://localhost:3000) and sign in. Configure Settings before entering sales. Start with a category, add a product, receive stock and create a sale.
10. Run the checks below. Browser tests require a fresh production build, local Chrome and free ports 3180 and 54329. For Playwright Chromium, install it with `npx.cmd playwright install chromium` and set `$env:PW_BROWSER='chromium'` first.
11. Use `npm.cmd run build` and `npm.cmd start` to run the production server locally.
12. For an independent deployment, backups, release updates and migration safety, follow [INSTALLATION.md](INSTALLATION.md).

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
```

## Operations

* Open Inventory for Products, Categories, Stock purchases, Stock movements and Adjustments & damage. Choose a product to review pricing, purchases, movements and original sales. Use Add Stock when merchandise arrives. Corrections require a reason. The older /products and /categories URLs redirect to Inventory.

* Dashboard defaults to today in Asia/Beirut. Financial filters apply to business dates. The current inventory and customer balances always reflect the present. A custom range with matching endpoints selects one day. The daily chart and CSV include dates with activity. The sales count tracks posted invoices, including those subsequently reversed.
* Enter quantities with up to three decimal places for fractional units. Piece and box quantities must be whole numbers. Unit cost is a weighted average with eight decimal places. Opening quantities establish a cost basis. Subsequent cost changes go through Add Stock. Stock purchases are assets and never create operating expenses.
* When the amount paid is blank, the POS assumes full payment. Enter 0 for an unpaid sale and select an active customer. Preview does not post. A price override only applies to that line. A below-cost price requires confirmation. The payment ledger excludes change.
* Invoices record original names, shop details, logo path, warranty, customer details, tender and prices. Keep uploaded files to preserve historical printing. Sale history shows current figures after corrections. Opening a receipt reproduces the original. Use the customer statement for current balances. Additional payments are recorded per invoice.
* SQL rounds extended line amounts to cents. It allocates discounts using cumulative rounded totals and apportions returns the same way. This avoids leftover cents on the last return. Returns reduce unpaid debt first, then require an explicit refund acknowledgment for overpayment. The owner pays refunds outside this system. Cancel restores all remaining units and reverses the remaining amounts. Unsellable returns generate a matching damage movement. Damage is a stock movement, with no automatic operating expense.
* Sales use the selected date for revenue, cost recognition and any initial collection. The actual posting time determines inventory order, including for backdated sales. They consume current cost and do not replay older purchases. Subsequent payments use their own dates. Reversals and refunds use the current Beirut date. The sale ID prevents a retried checkout from creating another invoice. Invoice numbers are sequential across years and gaps can occur after rollbacks.
* A4 printing uses CSS page sizing. For 80 mm choose the matching paper in the printer driver and use 100% scale with browser headers and footers off. Print or save PDF opens the browser print dialog. Select the PDF destination manually.
* Interface choices persist in a cookie. Language changes preserve cart contents and open form values in memory. Closing the browser, reloading, or signing out discards unsaved state. The app requires a network connection. A manually selected interface language overrides the shop default on that device.
* Use one currency per installation. Currency settings control formatting only and do not convert historical figures. Mixed-currency accounting is outside this application.

## Project map

- app and proxy.ts handle route rendering and session cookies. Supabase validates the user on the server. Only users listed in admin_profiles can read business records or use write functions.
- components contains screens, reusable tables, dialogs, registration-free login, receipts and form controls. lib/model.ts provides the accounting and date helpers. messages/en.json and messages/ar.json contain UI text.
- supabase/migrations contains versioned database changes. setup.sql is the consolidated fresh-install script. No publishable key can run these administrative steps.
- tests runs disposable PostgreSQL through PGlite with minimal Auth and Storage stubs. Browser tests run against a loopback-only fixture using that database. They do not provision Supabase or replace production storage. Only run the test servers on a trusted workstation.
- Initial load, periodic refresh, sales and financial corrections use an administrator-only snapshot with local pagination. Ordinary save_record operations read the changed row and recent stock activity through Supabase, falling back to a snapshot if reconciliation fails. Measure load time and memory as history grows. Move reports and large tables to paginated server queries before scaling up.

See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) for verification and remaining manual checks.
