---
name: state-machine-gates
description: Implement deterministic state machines, Cross-module Gates, SoD checks, and SELECT ... FOR UPDATE locking in AegisOps.
---

# Skill: State Machine & Cross-Module Gates

## When to Use
Use this skill whenever implementing state transitions or gate checks for `tech_assets`, `handover_checklists`, `tech_debt_entries`, `change_requests`, `access_grants`, `focus_sessions`, or `interrupt_requests`.

## Mandatory Procedure
1. **Verify Allowed Transitions:** Check `docs/03-WORKFLOWS-STATE-MACHINE.md` before coding any status change.
2. **Acquire Pessimistic Lock (`SELECT ... FOR UPDATE`):** Lock the parent `tech_assets` row inside the DB transaction before evaluating Debt Ceiling, CR approval, or Handover completion.
3. **Evaluate All Applicable Cross-Module Gates:**
   - CR Submit: `CR_MISSING_ROLLBACK_PLAN` (`< 30` chars).
   - CR Create: `JIT_BREAK_GLASS_REVIEW_OVERDUE` (`> 24h` without `post_hoc_reviewed_by`).
   - CR Approve: `SOD_SELF_APPROVAL_FORBIDDEN`, `CR_BLOCKED_ASSET_FROZEN`, `CR_IN_FREEZE_WINDOW`.
   - CR Close (`ROLLED_BACK`): `CR_PIR_REPORT_REQUIRED`.
   - Handover Sign-off: `HANDOVER_DRY_RUN_EVIDENCE_REQUIRED`, `HANDOVER_RECEIVER_NOT_CONFIRMED`.
   - Firewall Override: `FIREWALL_TRUST_SCORE_LOW` (`trust_score < 50`).
4. **Use `decimal.js` (`ROUND_HALF_UP`, 2 decimals)** for all debt compounding and ceiling comparisons.
