# Security Specification: Auntie's Secret

## 1. Data Invariants
1. **Admin Authority**: Only verified administrators (`queenkay110025@gmail.com` with `email_verified == true` or documents in `/admins/{uid}`) may create, update, or delete catalog items (`categories`, `products`, `recipes`, `promotions`, `testimonials`, `businessSettings`), manage customers, update orders, log `productionBatches`, verify `paymentRecords`, or record `inventoryMovements`.
2. **PII & Order Isolation**: Customer PII (`/customers`, `/contactMessages`, `/orders`, and `/paymentRecords`) cannot be listed or read by unauthenticated visitors or other customers. Authenticated customers may only read orders or payment records where `customerUid == request.auth.uid`.
3. **Order Integrity on Submission**: Newly submitted customer orders must always begin with `status in ["New", "Pending Confirmation"]`, `paymentStatus in ["Unpaid", "Pending Verification"]`, `internalNotes == ""`, `paymentVerifiedBy == ""`, server-verified `createdAt == request.time`, and mathematically consistent `total == subtotal - discountAmount + deliveryFee`.
4. **Immutable Audit Logs**: `inventoryMovements` records are append-only by admins; updates and deletes are unconditionally blocked.
5. **Production Batch Integrity**: `productionBatches` records require an existing parent `productId` (`exists(...)`), `performedByUid == request.auth.uid` on create, valid batch code regex `^[a-zA-Z0-9\-]+$`, and non-negative produced/remaining quantities.
6. **Payment Verification Integrity**: `paymentRecords` on guest/customer creation require an existing `orderId`, `status == "pending_verification"`, and `verifiedByUid == ""`; only admins can transition status to `verified`, `rejected`, `paid`, or `refunded`.
7. **Bounded Payload & ID Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has explicit upper bounds, and all arrays (`sizes`, `items`, `ingredients`, `instructions`, `relatedProductIds`, `featuredProductIds`, `acceptedPaymentMethods`, `deliveryZones`) are strictly size-bounded.
8. **Self-Role Escalation Prevention**: Users creating `/users/{uid}` may only assign `role == "customer"` unless already an admin.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Product**: Creating `/products/p1` with an extra undocumented key `shadowAdminBypass: true`. -> Must fail (`hasOnly` check).
2. **Unverified Email Admin Spoof**: Attempting to write `/products/p1` with `email == "queenkay110025@gmail.com"` and `email_verified == false`. -> Must fail (`email_verified == true` gate).
3. **Self-Assigned Admin Role**: Authenticated non-admin writing `/users/{uid}` with `{ role: "admin" }`. -> Must fail (`role == "customer"` check).
4. **Client Order Pre-Confirmation Spoof**: Submitting `/orders/o1` as non-admin with `status: "Confirmed"` or `paymentStatus: "Paid"`. -> Must fail.
5. **Order Total Tampering**: Submitting `/orders/o1` with `subtotal: 200, discountAmount: 0, deliveryFee: 25, total: 1`. -> Must fail (`total` consistency check).
6. **Cross-Customer Order Read**: Non-admin user reading `/orders/o_other` where `customerUid != request.auth.uid`. -> Must fail.
7. **Unauthenticated Order List Scrape**: Guest or non-admin running `list` on `/orders` without `customerUid == request.auth.uid`. -> Must fail.
8. **ID Poisoning**: Creating `/orders/` with a 300-character ID or invalid characters (`../etc`). -> Must fail (`isValidId`).
9. **Unbounded Array Exhaustion**: Submitting `/orders/o1` with 100 line items (`items.size() > 30`). -> Must fail.
10. **Customer PII & Receipt Exposure**: Non-admin attempting `get` or `list` on `/customers` or `/paymentRecords` belonging to another user. -> Must fail.
11. **Inventory Audit Tampering**: Admin or user attempting `update` or `delete` on `/inventoryMovements/m1`. -> Must fail (immutable log).
12. **Client Timestamp Forgery & Spoofed Payment Verification**: Submitting `/orders/o1` with backdated `createdAt` or `/paymentRecords/pay1` as non-admin with `status: "verified"`. -> Must fail.
