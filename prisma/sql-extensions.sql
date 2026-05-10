-- ============================================================================
-- FINANCE ERP — Database Extensions
-- PostgreSQL 16 · Raw SQL for features Prisma cannot express natively
-- ============================================================================
-- This file contains:
--   1. Partitioning setup for high-volume tables
--   2. Row-Level Security (RLS) policies for multi-tenant isolation
--   3. Financial integrity triggers (balanced journals, credit checks)
--   4. Audit trigger function for automatic change capture
--   5. Advisory lock helper functions for concurrency control
--   6. Partial indexes for soft-delete filtering
-- ============================================================================
-- Apply AFTER running `prisma migrate dev` or `prisma migrate deploy`
-- ============================================================================

-- ============================================================================
-- 1. PARTITIONING
-- ============================================================================
-- These tables are partitioned monthly for performance at scale.
-- Prisma cannot declare PARTITION BY RANGE in schema.prisma.
-- Steps:
--   1. Create the migration normally: prisma migrate dev --name add_partitioning
--   2. Before applying, REPLACE each CREATE TABLE with the partitioned version below
--   3. Apply the migration
-- ============================================================================

-- --- invoices: Range partitioned by invoice_date (monthly) ---
/*
CREATE TABLE invoices (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  invoice_number VARCHAR(50) NOT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  status invoice_status NOT NULL DEFAULT 'DRAFT',
  subtotal DECIMAL(19,4) NOT NULL DEFAULT 0,
  tax_total DECIMAL(19,4) NOT NULL DEFAULT 0,
  total_amount DECIMAL(19,4) NOT NULL DEFAULT 0,
  balance_due DECIMAL(19,4) NOT NULL DEFAULT 0,
  currency_id VARCHAR(3) NOT NULL,
  exchange_rate DECIMAL(15,6) DEFAULT 1,
  notes TEXT,
  terms TEXT,
  created_by UUID NOT NULL,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (id, invoice_date)
) PARTITION BY RANGE (invoice_date);

-- Create monthly partitions (first 12 months + future)
CREATE TABLE invoices_2026_01 PARTITION OF invoices
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE invoices_2026_02 PARTITION OF invoices
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE invoices_2026_03 PARTITION OF invoices
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE invoices_2026_04 PARTITION OF invoices
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE invoices_2026_05 PARTITION OF invoices
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE invoices_2026_06 PARTITION OF invoices
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE invoices_2026_07 PARTITION OF invoices
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
CREATE TABLE invoices_2026_08 PARTITION OF invoices
  FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');
CREATE TABLE invoices_2026_09 PARTITION OF invoices
  FOR VALUES FROM ('2026-09-01') TO ('2026-10-01');
CREATE TABLE invoices_2026_10 PARTITION OF invoices
  FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
CREATE TABLE invoices_2026_11 PARTITION OF invoices
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE invoices_2026_12 PARTITION OF invoices
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

-- Default partition for out-of-range dates
CREATE TABLE invoices_default PARTITION OF invoices DEFAULT;

-- Indexes on the parent table (apply to all partitions automatically)
CREATE INDEX idx_invoices_org_status ON invoices (organization_id, status);
CREATE INDEX idx_invoices_org_due_date ON invoices (organization_id, due_date);
CREATE INDEX idx_invoices_customer ON invoices (customer_id);
*/

-- --- payments: Range partitioned by payment_date (monthly) ---
/*
CREATE TABLE payments (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  payment_number VARCHAR(50) NOT NULL,
  payment_date DATE NOT NULL,
  reference VARCHAR(255),
  status payment_status NOT NULL DEFAULT 'PENDING',
  payment_method payment_method NOT NULL DEFAULT 'BANK_TRANSFER',
  currency_id VARCHAR(3) NOT NULL,
  exchange_rate DECIMAL(15,6) DEFAULT 1,
  total_amount DECIMAL(19,4) NOT NULL DEFAULT 0,
  allocated_amount DECIMAL(19,4) NOT NULL DEFAULT 0,
  unallocated_amount DECIMAL(19,4) NOT NULL DEFAULT 0,
  memo TEXT,
  reconciled_at TIMESTAMPTZ,
  reversed_at TIMESTAMPTZ,
  reversal_reason TEXT,
  created_by UUID NOT NULL,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (id, payment_date)
) PARTITION BY RANGE (payment_date);

-- Create partitions following same pattern as invoices
CREATE TABLE payments_2026_01 PARTITION OF payments
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
-- ... (repeat for each month, same pattern as invoices)
CREATE TABLE payments_default PARTITION OF payments DEFAULT;

CREATE INDEX idx_payments_org_status ON payments (organization_id, status);
CREATE INDEX idx_payments_org_customer ON payments (organization_id, customer_id);
*/

