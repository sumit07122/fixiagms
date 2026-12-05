import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('member'),
  tenantId: text('tenant_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const expenses = pgTable(
  'expenses',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id'),
    category: text('category').notNull(),
    title: text('title').notNull(),
    vendor: text('vendor'),
    amountInr: doublePrecision('amount_inr').notNull(),
    expenseDate: text('expense_date').notNull(),
    notes: text('notes'),
    createdByUid: text('created_by_uid').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_expenses_tenant_date').on(table.tenantId, table.expenseDate)],
);

export const trainerPayoutSettlements = pgTable(
  'trainer_payout_settlements',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    trainerUid: text('trainer_uid').notNull(),
    trainerName: text('trainer_name').notNull(),
    periodMonth: text('period_month').notNull(),
    totalSessions: integer('total_sessions').notNull().default(0),
    grossRevenueInr: doublePrecision('gross_revenue_inr').notNull().default(0),
    trainerShareInr: doublePrecision('trainer_share_inr').notNull().default(0),
    status: text('status').notNull().default('pending'),
    settledAt: timestamp('settled_at'),
    referenceNote: text('reference_note'),
    createdByUid: text('created_by_uid').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_pt_payout_tenant_month').on(table.tenantId, table.periodMonth)],
);

export const installmentSchedules = pgTable(
  'installment_schedules',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    memberId: text('member_id').notNull(),
    memberName: text('member_name').notNull(),
    planName: text('plan_name').notNull(),
    installmentNo: integer('installment_no').notNull(),
    totalInstallments: integer('total_installments').notNull(),
    amountInr: doublePrecision('amount_inr').notNull(),
    dueDate: text('due_date').notNull(),
    status: text('status').notNull().default('due'),
    paidAt: text('paid_at'),
    paymentMethod: text('payment_method'),
    notes: text('notes'),
    createdByUid: text('created_by_uid').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_installments_tenant_due').on(table.tenantId, table.dueDate)],
);

export const posProducts = pgTable(
  'pos_products',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id'),
    sku: text('sku'),
    name: text('name').notNull(),
    category: text('category').notNull(),
    priceInr: doublePrecision('price_inr').notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_pos_products_tenant').on(table.tenantId)],
);

export const posSales = pgTable(
  'pos_sales',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id'),
    productId: text('product_id')
      .notNull()
      .references(() => posProducts.id, { onDelete: 'restrict' }),
    productName: text('product_name').notNull(),
    memberId: text('member_id'),
    memberName: text('member_name'),
    qty: integer('qty').notNull(),
    unitPriceInr: doublePrecision('unit_price_inr').notNull(),
    totalInr: doublePrecision('total_inr').notNull(),
    paymentMethod: text('payment_method').notNull(),
    soldByUid: text('sold_by_uid').references(() => users.id, { onDelete: 'set null' }),
    soldAt: timestamp('sold_at').defaultNow().notNull(),
  },
  (table) => [index('idx_pos_sales_tenant_date').on(table.tenantId, table.soldAt)],
);

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    memberId: text('member_id').notNull(),
    memberName: text('member_name').notNull(),
    txType: text('tx_type').notNull(),
    amountInr: doublePrecision('amount_inr').notNull(),
    reason: text('reason').notNull(),
    referenceId: text('reference_id'),
    createdByUid: text('created_by_uid').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_wallet_tenant_member').on(table.tenantId, table.memberId)],
);

export const lockerRentals = pgTable(
  'locker_rentals',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id'),
    lockerNumber: text('locker_number').notNull(),
    memberId: text('member_id'),
    memberName: text('member_name'),
    monthlyFeeInr: doublePrecision('monthly_fee_inr').notNull().default(500),
    startDate: text('start_date'),
    endDate: text('end_date'),
    status: text('status').notNull().default('available'),
    notes: text('notes'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_lockers_tenant').on(table.tenantId, table.lockerNumber)],
);

export const equipmentTickets = pgTable(
  'equipment_tickets',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id'),
    equipmentName: text('equipment_name').notNull(),
    assetCode: text('asset_code'),
    issueSummary: text('issue_summary').notNull(),
    priority: text('priority').notNull().default('medium'),
    status: text('status').notNull().default('open'),
    reportedByUid: text('reported_by_uid').references(() => users.id, { onDelete: 'set null' }),
    reportedByName: text('reported_by_name'),
    resolvedAt: timestamp('resolved_at'),
    resolutionNotes: text('resolution_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_equipment_tenant_status').on(table.tenantId, table.status)],
);

export const platformAuditLogs = pgTable(
  'platform_audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorEmail: text('actor_email'),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetTenantId: text('target_tenant_id'),
    targetEntityId: text('target_entity_id'),
    detailsJson: text('details_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_tenant_created').on(table.targetTenantId, table.createdAt)],
);

export const usersRelations = relations(users, ({ many }) => ({
  expenses: many(expenses),
  posSales: many(posSales),
  walletTransactions: many(walletTransactions),
  equipmentTickets: many(equipmentTickets),
}));

export const posProductsRelations = relations(posProducts, ({ many }) => ({
  sales: many(posSales),
}));

export const posSalesRelations = relations(posSales, ({ one }) => ({
  product: one(posProducts, {
    fields: [posSales.productId],
    references: [posProducts.id],
  }),
  seller: one(users, {
    fields: [posSales.soldByUid],
    references: [users.id],
  }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  creator: one(users, {
    fields: [expenses.createdByUid],
    references: [users.id],
  }),
}));
