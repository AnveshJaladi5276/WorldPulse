/** Where the FastAPI backend listens. Server-side only (not NEXT_PUBLIC): the browser uses /api. */
export const API_ORIGIN = (process.env.WP_API_ORIGIN ?? "http://127.0.0.1:8000").replace(/\/$/, "");
export const SESSION_COOKIE = "wp_session";
