# KPCMP — Kerala Psychosocial Counselling & Case Management Platform
**State Mental Health Authority / District Mental Health Programme (DMHP)**  
*Department of Health & Family Welfare, Government of Kerala*

---

## Overview

KPCMP is a secure case-management and Management Information System (MIS) designed for psychologists and counsellors operating across Kerala's 14 districts (PHC/CHC/school counselling cells). 

> **Governance Compliance**: Built in strict adherence to the **Mental Healthcare Act 2017** and **Digital Personal Data Protection (DPDP) Act 2023**. Every data access decision is treated as a privacy decision.

---

## Core Architecture & Scaffold Principles (Phase 0)

1. **Folder-Based Structure**:
   - `/app`: Next.js App Router route structure (`/app/[locale]/...`, `/app/api/health/route.ts`)
   - `/components`: Bilingual UI components with zero hardcoded strings
   - `/lib`: Core shared security & governance logic:
     - `auth-scoping.ts`: Server-side RBAC scoping (`getScopedCaseQuery(user)`) across all 14 districts
     - `audit-logger.ts`: Interceptor logging every read/write without PII/PHI leakage
     - `encryption-stub.ts`: Field-level encryption interface (DPDP Act compliance)
     - `i18n.ts`: Dictionary loader for Malayalam (`ml`) and English (`en`)
   - `/prisma`: PostgreSQL schema (`schema.prisma`) and seed generator (`seed.ts`)
2. **Role-Based Access Control (RBAC)**:
   - `COUNSELLOR` — Scoped to specific assigned facility/district
   - `DISTRICT_COORDINATOR` — District-wide access
   - `STATE_ADMIN` & `SUPER_ADMIN` — State-wide visibility across all 14 districts
3. **Mandatory Audit Logging**: Interceptor logs actor, action, entity, timestamp.
4. **Data Hygiene**: Seed scripts generate **obviously fake demo data** (e.g. `"TEST CLIENT — DO NOT USE REAL NAMES"`). Never use real names or realistic Indian phone numbers.

---

## Local Setup & Quickstart

### 1. Prerequisites
- Node.js >= 18
- Docker & Docker Compose (for local PostgreSQL)

### 2. Launch Local PostgreSQL Database
```bash
docker-compose up -d
```
*This starts PostgreSQL 15 on port `5432` with user `kpcmp_user` and database `kpcmp_db`.*

### 3. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 4. Install Dependencies & Generate Prisma Client
```bash
npm install
npm run prisma:generate
```

### 5. Run Database Migrations
To create tables in your local PostgreSQL database:
```bash
npm run prisma:migrate
```

### 6. Seed Fake Demo Data
To populate the database with fake test accounts:
```bash
npm run prisma:seed
```

### 7. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Health Check API Endpoint

Verify infrastructure health at `/api/health`:
```bash
curl http://localhost:3000/api/health
```

Expected Response:
```json
{
  "status": "HEALTHY",
  "service": "KPCMP (Kerala Psychosocial Counselling & Case Management Platform)",
  "version": "1.0.0-phase0",
  "localesSupported": ["en", "ml"],
  "checks": {
    "databaseConfigured": true,
    "rbacLayer": "ACTIVE",
    "auditLogger": "ACTIVE",
    "fieldEncryption": "ACTIVE_DEV_STUB"
  }
}
```

---

## Next Steps

Following confirmation of this Phase 0 scaffold, development will proceed to **Phase 1: Data Model & Schema Definition**.
