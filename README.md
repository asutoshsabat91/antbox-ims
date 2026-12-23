# AntBox IMS — Full-Stack Intern Management System

Production-structured Node.js + SQLite full-stack application for the **AntBox Intern Management System (IMS)** with a Roam-inspired (`https://ro.am/`) **Live Floor** Virtual HQ, 3 dashboards (**Candidate**, **Client**, **AntBox**), two-way HRMS attendance sync (`https://people.theantbox.com/`), 3-state Light daily task rollover + donut charts, Qapita Standard vs Actual data dump + donut charts, leave privacy controls, intern-to-manager tickets, and AntBox/Rohit-only direct removal authority.

## Quick Start

```bash
cd /Users/asutoshsabat/.gemini/antigravity/scratch/antbox-ims
npm run reset-db   # Initialize & seed db/antbox_ims.sqlite (42 candidates)
npm start          # Starts full-stack app at http://127.0.0.1:3080
npm test           # Runs all 8 end-to-end API, RBAC, and SQLite tests
```

## Key Workflows Enforced Server-Side

1. **Relational SQLite DB (`db/schema.sql` & `db/seed.mjs`):**
   - `candidates` (42 total: **Natasha** on unassigned bench + **31 Light** interns across 8 teams + **10 Qapita** interns across Cohorts 2 & 3)
   - `client_deployments`, `client_teams`, `clients` (`Light`, `Qapita`, `Kutlerri`), `antbox_users` (**Rohit (Admin)**, **Neha Kapoor**, **Rahul Sharma**)
   - Linked Google Sheets: Master Client Teams (`1L00IwzEeDb6m3dvnGTjyStt5f3RnjSZlTHKAGKZUun8`) and Qapita Standard Metrics (`1cMWWSf7JjirQUxXWPwe0pZMDd7-ZZ31aMabWeymWIa4`).
2. **Light Daily Performance (3-State + Auto-Rollover + Donut Chart):**
   - Action items start as `Not started` → `In progress` → `Completed`.
   - Daily donut chart (0–100%) visible to Light Manager, AntBox AM, and **Rohit (Admin)**.
   - End-of-day automatic rollover (`POST /api/action-items/rollover`) moves unfinished tasks to the next day with a `Rolled over from YYYY-MM-DD` badge.
3. **Qapita Performance (Standard vs Actual Data Dump + Donut Chart):**
   - Editable Standard Metrics benchmarks (`PATCH /api/qapita/standards`).
   - Qapita Manager Data Dump (`POST /api/qapita/dump`) updates SQLite, logs dump history, recalculates Standard vs Actual donut charts, and exports a Google-Sheets-ready CSV with formulas (`GET /api/qapita/export.csv`).
4. **Two-Way HRMS Attendance Sync (`people.theantbox.com` ↔ IMS):**
   - `POST /api/attendance/clock` (`IMS → people.theantbox.com`) and `POST /api/integrations/hrms/webhook` (`people.theantbox.com → IMS`), with a universal Attendance container in every dashboard & sidebar.
5. **Leave Rules & Privacy:**
   - **Light:** AntBox AM (`Neha Kapoor`) approves/rejects; Client Managers see requests read-only.
   - **Qapita:** `Qapita Manager` approves/rejects directly.
   - **Off in Coming Week** widget shown to everyone (including interns for their team).
   - **Manager Leaves** are strictly hidden from interns (`[]` in API payload) and visible to Managers & **Rohit (Admin)**.
6. **Tickets & Direct Removal Authority:**
   - **Intern → Managers** and **Managers ↔ Managers** only (intern-to-intern tickets blocked with `403`).
   - Client Manager **Remove/Replace** creates a ticket to the client's AntBox AM + **CC: Rohit** without removing the candidate.
   - **ONLY Rohit (Admin) or that client's AntBox AM** can execute direct removal/replacement (`POST /api/candidates/:id/execute-remove`); Client Managers receive `403`.
7. **Live Floor (`ro.am` style):**
   - Dedicated **Live Floor** sidebar menu across all 3 dashboards with interactive `Drop In` rooms, hover live-task presence cards, search/status filtering, zoom, and floating bottom dock.
