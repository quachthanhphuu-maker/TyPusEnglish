# Module 01 — Account & Security

Audit and implementation plan · 2026-11-29 · AS-01 DONE; AS-02 awaits separate approval

## Scope and evidence baseline

- Product source: [`PRD.md`](../PRD.md), especially account onboarding and workspace rules in §2, authorization and privacy in §6, plus [`SECURITY.md`](../SECURITY.md), [`DATABASE.md`](../DATABASE.md), [`ARCHITECTURE.md`](../ARCHITECTURE.md), and [`I18N.md`](../I18N.md).
- Confirmed ownership: Accounts owns identity/authentication/credentials/OAuth links/sessions/role membership/personal details/avatar/basic tutor profile/theme/timezone/account preferences. Classes owns tutor-managed student profiles, class membership/invitations, Tutor–Student and Parent–Student relationships, and linking an account to an existing student profile. Notification preferences and delivery belong to Notifications (Module 09); Accounts does not duplicate them.
- The requested `docs/tasks/01_ACCOUNT_SECURITY.md` did not exist. Its prior checklist was found at [`task/01_ACCOUNT_SECURITY.md`](../../task/01_ACCOUNT_SECURITY.md); this file relocates and updates that checklist, preserving its feature IDs.
- Application root is `src/frontend/`. The owner confirmed the `frontend/` → `src/frontend/` relocation and its broad Git status are intentional; preserve it. Do not reset, clean, stage, or attribute the relocation to AS-01. Source review therefore used the current working files and historical `frontend/` files where available, not a normal branch diff.
- `docs/MASTER_TODO.md` did not exist. It is created as a module index. Existing `src/frontend/.env.local` was not opened.
- Statuses describe the current checkout's evidence, not production readiness. The project test/lint/typecheck/build commands now pass after restoring the existing lockfile-pinned dependency tree and generating the Prisma client from the existing schema. Provider credentials, live email delivery, and a PostgreSQL integration environment were not exercised. `UNVERIFIED` is used where the available checkout cannot prove the requested behavior; `BLOCKED` means the feature depends on an unresolved product decision or an absent owning module.

## Executive audit

Authentication core is substantially implemented with persistent account records, hashed single-use email tokens, Auth.js Credentials and conditional Google/Zalo providers, opaque database-backed session registry values, localized auth routes, and server-side role checks on portal layouts. It is not appropriate to rebuild that foundation. The principal gaps are lack of account profile/settings and session-management screens, missing in-session password change, incomplete security test coverage, no account audit trail, no export/deletion workflow, and no end-to-end invitation-based Student/Parent role activation because Classes does not yet supply its invitation implementation.

The task inventory contains 40 feature IDs. Current evidence classifies 3 as `DONE`, 17 as `PARTIAL`, 1 as `UI_ONLY`, 8 as `NOT_STARTED`, 11 as `BLOCKED`, and 0 as `UNVERIFIED`. `DONE` here is limited to the stated slice and existing automated evidence; it does not mean deployed or externally verified.

### Feature-by-feature status

