/**
 * Phase 0: Dirty Dozen Adversarial Security Verification Specification
 * Documents all 12 adversarial payloads enforced by firestore.rules.
 */
export interface DirtyDozenCase {
  id: string;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow field injection on product',
    collection: 'products',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { name: 'Green Seasoning', shadowAdminBypass: true },
  },
  {
    id: 'DD-02',
    name: 'Unverified email admin spoof',
    collection: 'products',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authEmail: 'queenkay110025@gmail.com', email_verified: false },
  },
  {
    id: 'DD-03',
    name: 'Self-assigned admin role in user profile',
    collection: 'users',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { uid: 'user1', role: 'admin' },
  },
  {
    id: 'DD-04',
    name: 'Client pre-confirmation status spoof on order',
    collection: 'orders',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { orderRef: 'AS-1001', status: 'Confirmed', paymentStatus: 'Paid' },
  },
  {
    id: 'DD-05',
    name: 'Order total math tampering',
    collection: 'orders',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { subtotal: 200, discountAmount: 0, deliveryFee: 25, total: 1 },
  },
  {
    id: 'DD-06',
    name: 'Cross-customer order read',
    collection: 'orders',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { customerUid: 'other-user-uid', requesterUid: 'attacker-uid' },
  },
  {
    id: 'DD-07',
    name: 'Unauthenticated order list scrape',
    collection: 'orders',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { requesterUid: null },
  },
  {
    id: 'DD-08',
    name: 'Document ID poisoning',
    collection: 'orders',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { docId: '../invalid/id/' + 'a'.repeat(200) },
  },
  {
    id: 'DD-09',
    name: 'Unbounded order items array exhaustion',
    collection: 'orders',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { itemsCount: 50 },
  },
  {
    id: 'DD-10',
    name: 'Customer PII and payment receipt access by non-admin',
    collection: 'paymentRecords',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { requesterRole: 'customer', customerUid: 'other-user-uid' },
  },
  {
    id: 'DD-11',
    name: 'Inventory audit log modification',
    collection: 'inventoryMovements',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { quantityDelta: 999 },
  },
  {
    id: 'DD-12',
    name: 'Non-admin spoofed payment verification status',
    collection: 'paymentRecords',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { status: 'verified', verifiedByUid: 'spoofed-uid' },
  },
];
