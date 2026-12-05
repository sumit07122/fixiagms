import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type {
  Attendance,
  ClassBooking,
  ClassWaitlist,
  GymClass,
  Member,
  Payment,
  Plan,
  Tenant,
  TrainerInvite,
} from '../../types/schema.js';
import { buildPaymentTaxSnapshot } from '../../utils/billing.js';
import {
  buildCheckInNotificationMessage,
  buildCheckOutConfirmationMessage,
  computeSessionDurationMinutes,
  evaluateGeofenceTransition,
} from '../../utils/geofenceAttendance.js';
import {
  shiftExpiryByFreezeDays,
} from '../../utils/gstReports.js';
import {
  calculateRenewalExpiryDate,
  computeMemberValidity,
  formatLocalDateIso,
  generateInvoiceNumber,
} from '../../utils/gymOperations.js';
import { isTenantAccessBlocked } from '../../utils/tenant.js';
import {
  authenticateRequest,
  getAdminDb,
  verifyRequestTokenOnly,
  type AuthenticatedUser,
} from '../firebaseAdmin.js';
import {
  generateUpiPayload,
  generateUpiQrCode,
  verifyUtrFormat,
} from '../payments/upiGateway.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface OperationsRouteDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  verifyTokenOnly?: (
    authHeader: string | string[] | undefined,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
  now?: () => Date;
}

function tenantSub(db: Firestore, tenantId: string, subcollection: string) {
  return db.collection('tenants').doc(tenantId).collection(subcollection);
}

async function resolveActor(
  authHeader: string | string[] | undefined,
  deps?: OperationsRouteDeps,
): Promise<{ actor?: AuthenticatedUser; error?: RouteResult }> {
  try {
    const fn = deps?.authenticate ?? authenticateRequest;
    const actor = await fn(authHeader);
    return { actor };
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return {
      error: {
        status,
        body: { error: err instanceof Error ? err.message : 'Authentication required.' },
      },
    };
  }
}

async function resolveMemberForActor(
  db: Firestore,
  actor: AuthenticatedUser,
  tenantId: string,
): Promise<(Member & { id: string }) | null> {
  const membersCol = tenantSub(db, tenantId, 'members');
  if (actor.memberId) {
    const snap = await membersCol.doc(actor.memberId).get();
    if (snap.exists) {
      return { ...(snap.data() as Member), id: snap.id };
    }
  }
  const byUidSnap = await membersCol.where('uid', '==', actor.uid).limit(1).get();
  if (!byUidSnap.empty) {
    const doc = byUidSnap.docs[0]!;
    return { ...(doc.data() as Member), id: doc.id };
  }
  return null;
}

const CreateMemberOrderSchema = z.object({
  planId: z.string().trim().min(2).max(80),
});

