/**
 * Security Rules Verification Spec for AI Tailor Pro.
 * Validates the Dirty Dozen adversarial payloads against firestore.rules constraints.
 */
export const dirtyDozenSecurityCases = [
  { id: 1, name: 'Unauthenticated read/write on customers', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Self-assign role=admin or plan=enterprise on users create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Spoofed ownerId on customers create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow ghost field isVerified on projects update', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'User self-escalates aiCredits or subscriptionStatus=active', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Write measurement under foreign customerId', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Oversized 10KB string in project notes', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Invalid path traversal document ID', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Cross-tenant list query on orders or payment_requests', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Submit payment_request directly with status=approved', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Client-forged createdAt or trialStartDate timestamp', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Edit settings/billing as non-admin or with email_verified=false', expected: 'PERMISSION_DENIED' },
] as const;
