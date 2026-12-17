# Development status

Updated 15 December 2026 in the Windows project directory.

## Settings update for existing installations

After backing up the shop, run [migration 002](supabase/migrations/002_settings_where.sql) once in Supabase SQL Editor on an existing 001 installation. It fixes the unrestricted UPDATE in the settings branch by targeting the single valid shop record. Reload the application and save the settings again. New installations already include this change in setup.sql.

## Unified Inventory

A single Inventory section contains Products, Categories, Stock purchases, Stock movements and Adjustments & damage. Product details show purchase, movement and sales history. Both older URLs redirect to the relevant Inventory view. The changes work with schema 002. No additional migration is needed.

Browser tests covered English and Arabic inventory tabs, old URLs, browser history, expandable mobile details, a new product and category, receiving stock, checking supplier history and recording damage. The browser suite checked that the tested product, category, stock and expense changes did not call shop_data. The test API emulates the PostgREST response against disposable PGlite. Verify actual PostgREST relationship reads before deployment.

## Implemented

- Next.js App Router, strict TypeScript, npm lockfile, Tailwind, shared UI components and responsive navigation. English and Arabic catalogs, RTL layout, device language preference, editable business identity and a separate receipt locale.
- Email/password login, server session checks, administrator allowlist, explicit database grants, RLS and private image policies. Logo and product uploads are converted to WebP.
- Product and category management, customer records, statements and invoice payments. Stock receiving, weighted costing, history, adjustments and damage records.
- POS with editable prices, discounts, change and credit sales. Atomic posting, stock locks, invoice idempotency, snapshots, returns, refunds and cancellations.
- Operating expenses, date-filtered reports, current inventory and outstanding balances, charts and CSV export. A4 and 80 mm print styles for receipts and statements.
- Fresh initialization in supabase/setup.sql, versioned migrations 001 and 002, opt-in seed, installation guide, backup guidance and release migration process.

## Dialogs and navigation

Each workflow displays one dialog at a time. Back, Close, Escape and a click or tap on the backdrop dismiss the current step. Returning to an earlier step preserves its draft and scroll position. Closing the outer form discards its unsaved changes. A pending save blocks dismissal. The close button stays visible while scrolling.

Browser checks cover English desktop and Arabic touch interactions, including keyboard focus, nested product forms, selection of a newly saved category, a delayed save, mobile navigation, customer search, clearing the cart and returning to a receipt preview from a below-cost warning.

## Local verification

| Check | Result |
| --- | --- |
| npm.cmd run typecheck | Passed |
| npm.cmd run lint | Passed |
| npm.cmd test | 18 passed |
| npm.cmd run build | Passed on Next.js 16.5.1 |
| npm.cmd run test:browser | 14 passed in headless Chrome |
| git check-ignore -v .env.local | Ignored. Original file checksum unchanged |
| Schema 002 | Fresh initialization and upgrade from populated 001 tested, including existing data preservation |

PostgreSQL tests ran against PGlite with local Auth and Storage stubs. Tests cover all nine requested scenarios, weighted cost, access restrictions, discount and payment validation, refunds, partial returns, cancellation, damaged stock, bilingual message keys, historical data and optional demo initialization. Browser tests used a disposable loopback API and this same SQL. New checks cover persisted business settings, paying an open invoice from Customers, customer statements, completing a sale from preview, retaining receipt language and paper, and mobile validation for credit sales. They covered all major screens at 1440 and 390 pixels in English and Arabic, navigation, form and cart persistence during language changes, product creation, inline categories, stock receipt, checkout, receipt reprinting, payment, return, expense, settings, validation, error recovery and empty results. Chrome generated PDF files for English and Arabic at both paper sizes. Screenshots and PDFs are local ignored artifacts in test-results.

## Remaining commissioning work

1. Use the migration above for an existing shop. For a new installation, run supabase/setup.sql once in the intended empty Supabase project. Create the confirmed Auth user and authorize the UUID as described in INSTALLATION.md. No remote schema or business records were changed.
2. Check live Auth, password changes, automatic RLS behavior, Storage uploads and signed image access. Verify on a staging Supabase project before production. Simultaneous multi-session contention was not load-tested. PGlite tests exercise rollback and retry behavior in a single database connection.
3. Confirm physical A4 and thermal printing with the actual printer drivers. Test backup restoration on an isolated project before go-live.
4. Configure branding, verify business details and deploy separately when authorized. No public deployment has been performed.

Routine save_record operations request the changed row and recent inventory activity. Initial load, manual and hourly refreshes, financial transactions and recovery from failed incremental reads still use an administrator-only data snapshot with client-side pagination. For large histories profile the workload and transition to paged queries and database aggregates. Receipt preview and print now have distinct A4 and thermal layouts. The browser's native calendar controls follow its locale settings. The app's own date filters, form labels and period names are translated.
