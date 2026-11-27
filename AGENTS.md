# AGENTS.md

EMS frontend (Next.js 16 App Router + React 19 + TS strict). Single npm package, no monorepo.
Stack: Tailwind v4 (CSS-first, no `tailwind.config`), shadcn style `base-vega` on **Base UI** (`@base-ui/react`), TanStack Query, Recharts, next-themes.

## Commands

```bash
npm run lint        # bare `eslint` over the whole repo (flat config in eslint.config.mjs)
npx tsc --noEmit    # typecheck (no package.json script for it)
npm run build       # real production validation: compile + types + static gen
npm run dev         # localhost:3000
```

- Order after a non-trivial change: `npx tsc --noEmit` → `npm run lint` → `npm run build`.
- **No test runner exists.** No `npm test`, no jest/vitest config. Do not claim tests were run.
- Lint baseline is 0 errors / 12 warnings (unused icons/vars in `app/dashboard/page.tsx`, `app/leaves/page.tsx`, plus one `no-location-assign` warning in `lib/api.ts`). Match that: introduce no new errors, don't mass-fix pre-existing warnings.
- Typecheck depends on Next-generated types: `tsconfig.json` includes `.next/types/**` and `.next/dev/types/**` (they define the global `LayoutProps`/`PageProps` used in `app/layout.tsx`). On a fresh clone run `npm run dev` or `build` once first. `next-env.d.ts` and `.next/` are gitignored.
- Prettier + `eslint-config-prettier` are installed, but there is **no prettier config and no format script**. VS Code has `editor.formatOnSave: true` (`.vscode/settings.json`). Don't reformat files wholesale.
- No CI workflows: `.github/` holds only Copilot instruction files. Nothing gates a push/PR.

## Backend access goes through a same-origin proxy

Clients never call the backend directly. `lib/api.ts` sets `API_PROXY_URL = "/api/backend"`, and `app/api/backend/[...path]/route.ts` forwards to `${NEXT_PUBLIC_API_URL}` server-side.

- It copies only `accept, authorization, content-type, cookie, origin` upstream, streams the body back, and rewrites `Set-Cookie` (strips `Domain`/`Path`/`SameSite`, forces `Path=/; SameSite=Lax`) so the session cookie lands on the frontend origin. Result: **no CORS setup needed**; the browser only ever talks to `localhost:3000`.
- Only two env vars are read anywhere: `NEXT_PUBLIC_API_URL` (used server-side by the proxy; trailing slashes stripped) and `NEXT_PUBLIC_API_DOCS_URL` (used by `app/api-documentation/page.tsx`, falls back to `http://localhost:8000/api-docs/openapi.json`). `.env*` is gitignored. Missing `NEXT_PUBLIC_API_URL` → proxy returns 500 `{success:false,message:"NEXT_PUBLIC_API_URL is not configured."}`.
- Session = HttpOnly cookie. Requests use `credentials: "include"`; **never store tokens in `localStorage`**.
- `apiRequest` throws `ApiError(message, status, details)` on non-OK, and on 401 does a hard `window.location.assign("/login")` unless already on `/login` or `/register`. Non-JSON responses (CSV exports) resolve as raw `string` — that is how `/employees/export` and `/audit-logs/export` are consumed, then turned into a Blob download.
- Response envelope everywhere: `{ success, message, metadata, data }`. Unwrap `.data`; read totals with `getPaginationTotal(response.metadata, fallback)` → `metadata.total_row`.
- List endpoints return inconsistent shapes. Existing pages defend against it: `Array.isArray(data) ? data : (data.items ?? data.results ?? data.branches ?? [])`, then a local `normalizeX()` mapper. Follow that instead of assuming one shape.
- Backend params are snake_case: `page`, `per_page`, `q`, `status`, `department_id`, `sort_by`, `sort_order` (`"ASC"`/`"DESC"`).

## Module architecture: one big file per feature

There is no services/hooks-per-resource layer. Each module is a single client page holding types, API calls, filters, table, dialogs and mutations:

`app/{dashboard,employees,users,departments,roles,branches,positions,leaves,audit-logs,api-documentation}/page.tsx` (employees ≈1750 lines, leaves ≈1240).