-- --- journal_lines: Range partitioned by entry_date via join ---
-- journal_lines inherits partitioning from journal_entries
/*
CREATE TABLE journal_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  entry_number VARCHAR(50) NOT NULL,
  entry_date DATE NOT NULL,
  posting_period_id UUID NOT NULL,
  entry_type journal_entry_type NOT NULL DEFAULT 'ADJUSTMENT',
  description TEXT,
  reference_id UUID,
  reference_type VARCHAR(50),
  total_debit DECIMAL(19,4) NOT NULL DEFAULT 0,
  total_credit DECIMAL(19,4) NOT NULL DEFAULT 0,
  is_posted BOOLEAN NOT NULL DEFAULT false,
  posted_at TIMESTAMPTZ,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  reversed_entry_id UUID,
  created_by UUID NOT NULL,
  posted_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  PRIMARY KEY (id, entry_date)
) PARTITION BY RANGE (entry_date);

-- Monthly partitions
CREATE TABLE journal_entries_2026_01 PARTITION OF journal_entries
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
-- ... (repeat for each month)
CREATE TABLE journal_entries_default PARTITION OF journal_entries DEFAULT;

CREATE INDEX idx_journal_entries_org_date ON journal_entries (organization_id, entry_date);
CREATE INDEX idx_journal_entries_org_period ON journal_entries (organization_id, posting_period_id);
CREATE INDEX idx_journal_entries_reference ON journal_entries (reference_id, reference_type);
*/

-- --- audit_logs: Range partitioned by changed_at (monthly) ---
/*
CREATE TABLE audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  table_name VARCHAR(100) NOT NULL,
  record_id UUID NOT NULL,
  action audit_action NOT NULL,
  old_values JSONB,
  new_values JSONB,
  changed_by UUID NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transaction_id VARCHAR(100),
  ip_address VARCHAR(45),
  PRIMARY KEY (id, changed_at)
) PARTITION BY RANGE (changed_at);

-- Monthly partitions
CREATE TABLE audit_logs_2026_01 PARTITION OF audit_logs
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
-- ... (repeat for each month)
CREATE TABLE audit_logs_default PARTITION OF audit_logs DEFAULT;

CREATE INDEX idx_audit_logs_table_record ON audit_logs (table_name, record_id);
CREATE INDEX idx_audit_logs_org_table_date ON audit_logs (organization_id, table_name, changed_at);
*/

-- ============================================================================
-- 2. ROW-LEVEL SECURITY (Multi-Tenant Isolation)
-- ============================================================================
-- RLS provides database-level tenant isolation.
-- Every query implicitly has WHERE organization_id = current_setting('app.current_org_id')
-- This prevents cross-tenant data leaks even if application code has bugs.

-- --- Enable RLS on all tenant-scoped tables ---
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE fiscal_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;

-- --- RLS Policy Function ---
CREATE OR REPLACE FUNCTION finance.tenant_isolation_policy()
RETURNS VOID AS $$
DECLARE
  tables TEXT[] := ARRAY['users', 'customers', 'invoices', 'invoice_line_items',
                          'payments', 'payment_allocations', 'customer_credits',
                          'credit_applications', 'chart_of_accounts', 'fiscal_periods',
                          'journal_entries', 'journal_lines', 'audit_logs', 'tax_rates',
                          'roles', 'role_permissions', 'user_roles', 'refresh_tokens',
                          'password_reset_tokens'];
  t TEXT;
