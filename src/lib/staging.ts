/** True on Railway's staging environment, where changes are checked before they go to the live site (docs/STAGING.md). */
export function isStaging(): boolean {
  return process.env.RAILWAY_ENVIRONMENT_NAME === "staging";
}
