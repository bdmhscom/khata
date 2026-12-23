# Khata Firestore Security Specification

## 1. Access Control Model
- **Strict Private Ownership**: Every document lives under `/users/{userId}` (or one of its 11 typed subcollections). No public reads, no cross-user reads, no cross-user writes.
- **Verified Identity for Writes**: All `create`, `update`, and `delete` operations require `request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true`.
- **Default Deny**: Root catch-all `match /{document=**} { allow read, write: if false; }`.
- **No Base64 Images**: Receipt photos and avatars are excluded from Firestore to avoid 1MB document limits and bloat; they remain in IndexedDB and Google Drive JSON backups.

## 2. Invariants
1. `ownerId == userId` on create and immutable on update (`request.resource.data.ownerId == resource.data.ownerId`).
2. `createdAt == request.time` on create and immutable on update; `updatedAt == request.time` on both create and update.
3. Document ID validation (`^[a-zA-Z0-9._-]+$`, 1–128 chars) on every path segment.
4. Strict field allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) preventing unknown field injection.
5. Exact type, enum, and length bounds on every string/number/boolean field (e.g., `note <= 2000`, `name <= 200`, `amount <= 40`, `months >= 1 && months <= 600`, `direction in ['lent', 'borrowed']`, `type in ['income', 'expense']`).

## 3. Dirty Dozen Adversarial Cases
1. Unauthenticated read/write to `/users/{uid}` or any subcollection → **DENY**.
2. Authenticated User A reading/writing User B's `/users/{userB}/transactions/{id}` → **DENY**.
3. Unverified email/password user attempting to write `/users/{self}` → **DENY** (must verify email first).
4. Spoofing `ownerId` to another UID on create or mutating `ownerId` on update → **DENY**.
5. Backdating `createdAt` or `updatedAt` or mutating `createdAt` on update → **DENY**.
6. Injecting arbitrary extra fields (e.g. `isAdmin: true`) on create or update → **DENY**.
7. Oversized strings (e.g. `note` > 2000 chars or `name` > 200 chars) → **DENY**.
8. Invalid enum values (e.g. `transaction.type == 'hack'`, `loan.direction == 'steal'`, `recurring.mode == 'exec'`) → **DENY**.
9. Invalid numeric ranges (e.g. `dpsPlan.months == 0` or `9999`, `recurring.id < 0`) → **DENY**.
10. Invalid document ID containing special characters or length > 128 → **DENY**.
11. Reading/writing unknown root or nested collection `/secrets/foo` or `/users/{uid}/extra/bar` → **DENY** (catch-all).
12. Wrong primitive types (e.g. `closed: "false"` or `shortAmounts: 1`) → **DENY**.
