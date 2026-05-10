
FINANCE ERP SYSTEM
Complete System Architecture Document
Enterprise-Grade • Multi-Tenant • Cloud-Native • Kubernetes-Ready

Tech Stack: Next.js 15 · TypeScript · PostgreSQL · Prisma · Redis · RabbitMQ · Docker
Version 1.0  |  Principal Enterprise Architect Review

# 1. Executive Summary
This document defines the complete production-grade system architecture for a Finance ERP application inspired by Oracle NetSuite, SAP Business One, Xero, and Odoo Finance. The system is designed to handle millions of invoices, thousands of concurrent users, and must support enterprise-grade requirements including multi-tenancy, double-entry accounting, audit trails, and regulatory compliance.

The chosen architecture is a Modular Monolith on Next.js 15, purposefully built to evolve into microservices without re-engineering. This approach provides the speed of a monolith during early phases while preserving clean domain boundaries that allow future decomposition. The system is cloud-native from day one — stateless, containerised, and Kubernetes-ready.

### Key Architectural Pillars
Domain-Driven Design (DDD): Each finance domain (Invoicing, Payments, Accounting, etc.) is a bounded context with its own service layer, repository, and event contracts.
Event-Driven Core: Critical flows (payment allocation, journal generation, notifications) are decoupled via RabbitMQ, enabling horizontal scaling and eventual consistency where safe.
Financial Integrity First: All monetary operations are ACID-transactional, double-entry validated, and immutable via append-only audit logs.
Multi-Tenant Architecture: Row-level tenant isolation with PostgreSQL RLS ensures data separation without sacrificing query performance.
Security by Default: JWT + refresh token rotation, RBAC with fine-grained permissions, rate limiting, encryption at rest and in transit.

# 2. System Architecture Overview
## 2.1 Architecture Pattern: Modular Monolith
The system uses a Modular Monolith pattern — a single deployable Next.js application composed of fully isolated, loosely coupled domain modules. Each module owns its service logic, domain types, and database access patterns. Modules communicate through well-defined internal APIs and async events, never through direct cross-module database queries.

Why not pure Microservices? Finance systems require strict ACID guarantees across operations (e.g., posting a payment must atomically update the invoice balance, create a journal entry, and emit a notification). Distributing these across network calls introduces failure modes that require expensive saga/compensation patterns. A modular monolith provides transactional safety while preserving future extractability.

## 2.2 High-Level Architecture
The system is layered as: CDN/Edge → NGINX Load Balancer → Next.js App Cluster → PostgreSQL Primary + Read Replicas → Redis Cache → RabbitMQ Message Bus → Background Worker Pool.

## 2.3 Frontend Architecture
Next.js 15 App Router with React Server Components (RSC) as the default. Data-heavy pages (invoice lists, reports, ledgers) are server-rendered for performance and SEO. Interactive components (forms, approval dialogs, real-time dashboards) use Client Components with minimal hydration surface. State is kept close to the component tree; global state (auth session, tenant context) lives in React Context with server-side hydration.

## 2.4 Backend Architecture
The backend lives inside the same Next.js project under /src/server. It exposes a type-safe API surface via Next.js Route Handlers (REST) and Server Actions (form mutations). A dedicated service layer handles business logic. Repositories abstract all Prisma/database access. Domain events are published to RabbitMQ for async processing.

