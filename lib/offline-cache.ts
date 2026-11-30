export const QUERY_CACHE_KEY = "ems-query-cache-v1";

export function clearQueryCache() {
  try {
    window.localStorage.removeItem(QUERY_CACHE_KEY);
  } catch {
    // Cache yang gagal dihapus tidak boleh menggagalkan logout.
  }
}
