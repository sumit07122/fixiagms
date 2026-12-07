import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildChurnRiskWinBackList,
  buildMemberInactivityAlerts,
  buildStarterStoreCategories,
  buildStarterStoreItems,
  buildSupplementRefillReminders,
  buildSupplementRefillWhatsAppMessage,
  buildWinBackOfferMessage,
  calculateCartSubtotal,
  computeNutritionTotals,
  computeOneRepMaxKg,
  generateStoreOrderCode,
  slugifyCategoryName,
  validateStoreCartAgainstStock,
} from './storeNutrition.js';
import type {
  Attendance,
  Member,
  NutritionMealEntry,
  StoreItem,
  StoreOrder,
} from '../types/schema.js';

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

test('buildChurnRiskWinBackList scores high-risk inactive expiring members and crafts win-back messages', () => {
  const ref = new Date('2026-12-20T10:00:00Z');
  const members: Member[] = [
    {
      id: 'm-high-risk',
      tenantId: 't1',
      name: 'Arjun Mehta',
      email: 'arjun@example.com',
      phone: '+919876543210',
      planName: 'Quarterly Pro',
      status: 'active',
      expiryDate: '2026-12-23',
      createdAt: '2026-09-20',
    },
    {
      id: 'm-healthy',
      tenantId: 't1',
      name: 'Meera Nair',
      email: 'meera@example.com',
      status: 'active',
      expiryDate: '2027-02-20',
      createdAt: '2026-11-20',
    },
  ];
  const attendance: Attendance[] = [
    {
      id: 'a-old',
      tenantId: 't1',
      memberId: 'm-high-risk',
      memberName: 'Arjun Mehta',
      method: 'Geofence',
      checkedInAt: '2026-12-02T07:00:00Z',
      createdAt: '2026-12-02T07:00:00Z',
    },
    {
      id: 'a-m1',
      tenantId: 't1',
      memberId: 'm-healthy',
      memberName: 'Meera Nair',
      method: 'Geofence',
      checkedInAt: '2026-12-19T07:00:00Z',
      createdAt: '2026-12-19T07:00:00Z',
    },
    {
      id: 'a-m2',
      tenantId: 't1',
      memberId: 'm-healthy',
      memberName: 'Meera Nair',
      method: 'Geofence',
      checkedInAt: '2026-12-17T07:00:00Z',
      createdAt: '2026-12-17T07:00:00Z',
    },
    {
      id: 'a-m3',
      tenantId: 't1',
      memberId: 'm-healthy',
      memberName: 'Meera Nair',
      method: 'Geofence',
      checkedInAt: '2026-12-15T07:00:00Z',
      createdAt: '2026-12-15T07:00:00Z',
    },
  ];

  const list = buildChurnRiskWinBackList(members, attendance, ref);
  assert.equal(list.length, 1);
  assert.equal(list[0].member.id, 'm-high-risk');
  assert.equal(list[0].tier, 'high');
  assert.ok(list[0].score >= 70);

  const msg = buildWinBackOfferMessage({
    memberName: 'Arjun Mehta',
    gymName: 'IronForge',
    offer: 'free_freeze',
    planName: 'Quarterly Pro',
    daysAbsent: 18,
  });
  assert.match(msg, /Hi Arjun/);
  assert.match(msg, /7-day freeze/i);
});

test('buildSupplementRefillReminders detects due/approaching supplements and skips gear & cancelled orders', () => {
  const ref = new Date('2026-12-30T10:00:00Z');
  const items: StoreItem[] = [
    {
      id: 'whey-1',
      tenantId: 't1',
      categoryId: 'cat-whey',
      categoryName: 'Whey & Proteins',
      name: 'Gold Standard Whey 1kg',
      priceInr: 2899,
      stockQty: 8,
      lowStockThreshold: 2,
      imagePreset: 'whey',
      isFeatured: true,
      isActive: true,
      createdAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'belt-1',
      tenantId: 't1',
      categoryId: 'cat-gear',
      categoryName: 'Gym Gear',
      name: 'Leather Lifting Belt',
      priceInr: 1499,
      stockQty: 5,
      lowStockThreshold: 2,
      imagePreset: 'gear',
      isFeatured: false,
      isActive: true,
      createdAt: '2026-11-01T00:00:00Z',
    },
  ];
  const orders: StoreOrder[] = [
    {
      id: 'ord-1',
      tenantId: 't1',
      orderCode: 'ORD-1001',
      memberId: 'mem-1',
      memberUid: 'uid-1',
      memberName: 'Rohan Sharma',
      memberPhone: '+919876543210',
      items: [
        { itemId: 'whey-1', name: 'Gold Standard Whey 1kg', qty: 1, unitPriceInr: 2899 },
        { itemId: 'belt-1', name: 'Leather Lifting Belt', qty: 1, unitPriceInr: 1499 },
      ],
      subtotalInr: 4398,
      paymentMethod: 'direct_upi',
      paymentStatus: 'paid',
      fulfillmentStatus: 'completed',
      createdAt: '2026-12-03T10:00:00Z',
      updatedAt: '2026-12-03T10:00:00Z',
    },
    {
      id: 'ord-cancelled',
      tenantId: 't1',
      orderCode: 'ORD-1002',
      memberId: 'mem-2',
      memberUid: 'uid-2',
      memberName: 'Cancelled User',
      items: [{ itemId: 'whey-1', name: 'Gold Standard Whey 1kg', qty: 1, unitPriceInr: 2899 }],
      subtotalInr: 2899,
      paymentMethod: 'pay_at_desk',
      paymentStatus: 'pay_at_desk',
      fulfillmentStatus: 'cancelled',
      createdAt: '2026-11-25T10:00:00Z',
      updatedAt: '2026-11-25T10:00:00Z',
    },
  ];

  const reminders = buildSupplementRefillReminders(orders, items, ref);
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].memberId, 'mem-1');
  assert.equal(reminders[0].item.id, 'whey-1');
  assert.equal(reminders[0].status, 'approaching');
  assert.equal(reminders[0].daysUntilEmpty, 3);

  const waMsg = buildSupplementRefillWhatsAppMessage({
    memberName: 'Rohan Sharma',
    gymName: 'IronForge',
    itemName: 'Gold Standard Whey 1kg',
    priceLabel: '₹2,899',
  });
  assert.match(waMsg, /Hi Rohan/);
  assert.match(waMsg, /Gold Standard Whey 1kg/);
});