# 3. Architecture Diagrams
## 3.1 Overall System Architecture
┌─────────────────────────────────────────────────────────────────────┐
│                        CLIENT TIER                                  │
│  Browser / Mobile App   →   CDN (Vercel Edge / CloudFront)         │
└──────────────────────────────────┬──────────────────────────────────┘
│ HTTPS
┌──────────────────────────────────▼──────────────────────────────────┐
│                     GATEWAY / LOAD BALANCER                         │
│              NGINX  (rate limiting, SSL termination)                 │
└──────────────────────────────────┬──────────────────────────────────┘
│
┌──────────────────────────────────▼──────────────────────────────────┐
│                  APPLICATION TIER (Kubernetes Pods)                  │
│                                                                      │
│   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐               │
│   │ Next.js Pod │  │ Next.js Pod │  │ Next.js Pod │ (HPA scaled)  │
│   │  App + API  │  │  App + API  │  │  App + API  │               │
│   └──────┬──────┘  └──────┬──────┘  └──────┬──────┘               │
└──────────┼────────────────┼────────────────┼──────────────────────┘
│                │                │
┌──────────▼────────────────▼────────────────▼──────────────────────┐
│                    DATA & MESSAGING TIER                            │
│                                                                     │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────┐              │
│  │ PostgreSQL  │  │   Redis      │  │  RabbitMQ    │              │
│  │  Primary    │  │   Cache +    │  │  Event Bus   │              │
│  │ + Replicas  │  │   Sessions   │  │  + DLQ       │              │
│  └─────────────┘  └─────────────┘  └──────────────┘              │
└────────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────────┐
│              BACKGROUND WORKER TIER                                 │
│   Worker Pod: Email / PDF Gen / Reconciliation / Audit / Reports   │
└────────────────────────────────────────────────────────────────────┘

## 3.2 Authentication Flow
Client                   Next.js                  Auth.js / DB
│                         │                          │
│──POST /auth/login───────►│                          │
│                         │──validate credentials────►│
│                         │◄──user + roles────────────│
│                         │──generate JWT (15min) ────┤
│                         │──generate Refresh (7d) ───┤
│                         │──store Refresh in DB  ────►│
│◄─JWT + HttpOnly Cookie──│                          │
│                         │                          │
│──API request + JWT──────►│                          │
│                         │──verify JWT signature     │
│                         │──check RBAC permissions   │
│◄─200 response───────────│                          │
│                         │                          │
│──JWT expired, send RT───►│                          │
│                         │──validate RT in DB───────►│
│                         │──rotate RT (old revoked)──►│
│◄─new JWT + new RT───────│                          │

## 3.3 Payment Allocation Flow
Client            PaymentService        InvoiceService       AccountingService
│                    │                      │                     │
│──POST /payments────►│                      │                     │
│                    │──BEGIN TRANSACTION    │                     │
│                    │──create payment record│                     │
│                    │──allocate to invoices─►│                     │
│                    │                      │──update balances      │
│                    │                      │──mark invoice status  │
│                    │◄─allocation result───│                     │
│                    │──handle overpayment   │                     │
│                    │──COMMIT TRANSACTION   │                     │
│                    │──publish PaymentAllocated event             │
│◄─payment created───│                      │                     │
│                    │     (async)           │                     │
│                    │──RabbitMQ event───────────────────────────►│
│                    │                      │──create journal entries│
│                    │                      │──Dr Accounts Receivable│
│                    │                      │──Cr Cash Account       │

# 4. Frontend Architecture
## 4.1 Next.js App Router Structure
The App Router directory organises routes into logical groups using route group parentheses. Authentication routes are separated from application routes. Each major domain gets its own route segment, enabling code-splitting per module.

src/app/
├── (auth)/                  # Auth layout (login, register, forgot-password)
│   ├── login/page.tsx
│   └── register/page.tsx
├── (dashboard)/             # Main app shell with sidebar nav
│   ├── layout.tsx           # Dashboard layout + RBAC guard
│   ├── invoices/
│   │   ├── page.tsx         # Server Component - list
│   │   ├── [id]/page.tsx    # Server Component - detail
│   │   └── new/page.tsx     # Client Component - form
│   ├── payments/
│   ├── credit-notes/
│   ├── accounting/
│   └── reports/
├── api/                     # Route Handlers (REST API)
│   ├── auth/[...nextauth]/route.ts
│   ├── invoices/route.ts
│   └── payments/route.ts

## 4.2 Server vs Client Components Strategy