| ID | Feature | Status | Evidence and gap |
|---|---|---|---|
| 01-001 | Email, username, password registration | DONE | `src/frontend/src/modules/accounts/services/credential-service.ts` validates inputs, rate limits, hashes Argon2id, creates the account and issues verification; registration UI in `src/frontend/src/app/[locale]/(auth)/register/`; tests `credential-input.test.ts`, `password-hash.test.ts`. Email delivery/configuration not live-verified. |
| 01-002 | Sign in with email or username | DONE | Auth.js Credentials in `modules/accounts/auth.ts` calls `authenticateCredentials`; normalized identifier, verified-email check, password check and persistent limits in `credential-service.ts`; input tests exist. |
| 01-003 | Google OAuth | PARTIAL | Google provider is conditionally configured in `modules/accounts/auth.ts`; existing linking policy tests in `google-account-linking.test.ts`. AS-01 adds no live credential/callback verification; deployed Auth.js behavior remains unverified. |
| 01-004 | Zalo OAuth | PARTIAL | Custom provider/profile mapping exist; existing `oauth-profile.test.ts` plus new mocked Auth.js adapter callback cases in `zalo-account-linking.test.ts`. Environment-conditional provider and real Zalo exchange remain unverified. |
| 01-005 | Verify email | PARTIAL | Hashed, 15-minute one-use token persistence/consume path and migration exist. AS-01 adds token replay, expiry and concurrent-consume unit/mock cases in `token-lifecycle.test.ts`; these could not run because local test binaries are missing. No live email or PostgreSQL verification. |
| 01-006 | Resend verification | DONE | `requestEmailVerification` uses persistent email/IP windows and generic response; dedicated `email-verification-resend.test.ts` covers send, suppression, and provider failure. |
| 01-007 | Forgot/reset password | PARTIAL | UI, action, hashed one-use token persistence/consumption, Argon2id replacement, and all-session revocation exist. AS-01 adds reset email/IP fixed-window throttling and failure suppression plus focused lifecycle test cases; tests are not runtime-verified. Gmail delivery is not live-verified. |
| 01-008 | Change password while signed in | NOT_STARTED | No authenticated change-password action or UI; reset flow is not an in-session change flow. |
| 01-009 | Link/unlink Google/Zalo | PARTIAL | Account Security page provides provider buttons and unlink actions; unlink checks last auth method and revokes sessions. Google tests pre-exist; AS-01 adds mocked Zalo linking/collision and unlink authorization/session tests. Live OAuth remains unverified and tests were not runnable. |
| 01-010 | View/manage sessions and devices | PARTIAL | `Session` schema and JWT session adapter enforce inactivity/absolute expiry and revocation; `session-adapter.test.ts` and `session-policy.test.ts`. No session listing/device metadata/revoke-one UI or API. |
| 01-011 | Sign out all devices | PARTIAL | `revokeUserSessions(userId)` exists and password reset/unlink revokes all; no user-facing all-session control or explicit all-device action test. |
| 01-012 | Multiple roles per account | PARTIAL | `UserRole` unique `(userId, role)`, role DTO and self-service role grants exist. Student/Parent roles require Classes invitation grant, but no Classes integration exists in this checkout. |
| 01-013 | Role-specific dashboard routing | PARTIAL | Role landing contract, workspace selector, and Tutor/Student/Parent/Self-study guarded layouts exist. End-to-end Student/Parent route access depends on invitation role issuance; no route-level tests found. |
| 01-014 | Personal details and avatar | NOT_STARTED | User has `name`/`image` fields and DTO, but no profile edit/read service or UI found. |
| 01-015 | Tutor profile | NOT_STARTED | Accounts ownership of a basic tutor profile is confirmed; no profile fields, service, persistence, or UI have been defined/implemented yet. Define the minimal account-level presentation/contact fields before AS-04. |
| 01-016 | Student profile | BLOCKED | PRD assigns student profiles, linking, and preservation to Classes (`CLS-01`); no Classes profile schema/service exists in current application root. Do not duplicate it in Accounts. |
| 01-017 | Parent contact details | BLOCKED | PRD assigns parent-child link and invitation to Classes; specific contact/profile fields are not defined. Requires Classes owner/model and product definition. |
| 01-018 | Vietnamese and English | PARTIAL | `messages/{vi,en}.json` include auth flows and errors; next-intl locale middleware is present. No locale parity/completeness test identified for the full auth/settings surface. |
| 01-019 | Light/Dark mode | NOT_STARTED | No account preference or theme setting found. Theme implementation is not specified by PRD; confirm whether it remains in this module. |
| 01-020 | Timezone/date format preference | NOT_STARTED | No account preference field or setting found; PRD places relevant IANA timezone with learning/class domain records, not explicitly in Accounts. Confirm ownership/default before adding. |
| 01-021 | Notification preferences | BLOCKED | Notification preferences belong to Notifications (Module 09), not Accounts; its delivery policy/channel requirements and persistence contract are outside this module audit. |
| 01-022 | Role onboarding | PARTIAL | Roleless Tutor/Independent Learner onboarding actions and UI exist; invitation-only Student/Parent roles are not end-to-end. |
| 01-023 | Responsive account UI | PARTIAL | Auth forms use responsive layout classes. No visual/responsive test evidence for Account Security, onboarding, or workspace screens. |
| 01-024 | Tutor/Student/Parent authorization | PARTIAL | Server `requireWorkspaceAccess` is applied in portal layouts; `can()` denies unknown actions; unit tests cover self-account/workspace/self-service rules. It is not resource-level authorization for business records. |
| 01-025 | Relationship-based authorization | BLOCKED | Requires Classes ownership, enrollments, active parent links, and resource endpoints. PRD requires server checks and removal/revocation tests; those domain records are absent from this checkout. |
| 01-026 | Protect sign-in routes | PARTIAL | AS-01 adds server-side `redirectIfAuthenticated` to login, registration, forgot-password and reset-password entry points, with unauthenticated and signed-in route tests. The test suite could not run; verification/resend routes are not part of this guard change. |
| 01-027 | Authorize every backend operation | PARTIAL | Account server actions check session for sensitive operations and deny role escalation; no account profile read/update API exists, and other business APIs are outside this module/audit. |
| 01-028 | Tutor data isolation | BLOCKED | Depends on Classes and other business modules' ownership constraints/queries; no such data layer exists in current root. |
| 01-029 | File access permissions | BLOCKED | No upload/download Account feature; `SECURITY.md` assigns per-file checks to owning modules. Keep out of Accounts unless an account-owned file feature is approved. |
| 01-030 | Rate limiting | PARTIAL | PostgreSQL fixed-window buckets hash identifiers; register/login/resend/token paths and now reset requests apply email and IP buckets. AS-01 adds bucket separation/denial cases, but Vitest and PostgreSQL concurrency tests could not be run. |
| 01-031 | Validation and web security | PARTIAL | Credential validation, safe redirects, OAuth state/PKCE, and safe Auth.js error mapping remain. AS-01 maps `OAuthAccountNotLinked` to the existing safe `AUTH_METHOD_CONFLICT` message and adds tests; CSRF/origin, XSS, broader abuse coverage and runtime verification remain open. |
| 01-032 | Audit log | NOT_STARTED | No `AuditEvent` model/table or account security event writes found. SECURITY/DB docs define append-only audit events generally but do not define account event retention/details. |
| 01-033 | Revoke permissions when relationship ends | BLOCKED | Classes owns invitation/link/enrollment lifecycle; absent from this checkout. Accounts exposes only verified invitation role-grant contract. |
| 01-034 | Protect children's data | BLOCKED | Owner selected Guardian Consent; age threshold, legal basis, guardian authority verification, purpose scope and enforcement are not yet defined. Classes must own child-scoped consent and relationship checks; legal review is required before real minor data. |
| 01-035 | Personal data export | NOT_STARTED | No export endpoint, DTO/package, or UI found; scope, format, identity verification and included domain-owned records are undefined. |
| 01-036 | Account/data deletion request | NOT_STARTED | No request/deletion workflow found. Must coordinate account deletion with Classes and other domain data/retention owners. |
| 01-037 | Retention and recovery | BLOCKED | Owner approved 12 months only for archived class-scoped educational records after removal from a class. Separate periods/holds remain undefined for audit, personal, financial, consent and notification data; no bulk cleanup implementation is authorized. |
| 01-038 | File storage quota | BLOCKED | `SECURITY.md` sets proposed file quotas and files belong to owning modules; no file storage implementation exists in the current application root. |
| 01-039 | Privacy policy and terms | UI_ONLY | Bilingual `/[locale]/privacy` page explicitly labels itself a draft and requires owner contact, retention, deletion, student-data sections. Terms page/content absent. |
| 01-040 | Parent/student consent | BLOCKED | Guardian Consent is selected, but age/authority verification, purpose-specific policy versioning, history, withdrawal effects, legal requirements, Classes-owned records and cross-module enforcement are not implemented or fully specified. Parent link alone is not consent. |

