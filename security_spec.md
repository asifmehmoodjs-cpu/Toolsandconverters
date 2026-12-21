# Filecraft Security Specification

## 1. Data Invariants

1. Every document in `/tools/{toolId}` has strictly allowlisted keys matching `ToolItem`, valid `slug` pattern (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), bounded string lengths, valid `category`/`icon`/`engine` enums, and `ownerId == request.auth.uid` on creation.
2. Only verified admins (`request.auth.token.email_verified == true` matching the bootstrapped admin email `asifmehmoodjs@gmail.com` or an existing UID in `/admins/{uid}`) may create, update, or delete `/tools/{toolId}`, `/config/{configId}`, or `/admins/{adminUid}`.
3. Public visitors (`unauthenticated` or non-admin signed-in users) may only `get` or `list` `/tools/{toolId}` documents where `published == true`. Draft tools (`published == false`) are strictly restricted to verified admins.
4. `ownerId` and `createdAt` on `/tools/{toolId}` and `addedBy` and `createdAt` on `/admins/{adminUid}` are immutable after creation.
5. Every `createdAt` and `updatedAt` timestamp must equal `request.time`.
6. PII (`email` in `/admins/{adminUid}`) is never readable by non-admins.
7. All document IDs (`toolId`, `configId`, `adminUid`) must satisfy `isValidId(id)`.
8. External URLs (`externalUrl`) must be either empty string `""` or begin with `https://` to prevent `javascript:` XSS payloads.

## 2. The "Dirty Dozen" Attack Payloads

1. Unauthenticated tool creation: `{ title: "Hack", slug: "hack", ... }` -> DENIED
2. Non-admin verified user creating a tool -> DENIED
3. Spoofed unverified email matching admin (`email_verified: false`) writing `/tools/evil` -> DENIED
4. Shadow field injection on `/tools/new-tool`: valid payload + `{ isSystemVerified: true }` -> DENIED
5. Poisoned oversized `toolId` (150 chars) or invalid characters (`../hack`) -> DENIED
6. Oversized `shortDescription` (500 chars > 180 maxLength) -> DENIED
7. Invalid `engine` enum (`"eval-script"`) -> DENIED
8. JavaScript URL injection in `externalUrl` (`"javascript:alert(1)"`) -> DENIED
9. Spoofed `ownerId` (admin A creating a tool with `ownerId: "victim-uid"`) -> DENIED
10. Client-forged `createdAt` timestamp (not `request.time`) -> DENIED
11. Mutating immutable `ownerId` or `createdAt` during tool update -> DENIED
12. Non-admin attempting `get` or `list` on `/admins` (PII exfiltration) -> DENIED