## 4.3 State Management Strategy
No global state library (Redux/Zustand) is used for server-fetched data — Next.js Server Components fetch directly. Client-side state is handled with:
React Context: Auth session, tenant context, notification count — app-wide singletons.
React Hook Form + Zod: All forms. Validation schemas are shared between client (runtime) and server (Server Action validation).
URL State (nuqs): Filter state, pagination, sort order stored in URL search params — enables shareable, bookmarkable views.
React Query (TanStack): Used only for client-initiated mutations and optimistic updates (e.g., real-time status polling).

## 4.4 Caching & Data Fetching
Next.js fetch() with cache tags is used for Server Components. Every entity type has a cache tag (e.g., invoices:tenant-123). Mutations call revalidateTag() to invalidate precisely. Static segments (reference data like tax codes, currencies) use long-lived cache. Dynamic financial data (balances, ledger entries) is always fresh-fetched on RSC renders.

# 5. Backend Architecture
## 5.1 Layered Architecture
The backend follows a strict four-layer architecture. Each layer has a single responsibility and dependencies only flow downward:

┌───────────────────────────────────────┐
│  API Layer (Route Handlers / Actions)  │  ← HTTP / form boundaries
├───────────────────────────────────────┤
│  Service Layer (Business Logic)        │  ← Use cases, orchestration
├───────────────────────────────────────┤
│  Repository Layer (Data Access)        │  ← Prisma queries, transactions
├───────────────────────────────────────┤
│  Domain Layer (Entities + Events)      │  ← Value objects, domain events
└───────────────────────────────────────┘

## 5.2 API Layer
Route Handlers handle REST-style external API calls (webhooks, integrations, mobile clients). Server Actions handle form submissions and mutations directly from Server/Client Components, eliminating the need for intermediate API endpoints for internal UI flows. All inputs are validated with Zod schemas at the API boundary before reaching the service layer.

## 5.3 Service Layer
Services contain all business logic and orchestration. They are plain TypeScript classes with no framework dependencies. Services call repositories for data access and emit domain events to the event bus. Services never access the database directly — only through repositories. Cross-module operations (e.g., InvoiceService calling AccountingService) happen through well-defined service interfaces.

## 5.4 Repository Layer
Repositories encapsulate all Prisma interactions. Each module has its own repository. Repositories handle transactions, eager loading strategies, and query optimisation. They return domain entities, not raw Prisma types. The repository interface is typed and testable — integration tests can swap in test repositories.

## 5.5 Event-Driven Architecture
Domain events are the backbone of async flows. When a payment is posted, a PaymentPosted event is published to RabbitMQ. Consumers (AccountingService, NotificationService, AuditService) react independently. This decouples the payment flow from journal generation — if the accounting worker fails, it retries without blocking the payment response.

## 5.6 Error Handling Strategy
A Result<T, E> pattern (inspired by Rust) is used throughout the service layer. Services return typed error variants (InvoiceNotFoundError, InsufficientCreditError, DuplicatePaymentError) rather than throwing exceptions. The API layer maps these to appropriate HTTP status codes. Unexpected errors bubble up to a global error boundary that logs to the observability stack and returns a sanitised error response.

# 6. Module Architecture
Each module is a self-contained bounded context. The directory structure enforces boundaries — modules cannot import from each other's internals. Cross-module calls go through published interfaces in /src/modules/<name>/index.ts.

## 6.1 Authentication Module

## 6.2 Customer Management Module

## 6.3 Invoice Management Module

## 6.4 Payment Management Module

## 6.5 Overpayment Management Module

## 6.6 Credit Notes Module

## 6.7 Accounting Module

## 6.8 Reporting Module

## 6.9 Notifications Module

## 6.10 Audit Logs Module

# 7. Database Architecture
## 7.1 PostgreSQL Strategy
PostgreSQL 16 is the single source of truth for all transactional data. Its rich feature set (row-level security, declarative partitioning, JSONB, generated columns, advisory locks) covers all ERP requirements without needing a secondary SQL database. A separate read replica cluster serves reporting and analytics queries.

