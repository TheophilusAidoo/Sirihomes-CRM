# SIRIHOMES CRM

Real estate CRM and lead management system built for **SIRIHOMES**.

## Features
- **Leads & Pipeline** — Create, search, filter, assign, and group leads, with duplicate phone detection and a shared Lead Pool.
- **Calls & Follow-ups** — Log calls, schedule follow-ups, track overdue/missed items, and book client meetings.
- **Sales & Reports** — Track closed deals, revenue, agent performance, and export reports to Excel (`.xlsx`), CSV, or print.
- **Team & HR** — Manage employees, daily check-in/check-out attendance, leave requests, and role-based permissions.
- **Custom Branding** — Admins can update the company name or upload a logo (and optionally display the logo instead of the text name) in **Administration → System Settings**.
- **Mobile Friendly** — Responsive layout with a mobile bottom navigation bar, quick search, and touch-friendly forms.

## Requirements
- **Node.js** 20 or 22
- **MySQL 8.0+** or **MariaDB 10.4+**

## Running Locally
1. Copy `.env.example` to `.env.local` and fill in your database URL, `AUTH_SECRET`, and admin login details:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up the database tables, roles, and Super Admin account:
   ```bash
   npm run db:setup
   ```
4. Build and start the app:
   ```bash
   npm run build
   npm start
   ```
5. Open **[http://localhost:3000](http://localhost:3000)** and sign in with your Super Admin email and password.

## Deploying to Production
1. Create a MySQL database and user on your hosting panel.
2. Upload the project files (excluding `.env.local`, `node_modules`, and `.git`).
3. Create a `.env` file on the server with your production `DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET`, `APP_URL`, and `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
4. Install dependencies and initialize the database:
   ```bash
   npm ci
   npm run db:setup
   ```
5. Build (`npm run build`) and start the app (`npm start` or `node server.js`).