BEGIN
  FOREACH t IN ARRAY tables
  LOOP
    EXECUTE format('
      CREATE POLICY tenant_isolation ON %I
        FOR ALL
        USING (organization_id = current_setting(''app.current_org_id'')::UUID)
        WITH CHECK (organization_id = current_setting(''app.current_org_id'')::UUID);
    ', t);
  END LOOP;
END;
$$ LANGUAGE plpgsql;

SELECT finance.tenant_isolation_policy();

-- --- Prisma middleware MUST set the tenant context before every query ---
-- Example middleware (implement in src/server/db/prisma.middleware.ts):
/*
import { Prisma } from '@prisma/client';

export function tenantMiddleware(prisma: PrismaClient): PrismaClient {
  prisma.$use(async (params, next) => {
    const orgId = getCurrentOrgId(); // from AsyncLocalStorage or request context
    if (orgId && params.model && hasOrgId(params.model)) {
      await prisma.$executeRawUnsafe(
        `SELECT set_config('app.current_org_id', $1, true)`,
        orgId
      );
    }
    return next(params);
  });
  return prisma;
}
*/

-- ============================================================================
-- 3. FINANCIAL INTEGRITY CONSTRAINTS & TRIGGERS
-- ============================================================================

-- --- Journal Line Constraint: A line cannot have both debit AND credit ---
-- Only one side can be non-zero per journal line
/*
ALTER TABLE journal_lines ADD CONSTRAINT chk_journal_line_single_side
  CHECK (NOT (debit_amount > 0 AND credit_amount > 0));
*/

-- --- Balanced Journal Entry Trigger ---
-- Ensures SUM(debits) = SUM(credits) for every journal entry
CREATE OR REPLACE FUNCTION finance.check_journal_balance()
RETURNS TRIGGER AS $$
DECLARE
  debit_total DECIMAL(19,4);
  credit_total DECIMAL(19,4);
BEGIN
  SELECT COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
  INTO debit_total, credit_total
  FROM journal_lines
  WHERE journal_entry_id = NEW.journal_entry_id;

  IF debit_total <> credit_total THEN
    RAISE EXCEPTION 'Journal entry % is unbalanced: debits = %, credits = %',
      NEW.journal_entry_id, debit_total, credit_total;
  END IF;

  -- Update totals on the journal entry
  UPDATE journal_entries
  SET total_debit = debit_total, total_credit = credit_total
  WHERE id = NEW.journal_entry_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_journal_line_balance
  AFTER INSERT OR UPDATE OR DELETE ON journal_lines
  FOR EACH ROW
  EXECUTE FUNCTION finance.check_journal_balance();

-- --- Prevent Invoice Overpayment Trigger ---
-- Ensures total allocated amount does not exceed invoice total
-- (Allows overpayment only through explicit customer credits)
CREATE OR REPLACE FUNCTION finance.prevent_invoice_overpayment()
RETURNS TRIGGER AS $$
DECLARE
  inv_total DECIMAL(19,4);
  allocated_total DECIMAL(19,4);
BEGIN
  SELECT total_amount INTO inv_total
  FROM invoices
  WHERE id = NEW.invoice_id;

  SELECT COALESCE(SUM(amount), 0) INTO allocated_total
  FROM payment_allocations
  WHERE invoice_id = NEW.invoice_id;

  IF allocated_total > inv_total THEN
    RAISE EXCEPTION 'Allocation exceeds invoice total: allocated = %, invoice total = %',
      allocated_total, inv_total;
  END IF;

  -- Update invoice balance_due
  UPDATE invoices
  SET balance_due = inv_total - allocated_total,
      status = CASE
        WHEN inv_total - allocated_total <= 0 THEN 'PAID'::invoice_status
        WHEN inv_total - allocated_total < inv_total THEN 'PARTIAL'::invoice_status
        ELSE status
      END
  WHERE id = NEW.invoice_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_allocation_update
  AFTER INSERT OR UPDATE OR DELETE ON payment_allocations
  FOR EACH ROW
  EXECUTE FUNCTION finance.prevent_invoice_overpayment();

-- --- Update Payment Allocated Amounts ---
CREATE OR REPLACE FUNCTION finance.update_payment_allocated()
RETURNS TRIGGER AS $$
DECLARE
  total_allocated DECIMAL(19,4);
  pay_total DECIMAL(19,4);
BEGIN
  SELECT COALESCE(SUM(amount), 0) INTO total_allocated
  FROM payment_allocations
  WHERE payment_id = NEW.payment_id;

  SELECT total_amount INTO pay_total
  FROM payments
  WHERE id = NEW.payment_id;

  UPDATE payments
  SET allocated_amount = total_allocated,
      unallocated_amount = pay_total - total_allocated,
      status = CASE
        WHEN pay_total - total_allocated <= 0 THEN 'ALLOCATED'::payment_status
        WHEN total_allocated > 0 THEN 'PROCESSING'::payment_status
        ELSE status
      END
  WHERE id = NEW.payment_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_allocated_update
  AFTER INSERT OR UPDATE OR DELETE ON payment_allocations
  FOR EACH ROW
  EXECUTE FUNCTION finance.update_payment_allocated();

-- ============================================================================
-- 4. AUDIT TRIGGER (Automatic Change Capture)
-- ============================================================================
-- Captures BEFORE/AFTER snapshots for all financial tables

CREATE OR REPLACE FUNCTION finance.audit_trigger_function()
RETURNS TRIGGER AS $$
DECLARE
  audit_table_name TEXT;
  old_data JSONB;
  new_data JSONB;
  action audit_action;
  entity_id UUID;
  org_id UUID;
  user_id_var UUID;
BEGIN
  -- Determine the action
  IF TG_OP = 'INSERT' THEN
    action := 'CREATE';
    new_data := to_jsonb(NEW);
    entity_id := NEW.id;
    org_id := NEW.organization_id;
  ELSIF TG_OP = 'UPDATE' THEN
    action := 'UPDATE';
    old_data := to_jsonb(OLD);
    new_data := to_jsonb(NEW);
    entity_id := NEW.id;
    org_id := NEW.organization_id;
  ELSIF TG_OP = 'DELETE' THEN
    action := 'DELETE';
    old_data := to_jsonb(OLD);
    entity_id := OLD.id;
    org_id := OLD.organization_id;
    RETURN OLD;
  END IF;

  -- Get current user from session setting
  BEGIN
    user_id_var := current_setting('app.current_user_id')::UUID;
  EXCEPTION WHEN OTHERS THEN
    user_id_var := NULL;
  END;

  -- Insert audit log (raw INSERT grants only - see below)
  INSERT INTO audit_logs (
    organization_id, table_name, record_id, action,
    old_values, new_values, changed_by
  ) VALUES (
    org_id, TG_TABLE_NAME, entity_id, action,
    old_data, new_data, COALESCE(user_id_var, '00000000-0000-0000-0000-000000000000'::UUID)
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- --- Create audit trigger on financial tables ---
DO $$
DECLARE
  tables TEXT[] := ARRAY['invoices', 'payments', 'payment_allocations',
                          'customer_credits', 'credit_applications',
                          'journal_entries', 'journal_lines', 'customers'];
  t TEXT;
BEGIN
  FOREACH t IN ARRAY tables
  LOOP
    EXECUTE format('
      CREATE TRIGGER trg_%s_audit
        AFTER INSERT OR UPDATE OR DELETE ON %I
        FOR EACH ROW
        EXECUTE FUNCTION finance.audit_trigger_function();
    ', t, t);
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. ADVISORY LOCKING FOR CONCURRENCY CONTROL
-- ============================================================================
-- Prevents concurrent payment allocation on the same customer

CREATE OR REPLACE FUNCTION finance.lock_customer_for_allocation(p_customer_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  lock_key BIGINT;
BEGIN
  -- Convert UUID to a BIGINT for advisory lock
  lock_key := ('x' || substr(md5(p_customer_id::text), 1, 16))::BIT(64)::BIGINT;
  -- Try to acquire exclusive lock (returns true if acquired)
  RETURN pg_try_advisory_xact_lock(lock_key);
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 6. DUPLICATE PAYMENT PREVENTION
-- ============================================================================
-- Prevents creating a payment with the same reference + amount + date + customer

/*
CREATE UNIQUE INDEX idx_unique_payment_duplicate_check
  ON payments (customer_id, reference, total_amount, payment_date)
  WHERE deleted_at IS NULL AND status NOT IN ('CANCELLED', 'FAILED');
*/

-- ============================================================================
-- 7. SOFT DELETE FILTER INDEXES (Partial Indexes)
-- ============================================================================
-- These partial indexes ensure queries filtered by "WHERE deleted_at IS NULL"
-- are efficient

CREATE INDEX idx_invoices_active ON invoices (id)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_payments_active ON payments (id)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_customers_active ON customers (id)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_customer_credits_active ON customer_credits (id)
  WHERE deleted_at IS NULL;

-- ============================================================================
-- 8. AUDIT LOG SECURITY
-- ============================================================================
-- The audit_logs table must have a dedicated role with INSERT-only privileges
-- Even the application user cannot UPDATE or DELETE audit records.

/*
-- Create dedicated role
CREATE ROLE audit_writer WITH LOGIN PASSWORD 'change-me';
GRANT INSERT ON audit_logs TO audit_writer;

-- Application user gets only SELECT + INSERT on audit_logs
-- (no UPDATE, no DELETE)
REVOKE ALL ON audit_logs FROM app_user;
GRANT SELECT, INSERT ON audit_logs TO app_user;
*/

-- ============================================================================
-- 9. PERIOD CLOSE VALIDATION
-- ============================================================================

CREATE OR REPLACE FUNCTION finance.validate_period_close(p_period_id UUID)
RETURNS TABLE(is_balanced BOOLEAN, message TEXT) AS $$
DECLARE
  debit_sum DECIMAL(19,4);
  credit_sum DECIMAL(19,4);
  open_invoices BIGINT;
BEGIN
  -- Check trial balance
  SELECT SUM(debit_amount), SUM(credit_amount)
  INTO debit_sum, credit_sum
  FROM journal_lines jl
  JOIN journal_entries je ON je.id = jl.journal_entry_id
  WHERE je.posting_period_id = p_period_id AND je.is_posted = true;

  IF debit_sum IS DISTINCT FROM credit_sum THEN
    RETURN QUERY SELECT false, format('Trial balance out of balance: debits = %, credits = %', debit_sum, credit_sum);
    RETURN;
  END IF;

  -- Check for unposted entries
  IF EXISTS (SELECT 1 FROM journal_entries
             WHERE posting_period_id = p_period_id AND is_posted = false AND deleted_at IS NULL) THEN
    RETURN QUERY SELECT false, 'Period has unposted journal entries';
    RETURN;
  END IF;

  RETURN QUERY SELECT true, 'Period is balanced and ready to close';
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 10. MATERIALIZED VIEW FOR TRIAL BALANCE (Read Replica Optimization)
-- ============================================================================
-- Run on read replica for reporting performance

/*
CREATE MATERIALIZED VIEW mv_trial_balance AS
SELECT
  je.organization_id,
  je.posting_period_id,
  jl.account_id,
  coa.account_code,
  coa.account_name,
  coa.account_type,
  coa.normal_balance,
  SUM(jl.debit_amount) AS total_debit,
  SUM(jl.credit_amount) AS total_credit,
  CASE
    WHEN coa.normal_balance = 'DEBIT' THEN SUM(jl.debit_amount) - SUM(jl.credit_amount)
    ELSE SUM(jl.credit_amount) - SUM(jl.debit_amount)
  END AS net_balance
FROM journal_lines jl
JOIN journal_entries je ON je.id = jl.journal_entry_id
JOIN chart_of_accounts coa ON coa.id = jl.account_id
WHERE je.is_posted = true AND je.deleted_at IS NULL
GROUP BY je.organization_id, je.posting_period_id, jl.account_id,
         coa.account_code, coa.account_name, coa.account_type, coa.normal_balance;

CREATE UNIQUE INDEX idx_mv_trial_balance_unique
  ON mv_trial_balance (organization_id, posting_period_id, account_id);
*/

-- ============================================================================
-- END OF DATABASE EXTENSIONS
-- ============================================================================