## 7.2 Multi-Tenant Strategy
Row-Level Security (RLS) is the primary tenant isolation mechanism. Every table includes a tenant_id column. PostgreSQL RLS policies enforce that every query from the application can only see rows matching the current_setting('app.current_tenant_id') variable set at session start. This provides hard isolation at the database level — even if application code has a bug, cross-tenant data leakage is impossible.

All Prisma queries are wrapped in a middleware that sets app.current_tenant_id before any query executes.

## 7.3 Core Table Design

## 7.4 Partitioning Strategy
High-volume tables are partitioned to maintain query performance at scale:
invoices: Range partitioned by created_at (monthly). Queries almost always filter by date range.
journal_lines: Range partitioned by posting_date (monthly). Trial balance queries stay within current period partition.
audit_logs: Range partitioned by timestamp (monthly). Historical audit queries scan specific partitions only.
payments: Range partitioned by payment_date (monthly).

## 7.5 Indexing Strategy

## 7.6 Transaction Strategy
All financial mutations use serializable isolation for critical paths (payment allocation, journal posting). Read operations use read committed for performance. Advisory locks prevent concurrent double-allocation of the same invoice. Prisma's $transaction() with the interactiveTransactions feature wraps multi-table operations.

## 7.7 Audit Strategy
A PostgreSQL trigger function captures before/after JSONB snapshots on every UPDATE and DELETE on financial tables. These are written to audit_logs asynchronously via a trigger-to-queue pattern, keeping the main transaction fast. The audit_logs table uses a dedicated PostgreSQL role with INSERT-only grants — even the application user cannot UPDATE or DELETE audit records.

# 8. Authentication & Security Architecture
## 8.1 JWT & Session Strategy
Auth.js (NextAuth.js) manages authentication. JWTs are short-lived (15 minutes) and signed with RS256 (asymmetric) to allow stateless verification at the edge. Refresh tokens are long-lived (7 days), stored server-side in PostgreSQL, and rotated on every use. Revoked refresh tokens are maintained in a Redis blocklist for instant invalidation.

## 8.2 RBAC Implementation
Roles are hierarchical (Super Admin > Tenant Admin > Finance Manager > AR Clerk > Read-Only Viewer). Permissions are resource:action pairs (invoices:create, payments:approve, reports:export). The permission check happens in a middleware layer before reaching the service layer. UI components query the session's permission set to conditionally render actions — preventing confusion but not replacing server-side checks.

## 8.3 API Security
Rate Limiting: NGINX enforces per-IP limits (100 req/min general, 10 req/min auth endpoints). Redis tracks sliding window counters.
CSRF Protection: SameSite=Strict cookies for session tokens. CSRF tokens for state-changing operations.
XSS Protection: React's default HTML escaping + strict Content Security Policy headers via NGINX.
SQL Injection: Prisma's parameterised queries eliminate SQLi vectors entirely.
Secrets: Never in code — loaded from environment variables injected by Kubernetes Secrets / AWS Secrets Manager.
Encryption at Rest: PostgreSQL tablespace encryption + AWS RDS encryption for managed deployments.
TLS: All traffic uses TLS 1.3. Internal cluster traffic uses mTLS between services.

## 8.4 Approval Workflow Security
Multi-level approvals (e.g., payments above a threshold) require cryptographic confirmation — the approver's action is recorded with their JWT sub claim, IP address, timestamp, and a hash of the approved payload. This creates a non-repudiable approval chain stored in the audit log.

# 9. Payment & Overpayment Architecture
## 9.1 Payment Allocation Engine
The allocation engine is the most complex component in the system. It must handle: full payment to a single invoice, partial payment, multi-invoice allocation (one payment covers multiple invoices), excess payment (overpayment), and payment with credit note combined allocation.

