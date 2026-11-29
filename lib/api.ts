const API_PROXY_URL = "/api/backend";

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

const AUTH_ONLY_PATHS = ["/auth/login", "/auth/refresh", "/auth/logout"];

let refreshPromise: Promise<boolean> | null = null;

/** Shared by every 401, so a burst of requests rotates the refresh token once. */
function refreshSession() {
  refreshPromise ??= fetch(`${API_PROXY_URL}/auth/refresh`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: "{}",
    credentials: "include",
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retried = false,
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  if (
    method !== "GET" &&
    typeof navigator !== "undefined" &&
    !navigator.onLine
  ) {
    throw new ApiError(
      "You are offline. Changes can be sent when the connection returns.",
      0,
    );
  }

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_PROXY_URL}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
        ? body.message
        : `API request failed with status ${response.status}.`;
    if (
      response.status === 401 &&
      !retried &&
      !AUTH_ONLY_PATHS.includes(path.split("?")[0]) &&
      (await refreshSession())
    ) {
      return apiRequest<T>(path, options, true);
    }
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !["/login", "/register"].includes(window.location.pathname)
    ) {
      window.location.assign("/login");
    }
    throw new ApiError(message, response.status, body);
  }

  return body as T;
}

export const api = {
  get: <T>(path: string) => apiRequest<T>(path),
  post: <T>(path: string, body: unknown) =>
    apiRequest<T>(path, { method: "POST", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    apiRequest<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    apiRequest<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: "DELETE" }),
};

export type AuthEmployee = {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  department: string | null;
  position: string | null;
  branch: string | null;
};

export type AuthUser = {
  id: string;
  email: string;
  employee_id?: string | null;
  employee?: AuthEmployee | null;
  role: string;
  status?: boolean;
  permissions?: string[];
};

export type ApiResponse<T> = {
  success: boolean;
  message: string;
  metadata: Record<string, unknown>;
  data: T;
};

export function getPaginationTotal(
  metadata: Record<string, unknown> | undefined,
  fallback: number,
) {
  const totalRow = metadata?.total_row;
  return typeof totalRow === "number" ? totalRow : fallback;
}

export async function login(email: string, password: string) {
  const response = await api.post<ApiResponse<AuthUser>>("/auth/login", {
    email,
    password,
  });
  return response.data;
}

export async function getMe() {
  const response = await api.get<ApiResponse<AuthUser>>("/auth/get-me");
  return response.data;
}

export async function logout() {
  await api.post<ApiResponse<null>>("/auth/logout", {});
}

export type DashboardLeaveEntry = {
  id: string;
  employee_id: string;
  employee_code: string;
  employee_name: string;
  leave_type: string;
  leave_type_color: string;
  start_date: string;
  end_date: string;
  duration_days: number;
};

export type DashboardData = {
  total_employees: number;
  active_employees: number;
  inactive_employees: number;
  employee_status: { active: number; inactive: number; total: number };
  employment_status_summary: Record<string, number>;
  employee_by_department: Array<{
    department_id: string;
    department_name: string;
    employee_count: number;
  }>;
  department_overview: Array<{
    department_name: string;
    employee_count: number;
  }>;
  recent_activity: Array<{
    id: string;
    action: string;
    entity: string;
    entity_id: string;
    actor_type: "USER" | "SYSTEM";
    actor_label: string | null;
    user_email: string | null;
    created_at: string;
  }>;
  total_branches: number;
  employee_by_branch: Array<{
    branch_id: string;
    branch_name: string;
    employee_count: number;
  }>;
  branch_overview: Array<{
    branch_name: string;
    employee_count: number;
  }>;
  total_positions: number;
  employee_by_position: Array<{
    position_id: string;
    position_name: string;
    employee_count: number;
  }>;
  leave_status: {
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
    total: number;
  };
  leave_status_summary: {
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
    total: number;
  };
  total_leave_requests: number;
  pending_leave_requests_count: number;
  employees_on_leave_today: {
    total: number;
    employees: DashboardLeaveEntry[];
  };
  upcoming_leaves: DashboardLeaveEntry[];
  pending_leave_requests: DashboardLeaveEntry[];
  approved_leave_by_type: Array<{
    leave_type_id: string;
    leave_type: string;
    color: string;
    total_requests: number;
    total_days: number;
  }>;
};

export async function getDashboard() {
  const response = await api.get<ApiResponse<DashboardData>>("/dashboard");
  return response.data;
}

export type NotificationItem = {
  id: string;
  type: string | null;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
};

export async function getNotifications(perPage = 10) {
  const response = await api.get<ApiResponse<NotificationItem[]>>(
    `/notifications?page=1&per_page=${perPage}`,
  );
  return response.data;
}

export async function markNotificationRead(id: string) {
  await api.patch<ApiResponse<{ id: string }>>(
    `/notifications/${encodeURIComponent(id)}/read`,
    {},
  );
}

export async function markAllNotificationsRead() {
  await api.patch<ApiResponse<{ updated: number }>>("/notifications/read-all", {});
}

export type UserSession = {
  id: string;
  current: boolean;
  user_agent: string | null;
  ip_address: string | null;
  last_used_at: string | null;
  expires_at: string;
  created_at: string;
};

export async function getSessions() {
  const response = await api.get<ApiResponse<UserSession[]>>("/auth/sessions");
  return response.data;
}

export async function revokeSession(id: string) {
  await api.delete<ApiResponse<{ id: string }>>(
    `/auth/sessions/${encodeURIComponent(id)}/revoke`,
  );
}

