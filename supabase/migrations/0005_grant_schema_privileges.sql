-- ==============================================================================
-- PromiseBoard — 0005 Explicit Schema, Table & Routine Privileges
-- Preserves all RLS policies in 0002 and trigger protections in 0003.
-- ==============================================================================

-- Ensure anon has no direct access to public tables
revoke all on all tables in schema public from anon;

-- ------------------------------------------------------------------------------
-- service_role: full access for server-side Route Handlers & Server Actions
-- ------------------------------------------------------------------------------
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Restrict privileged SECURITY DEFINER RPCs to service_role only
revoke all on function public.generate_next_job_code(uuid) from public, anon, authenticated;
revoke all on function public.resolve_job_transfer(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.rotate_tracking_credentials(uuid, uuid, text, text, timestamptz, uuid) from public, anon, authenticated;

grant execute on function public.generate_next_job_code(uuid) to service_role;
grant execute on function public.resolve_job_transfer(uuid, uuid, text, text) to service_role;
grant execute on function public.rotate_tracking_credentials(uuid, uuid, text, text, timestamptz, uuid) to service_role;

-- Restrict RLS helper functions from PUBLIC/anon while allowing authenticated & service_role
revoke all on function public.is_shop_member(uuid) from public, anon, authenticated;
revoke all on function public.is_shop_owner(uuid) from public, anon, authenticated;
revoke all on function public.is_assigned_technician(uuid) from public, anon, authenticated;

grant execute on function public.is_shop_member(uuid) to authenticated, service_role;
grant execute on function public.is_shop_owner(uuid) to authenticated, service_role;
grant execute on function public.is_assigned_technician(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------------------
-- authenticated: minimum table privileges required, governed by RLS (0002/0003)
-- Note: tracking_tokens & customer_verification_sessions remain service_role-only
-- ------------------------------------------------------------------------------
grant usage on schema public to authenticated;

grant select, update on public.shops to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.shop_members to authenticated;
grant select, insert, update, delete on public.technician_invitations to authenticated;
grant select, insert, update on public.customers to authenticated;
grant select, insert, update on public.devices to authenticated;
grant select, insert, update on public.repair_jobs to authenticated;
grant select, insert on public.job_assignments to authenticated;
grant select, insert on public.repair_updates to authenticated;
grant select, insert, update on public.estimates to authenticated;
grant select, insert on public.estimate_items to authenticated;
grant select on public.estimate_responses to authenticated;
grant select, insert on public.attachments to authenticated;
grant select, insert on public.job_transfer_requests to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.audit_logs to authenticated;
