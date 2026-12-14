# Security Specification — AI Tailor Pro

## 1. Data Invariants
1. Every workspace record (`customers`, `projects`, `fabrics`, `savedPatterns`, `orders`, `teamMembers`, `workshopTasks`, `workshopStages`) must include an immutable `ownerId` matching `request.auth.uid` on creation.
2. Measurement records under `customers/{customerId}/measurements/{measurementId}` belong to a parent customer (`exists(/databases/.../customers/$(customerId))`) whose `ownerId == request.auth.uid`.
3. User profile documents (`users/{userId}`) are readable and writable only by `userId == request.auth.uid` or an explicitly verified administrator (`belayalemayehu68@gmail.com` or `/admins/{uid}`); self-registration forces initial `plan: 'trial'`, `subscriptionStatus: 'trialing'`, `aiCredits: 10`, and `role != 'admin'`, and non-admin updates cannot escalate plan, credits, or subscription end dates.
4. Payment verification submissions (`payment_requests/{requestId}`) are readable only by the submitting `userId` or admin, must be created with `status: 'pending'` and `userId == request.auth.uid`, and can only be approved or rejected by an admin.
5. Global billing configuration (`settings/billing`) is readable (`get`) for displaying checkout instructions/pricing, while list/create/update writes are strictly restricted to the verified admin.
6. All string inputs enforce `.size()` upper bounds, all document IDs match `^[a-zA-Z0-9_\-]+$`, and all `createdAt` / `updatedAt` timestamps must equal `request.time`.
7. Terminal statuses (`completed` on `projects` and `delivered`/`cancelled` on `orders`) lock further client edits unless overridden by an administrator.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write on `/customers/c1`.
2. Creating `/users/attacker` with `role: 'admin'` or `plan: 'enterprise'`.
3. Creating `/customers/c1` with `ownerId` set to another user's UID (Identity Spoofing).
4. Shadow update on `/projects/p1` injecting an unknown field `isVerified: true`.
5. Updating `/users/{uid}` to increase `aiCredits` from `2` to `999` or set `subscriptionStatus: 'active'` without admin.
6. Creating `/customers/c1/measurements/m1` under another user's customer ID.
7. Oversized string injection (>2000 chars) into `projects.notes` (Denial of Wallet).
8. Malformed document ID (`../../admin`) on single-document write.
9. Unscoped list query attempt without `ownerId == request.auth.uid` or `userId == request.auth.uid` constraint.
10. Creating `/payment_requests/pr1` directly with `status: 'approved'` or updating someone else's payment request.
11. Backdating `createdAt` or `trialStartDate` with a client-supplied timestamp instead of `serverTimestamp()`.
12. Modifying `/settings/billing` as a non-admin user or attempting access with `email_verified: false`.

## 3. Verification
All 12 adversarial payloads are validated in `firestore.rules.test.ts` and statically checked with `@firebase/eslint-plugin-security-rules`.