## 9.2 Allocation Algorithm
When a payment arrives, the engine runs the following algorithm within a serializable transaction:
Acquire advisory lock on customer_id to prevent concurrent allocation conflicts.
Load all UNPAID and PARTIAL invoices for the customer, ordered by due_date ASC (oldest first — configurable).
Allocate payment amount sequentially across invoices until the payment amount is exhausted.
For each invoice touched: calculate new balance_due, update invoice status (PARTIAL if balance > 0, PAID if balance = 0).
If payment amount > sum of all open balances: calculate overpayment = payment_amount - total_allocated.
If overpayment > 0: create a CustomerCreditEntry record, emit OverpaymentDetected event.
Create journal entries: Dr Accounts Receivable, Cr Cash/Bank for total payment; Dr Overpayment Liability for any excess.
Commit transaction. Publish PaymentAllocated event.

## 9.3 Payment State Machine
PENDING ──────► PROCESSING ──────► ALLOCATED ──────► RECONCILED
│                 │                  │
│                 ▼                  ▼
│             FAILED           REVERSED (reversal creates contra journal)
▼
CANCELLED

## 9.4 Overpayment Handling
Overpayments are surfaced as a Customer Credit Account — a running balance per customer per currency. The credit can be:
Applied to future invoices: AR Clerk selects a credit amount to apply; system creates a CreditApplication record and adjusts the invoice balance.
Refunded: A refund request is raised, approved, and processed. On approval, a refund payment record is created and a reversal journal posted.
Held on account: Customer preference — credit sits as a liability on the books until used.

## 9.5 Multi-Currency Payment Handling
When a payment currency differs from the invoice currency, the system fetches the exchange rate for the payment date from the exchange_rates table (sourced from a daily ECB/Open Exchange Rates job). The payment is allocated at the historical rate. Any FX gain/loss is calculated as the difference between the invoice rate and payment rate, posted to a dedicated FX Gain/Loss ledger account.

## 9.6 Reconciliation Architecture
A nightly reconciliation job runs as a background worker. It cross-checks: sum of payment_allocations per invoice equals the invoice's total_paid amount; sum of journal_line debits equals sum of credits per journal_entry; customer credit balance equals sum of unallocated credit entries. Discrepancies are flagged in a reconciliation_exceptions table and alert the finance team.

# 10. Accounting Architecture
## 10.1 Double-Entry Journal Engine
Every financial event produces a balanced journal entry. A journal_entry record is the header (date, reference, description, posting period). journal_lines are the legs — each leg credits or debits an account. A database constraint enforces that SUM(debit_amount) = SUM(credit_amount) for every journal_entry_id. This constraint is checked at the PostgreSQL level, not just the application level.

## 10.2 Chart of Accounts Structure

## 10.3 Journal Templates for ERP Events

## 10.4 Period Management
Fiscal periods are created per tenant at year-start. Only OPEN periods accept new journal postings. Period close is a two-step process: soft-close (new transactions blocked; adjustments allowed) then hard-close (fully locked). A period cannot be closed if the trial balance is out of balance. Comparative period reporting reads from closed period snapshots for performance.

# 11. Reporting Architecture
## 11.1 Reporting Database Strategy
Reports run against read replicas to avoid impacting the primary database. Heavy analytical queries (AR Aging, Trial Balance, Balance Sheet) use PostgreSQL CTEs and window functions. Snapshots of period-end reports are cached in report_snapshots to serve historical views instantly without recomputing.

## 11.2 Core Financial Reports

## 11.3 Export Strategy
Report exports (PDF, Excel, CSV) are handled asynchronously. The user requests an export; a job is queued to RabbitMQ. A worker generates the file (using Puppeteer for PDF, ExcelJS for XLSX) and stores it in S3. A signed URL is delivered to the user via an in-app notification. This prevents large exports from blocking the web server.

# 12. Caching Strategy

Cache Invalidation: Event-driven invalidation is preferred over TTL-based expiry for financial data. When a payment is posted, the payment service calls redis.del('credit_balance:customer-id') and revalidateTag('invoices:tenant-id'). This ensures consistency without requiring page refresh.

# 13. Queue & Background Job Architecture
## 13.1 RabbitMQ Exchange Design

## 13.2 Background Jobs