## Gap analysis

### Reuse as implemented

- Auth.js v4 Credentials, Google and Zalo provider definitions; Prisma adapter; safe public `UserDTO` and role contract.
- Credential registration, Argon2id password hashing, generic response shape, one-use hashed verification/reset tokens, Gmail API sender, and hashed persistent fixed-window rate limits.
- JWT cookie with opaque random session registry value, server-side session touch/expiry/revocation, locale-safe redirect helper, and role-guarded portal layouts.
- Roleless onboarding plus self-service Tutor/Learner role grant and workspace preference. Classes-facing invitation role grant exists as a transaction-taking contract only.
- Existing bilingual auth UI and tests. Do not replace these foundations.

### Missing or incomplete

- **Backend:** authenticated password change; session list/revoke-one/revoke-all API; self profile update; account preferences; account audit events; export/delete request orchestration; reset IP throttling; role/invitation integration after Classes exists.
- **Frontend:** session/device management, change password, profile editing, preference screens, export/deletion request UI, completed privacy/terms pages, and consent UI (pending requirements).
- **Database/migrations:** no account profile extension/preferences for the missing settings, no audit event model in this schema, no export/deletion request state, and no consent record. Do not create these until product/ownership decisions are answered. Existing account schema and two forward migrations already cover identity, roles, sessions, email tokens and rate limits.
- **Security/test gaps:** AS-01 added tests for verification-token consume, reset lifecycle, Zalo callback/linking, signed-in auth-route protection, and OAuth unlink boundaries, but they remain unexecuted because the local test runner is unavailable. In-session password change, all-session revocation UI, and broad route-abuse coverage remain incomplete. No real-provider/database concurrency verification was performed. Unit mocks do not prove production integration.
- **Dependencies:** Classes must own student profiles, invitations, parent links, relationship revocation and record-scoped checks; file permissions/quotas belong with upload owners; legal/product owner must resolve retention, consent and privacy-policy details.
- **Repository risk:** current branch has extensive pre-existing `frontend/` deletions and a relocated untracked `src/frontend/` tree, with untracked `.env.local` inside it. Confirm the intended move and Git baseline before the implementation workflow; do not stage or clean these changes as part of Account work.

