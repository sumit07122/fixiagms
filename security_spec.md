# Security Specification & Payload-First Security TDD

## 1. Data Invariants

1. **Tenant Isolation (Master Gate)**: Every subcollection document under `/tenants/{tenantId}/{plans|members|payments|attendance|leads}/{docId}` must have `tenantId` matching `{tenantId}` and a valid parent `/tenants/{tenantId}` document. Cross-tenant reads and writes are strictly denied.
2. **Privilege Escalation Prevention**: A user registering their own `/users/{uid}` document can only self-assign `owner` (when creating a tenant they own), `trainer`, or `member` (when joining an existing tenant). Self-assigning `super_admin` is blocked unless the caller matches the verified bootstrapped Super Admin email. Users cannot modify their own `role` or `uid` after creation.
3. **PII Isolation**: `/users/{uid}` contains PII (`email`, `name`). Only the owning user (`request.auth.uid == uid`) or a verified Super Admin may read `/users/{uid}`. Blanket signed-in reads on `/users` are denied.
4. **Path Variable Hardening & Volumetric Limits**: Every single-document `get`, `create`, `update`, and `delete` validates document IDs via `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`), and every string field enforces explicit `.size()` upper bounds.
5. **Anti-Update-Gap & Shadow Field Defense**: Every `create` enforces `hasAll(...) && hasOnly(...)`, and every `update` begins with `isValid[Entity](incoming())` plus action-scoped `affectedKeys().hasOnly([...])` and immutable field preservation (`createdAt`, `ownerUid`, `tenantId`, `uid`).
6. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and cannot be altered on update.
7. **Email Verification Gate**: All standard writes and Super Admin overrides require `request.auth.token.email_verified == true`.
8. **Secure List Queries**: No `allow list` delegates security to the client; every `list` evaluates `resource.data` or verified Super Admin status directly without `get()`/`exists()` inside list loops.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Self-Assigned Super Admin Escalation**: Non-admin creates `/users/{uid}` with `role: "super_admin"`.
2. **Shadow Role Mutation**: Existing member updates `/users/{uid}` adding `role: "owner"` or shadow key `isAdmin: true`.
3. **Email Spoofing Attack**: Unverified account (`email_verified: false`) with admin email attempts to read `/tenants` or update tenant status.
4. **PII Blanket Read**: Authenticated user A calls `get` on `/users/userB` to harvest User B's email.
5. **Cross-Tenant Plan Injection**: Owner of Gym A attempts to create `/tenants/gymB/plans/p1` with `tenantId: "gymB"`.
6. **Mismatched Tenant ID Forgery**: Owner of Gym A creates `/tenants/gymA/plans/p1` with `tenantId: "gymB"`.
7. **Orphaned Tenant Registration**: User creates `/tenants/gymX` with `ownerUid: "someoneElse"` (identity spoofing).
8. **Tenant Status Bypass by Owner**: Gym Owner attempts to reactivate their own suspended tenant (`status: "active"`) or upgrade their `saasPlan: "pro"` without Super Admin privilege.
9. **Resource Poisoning via Oversized ID**: Attacker creates `/tenants/{1500_char_id}` or `/tenants/gymA/plans/{bad$id}`.
10. **Value Poisoning on Allowed Update Field**: Gym Owner updates `/tenants/gymA` setting `name` to a 500-character string or non-string boolean.
11. **Temporal Forgery**: Attacker creates `/tenants/gymA` with a backdated client timestamp instead of `request.time`.
12. **Cross-Tenant Member / Payment Read**: Member of Gym A attempts to `get` or `list` `/tenants/gymB/members` or `/tenants/gymB/payments`.
