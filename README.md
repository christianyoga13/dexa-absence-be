# WFH Attendance & Employee Monitoring — Backend (NestJS Microservices)

## Services
- `apps/api-gateway` (HTTP Port `3000`): REST API, JWT Auth (`HttpOnly` cookie), RBAC, authenticated proof photo streaming (`/api/attendance/proof/:filename`), Multer + magic-byte upload validation, TCP client routing.
- `apps/employee-service` (TCP `127.0.0.1:3001`, MySQL `db_employee`): Auth credential validation, Employee Master CRUD, auto-NIP generator, non-prod seeder.
- `apps/attendance-service` (TCP `127.0.0.1:3002`, MySQL `db_attendance`): Daily WFH Clock-In / Clock-Out (WIB `Asia/Jakarta`), history, HRD view-only monitoring.

## Quick Start
```bash
cp .env.example .env   # isi JWT_SECRET minimal 32 karakter
npm install
npm run db:up
npm run dev
```

## Demo Accounts (Auto-seeded in non-production)
- HRD Admin: `hrd@dexagroup.com` / `Admin123!`
- Employee: `budi@dexagroup.com` / `Employee123!`
- Employee: `siti@dexagroup.com` / `Employee123!`