## Vertical-slice implementation plan (dependency order)

Every task below remains proposed and requires explicit approval. Scope is Accounts only; no Classes or other business-module implementation is included.

### AS-01 — Close authentication lifecycle verification gaps

- **Related features:** 01-003, 01-004, 01-005, 01-007, 01-009, 01-026, 01-030, 01-031.
- **Objective:** establish reliable evidence and close bounded defects in the existing authentication flows without replacing the foundation.
- **Current implementation:** Auth.js provider config, credential lifecycle, Account Security provider controls, auth routes, helper and adapter tests exist.
- **Implemented in AS-01:** reset-request IP throttling, safe `OAuthAccountNotLinked` error mapping, signed-in redirects on login/register/forgot/reset routes, focused verification/reset token tests, mocked Zalo callback/linking coverage, and OAuth unlink/access test cases.
- **Still missing/unverified:** the project test/lint/typecheck/build commands could not execute because `vitest`, `next`, and `tsc` are absent from `src/frontend/node_modules/.bin`; PostgreSQL concurrency/integration and live Google/Zalo/Gmail behavior remain unverified. Review must treat added mock/unit tests as evidence of intent only until the suite runs.
- **Dependencies:** none; first slice. Confirm application root/baseline and current package/test commands first.
- **Implementation scope:** only `src/frontend/src/modules/accounts/**`, existing auth routes/actions, relevant bilingual auth messages, and focused `src/frontend/tests/accounts/**`; fix demonstrated defects, not speculative rewrites.
- **Database:** no schema change expected. PostgreSQL integration setup may be needed for race/registry behavior; migrations only if an evidenced defect requires one and is reviewed.
- **Backend:** verify token consumption atomicity, generic responses, per-email and per-IP throttles, callback identity ownership, safe redirects, and session revocation on security actions.
- **Frontend:** preserve current auth pages; add/adjust user states only when a verified backend flow requires them.
- **Security:** no matching-email account merge; no provider token persistence; enforce state/PKCE, single-use 15-minute tokens, deny-by-default behavior, no raw errors, and revoke sessions after credential changes.
- **Acceptance criteria:** requested auth paths have explicit tests for allowed and denied cases; reset throttles by email and IP; verification/reset replay and expiry are rejected; callback cannot attach an identity to a different account; auth routes handle signed-in users safely; existing auth contract remains compatible.
- **Test strategy:** focused Vitest unit tests, mocked provider/email boundary tests, PostgreSQL integration tests for atomic token/session/rate-limit operations if configured, and route/action tests for locale and authenticated state.
- **Definition of Done:** evidence-linked feature status updated; focused tests pass; typecheck/lint pass for touched app; no behavior regression in existing auth contract; diff contains only approved Account paths and no secrets.