## 13.3 Retry & Dead Letter Strategy
All queue consumers implement exponential backoff: retry after 1s, 5s, 30s, 5min, 30min (configurable). After max retries, the message moves to the Dead Letter Exchange. An alerting rule fires on any DLX message arrival. Failed accounting journal jobs are particularly critical — they trigger a P1 alert and manual reconciliation process.

# 14. Scalability Strategy
## 14.1 Horizontal Application Scaling
Next.js application pods are stateless — no local file system state, no in-memory session. All session state is in Redis. This enables Kubernetes Horizontal Pod Autoscaler to scale pods based on CPU/memory and custom RabbitMQ queue depth metrics. Target: 3 pods baseline, scaling to 20+ under load.

## 14.2 Database Scaling

## 14.3 CDN Strategy
Static assets (JS bundles, fonts, images) are served from CloudFront / Vercel Edge CDN. Next.js Server Component HTML output for non-personalised pages (e.g., public-facing invoice preview) is edge-cached. API responses are never CDN-cached — they always hit the origin for data freshness.

# 15. DevOps Architecture
## 15.1 Docker Strategy
Every service has a multi-stage Dockerfile: builder stage (compile TypeScript, run tests) and production stage (minimal node:alpine image, non-root user). Docker Compose handles local development (Postgres, Redis, RabbitMQ, app). The production image is under 200MB.

## 15.2 CI/CD Pipeline (GitHub Actions)
PR opened: Lint (ESLint, Prettier), Type check, Unit tests, Integration tests against a test database, Security scan (Snyk).
Merge to main: Build Docker image, push to ECR/GCR, deploy to staging environment.
Deploy to staging: Run Playwright E2E tests, run database migration dry-run, smoke test key flows.
Manual approval gate: Finance domain lead reviews staging results.
Deploy to production: kubectl rollout with zero-downtime rolling update, run post-deploy health checks.

## 15.3 Environment Strategy

## 15.4 Database Migration Strategy
Prisma Migrate manages schema versions. Migrations are forward-only (no down migrations in production — instead create a corrective migration). Every migration is reviewed for: backward compatibility with running pods during rolling deployment, index creation with CONCURRENTLY to avoid table locks, and estimated execution time on production data volume.

# 16. Monitoring & Observability
## 16.1 Observability Stack

## 16.2 Business-Level Monitoring
Beyond infrastructure metrics, the system tracks financial operation metrics: invoice creation rate per hour, payment processing success rate, average time-to-payment, journal posting latency, reconciliation discrepancy count. Anomalies (e.g., payment success rate drops below 99%) trigger alerts to the finance operations team, not just the engineering team.

# 17. Disaster Recovery Strategy

# 18. Recommended Folder Structure
finance-erp/
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── (auth)/               # Auth routes
│   │   ├── (dashboard)/          # Authenticated app
│   │   │   ├── layout.tsx
│   │   │   ├── invoices/
│   │   │   ├── payments/
│   │   │   ├── credit-notes/
│   │   │   ├── accounting/
│   │   │   └── reports/
│   │   └── api/                  # Route Handlers
│   ├── modules/                  # Domain modules
│   │   ├── auth/
│   │   │   ├── index.ts          # Public interface
│   │   │   ├── auth.service.ts
│   │   │   ├── auth.repository.ts
│   │   │   └── auth.types.ts
│   │   ├── invoices/
│   │   │   ├── index.ts
│   │   │   ├── invoice.service.ts
│   │   │   ├── invoice.repository.ts
│   │   │   ├── invoice.types.ts
│   │   │   └── invoice.events.ts
│   │   ├── payments/
│   │   ├── overpayments/
│   │   ├── credit-notes/
│   │   ├── accounting/
│   │   ├── reporting/
│   │   ├── notifications/
│   │   └── audit/
│   ├── server/                   # Cross-cutting server concerns
│   │   ├── db/                   # Prisma client singleton
│   │   ├── redis/                # Redis client
│   │   ├── queue/                # RabbitMQ producers/consumers
│   │   ├── auth/                 # Auth.js config
│   │   └── middleware/           # RBAC, rate-limit, tenant
│   ├── components/               # Shared UI components
│   │   ├── ui/                   # shadcn/ui re-exports
│   │   ├── finance/              # Domain-specific components
│   │   │   ├── InvoiceTable/
│   │   │   ├── PaymentForm/
│   │   │   └── LedgerView/
│   │   └── layout/               # Sidebar, Topbar, Breadcrumb
│   ├── lib/                      # Pure utility functions
│   │   ├── currency.ts
│   │   ├── date.ts
│   │   └── validation/           # Shared Zod schemas
│   └── types/                    # Global TypeScript types
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── workers/                      # Background worker processes
│   ├── accounting.worker.ts
│   ├── notification.worker.ts
│   ├── reconciliation.worker.ts
│   └── report.worker.ts
├── infra/                        # Infrastructure as code
│   ├── docker/
│   │   ├── Dockerfile
│   │   └── docker-compose.yml
│   └── k8s/
│       ├── deployment.yaml
│       ├── service.yaml
│       ├── hpa.yaml
│       └── ingress.yaml
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/                      # Playwright tests
└── .github/workflows/
├── ci.yml
└── deploy.yml

