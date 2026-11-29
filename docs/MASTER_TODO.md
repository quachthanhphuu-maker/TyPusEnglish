# TyPusEnglish — Master TODO

Updated 2026-11-29. This is a module index, not authorization to implement. Every module plan requires owner approval before work starts.

| Module | Audit state | Next proposed slice | Dependency / gate | Plan |
|---|---|---|---|---|
| 00 Project Audit | UNVERIFIED | Confirm repository relocation and Git baseline | Existing checkout has broad `frontend/` deletions and untracked `src/`, `task/`, and `antigravity-task-runner/` | [`task/00_PROJECT_AUDIT.md`](../task/00_PROJECT_AUDIT.md) |
| 01 Account & Security | AS-01 DONE | AS-02: authenticated password change and recovery hardening (proposed; wait for approval) | AS-01 tests, lint, typecheck and build pass; live OAuth/email and PostgreSQL integrations remain unverified | [`tasks/01_ACCOUNT_SECURITY.md`](tasks/01_ACCOUNT_SECURITY.md) |
| 02 Classroom & Student | NOT AUDITED IN THIS TASK | No task selected | Module 01 depends on Classes for Student/Parent invitation roles and relationship authorization | [`task/02_CLASSROOM_STUDENT.md`](../task/02_CLASSROOM_STUDENT.md) |
| 03 Learning Materials | NOT AUDITED IN THIS TASK | No task selected | No Account task dependency identified | [`task/03_LEARNING_MATERIALS.md`](../task/03_LEARNING_MATERIALS.md) |
| 04 Assignments & Grading | NOT AUDITED IN THIS TASK | No task selected | No Account task dependency identified | [`task/04_ASSIGNMENTS_GRADING.md`](../task/04_ASSIGNMENTS_GRADING.md) |
| 05 Scheduling & Attendance | NOT AUDITED IN THIS TASK | No task selected | No Account task dependency identified | [`task/05_SCHEDULING_ATTENDANCE.md`](../task/05_SCHEDULING_ATTENDANCE.md) |
| 06 Learning Analytics | NOT AUDITED IN THIS TASK | No task selected | No Account task dependency identified | [`task/06_LEARNING_ANALYTICS.md`](../task/06_LEARNING_ANALYTICS.md) |
| 07 Parent Management | NOT AUDITED IN THIS TASK | No task selected | Related Class-owned parent links/invitations block portions of Account role activation | [`task/07_PARENT_MANAGEMENT.md`](../task/07_PARENT_MANAGEMENT.md) |
| 08 Tuition & Finance | NOT AUDITED IN THIS TASK | No task selected | No Account task dependency identified | [`task/08_TUITION_FINANCE.md`](../task/08_TUITION_FINANCE.md) |
| 09 Messaging & Notifications | NOT AUDITED IN THIS TASK | No task selected | Notifications owns delivery and notification preferences; Accounts provides identity and authorization | [`task/09_MESSAGING_NOTIFICATIONS.md`](../task/09_MESSAGING_NOTIFICATIONS.md) |
| 10 AI Integration | NOT AUDITED IN THIS TASK | No task selected | No Account task dependency identified | [`task/10_AI_INTEGRATION.md`](../task/10_AI_INTEGRATION.md) |
| 11 Production Readiness | NOT AUDITED IN THIS TASK | No task selected | OAuth, privacy, retention and minor-data decisions are relevant release gates | [`task/11_PRODUCTION_READINESS.md`](../task/11_PRODUCTION_READINESS.md) |

## Account status snapshot

The Account audit found an implemented authentication foundation with remaining lifecycle, settings, session UI, audit and privacy gaps. AS-01 was implemented through the required Herdr Antigravity pane, independently reviewed by Codex, and verified: 24 test files/102 tests, lint, typecheck and build pass. Changes cover reset IP throttling, safe OAuth conflict errors, signed-in auth-route redirects, and focused auth lifecycle tests. Live Gmail/Google/Zalo and PostgreSQL integration behavior remain unverified; related feature statuses remain partial. See [`tasks/01_ACCOUNT_SECURITY.md`](tasks/01_ACCOUNT_SECURITY.md) for scope, file inventory, evidence and remaining risks. Stop before AS-02; it needs separate approval.