#### Antigravity handoff prompt (prepared; not sent)

> Implement only AS-01 in `docs/tasks/01_ACCOUNT_SECURITY.md` after Codex confirms a safe Git baseline and Herdr pane/model availability. Read `AGENTS.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/MASTER_TODO.md`, and this task plan. Reuse the existing Auth.js v4, Prisma, session registry, OAuth providers, and Vitest setup; do not rebuild authentication or change the stack.
>
> **Write scope:** existing account/auth code under `src/frontend/src/modules/accounts/**`; only auth routes/actions under `src/frontend/src/app/[locale]/(auth)/**` and `src/frontend/src/app/api/auth/[...nextauth]/route.ts` when necessary; `src/frontend/messages/en.json`, `src/frontend/messages/vi.json`; focused tests under `src/frontend/tests/accounts/**` (and an existing auth UI test only if required). Do not modify schema/migrations, package manifests/lockfiles, Classes, other modules, `frontend/`, `.env*`, generated files, or unrelated user changes. If a schema/architecture/scope change appears necessary, stop and report it for approval.
>
> First capture current status and baseline for every target path. Write a failing focused test before each code fix and confirm the failure is the expected one. Cover registration; email/username login; verification and resend; password recovery; Google and Zalo identity ownership/linking behavior; session validity; signed-in auth-route handling; protected role guards; safe errors and input validation; rate limits; and permitted/denied Account authorization to the extent owned by Accounts. Do not claim live Gmail/Google/Zalo behavior from mocks. Preserve server-only Prisma access, safe DTOs, provider non-merging by matching email, no provider token persistence, locale-safe redirects, and bilingual UI text. Run focused tests plus `pnpm run test`, `pnpm run lint`, `pnpm run typecheck`, and `pnpm run build` from `src/frontend/` when available. Do not stage, commit, push, merge, deploy, edit `.env.local`, or modify retention/consent/password-change work assigned to later slices. Report exact files, findings, tests by unit/integration/E2E/manual/external category, and any unavailable verification.

### AS-02 — Authenticated password change and recovery hardening

- **Related features:** 01-008, 01-007, 01-011, 01-030, 01-031.
- **Objective:** let a signed-in user change a password safely, and close reset-flow abuse gaps.
- **Current implementation:** reset flow sets password hash and deletes all sessions; no change-password flow.
- **Missing:** current-password verification, localized form/errors, IP limit on reset request, complete revocation tests.
- **Dependencies:** AS-01.
- **Implementation scope:** Accounts credential service/action, Account Security UI, translations, focused tests.
- **Database:** no new table; use existing `users.password_hash`, `account_tokens`, `rate_limit_buckets`, `sessions`.
- **Backend:** authenticate actor, verify current password, validate new password, update hash transactionally, revoke sessions; preserve at least one login method. Add reset IP throttling and generic response coverage.
- **Frontend:** bilingual change-password form and safe result/error states.
- **Security:** never reveal account existence; rate-limit by hashed identifier and trusted IP; revoke every session after successful password change/reset.
- **Acceptance criteria:** wrong current password leaves account unchanged; valid change succeeds and revokes prior sessions; reset responses are uniform; email and IP limits apply; invalid/replayed/expired token denied.
- **Test strategy:** service/action tests, Argon2 hash verification, rate-limit tests, and PostgreSQL transaction/revocation integration.
- **Definition of Done:** all acceptance cases pass, both locales present, no token/password in logs or DTOs, reviewed focused diff.