# 19. Recommended Engineering Standards
## 19.1 Code Standards
TypeScript strict mode enabled — no any types in production code.
ESLint with @typescript-eslint/recommended + custom rules for module boundary enforcement.
Prettier for formatting — enforced in CI.
Conventional Commits (feat:, fix:, chore:) — enforced by commitlint hook.
No direct cross-module imports — modules communicate only through their index.ts interface.

## 19.2 Testing Strategy

## 19.3 Git Strategy
Trunk-based development: short-lived feature branches (< 2 days), merge to main.
Protected main branch: requires 2 approvals, all CI checks green, no force-push.
Feature flags: unfinished features merge behind a flag — prevents long-lived branches.
Semantic versioning: automated by semantic-release from commit messages.

# 20. Future Scalability Roadmap
## 20.1 Microservices Extraction Path
The modular monolith is designed as a pre-microservices architecture. When individual modules hit scaling or team-ownership limits, they can be extracted:
Phase 1 (Year 1-2): Modular Monolith as documented. Single deploy, one team.
Phase 2 (Year 2-3): Extract Reporting and Notification as separate services. Low coupling, no transactional dependency. Easiest first extraction.
Phase 3 (Year 3+): Extract Accounting as a dedicated Financial Ledger Service. At this point, inter-module event contracts are already defined — extraction is a deployment change, not a code rewrite.
Phase 4: Extract Payment Engine as a dedicated service with its own database. Requires saga pattern for distributed transactions.

## 20.2 Event Sourcing & CQRS
The accounting journal is already event-sourced by nature — journal_entries are immutable append-only records. Extending this to CQRS is a natural evolution: the write model continues through journal_entries; the read model builds materialized views (account balances, period summaries) from the journal event stream. Apache Kafka (replacing RabbitMQ) would power the event stream at this scale with full event replay capability.

## 20.3 AI Integration Opportunities
Anomaly Detection: ML model flags unusual payment patterns, potential duplicate invoices, or suspicious journal entries for human review.
Intelligent Allocation: Instead of FIFO allocation, an ML model learns customer-preferred allocation patterns.
Natural Language Reporting: LLM-powered query interface — 'Show me all overdue invoices for customers with credit limit above $50k.'
Predictive Cash Flow: Time-series forecasting of expected payment dates based on customer payment history.

## 20.4 Multi-Region Deployment
For global enterprise customers, the system evolves to active-active multi-region with CockroachDB or Spanner replacing single-region PostgreSQL, providing global ACID transactions. Regional deployments reduce latency for local users while maintaining global financial consistency. Per-region data residency compliance (GDPR, data sovereignty) is enforced at the tenant configuration level.

END OF ARCHITECTURE DOCUMENT
This document is confidential and intended for principal engineering review.