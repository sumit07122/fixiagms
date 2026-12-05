import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMemberInactivityAlerts,
  buildStarterStoreCategories,
  buildStarterStoreItems,
  calculateCartSubtotal,
  computeNutritionTotals,
  computeOneRepMaxKg,
  generateStoreOrderCode,
  slugifyCategoryName,
  validateStoreCartAgainstStock,
} from './storeNutrition.js';
import type { Attendance, Member, NutritionMealEntry, StoreItem } from '../types/schema.js';

test('store category slugify, starter catalog, and order code generation work accurately', () => {
  assert.equal(slugifyCategoryName('Whey & Proteins!'), 'whey-proteins');
  assert.match(generateStoreOrderCode(new Date('2026-12-05T10:00:00Z')), /^ORD-261205-[A-Z0-9]{4}$/);

  const cats = buildStarterStoreCategories();
  const items = buildStarterStoreItems();
  assert.ok(cats.length >= 4);
  assert.ok(items.length <= 10 && items.length >= 6);
  const catIds = new Set(cats.map((c) => c.id));
  for (const item of items) {
    assert.ok(catIds.has(item.categoryId), `Item ${item.name} must belong to a starter category`);
  }
});

test('validateStoreCartAgainstStock blocks out-of-stock quantities and calculates subtotal', () => {
  const catalog: StoreItem[] = [
    {
      id: 'p1',
      tenantId: 't1',
      categoryId: 'c1',
      categoryName: 'Proteins',
      name: 'Gold Whey',
      priceInr: 2500,
      stockQty: 3,
      lowStockThreshold: 1,
      isFeatured: true,
      isActive: true,
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];

  const ok = validateStoreCartAgainstStock(
    [{ itemId: 'p1', name: 'Gold Whey', qty: 2, unitPriceInr: 2500 }],
    catalog,
  );
  assert.equal(ok.valid, true);
  assert.equal(calculateCartSubtotal([{ itemId: 'p1', name: 'Gold Whey', qty: 2, unitPriceInr: 2500 }]), 5000);

  const over = validateStoreCartAgainstStock(
    [{ itemId: 'p1', name: 'Gold Whey', qty: 4, unitPriceInr: 2500 }],
    catalog,
  );
  assert.equal(over.valid, false);
  assert.match(over.error ?? '', /Only 3 left/);
});

test('computeNutritionTotals sums only completed meals and computeOneRepMaxKg uses Epley formula', () => {
  const meals: NutritionMealEntry[] = [
    {
      id: 'm1',
      mealSlot: 'Breakfast',
      title: 'Eggs',
      calories: 310,
      proteinG: 30,
      carbsG: 4,
      fatsG: 18,
      completed: true,
    },
    {
      id: 'm2',
      mealSlot: 'Lunch',
      title: 'Paneer',
      calories: 440,
      proteinG: 32,
      carbsG: 42,
      fatsG: 15,
      completed: false,
    },
  ];
  const totals = computeNutritionTotals(meals);
  assert.equal(totals.calories, 310);
  assert.equal(totals.proteinG, 30);
  assert.equal(totals.completedMeals, 1);
  assert.equal(totals.totalMeals, 2);

  assert.equal(computeOneRepMaxKg(100, 1), 100);
  assert.equal(computeOneRepMaxKg(100, 6), 120);
});

test('buildMemberInactivityAlerts flags active members absent for 10+ days', () => {
  const ref = new Date('2026-12-15T10:00:00Z');
  const members: Member[] = [
    {
      id: 'm-active-silent',
      tenantId: 't1',
      name: 'Kabir',
      email: 'kabir@example.com',
      status: 'active',
      expiryDate: '2027-01-15',
      createdAt: '2026-11-01',
    },
    {
      id: 'm-active-recent',
      tenantId: 't1',
      name: 'Riya',
      email: 'riya@example.com',
      status: 'active',
      expiryDate: '2027-01-15',
      createdAt: '2026-11-01',
    },
  ];
  const attendance: Attendance[] = [
    {
      id: 'a1',
      tenantId: 't1',
      memberId: 'm-active-silent',
      memberName: 'Kabir',
      method: 'Manual',
      checkedInAt: '2026-12-01T08:00:00Z',
      createdAt: '2026-12-01T08:00:00Z',
    },
    {
      id: 'a2',
      tenantId: 't1',
      memberId: 'm-active-recent',
      memberName: 'Riya',
      method: 'Manual',
      checkedInAt: '2026-12-14T08:00:00Z',
      createdAt: '2026-12-14T08:00:00Z',
    },
  ];

  const alerts = buildMemberInactivityAlerts(members, attendance, ref, 10);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].member.id, 'm-active-silent');
  assert.equal(alerts[0].daysSinceLastVisit, 14);
});