### AS-03 — Session and device controls

- **Related features:** 01-010, 01-011.
- **Objective:** expose safe account-level session management using the existing registry.
- **Current implementation:** opaque session records and inactivity/absolute enforcement; server helper can revoke all.
- **Missing:** session list DTO, device/session metadata policy, revoke-one action, explicit revoke-all UI.
- **Dependencies:** AS-01; AS-02 security revocation semantics.
- **Implementation scope:** Accounts session service/contracts/actions, Account Security panel, translations and tests.
- **Database:** evaluate minimal metadata (created/last activity/user agent label) only if approved; do not store raw IP/device fingerprint absent need. Existing session registry remains the authority.
- **Backend:** list only current user's sessions; revoke individual and all sessions; exclude opaque registry IDs from public DTOs; preserve current session behavior clearly.
- **Frontend:** bilingual sessions list and revoke controls.
- **Security:** ownership checked on every operation; no token or raw network identifier returned; invalid IDs deny without disclosure.
- **Acceptance criteria:** user sees only own sessions; revoke-one invalidates next request; revoke-all invalidates all; current session handling is explicit; expiry policy remains seven inactive/30 absolute days.
- **Test strategy:** allowed/denied service tests, session lifecycle integration and UI/action tests.
- **Definition of Done:** both permitted/denied paths pass; DTO allowlist reviewed; translations and responsive behavior verified.

### AS-04 — Account profile and preferences

- **Related features:** 01-014, 01-018, 01-019, 01-020, 01-021, 01-023.
- **Objective:** provide account-owned name/avatar and approved personal preferences.
- **Current implementation:** `User.name`/`image` fields and locale support exist; no account settings service/UI.
- **Missing:** requirements for editable fields, avatar storage, theme/timezone settings and persistence. Notification preferences belong to Notifications (Module 09), not Accounts.
- **Dependencies:** field-level profile/avatar requirements and storage policy; AS-01 auth/security boundary.
- **Implementation scope:** only fields/preferences confirmed as account-owned; settings page/actions/messages/tests.
- **Database:** add Accounts-owned profile/preferences using `User`/`UserPreference` or a focused Accounts model; avoid duplicating student profiles or Notifications-owned delivery preferences. Avatar upload requires approved storage ownership and controls.
- **Backend:** explicit allowlisted profile DTO, validation, self-only read/write, no unrestricted model writes.
- **Frontend:** bilingual accessible responsive settings forms.
- **Security:** authorize owner, validate image reference if any, avoid accepting role/security fields through profile mutation.
- **Acceptance criteria:** user can edit only approved account fields; preferences persist; other user's profile denied; both locales complete.
- **Test strategy:** DTO allowlist, validation, permission-denial and persistence tests.
- **Definition of Done:** all confirmed preferences have schema/UI/service/tests; unresolved preferences stay out of implementation.

### AS-05 — Onboarding/workspace contract completion

- **Related features:** 01-012, 01-013, 01-022, 01-024, 01-026, 01-027.
- **Objective:** complete Accounts-owned role and workspace behavior while preserving Classes ownership of invitations.
- **Current implementation:** self-service role grant, workspace preference, role landing contract and portal layout guards exist; invitation-role grant API is transaction-scoped.
- **Missing:** end-to-end role grant invocation by Classes, route-level checks, invitation integration and safe signed-in auth-route coverage.
- **Dependencies:** AS-01; Classes invitation redeem service must exist before Student/Parent end-to-end completion.
- **Implementation scope:** Accounts grant contract and account routes only; do not implement invitations, profile linking, or business records here.
- **Database:** existing `UserRole` and `UserPreference`; no parallel invitation table.
- **Backend:** keep Tutor/Learner self-service only; expose server-only transaction grant to Classes; validate selected workspace against current roles on every server request.
- **Frontend:** retain onboarding/workspace screen and clarify states supported by actual roles.
- **Security:** browser role values never grant Student/Parent; deny by default; role preference never authorizes resource access.
- **Acceptance criteria:** roleless accounts onboard; one role routes to its portal; multiple roles can switch; forged role/unauthorized workspace denied; invitation roles only grant via Classes transaction.
- **Test strategy:** role matrix unit tests, server action/route denied cases; integration only after Classes owner supplies transaction interface.
- **Definition of Done:** Accounts tests pass and Classes contract is documented; end-to-end invitation acceptance remains explicitly blocked pending Classes.

