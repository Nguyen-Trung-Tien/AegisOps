# Reference: Frontend Data & State Rules

- **Server State:** `@tanstack/react-query` v5 + `openapi-fetch` (`apiClient.GET(...)`).
- **URL State:** `nuqs` (`useQueryState`) for `?status=`, `?tab=graph`, `?page=`.
- **Table:** `@tanstack/react-table` v8 with server-side pagination/sorting.
- **Forms:** `react-hook-form` + `@hookform/resolvers/zod`.
- **Toasts:** `sonner` translating `error.code` via `useTranslations('errors')`.
