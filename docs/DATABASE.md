# TyPusEnglish — Database

Use PostgreSQL and Prisma. [PRD.md](PRD.md) defines product scope.
[ARCHITECTURE.md](ARCHITECTURE.md) defines module ownership.

## P0 Data Model

| Area | Records and invariants |
| --- | --- |
| Accounts | Auth.js `User`, `Account`, and encrypted-cookie JWT session registry `Session` belong to Accounts. `User.username` is optional and unique; `passwordHash` is nullable Argon2id. `AccountToken` stores only hashed, single-use email verification/reset tokens with a 15-minute lifetime. `UserRole` supports multiple roles and is unique per `(userId, role)`. `UserPreference` stores the optional active workspace and Accounts-owned theme/timezone/account preferences. Account-owned personal details, avatar reference, and basic tutor profile fields live with Accounts. `RateLimitBucket` stores hashed identifiers in persistent fixed windows. `Entitlement` belongs to Entitlements. |
| Classes | `Class` stores owner, subject, grade level, and class type. `StudentProfile` has `ownerTutorId` and optional `userId`. Enforce unique `(ownerTutorId, userId)` when linked. `Enrollment` is unique per class and student profile. |
| Invitations | `ClassInvitation` and `ParentInvitation` store token digests and lifecycle state. Redeem parent invitations atomically. Enforce one active `ParentLink` per parent and enrollment. |
| Lessons | `Lesson`, `Attendance`, `PrivateLessonNote`, and `ParentLessonFeedback`. Attendance is unique per lesson and enrollment. Parent-facing queries cannot read private notes. |
| Question bank | Tutor-owned `Exam` stores title and archive state. `ExamQuestion` stores exam, position, type, prompt, points, explanation, and optional written-answer rubric. `QuestionOption` stores question, position, text, and correctness. Enforce unique positions per exam or question. |
| Assignments | `AssignmentVersion` captures instructions, attachments, questions, and scoring at publication. Standalone homework may have no exam. `Submission` stores enrollment, version, source (`STUDENT` or `TUTOR`), and entering actor. `SubmissionAnswer` ties an answer and optional score to a question from the submitted version. |
| Tuition | One append-only payment applies to one charge. Correct errors with a linked reversal. Reject duplicate or mismatched reversals. Store integer minor units with a currency code and controlled exponent. VND uses exponent `0`. Store due dates as dates. Derive overdue status from due date and balance. |
| Reports | `Report` is unique per enrollment and reporting period. `ReportVersion` stores immutable content, version number, publication time, and `snapshotSchemaVersion`. `ReportRecipient` is unique per version and user. Set `firstOpenedAt` once after an authorized human open. |
| Files | `Attachment` uses explicit foreign keys and a CHECK requiring exactly one owner. Store a unique object key, filename, detected MIME type, size, checksum, and `PENDING`, `VERIFIED`, or `REJECTED` status. |
| Operations | `IdempotencyRecord`, `OutboxEvent`, `RateLimitBucket`, and append-only `AuditEvent`. |
| Notifications | Notification delivery state and recipient notification preferences belong to Notifications. Accounts remains the identity/authorization provider and does not duplicate delivery preferences. Deduplicate notifications by event and recipient. |

Reactivate the existing enrollment when a student returns. Keep history
and require new parent invitations. Account linking preserves the original
profile. Resolve ownership conflicts before merging records.

Guardian consent is a Classes-owned, child-scoped record and is separate from
`ParentLink`. Its schema and enforcement contract remain intentionally
unspecified until age/guardian verification, purposes, policy-version
evidence, withdrawal behavior, retention, and applicable legal requirements
are approved. Accounts supplies the authenticated guardian identity; it does
not duplicate consent or parent-link records.

Keep submission timing, grading, and publication separate. A missing
score differs from zero. Store event instants in UTC and retain the
relevant IANA timezone for lessons, billing, and learner-local dates.

Accounts sessions store `createdAt`, `lastActivityAt`, and
`absoluteExpiresAt`. Auth.js v4 Credentials requires JWT sessions, so Accounts
uses its encrypted JWE cookie with only an opaque session ID; every session
read checks and touches the PostgreSQL registry. Enforce seven days of
inactivity and a 30-day absolute lifetime in Accounts; Auth.js's rolling
cookie expiry alone does not enforce either limit. Email verification and
password-reset tokens are single-use, stored as SHA-256 digests, and expire
after 15 minutes. Store rate-limit identifiers as HMAC digests.

`ClassInvitation` and `ParentInvitation` remain owned by Classes. Classes
validates recipient, class/profile scope, expiration, revocation, and
single-use redemption and links the existing profile/relationship in one
transaction. After that validation, it calls the server-only Accounts
`grantVerifiedInvitationRole` API in the same transaction. Accounts does not
create a parallel invitation table or grant Student/Parent roles from a
client-selected value.

## P1 and P2 Model Sketches

| Phase | Records |
| --- | --- |
| P1 English study | `VocabularySet` belongs to the learner. `Flashcard` stores vocabulary and current review state. `ReviewEvent` stores recall and scheduling history. `StudyDay` is unique per learner and local date. Derive streaks from consecutive qualifying days. |
| P1 simulations | `SimulationPreset` stores subject, model, and parameter schema version. `ClassSimulationShare` stores the class, actor, preset version, and validated parameter snapshot. |
| P2 expansion | Add subject-specific simulation presets and private `PracticeAttempt` and `PracticeAnswer` records. |

## Integrity and Migrations

Use composite foreign keys to enforce tutor and class consistency.
Use reviewed SQL migrations for partial unique indexes and CHECK
constraints. Verify them against PostgreSQL. Backfill existing data
before making fields required.

Scope idempotency keys by actor and operation. Store a request
fingerprint and result reference atomically with the write. Reject a
key reused with a different payload. Apply to payments, submissions,
and parent linking.

## Retention and Maintenance

Apply academic, financial, and audit policy from the
[PRD](PRD.md#non-functional-requirements). Accounts coordinates cleanup
with record owners. Include associated snapshots and stored objects.

The approved 12-month period applies only to archived class and student
learning records after removal from the class, subject to the approved
access policy. It is not a system-wide default. Maintain separate retention
rules for:

| Data category | Current rule / status |
| --- | --- |
| Sessions | Revoke on logout/security event; expire after seven inactive days or 30 days absolute. |
| Verification and password-reset tokens | Single-use, 15-minute lifetime; consumed/expired rows need bounded cleanup. |
| Rate-limit counters | Expire at the end of their fixed window. |
| Security and domain audit events | Append-only; retention period and legal basis remain to be approved. |
| Account personal data | No blanket 12-month period; define account closure, legal holds, and deletion/anonymization policy before automation. |
| Class/student learning records | 12 months after removal from that class; only authorized educators may access during retention. |
| Financial records | Separate statutory/business retention period to be determined; excluded from class-record default. |
| Notifications | Proposed 90 days after creation; confirm with Notifications owner and applicable policy. |

Do not run bulk deletion/anonymization until each category's purpose,
trigger, hold behavior, implementation owner, and applicable legal review
are approved. Retention jobs must be bounded, auditable, and retry-safe.

Proposed operational retention is seven days after completion for
idempotency records, 30 days after successful processing for outbox
events, and 90 days for notifications. Rate-limit counters expire at
the end of their window. Retain unresolved outbox failures for review.