### AS-06 — Account audit events

- **Related features:** 01-032.
- **Objective:** record security-sensitive account changes with an append-only, privacy-safe trail.
- **Current implementation:** no account audit model/writes found; architecture/database docs describe shared audit events generally.
- **Missing:** event vocabulary, actor/subject policy, retention, storage owner and query access.
- **Dependencies:** define the shared AuditEvent write contract/API (the docs currently specify append-only `AuditEvent` conceptually but no concrete interface/schema is present) and approve category-specific retention.
- **Implementation scope:** Accounts event emission through approved shared contract only.
- **Database:** use shared audit schema; do not create a duplicate Accounts-only ledger if shared model exists.
- **Backend:** emit events for password/provider/session changes and role/security changes where authorized.
- **Frontend:** none unless user-facing audit history is explicitly requested.
- **Security:** append-only, exclude secrets, tokens, raw password, private profile content; restrict readers.
- **Acceptance criteria:** approved events (including password change/reset) are atomic with their mutation where feasible and contain only approved metadata; the audit retention period is explicit and separate from the class-record 12-month period.
- **Test strategy:** event presence, rollback atomicity, forbidden-field assertions and access denial.
- **Definition of Done:** shared ownership/policy approved, all selected events tested, retention documented.

### AS-07 — Privacy requests and account lifecycle

- **Related features:** 01-034, 01-035, 01-036, 01-037, 01-039, 01-040.
- **Objective:** implement owner-approved privacy, export, deletion, retention and consent flows.
- **Current implementation:** bilingual privacy draft only; no export/deletion/consent workflows.
- **Missing:** final privacy/terms text, retention duration, request verification/processing, data inventory across modules, guardian/minor consent model.
- **Dependencies:** participation of Classes and every domain data owner; applicable legal review. The owner has selected Guardian Consent, but age thresholds, legal basis, verification evidence, and operational restrictions still need definition.
- **Implementation scope:** Accounts request intake/orchestration only after data owners define export/delete contracts; no unilateral deletion of their records.
- **Database:** class-scoped guardian-consent records belong to Classes with child, verified guardian, purpose, accepted policy version, timestamp, history and withdrawal state. Do not mirror Parent–Student links as consent. Account data export/deletion request metadata may belong to Accounts; domain record operations stay with each owning module. Add records only after retention, evidence and legal requirements are approved.
- **Backend:** authenticated request/identity verification, consent-purpose checks by the owning module, auditable workflow, retention-aware orchestration and idempotency.
- **Frontend:** completed bilingual privacy/terms and request status UI after owner approval.
- **Security:** minimize collected minor data; prevent unauthorized export/deletion; keep proof and logs secret-safe.
- **Acceptance criteria:** export contains only permitted data; deletion obeys legal/retention holds; consent records age/guardian verification, purpose, policy version and timestamp, preserves history, supports withdrawal, and enforces resulting restrictions; public policy matches actual behavior.
- **Test strategy:** ownership matrix, export allowlist, deletion hold/retention and unauthorized request tests across participating modules.
- **Definition of Done:** owner-approved policy, domain contracts, bilingual UI, audited workflow and verified tests.

## Proposed execution order