- `lib/api.ts` only centralizes the transport (`api.get/post/put/patch/delete`, `ApiError`), the auth helpers (`login`, `getMe`, `logout`), `getDashboard()`, and shared types. Resource endpoints are called inline from pages, e.g. `api.get<ApiResponse<BranchListData>>(`/branches?${params}`)`, `api.post("/leaves/requests/create", ...)`, `api.get("/permissions")`.
- Employee detail is **not** a route. There is no `app/employees/[id]`; it is fetched into a dialog via `GET /employees/:id/detail`.
- Add a new module by copying an existing page (branches or positions are the smallest complete examples), not by inventing a new pattern.
- Query keys: list = `["<module>", page, query, sortBy, sortAsc]` (plus filters); option/lookup lists get their own stable keys (`["available-roles"]`, `["employee-departments"]`, `["leave-types", "active"]`). Invalidate by prefix after mutation: `queryClient.invalidateQueries({ queryKey: ["branches"] })`. Leaves invalidates three prefixes together (`["leaves","calendar"]`, `["leaves","requests"]`, `["leaves","balances"]`).
- Every query gates on auth: `enabled: !authLoading && can("<module>.read")`.
- Page render guard, in this order, before any UI: `if (authLoading) return null;` then `if (!can("<module>.read")) return <AccessDenied />;` (`@/components/access-denied`). Action buttons gate on `can("<module>.create")` etc. Mutations catch `ApiError`, surface `error.message` via `showError(...)` (`@/lib/toast`) and/or a local `actionError` state.
- Adding a route touches four hardcoded lists — forget one and the sidebar/breadcrumb silently break:
  `components/header.tsx` → `showSidebar` path list and the `breadcrumb` map;
  `components/app-sidebar.tsx` → `isWorkspaceRoute` list and `navSections` (each item carries `permission`).

## RBAC

- `lib/rbac.ts` is the single source: `PERMISSIONS` (as-const key list), `getPermissions(user)`, `canPermission(user, perm)` (supports `"*"`).
- Permissions come from `GET /auth/get-me` → `data.permissions` and are authoritative. `rolePermissions` (ADMIN/HR/EMPLOYEE) is only a fallback for backends that omit the array. Keys are snake_case dot-form: `employee.read`, `leave_request.decide`, `role.permission.assign`, `audit_log.export`.
- Consume through `useAuth()` (`@/hooks/use-auth`): `{ user, permissions, loading, can, refresh, logout }`. `AuthProvider` lives in `app/providers.tsx` inside `QueryClientProvider` + `ThemeProvider`; `refresh()` calls `queryClient.clear()` before refetching, and logout clears the cache too.
- These are UX-only checks. Backend must enforce every permission; don't treat frontend gating as security.
- Role permission assignment sends **database IDs**, not keys: `PUT /roles/:id/permissions { permission_ids: [...] }`, catalog from `GET /permissions`, current set from `GET /roles/:id/permissions`. Empty array clears the role's permissions. The built-in `ADMIN` role is protected in the UI from edit/deactivate/delete.

## UI conventions that differ from defaults

- **Base UI, not Radix**: composition uses `render={<Button variant="outline" />}` / `render={<Link href="..." />}`, never Radix's `asChild`. When a Button renders as a link, also pass `nativeButton={false}` (see `app/not-found.tsx`). `@radix-ui/react-dialog` is in `package.json` but unused — do not build new Radix components.
- Import primitives from the barrel `@/components/ui` (see `components/ui/index.ts`); a new primitive must be added to that barrel. Some files import deep (`@/components/ui/sidebar`), the barrel is the norm for pages.
- `cn` has three import sites, all resolving to the same behavior: `"cn"` (shadcn's compiled clsx+tailwind-merge replacement — used by most of `components/ui`), `@/lib/utils` (re-export of `cn`, and the alias `components.json` declares), `@/components/utils` (legacy local impl). Use `"cn"` or `@/lib/utils`; never add a fourth.
- Theme: tokens live in `app/globals.css` (`:root` / `.dark` + `@theme inline`). `next-themes` toggles a `.dark` class, and `@custom-variant dark (&:where(.dark, .dark *))` makes `dark:` utilities follow it. Use semantic tokens (`bg-background`, `text-muted-foreground`, `border-border`), not hex.
- Data-driven colors (leave type / status chips) go through `tintStyle(color)` in `lib/color.ts` + the `.tint` CSS class — it keeps text ≥4.5:1 contrast in both themes. Don't hand-roll tint math.
- Sidebar/header show skeletons while `useAuth().loading`; keep that behavior.
- Charts: use `components/ui/chart.tsx` (Recharts wrapper) and `--chart-*` tokens; `app/dashboard/charts.tsx` holds the dashboard charts.

## Trust order when docs disagree

Executable sources beat prose. Known staleness in `README.md`:

- Its project tree shows route groups (`app/(auth)`, `(dashboard)`, …) and `app/employees/[id]`; the repo has flat route dirs and no `[id]`. It also omits `branches`, `positions`, `leaves`, and `app/api/backend`.
- Its endpoint tables omit the newer modules (`/branches/*`, `/positions/*`, `/leaves/*`, `/permissions`, `/roles/:id/permissions`) and describe client→backend calls, which the proxy supersedes.
- `package.json` name is still `next-starter` (harmless).

`docs/rbac.md` and `docs/rbac-endpoint.md` are the RBAC integration guides, partly in Indonesian; verify claims against `lib/rbac.ts` and the pages before acting on them.
`graphify-out/` is a gitignored analysis cache — never edit or treat it as source.

## Git

- Conventional Commits, single-line subject: `feat: add audit logs page for tracking organization activity history`.
- Default branch `main` (remote `origin`); active work happens on feature branches (currently `feature/hris`).
