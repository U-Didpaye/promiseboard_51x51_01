-- ==============================================================================
-- PromiseBoard — Database Authorization Verification Scenarios
-- Run inside a transaction (and ROLLBACK at the end) against a seeded Supabase DB.
-- ==============================================================================
-- Replace the placeholder UUIDs below with actual user/job IDs from your test DB:
--   :tech_a_uid   -> Technician A user_id (assigned to :job_id)
--   :tech_b_uid   -> Technician B user_id (NOT assigned to :job_id)
--   :owner_b_uid  -> Owner of another shop
--   :job_id       -> A repair_job in 'received' status assigned to :tech_a_uid

begin;

-- 1. Simulate Technician A trying to bypass status machine ('received' -> 'delivered')
-- Expected: ERROR: Unauthorized: technicians cannot set repair status to "delivered"
-- select set_config('request.jwt.claim.sub', '<tech_a_uid>', true);
-- set local role authenticated;
-- update public.repair_jobs set status = 'delivered' where id = '<job_id>';

-- 2. Simulate Technician A trying to reassign their own job directly
-- Expected: ERROR: Unauthorized: technicians cannot modify protected repair job fields
-- update public.repair_jobs set assigned_technician_id = '<tech_b_uid>' where id = '<job_id>';

-- 3. Simulate Technician B trying to read or update Technician A's job
-- Expected: 0 rows returned / 0 rows updated due to RLS
-- select set_config('request.jwt.claim.sub', '<tech_b_uid>', true);
-- select count(*) from public.repair_jobs where id = '<job_id>'; -- must be 0

-- 4. Simulate Owner B (another shop) trying to read Shop A's repair
-- Expected: 0 rows returned due to shop_id RLS isolation
-- select set_config('request.jwt.claim.sub', '<owner_b_uid>', true);
-- select count(*) from public.repair_jobs where id = '<job_id>'; -- must be 0

rollback;