`AS-01 → AS-02 → AS-03 → AS-04 → AS-05` (AS-05 end-to-end Student/Parent activation waits on Classes). `AS-06` uses the shared audit contract and awaits a category-specific retention schedule. `AS-07` has approved 12-month retention only for archived class-scoped educational records after removal from a class; all other data categories retain separate rules. It remains blocked pending age/guardian verification criteria, applicable legal review, consent evidence/withdrawal policy, export/delete domain contracts and privacy-policy completion. AS-04 applies the confirmed Accounts ownership; notification preferences remain with Notifications.

## Decisions and remaining owner/legal questions

1. Ownership, reset/change-password rules, notification-preference owner, 12-month class-record retention scope and Guardian Consent direction are confirmed and recorded above and in PRD/Architecture/Database/Security.
2. AS-07 still needs age thresholds, guardian-authority verification, consent purposes/evidence, withdrawal effects, retention/legal holds and applicable-law review before implementation or real minor data.
3. Audit-event, personal-account, financial, consent and notification retention periods remain separate decisions; bulk deletion remains prohibited until detailed policies are approved.

## Verification record

- Read AGENTS, PRD, Architecture, Database, Security, Frontend, i18n, email setup, prior authentication plan, and original Account checklist. `DEVELOPMENT_RULES.md` is referenced by the original checklist but is absent from both repository root and `docs/`.
- Inspected current Account source, Prisma schema and two migrations, localized messages, route/layout guards, privacy page, and Account tests.
- Antigravity used the approved Herdr right pane with Gemini 3.8 Flash High. Codex reviewed the current working contents, identified and requested corrections to rate-limit mock fixtures and React-element assertions, and reviewed those corrections. No schema/migration/package/source outside AS-01 scope was changed. The user-confirmed relocation was preserved.
- AS-01 working-tree files: `src/frontend/src/modules/accounts/services/credential-service.ts`, `server/access.ts`, `lib/auth-error.ts`; auth entry files `login/page.tsx`, `register/page.tsx`, `forgot-password/page.tsx`, `forgot-password/forgot-password-form.tsx`, `reset-password/page.tsx`, `reset-password/reset-password-form.tsx`; tests `auth-error.test.ts`, `auth-route-guards.test.ts`, `oauth-unlink.test.ts`, `password-reset-throttling.test.ts`, `token-lifecycle.test.ts`, `zalo-account-linking.test.ts`. No schema, migration, package manifest/lockfile, translation, Classes, or other business-module file was intentionally changed.
- Verification: `pnpm install --frozen-lockfile` restored the existing lockfile-pinned dependencies without changing the package manifest or lockfile; `pnpm exec prisma generate --schema prisma/schema.prisma` generated the client from the unchanged schema. Codex independently ran `pnpm run test` (24 files, 102 tests passed), `pnpm run lint` (passed), `pnpm run typecheck` (passed), and `pnpm run build` (passed). The full test suite initially surfaced a Vitest TSX import constraint and an outdated auth-page source contract; the test-only fixes were applied and the full suite was rerun successfully. `git diff --check` passed on documentation; touched source/test files had no trailing whitespace. No PostgreSQL integration, E2E, manual browser or live Gmail/Google/Zalo verification was completed.
- Test classification: new lifecycle/throttle/action and route-helper tests are Vitest unit tests with mocked Prisma/request context; the Zalo case invokes Auth.js v4's callback handler with a fake adapter and is not a live OAuth test. No real PostgreSQL integration test, E2E test, manual browser check or external provider/email test was run.
- AS-01 meets its scoped Definition of Done and is **DONE**. Remaining feature rows stay `PARTIAL` where live providers, full integration boundaries, or broader requirements remain unverified. No Git staging, cleanup, migration, database writes, commit, push, merge or deploy was performed.
- Password policies recorded: authenticated change requires re-authentication, revokes all other sessions, rotates and keeps the current session; reset invalidates all sessions and requires sign-in. Both produce security audit events through the shared contract. No implementation was made.

## Approval gate

AS-01 is **DONE** for its approved scope: the focused/full tests, lint, typecheck, build and independent review passed. Live OAuth/email and PostgreSQL behavior remain explicitly unverified and the related feature rows remain partial. Stop here. AS-02 is only a proposal and requires separate owner approval.

