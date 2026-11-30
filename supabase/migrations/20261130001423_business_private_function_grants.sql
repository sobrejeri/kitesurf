-- Hosted Supabase projects can grant EXECUTE directly to API roles by default.
-- These helpers are used solely inside owner-checked Business functions.
revoke execute on function
  public.require_company_permission(uuid, text),
  public.company_audit(uuid, uuid, text, text, jsonb)
from public, anon, authenticated;
