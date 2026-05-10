// ============================================================================
// Domain Module Boundary — Public interface for all domain modules
// Architecture: "Each module is a self-contained bounded context"
// "Modules communicate through well-defined internal APIs and async events"
// ============================================================================
// Modules will be created in subdirectories:
//   src/modules/invoices/
//   src/modules/payments/
//   src/modules/customers/
//   src/modules/credit-notes/
//   src/modules/accounting/
//   src/modules/reporting/
//   src/modules/notifications/
//   src/modules/audit/
// ============================================================================
// Each module exports:
//   index.ts       — Public interface (service classes, types, events)
//   *.service.ts   — Business logic
//   *.repository.ts — Data access
//   *.types.ts     — Domain types & Zod schemas
//   *.events.ts    — Event handlers
// ============================================================================
