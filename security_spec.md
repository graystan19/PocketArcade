# Security Specification (`security_spec.md`)

## 1. Data Invariants
- Every document in `/users/{userId}` belongs strictly to the verified Firebase Auth user whose UID equals both `{userId}` and `resource.data.ownerId`.
- Document IDs (`userId`) and `ownerId` must be 1–128 alphanumeric/dash/underscore characters matching `^[a-zA-Z0-9_-]+$`.
- `favorites` is a bounded list of at most 100 game ID strings (each valid when checked).
- `createdAt` and `updatedAt` are server timestamps (`request.time`), with `ownerId` and `createdAt` strictly immutable after creation.
- No PII (`email`, `phone`, `address`) is stored in `/users/{userId}`, and collection `list` queries are completely disabled.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/userA`.
2. Unverified email (`email_verified: false`) attempting `create` or `update` on `/users/userA`.
3. Cross-user read (`userB` reading `/users/userA`).
4. Cross-user collection `list` on `/users`.
5. Identity spoofing (`userB` creating `/users/userA` with `ownerId: "userA"`).
6. Mismatched `ownerId` (`userA` creating `/users/userA` with `ownerId: "userB"`).
7. Shadow/ghost field injection (`isAdmin: true` or `role: "admin"` on create or update).
8. Oversized `favorites` array (`> 100` entries).
9. Invalid `favorites` element type (`[123]` instead of string game IDs).
10. Client-forged `createdAt` / `updatedAt` timestamp not equal to `request.time`.
11. Mutating immutable `ownerId` or `createdAt` on update.
12. Poisoned path variable `/users/bad$id` or oversized >128 char document ID.