export async function handleMemberUpiCreateOrder(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Member gym workspace access required.' } };
  }

  const parsed = CreateMemberOrderSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid membership planId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(actor.tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  const access = isTenantAccessBlocked(tenant, now);
  if (access.blocked) {
    return {
      status: 403,
      body: {
        error: 'Online member checkout is unavailable because this gym subscription is paused.',
      },
    };
  }

  const gymVpa = tenant.gymUpiVpa?.trim();
  if (!gymVpa || !gymVpa.includes('@')) {
    return {
      status: 400,
      body: {
        error: 'Your gym has not set up direct UPI collection yet. Please pay at the front desk.',
      },
    };
  }

  const [planSnap, member] = await Promise.all([
    tenantSub(db, actor.tenantId, 'plans').doc(parsed.data.planId).get(),
    resolveMemberForActor(db, actor, actor.tenantId),
  ]);

  if (!planSnap.exists) {
    return { status: 404, body: { error: 'Selected membership plan not found.' } };
  }

  const plan = planSnap.data() as Plan;
  if (plan.isActive === false) {
    return { status: 400, body: { error: 'This membership plan is not active.' } };
  }
  if (!Number.isFinite(plan.price) || plan.price <= 0) {
    return {
      status: 400,
      body: { error: 'Online UPI checkout is available only for paid membership plans.' },
    };
  }

  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const orderId = `MEMUPI_${now.getTime()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const payeeName = tenant.gymPayeeName?.trim() || tenant.name;
  const taxSnapshot = buildPaymentTaxSnapshot(plan.price, tenant);
  const upiPayload = generateUpiPayload({
    vpa: gymVpa,
    payeeName,
    amount: plan.price,
    orderId,
    note: `${tenant.name} ${plan.name}`,
  });
  const qrDataUrl = await generateUpiQrCode(upiPayload.upiLink);

  const paymentDoc: Omit<Payment, 'id'> = {
    tenantId: actor.tenantId,
    memberId: member.id,
    memberName: member.name,
    planId: planSnap.id,
    planName: plan.name,
    amount: plan.price,
    currency: tenant.currency || 'INR',
    method: 'UPI',
    status: 'pending',
    invoiceNo: generateInvoiceNumber(now),
    taxLabel: taxSnapshot.taxLabel,
    taxNumber: taxSnapshot.taxNumber,
    taxRate: taxSnapshot.taxRate,
    subtotal: taxSnapshot.subtotal,
    taxAmount: taxSnapshot.taxAmount,
    gateway: 'manual_upi',
    gatewayOrderId: orderId,
    gatewayPaymentId: null,
    createdAt: Timestamp.fromDate(now) as unknown as string,
  };

  await tenantSub(db, actor.tenantId, 'payments').doc(orderId).set(paymentDoc);

  return {
    status: 201,
    body: {
      orderId,
      planName: plan.name,
      durationDays: plan.durationDays,
      amountInr: plan.price,
      vpa: gymVpa,
      payeeName,
      upiLink: upiPayload.upiLink,
      deepLinks: upiPayload.deepLinks,
      qrDataUrl,
    },
  };
}

const MemberVerifyUtrSchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  utr: z.string().trim().min(6).max(32),
});

export async function handleMemberUpiVerifyUtr(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Member access required.' } };
  }

  const parsed = MemberVerifyUtrSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Order ID and 12-digit UTR are required.' } };
  }

  const cleanUtr = parsed.data.utr.trim();
  if (!verifyUtrFormat(cleanUtr)) {
    return { status: 400, body: { error: 'Please enter an exact 12-digit numeric UTR number.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const member = await resolveMemberForActor(db, actor, tenantId);
  if (!member) {
    return { status: 404, body: { error: 'Linked member profile not found.' } };
  }

  const paymentsCol = tenantSub(db, tenantId, 'payments');
  const paymentRef = paymentsCol.doc(parsed.data.orderId);
  const lockRef = tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr);

  // Pre-check existing payments inside tenant (catches legacy rows without lock doc)
  const dupSnap = await paymentsCol.where('gatewayPaymentId', '==', cleanUtr).get();
  const legacyConflict = dupSnap.docs.find(
    (doc) => doc.id !== parsed.data.orderId && (doc.data() as Payment).status !== 'rejected',
  );
  if (legacyConflict) {
    return {
      status: 409,
      body: { error: 'This 12-digit UTR has already been used inside this gym.' },
    };
  }

  try {
    const result = await db.runTransaction(async (tx) => {
      const paymentSnap = await tx.get(paymentRef);
      if (!paymentSnap.exists) {
        throw new Error('NOT_FOUND:Payment order not found.');
      }

      const payment = paymentSnap.data() as Payment;
      if (payment.tenantId !== tenantId || payment.memberId !== member.id) {
        throw new Error('FORBIDDEN:You do not own this payment order.');
      }

      if (payment.status === 'paid') {
        return { alreadyPaid: true };
      }
      if (payment.status !== 'pending' && payment.status !== 'rejected') {
        throw new Error(
          `CONFLICT:Order cannot accept a new UTR while status is "${payment.status}".`,
        );
      }

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists) {
        const lockData = lockSnap.data() as { paymentId?: string };
        if (lockData.paymentId && lockData.paymentId !== parsed.data.orderId) {
          const lockedPaySnap = await tx.get(paymentsCol.doc(lockData.paymentId));
          const lockedStatus = (lockedPaySnap.data() as Payment | undefined)?.status;
          if (lockedPaySnap.exists && lockedStatus !== 'rejected') {
            throw new Error(
              'CONFLICT:This 12-digit UTR has already been used inside this gym.',
            );
          }
        }
      }

      tx.set(lockRef, {
        tenantId,
        paymentId: parsed.data.orderId,
        utr: cleanUtr,
        lockedAt: Timestamp.fromDate(now),
      });
      tx.update(paymentRef, {
        gatewayPaymentId: cleanUtr,
        status: 'pending_verification',
      });
      return { alreadyPaid: false };
    });

    if (result.alreadyPaid) {
      return { status: 200, body: { orderId: parsed.data.orderId, status: 'paid' } };
    }

    return {
      status: 200,
      body: {
        orderId: parsed.data.orderId,
        status: 'pending_verification',
        utr: cleanUtr,
        message: 'Payment reference submitted to your gym front desk for approval.',
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to submit UTR.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('FORBIDDEN:')) {
      return { status: 403, body: { error: msg.replace('FORBIDDEN:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const OwnerReviewMemberPaymentSchema = z.object({
  paymentId: z.string().trim().min(3).max(80),
  decision: z.enum(['approve', 'reject']),
});

export async function handleOwnerReviewMemberPayment(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (
    (actor.role !== 'owner' && actor.role !== 'manager' && actor.role !== 'super_admin') ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Only gym owners or managers can approve member payments.' } };
  }

  const parsed = OwnerReviewMemberPaymentSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid payment review request.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const todayIso = formatLocalDateIso(now);

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const tenantSnap = await tx.get(db.collection('tenants').doc(tenantId));
      if (!tenantSnap.exists) {
        throw new Error('NOT_FOUND:Gym workspace not found.');
      }
      const tenant = tenantSnap.data() as Tenant;
      if (isTenantAccessBlocked(tenant, now).blocked) {
        throw new Error(
          'FORBIDDEN:Gym account is suspended or billing-expired. Renew Fixia GMS first.',
        );
      }

      const payRef = tenantSub(db, tenantId, 'payments').doc(parsed.data.paymentId);
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists) {
        throw new Error('NOT_FOUND:Payment record not found.');
      }
      const payment = paySnap.data() as Payment;
      if (actor.role !== 'super_admin' && payment.tenantId !== tenantId) {
        throw new Error('FORBIDDEN:Payment does not belong to your gym.');
      }

      if (payment.status === 'paid') {
        return { alreadyPaid: true, decision: 'approve' as const };
      }
      if (payment.status !== 'pending_verification') {
        throw new Error(
          `CONFLICT:Payment must have a submitted UTR awaiting verification before ${parsed.data.decision}.`,
        );
      }

      if (parsed.data.decision === 'reject') {
        tx.update(payRef, { status: 'rejected' });
        return { alreadyPaid: false, decision: 'reject' as const };
      }

      const memberRef = tenantSub(db, tenantId, 'members').doc(payment.memberId);
      const memberSnap = await tx.get(memberRef);
      if (!memberSnap.exists) {
        throw new Error('NOT_FOUND:Member profile not found.');
      }
      const member = memberSnap.data() as Member;

      let durationDays = 30;
      if (payment.planId) {
        const planSnap = await tx.get(tenantSub(db, tenantId, 'plans').doc(payment.planId));
        if (planSnap.exists) {
          durationDays = Number((planSnap.data() as Plan).durationDays) || 30;
        }
      }

      const nextExpiry = calculateRenewalExpiryDate(member.expiryDate || todayIso, durationDays, now);
      tx.update(payRef, {
        status: 'paid',
        paidAt: todayIso,
      });
      tx.update(memberRef, {
        status: 'active',
        expiryDate: nextExpiry,
        ...(payment.planId ? { planId: payment.planId } : {}),
        ...(payment.planName ? { planName: payment.planName } : {}),
      });

      return { alreadyPaid: false, decision: 'approve' as const, nextExpiry };
    });

    return { status: 200, body: { ok: true, ...outcome } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to review payment.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('FORBIDDEN:')) {
      return { status: 403, body: { error: msg.replace('FORBIDDEN:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const ClassIdSchema = z.object({
  classId: z.string().trim().min(2).max(80),
});

export async function handleBookClass(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym members can book group classes.' } };
  }

  const parsed = ClassIdSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'classId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return {
      status: 403,
      body: { error: 'Class booking is unavailable while gym subscription is paused.' },
    };
  }

  const member = await resolveMemberForActor(db, actor, tenantId);
  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const validity = computeMemberValidity(member.expiryDate, member.status, now);
  if (validity.isExpired || validity.category === 'paused' || validity.category === 'pending') {
    return {
      status: 403,
      body: { error: 'An active membership plan is required to book group classes.' },
    };
  }

  const bookingId = `${parsed.data.classId}_${actor.uid}`;
  const isoNow = now.toISOString();

  try {
    const booking = await db.runTransaction(async (tx) => {
      const classRef = tenantSub(db, tenantId, 'classes').doc(parsed.data.classId);
      const classSnap = await tx.get(classRef);
      if (!classSnap.exists) {
        throw new Error('NOT_FOUND:Class not found.');
      }

      const gymClass = classSnap.data() as GymClass;
      if (gymClass.status === 'cancelled') {
        throw new Error('CONFLICT:This class has been cancelled.');
      }

      const bookingRef = tenantSub(db, tenantId, 'classBookings').doc(bookingId);
      const existingSnap = await tx.get(bookingRef);
      if (existingSnap.exists && (existingSnap.data() as ClassBooking).status === 'booked') {
        throw new Error('CONFLICT:You have already booked a spot in this class.');
      }

      const currentBooked = Number(gymClass.bookedCount ?? 0);
      const capacity = Number(gymClass.capacity ?? 0);
      if (currentBooked >= capacity) {
        throw new Error('CONFLICT:This class is already full.');
      }

      const bookingDoc: ClassBooking = {
        id: bookingId,
        tenantId,
        classId: parsed.data.classId,
        classTitle: gymClass.title,
        dateIso: gymClass.dateIso,
        startTime: gymClass.startTime,
        memberId: member.id,
        memberUid: actor.uid,
        memberName: member.name || actor.name || 'Member',
        status: 'booked',
        createdAt: isoNow,
      };

      const { id: _omittedBookingId, ...bookingFields } = bookingDoc;
      tx.update(classRef, { bookedCount: currentBooked + 1 });
      tx.set(bookingRef, {
        ...bookingFields,
        createdAt: Timestamp.fromDate(now),
      });
      return bookingDoc;
    });

    return { status: 201, body: { ok: true, booking } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to book class.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('FORBIDDEN:')) {
      return { status: 403, body: { error: msg.replace('FORBIDDEN:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

export async function handleCancelClassBooking(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (!actor.tenantId) {
    return { status: 403, body: { error: 'Workspace membership required.' } };
  }

  const parsed = ClassIdSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'classId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const bookingId = `${parsed.data.classId}_${actor.uid}`;

  // Pre-query FIFO waiting waitlist candidates before transaction
  const waitSnap = await tenantSub(db, tenantId, 'classWaitlists')
    .where('classId', '==', parsed.data.classId)
    .where('status', '==', 'waiting')
    .get();
  const sortedWaitDocs = [...waitSnap.docs].sort((a, b) => {
    const aTime = String((a.data() as ClassWaitlist).createdAt ?? '');
    const bTime = String((b.data() as ClassWaitlist).createdAt ?? '');
    return aTime.localeCompare(bTime);
  });

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const bookingRef = tenantSub(db, tenantId, 'classBookings').doc(bookingId);
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists) {
        throw new Error('NOT_FOUND:Booking not found.');
      }
      const booking = bookingSnap.data() as ClassBooking;
      if (booking.status === 'cancelled') {
        return { promotedMemberName: null as string | null };
      }

      const classRef = tenantSub(db, tenantId, 'classes').doc(parsed.data.classId);
      const classSnap = await tx.get(classRef);
      const gymClass = classSnap.exists ? (classSnap.data() as GymClass) : null;

      tx.update(bookingRef, { status: 'cancelled' });

      let promotedMemberName: string | null = null;
      for (const waitDoc of sortedWaitDocs) {
        const waitRef = tenantSub(db, tenantId, 'classWaitlists').doc(waitDoc.id);
        const liveWaitSnap = await tx.get(waitRef);
        if (!liveWaitSnap.exists) continue;
        const waitEntry = liveWaitSnap.data() as ClassWaitlist;
        if (waitEntry.status !== 'waiting') continue;

        const promotedBookingId = `${parsed.data.classId}_${waitEntry.memberUid}`;
        const promotedRef = tenantSub(db, tenantId, 'classBookings').doc(promotedBookingId);
        tx.set(promotedRef, {
          tenantId,
          classId: parsed.data.classId,
          classTitle: gymClass?.title || booking.classTitle,
          dateIso: gymClass?.dateIso || booking.dateIso,
          startTime: gymClass?.startTime || booking.startTime,
          memberId: waitEntry.memberId,
          memberUid: waitEntry.memberUid,
          memberName: waitEntry.memberName,
          status: 'booked',
          createdAt: tsNow,
        });
        tx.update(waitRef, { status: 'promoted', promotedAt: now.toISOString() });
        promotedMemberName = waitEntry.memberName;
        break;
      }

      if (!promotedMemberName && classSnap.exists) {
        const currentBooked = Number(gymClass?.bookedCount ?? 0);
        tx.update(classRef, { bookedCount: Math.max(0, currentBooked - 1) });
      }

      return { promotedMemberName };
    });

    return {
      status: 200,
      body: {
        ok: true,
        classId: parsed.data.classId,
        status: 'cancelled',
        promotedMemberName: outcome.promotedMemberName,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to cancel booking.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

export async function handleJoinClassWaitlist(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym members can join a class waitlist.' } };
  }

  const parsed = ClassIdSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'classId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Class waitlist unavailable while subscription is paused.' } };
  }

  const member = await resolveMemberForActor(db, actor, tenantId);
  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const classSnap = await tenantSub(db, tenantId, 'classes').doc(parsed.data.classId).get();
  if (!classSnap.exists) {
    return { status: 404, body: { error: 'Class not found.' } };
  }
  const gymClass = classSnap.data() as GymClass;
  if (gymClass.status === 'cancelled') {
    return { status: 409, body: { error: 'This class has been cancelled.' } };
  }

  const waitId = `${parsed.data.classId}_${actor.uid}`;
  const waitRef = tenantSub(db, tenantId, 'classWaitlists').doc(waitId);
  const existing = await waitRef.get();
  if (existing.exists && (existing.data() as ClassWaitlist).status === 'waiting') {
    return { status: 200, body: { ok: true, alreadyWaiting: true, waitlistId: waitId } };
  }

  const waitDoc: Omit<ClassWaitlist, 'id'> = {
    tenantId,
    classId: parsed.data.classId,
    classTitle: gymClass.title,
    memberId: member.id,
    memberUid: actor.uid,
    memberName: member.name || actor.name || 'Member',
    status: 'waiting',
    createdAt: now.toISOString(),
  };
  await waitRef.set(waitDoc);

  return { status: 201, body: { ok: true, waitlistId: waitId, waitlist: { id: waitId, ...waitDoc } } };
}

const JoinTrainerSchema = z.object({
  inviteCode: z.string().trim().min(4).max(40),
  name: z.string().trim().min(2).max(80).optional(),
});

export async function handleJoinTrainerWithInvite(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    const verifyFn = deps?.verifyTokenOnly ?? verifyRequestTokenOnly;
    tokenUser = await verifyFn(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  if (!tokenUser.emailVerified) {
    return {
      status: 403,
      body: { error: 'Please verify your email address before joining a gym as a trainer.' },
    };
  }

  const parsed = JoinTrainerSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid trainer invite code is required.' } };
  }

  const normalizedCode = parsed.data.inviteCode.trim().toUpperCase();
  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);

  const invitesSnap = await db
    .collectionGroup('trainerInvites')
    .where('code', '==', normalizedCode)
    .where('isActive', '==', true)
    .limit(1)
    .get();

  if (invitesSnap.empty) {
    return { status: 403, body: { error: 'Invalid, used, or revoked trainer invite code.' } };
  }

  const inviteDoc = invitesSnap.docs[0]!;
  const invite = inviteDoc.data() as TrainerInvite;

  if (
    invite.allowedEmail &&
    invite.allowedEmail.trim().toLowerCase() !== tokenUser.email.trim().toLowerCase()
  ) {
    return {
      status: 403,
      body: { error: 'This invite code was issued for a different trainer email address.' },
    };
  }

  const tenantSnap = await db.collection('tenants').doc(invite.tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Target gym workspace is inactive or suspended.' } };
  }

  try {
    await db.runTransaction(async (tx) => {
      const userRef = db.collection('users').doc(tokenUser.uid);
      const existingUserSnap = await tx.get(userRef);
      if (existingUserSnap.exists) {
        throw new Error('CONFLICT:User profile is already registered to a gym.');
      }

      const inviteRef = tenantSub(db, invite.tenantId, 'trainerInvites').doc(inviteDoc.id);
      const liveInviteSnap = await tx.get(inviteRef);
      const liveInvite = liveInviteSnap.data() as TrainerInvite | undefined;
      if (!liveInvite || !liveInvite.isActive) {
        throw new Error('FORBIDDEN:Invite code is no longer active.');
      }

      const staffRole =
        liveInvite.role === 'manager' || liveInvite.role === 'receptionist'
          ? liveInvite.role
          : 'trainer';

      tx.update(inviteRef, {
        isActive: false,
        usedByUid: tokenUser.uid,
        usedAt: isoNow,
      });

      tx.set(userRef, {
        uid: tokenUser.uid,
        name: parsed.data.name || tokenUser.email.split('@')[0] || 'Staff Member',
        email: tokenUser.email,
        role: staffRole,
        tenantId: invite.tenantId,
        trainerInviteCode: normalizedCode,
        createdAt: tsNow,
      });
    });

    const staffRole =
      invite.role === 'manager' || invite.role === 'receptionist' ? invite.role : 'trainer';

    return {
      status: 200,
      body: {
        ok: true,
        role: staffRole,
        tenantId: invite.tenantId,
        gymName: (tenantSnap.data() as Tenant).name,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to join trainer team.';
    if (msg.startsWith('FORBIDDEN:')) {
      return { status: 403, body: { error: msg.replace('FORBIDDEN:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const GeofenceAttendanceSchema = z.object({
  action: z.enum(['auto_check_in', 'auto_check_out', 'confirm_checkout', 'still_inside']),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  attendanceId: z.string().trim().min(2).max(128).optional(),
});

export async function handleGeofenceAttendance(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Member gym access required for location attendance.' } };
  }

  const parsed = GeofenceAttendanceSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid geofence attendance action.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();
  const todayIso = formatLocalDateIso(now);

  const [tenantSnap, member] = await Promise.all([
    db.collection('tenants').doc(tenantId).get(),
    resolveMemberForActor(db, actor, tenantId),
  ]);
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is currently paused or expired.' } };
  }
  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  const attCol = tenantSub(db, tenantId, 'attendance');

  if (parsed.data.action === 'confirm_checkout' || parsed.data.action === 'still_inside') {
    let targetDocId = parsed.data.attendanceId;
    if (!targetDocId) {
      const recentSnap = await attCol.where('memberId', '==', member.id).get();
      const sorted = [...recentSnap.docs].sort((a, b) =>
        String((b.data() as Attendance).checkInTime || '').localeCompare(
          String((a.data() as Attendance).checkInTime || ''),
        ),
      );
      targetDocId = sorted[0]?.id;
    }
    if (!targetDocId) {
      return { status: 404, body: { error: 'No recent attendance session found.' } };
    }
    const ref = attCol.doc(targetDocId);
    const snap = await ref.get();
    if (!snap.exists || (snap.data() as Attendance).memberId !== member.id) {
      return { status: 404, body: { error: 'Attendance session not found for your account.' } };
    }

    if (parsed.data.action === 'confirm_checkout') {
      await ref.update({
        status: 'checked_out',
        checkOutConfirmationStatus: 'confirmed',
      });
      return {
        status: 200,
        body: { ok: true, attendanceId: targetDocId, status: 'checked_out', confirmationStatus: 'confirmed' },
      };
    }

    await ref.update({
      status: 'checked_in',
      checkOutTime: null,
      checkedOutAt: null,
      durationMinutes: null,
      checkOutConfirmationStatus: 'still_inside',
    });
    return {
      status: 200,
      body: { ok: true, attendanceId: targetDocId, status: 'checked_in', confirmationStatus: 'still_inside' },
    };
  }

  if (typeof parsed.data.lat !== 'number' || typeof parsed.data.lng !== 'number') {
    return { status: 400, body: { error: 'Live GPS coordinates (lat, lng) are required.' } };
  }

  const validity = computeMemberValidity(member.expiryDate, member.status, now);
  if (validity.isExpired || validity.category === 'paused' || validity.category === 'pending') {
    return {
      status: 403,
      body: { error: 'An active membership plan is required for location check-in.' },
    };
  }

  const memberAttSnap = await attCol.where('memberId', '==', member.id).get();
  const memberRecords = memberAttSnap.docs.map((d) => ({
    ...(d.data() as Attendance),
    id: d.id,
  }));
  const activeSession =
    memberRecords.find((r) => r.status !== 'checked_out' && (r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso))) ??
    null;
  const todaysCount = memberRecords.filter(
    (r) => r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso),
  ).length;

  const gymCoords =
    typeof tenant.lat === 'number' && typeof tenant.lng === 'number'
      ? { lat: tenant.lat, lng: tenant.lng }
      : null;

  const evaluation = evaluateGeofenceTransition({
    memberCoords: { lat: parsed.data.lat, lng: parsed.data.lng },
    gymCoords,
    radiusMeters: tenant.geofenceRadiusMeters,
    activeSession,
    todaysCompletedOrActiveCount: todaysCount,
    dailyCheckInLimit: tenant.dailyCheckInLimit,
  });

  if (evaluation.action === 'no_gym_location') {
    return {
      status: 400,
      body: { error: 'Gym owner has not pinned the club location yet.' },
    };
  }

  if (parsed.data.action === 'auto_check_in') {
    if (activeSession) {
      return {
        status: 200,
        body: {
          ok: true,
          alreadyCheckedIn: true,
          attendance: activeSession,
          distanceM: evaluation.distanceM,
        },
      };
    }
    if (evaluation.action === 'limit_reached') {
      return {
        status: 429,
        body: { error: `Daily check-in limit (${tenant.dailyCheckInLimit ?? 4}) reached.` },
      };
    }
    if (evaluation.action !== 'check_in') {
      return {
        status: 403,
        body: {
          error: `You are ${evaluation.distanceM}m away from ${tenant.name}. Move within ${evaluation.effectiveRadiusM}m to check in automatically.`,
          distanceM: evaluation.distanceM,
          radiusM: evaluation.effectiveRadiusM,
        },
      };
    }

    const checkInPromptMessage = buildCheckInNotificationMessage({
      memberName: member.name,
      gymName: tenant.name,
      distanceM: evaluation.distanceM ?? 0,
    });
    const attRef = attCol.doc();
    const record: Omit<Attendance, 'id'> = {
      tenantId,
      memberId: member.id,
      memberName: member.name,
      method: 'Geofence',
      status: 'checked_in',
      dateIso: todayIso,
      checkInTime: isoNow,
      checkedInAt: tsNow as unknown as string,
      checkInLat: parsed.data.lat,
      checkInLng: parsed.data.lng,
      checkInDistanceM: evaluation.distanceM ?? 0,
      checkInPromptMessage,
      createdAt: tsNow as unknown as string,
    };
    await attRef.set(record);

    return {
      status: 201,
      body: {
        ok: true,
        action: 'checked_in',
        attendance: { id: attRef.id, ...record },
        message: checkInPromptMessage,
        distanceM: evaluation.distanceM,
      },
    };
  }

  // auto_check_out
  const targetSession =
    (parsed.data.attendanceId
      ? memberRecords.find((r) => r.id === parsed.data.attendanceId)
      : null) ?? activeSession;

  if (!targetSession) {
    return { status: 404, body: { error: 'No open check-in session to check out from.' } };
  }
  if (evaluation.action !== 'check_out') {
    return {
      status: 200,
      body: {
        ok: false,
        stillInside: true,
        distanceM: evaluation.distanceM,
        exitThresholdM: evaluation.exitThresholdM,
      },
    };
  }

  const checkInIso = String(targetSession.checkInTime || isoNow);
  const durationMinutes = computeSessionDurationMinutes(checkInIso, isoNow);
  const checkOutPromptMessage = buildCheckOutConfirmationMessage({
    memberName: member.name,
    gymName: tenant.name,
    distanceM: evaluation.distanceM ?? 0,
    durationMinutes,
    template: tenant.checkOutPromptTemplate,
  });

  await attCol.doc(targetSession.id).update({
    status: 'checked_out',
    checkOutTime: isoNow,
    checkedOutAt: tsNow,
    durationMinutes,
    checkOutLat: parsed.data.lat,
    checkOutLng: parsed.data.lng,
    checkOutDistanceM: evaluation.distanceM ?? 0,
    checkOutPromptMessage,
    checkOutConfirmationStatus: 'pending',
  });

  return {
    status: 200,
    body: {
      ok: true,
      action: 'checked_out',
      attendanceId: targetSession.id,
      durationMinutes,
      distanceM: evaluation.distanceM,
      promptMessage: checkOutPromptMessage,
    },
  };
}

const BiometricCheckInSchema = z.object({
  tenantId: z.string().trim().min(2).max(128).optional(),
  memberId: z.string().trim().min(2).max(128),
  deviceId: z.string().trim().min(2).max(80).default('TURNSTILE-01'),
});

export async function handleBiometricCheckIn(
  ctx: RouteContext & { biometricSecretHeader?: string | string[] },
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const parsed = BiometricCheckInSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'memberId and deviceId are required.' } };
  }

  const expectedSecret = process.env.BIOMETRIC_BRIDGE_SECRET?.trim();
  const providedSecret = Array.isArray(ctx.biometricSecretHeader)
    ? ctx.biometricSecretHeader[0]
    : ctx.biometricSecretHeader;

  let tenantId = parsed.data.tenantId;
  if (expectedSecret && providedSecret === expectedSecret) {
    if (!tenantId) {
      return { status: 400, body: { error: 'tenantId is required for hardware bridge calls.' } };
    }
  } else {
    const { actor, error } = await resolveActor(ctx.authHeader, deps);
    if (error || !actor) return error!;
    if (!['super_admin', 'owner', 'manager', 'receptionist'].includes(actor.role)) {
      return { status: 403, body: { error: 'Front desk staff or bridge secret required.' } };
    }
    tenantId = tenantId || actor.tenantId || undefined;
  }

  if (!tenantId) {
    return { status: 400, body: { error: 'Target gym tenantId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();
  const todayIso = formatLocalDateIso(now);

  const memberSnap = await tenantSub(db, tenantId, 'members').doc(parsed.data.memberId).get();
  if (!memberSnap.exists) {
    return { status: 404, body: { error: 'Member not found for biometric check-in.' } };
  }
  const member = memberSnap.data() as Member;
  const validity = computeMemberValidity(member.expiryDate, member.status, now);
  if (validity.isExpired || validity.category === 'paused') {
    return { status: 403, body: { error: `Access denied: ${member.name} plan is ${validity.category}.` } };
  }

  const attRef = tenantSub(db, tenantId, 'attendance').doc();
  const docData: Omit<Attendance, 'id'> = {
    tenantId,
    memberId: parsed.data.memberId,
    memberName: member.name,
    method: 'Biometric',
    status: 'checked_in',
    dateIso: todayIso,
    checkInTime: isoNow,
    checkedInAt: tsNow as unknown as string,
    deviceId: parsed.data.deviceId,
    createdAt: tsNow as unknown as string,
  };
  await attRef.set(docData);

  return {
    status: 201,
    body: { ok: true, gateAction: 'OPEN', attendance: { id: attRef.id, ...docData } },
  };
}

const FreezeMemberSchema = z.object({
  memberId: z.string().trim().min(2).max(128).optional(),
  days: z.number().int().min(1).max(90),
  reason: z.string().trim().min(2).max(300),
});

export async function handleMemberFreezeRequest(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor || !actor.tenantId) {
    return error ?? { status: 403, body: { error: 'Workspace authentication required.' } };
  }

  const parsed = FreezeMemberSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid freeze days (1-90) and reason are required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is paused or expired.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  const maxFreezeDays = tenant.selfFreezeMaxDays ?? 30;

  let targetMemberId = parsed.data.memberId;
  if (actor.role === 'member') {
    const member = await resolveMemberForActor(db, actor, tenantId);
    if (!member) {
      return { status: 404, body: { error: 'Member profile not linked to your account.' } };
    }
    targetMemberId = member.id;
    if (parsed.data.days > maxFreezeDays) {
      return {
        status: 400,
        body: { error: `Self-service freeze is capped at ${maxFreezeDays} days by gym policy.` },
      };
    }
  } else if (!['owner', 'manager', 'super_admin'].includes(actor.role)) {
    return { status: 403, body: { error: 'Permission denied to freeze memberships.' } };
  }

  if (!targetMemberId) {
    return { status: 400, body: { error: 'memberId is required.' } };
  }

  const memberRef = tenantSub(db, tenantId, 'members').doc(targetMemberId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) {
    return { status: 404, body: { error: 'Member not found.' } };
  }
  const member = memberSnap.data() as Member;
  const nextExpiry = shiftExpiryByFreezeDays(member.expiryDate, parsed.data.days, now);
  const freezeUntil = new Date(now.getTime() + parsed.data.days * 86400000).toISOString().slice(0, 10);

  const reqRef = tenantSub(db, tenantId, 'freezeRequests').doc();
  const batch = db.batch();
  batch.set(reqRef, {
    tenantId,
    memberId: targetMemberId,
    memberName: member.name,
    days: parsed.data.days,
    reason: parsed.data.reason,
    previousExpiryDate: member.expiryDate,
    nextExpiryDate: nextExpiry,
    status: 'approved',
    createdAt: tsNow,
  });
  batch.update(memberRef, {
    status: 'paused',
    expiryDate: nextExpiry,
    freezeUntil,
    freezeDaysUsed: (member.freezeDaysUsed ?? 0) + parsed.data.days,
  });
  await batch.commit();

  return {
    status: 200,
    body: {
      ok: true,
      memberId: targetMemberId,
      previousExpiryDate: member.expiryDate,
      nextExpiryDate: nextExpiry,
      freezeUntil,
      approvedAt: isoNow,
    },
  };
}

