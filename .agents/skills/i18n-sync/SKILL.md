---
name: i18n-sync
description: Manage next-intl namespaces (vi/en, default vi) and 1:1 error.code mapping between Backend and Frontend.
---

# Skill: i18n Sync (`vi` <-> `en`)

## When to Use
Use this skill whenever adding UI copy, namespaces, or Backend `error.code` entries.

## Mandatory Procedure
1. **Default Locale `vi`:** Maintain parity between `frontend/messages/vi/*.json` and `frontend/messages/en/*.json` across all namespaces (`common`, `errors`, `dashboard`, `assets`, `techDebt`, `changeRequests`, `jitAccess`, `firewall`).
2. **1:1 Error Code Mapping:** Every `error.code` defined in `docs/05-API-CONTRACT-ERRORS.md` must exist in `errors.json` for both `vi` and `en`.
3. **Zero Hardcoded Strings:** Never return user-facing prose from Backend exceptions; pass `{ code, params }` and interpolate on Frontend via `next-intl`.
4. **Zero Emojis:** Keep all translation strings free of Unicode emojis.
