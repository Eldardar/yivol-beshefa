// The login cookies (yivol_session, yivol_csrf). They live as long as the longest session (a worker's 60 days);
// the sessions table decides whether a session is still valid.
export const SESSION_COOKIE_MAX_AGE = 60 * 24 * 60 * 60;

export function sessionCookieOptions(maxAge = SESSION_COOKIE_MAX_AGE) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge };
}
