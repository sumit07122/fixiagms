# Security Specification & Payload-First Security TDD (Stage 3 Hardened)

## 1. Data Invariants

1. **Tenant Isolation (Master Gate)**: Every subcollection document under `/tenants/{tenantId}/{subcollection}/{docId}` validates `tenantId` matching `{tenantId}` and enforces verified tenant membership or ownership. Cross-tenant reads and writes are strictly denied, including `/tenants/{tenantId}` root reads.
2. **Zero Client Privilege Escalation (`super_admin` Admin-SDK Only)**: No client `create` or `update` path (and no API route) may assign `role: 'super_admin'`. The `super_admin` role can ONLY be provisioned manually via Firebase Admin SDK (`scripts/grantSuperAdmin.ts`) or Firebase Console.
3. **Immutable Identity & RBAC Fields**: On `/users/{uid}`, `uid`, `email`, `role`, `tenantId`, `memberId`, `joinedTenants`, and `createdAt` are strictly immutable for client updates. Users may only update their own `name`. Staff role changes are server-only (`POST /api/staff/role`).
4. **Server-Write-Only & Immutable Ledger Collections**:
   - `/auditLogs/{logId}` and `/tenants/{tenantId}/auditLogs/{logId}`: client `create`, `update`, and `delete` are strictly `false`. Reads restricted to Super Admin (global) or Tenant Owner (tenant-scoped).
   - `/utrLocks/{lockId}` and `/tenants/{tenantId}/utrLocks/{lockId}`: client `read` and `write` are strictly `false`.
   - `/rateLimits/{key}` and `/tenants/{tenantId}/invoiceCounters/{dateKey}`: client `read` and `write` are strictly `false`.
5. **Server-Only Sensitive Business Mutations**:
   - Check-in/check-out (`/tenants/{tenantId}/attendance/{id}`): client writes strictly `false`.
   - Payments & UTR approvals (`/tenants/{tenantId}/payments/{id}`, `/saasPayments/{id}`): client writes strictly `false`.
   - Member enrollment, expiry extension, plan-limit checks, freeze/unfreeze, and DPDP deletion (`/tenants/{tenantId}/members/{id}` create/delete & `expiryDate`/`planId`/`status`/`freezeUntil` updates, `/tenants/{tenantId}/freezeRequests/{id}`): client writes strictly `false`.
   - Class booking & waitlists (`/tenants/{tenantId}/classBookings/{id}`, `/tenants/{tenantId}/classWaitlists/{id}`, and `classes/{id}.bookedCount`): client writes strictly `false`.
   - Store orders & stock deduction (`/tenants/{tenantId}/storeOrders/{id}` writes strictly `false`; `storeItems/{id}` blocks any client decrease of `stockQty`).
6. **PII Isolation & Role Boundaries**:
   - `/users/{uid}` is readable only by self (`request.auth.uid == uid`) or verified Super Admin.
   - Trainers cannot read gym `payments`, `saasPayments`, or edit `plans`/tenant billing settings.
   - Members can only read their own `members`, `payments`, `attendance`, `workouts`, `classBookings`, `storeOrders`, and `nutritionLogs` documents within their own tenant.
7. **Path Variable Hardening, Size Bounds & Temporal Integrity**: Every single-document operation validates IDs with `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`), every string enforces explicit `.size()` limits, every `create` requires `createdAt == request.time`, and every `update` begins with `isValid[Entity](incoming())` and `affectedKeys().hasOnly(...)`.
8. **Email Verification Gate**: All standard writes and privileged access require `request.auth.token.email_verified == true`.

## 2. Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Self-Assigned Super Admin Escalation (Create)**: Any user (even verified admin email) creates `/users/{uid}` with `role: "super_admin"`.
2. **Self-Assigned Super Admin Escalation (Update)**: Any user updates `/users/{uid}` setting `role: "super_admin"`.
3. **Self-Modification of `role` or `joinedTenants`**: Member/trainer/owner updates `/users/{uid}` attempting to modify `role`, `tenantId`, `memberId`, or `joinedTenants`, or inject shadow field `isAdmin: true`.
4. **Email Spoofing Attack**: Unverified account (`email_verified: false`) with admin email attempts to read `/auditLogs` or `/tenants`.
5. **PII Blanket Read**: Authenticated User A calls `get` on `/users/userB` or `/tenants/gymB`.
6. **Cross-Tenant Read & Write**: Owner/staff/member of Gym A attempts to `get`, `list`, `create`, `update`, or `delete` documents in Gym B (`members`, `payments`, `attendance`, `plans`, `leads`, `storeItems`).
7. **Role Boundary Violation**: Trainer reads `/tenants/gymA/payments/{id}` or updates `/tenants/gymA/plans/{id}`; Member reads another member's doc or payment.
8. **Immutable Ledger Tampering (`utrLocks` & `auditLogs`)**: Any client (including owner or super_admin) attempts `create`, `update`, or `delete` on `/auditLogs/{id}`, `/tenants/gymA/auditLogs/{id}`, `/utrLocks/{id}`, or `/tenants/gymA/utrLocks/{id}`; any client attempts to read `utrLocks`, `rateLimits`, or `invoiceCounters`.
9. **Direct Client Attendance / Payment / Booking / Order Forgery**: Any client attempts `create` or `update` directly on `attendance`, `payments`, `saasPayments`, `classBookings`, `classWaitlists`, `storeOrders`, or `freezeRequests`.
10. **Client Expiry Extension & Plan-Limit Bypass**: Member or owner attempts direct `create` on `members/{id}` or `update` modifying `expiryDate`, `planId`, `status`, or `freezeUntil`.
11. **Client Stock Deduction & Class Capacity Tampering**: Client attempts to decrease `storeItems/{id}.stockQty` or modify `classes/{id}.bookedCount`.
12. **Resource / Value Poisoning & Temporal Forgery**: Oversized doc IDs, oversized strings, backdated `createdAt`, or hijacking an unclaimed member profile whose email does not match `request.auth.token.email`.
