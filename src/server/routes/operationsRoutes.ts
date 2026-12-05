import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type {
  ClassBooking,
  GymClass,
  Member,
  Payment,
  Plan,
  Tenant,
  TrainerInvite,
} from '../../types/schema.js';
import { buildPaymentTaxSnapshot } from '../../utils/billing.js';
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

  if ((actor.role !== 'owner' && actor.role !== 'super_admin') || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym owners can approve member payments.' } };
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
  const bookingId = `${parsed.data.classId}_${actor.uid}`;

  try {
    await db.runTransaction(async (tx) => {
      const bookingRef = tenantSub(db, tenantId, 'classBookings').doc(bookingId);
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists) {
        throw new Error('NOT_FOUND:Booking not found.');
      }
      const booking = bookingSnap.data() as ClassBooking;
      if (booking.status === 'cancelled') {
        return;
      }

      const classRef = tenantSub(db, tenantId, 'classes').doc(parsed.data.classId);
      const classSnap = await tx.get(classRef);
      if (classSnap.exists) {
        const currentBooked = Number((classSnap.data() as GymClass).bookedCount ?? 0);
        tx.update(classRef, { bookedCount: Math.max(0, currentBooked - 1) });
      }
      tx.update(bookingRef, { status: 'cancelled' });
    });

    return { status: 200, body: { ok: true, classId: parsed.data.classId, status: 'cancelled' } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to cancel booking.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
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

      tx.update(inviteRef, {
        isActive: false,
        usedByUid: tokenUser.uid,
        usedAt: isoNow,
      });

      tx.set(userRef, {
        uid: tokenUser.uid,
        name: parsed.data.name || tokenUser.email.split('@')[0] || 'Coach',
        email: tokenUser.email,
        role: 'trainer',
        tenantId: invite.tenantId,
        trainerInviteCode: normalizedCode,
        createdAt: tsNow,
      });
    });

    return {
      status: 200,
      body: {
        ok: true,
        role: 'trainer',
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
