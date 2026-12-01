# RentReady backend schema restoration

## Outcome
Restore the backend structures required by the existing listing, profile, and admin screens without deleting current records or weakening privacy controls.

## Work
- Reconcile the pending historical migration chain so new schema work cannot replay outdated or unsafe SQL.
- Add the missing profile and listing fields with safe defaults, preserving existing accounts and listings.
- Restore the listing media and support/admin data structures used by existing screens, with explicit grants and row-level access rules.
- Preserve the current role-table-based administrator check and the private phone/address column restrictions.
- Restore the existing admin screens against the restored schema and regenerate the app's database types.
- Verify the full build, existing tests, and visitor/tenant/owner/admin access to public listings, private details, and admin-only functions.

## Technical details
- Use additive schema changes only; do not delete or recreate tables or records.
- New public tables receive explicit grants before row policies; profile identity fields remain owner/admin restricted.
- Public listing media is readable only for approved listings; listing owners manage only media attached to their own listings.
- Do not enable checkout, change the administrator account, or add triggers to managed authentication tables.

## Migration-history blocker
The migration journal contains pending historical changes and unlisted SQL files. At least one pending change would replace the current administrator rule, and another adds an authentication-table trigger. These files must be reconciled before a migration can be applied safely.