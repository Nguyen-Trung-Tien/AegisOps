# Reference: Cross-Module Gate Evaluation Order

1. **Tenant & Role Gate:** `workspace_id` membership + Role check (`AUTH_FORBIDDEN_ROLE`).
2. **Optimistic Version Check:** `version === expectedVersion` (`CONFLICT_OPTIMISTIC_LOCK`).
3. **Separation of Duties (SoD):** `actorId !== creatorId` (`SOD_SELF_APPROVAL_FORBIDDEN`).
4. **Upstream Overdue / Trust Gate:** Break-Glass 24h overdue (`JIT_BREAK_GLASS_REVIEW_OVERDUE`) or Firewall trust (`FIREWALL_TRUST_SCORE_LOW`).
5. **Pessimistic Row Lock (`SELECT ... FOR UPDATE`):** Lock `tech_assets`, re-read `status` & `current_debt_hours`, evaluate `FROZEN_FOR_REFACTOR` (`CR_BLOCKED_ASSET_FROZEN`) and `freeze_windows` (`CR_IN_FREEZE_WINDOW`).
6. **Commit + Audit + SSE:** Persist new state, increment `version`, insert `audit_logs`, emit SSE event after commit.
