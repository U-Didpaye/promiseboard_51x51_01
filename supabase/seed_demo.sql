-- ==============================================================================
-- PromiseBoard — Explicit Demo Seed Data (LOCAL / DEMO USE ONLY)
-- ==============================================================================
-- Prerequisites:
-- 1. Register your initial Owner via `/register-shop` in the web app so a real
--    shop and owner auth user exist.
-- 2. Run this script in the Supabase SQL Editor to populate realistic demo
--    customers, devices, and repairs (marked `is_demo = true`) for that shop.
-- ==============================================================================

do $$
declare
  v_shop_id uuid;
  v_owner_id uuid;
  v_cust1_id uuid;
  v_cust2_id uuid;
  v_dev1_id uuid;
  v_dev2_id uuid;
  v_job1_id uuid;
  v_job2_id uuid;
  v_est1_id uuid;
begin
  select id into v_shop_id from public.shops order by created_at asc limit 1;
  if v_shop_id is null then
    raise exception 'No shop found. Register an Owner via /register-shop first.';
  end if;

  select user_id into v_owner_id
  from public.shop_members
  where shop_id = v_shop_id and role = 'owner'
  limit 1;

  insert into public.customers (shop_id, full_name, phone, email)
  values (v_shop_id, 'Ananya Kulkarni (Demo)', '+919820011223', 'ananya.demo@example.com')
  returning id into v_cust1_id;

  insert into public.customers (shop_id, full_name, phone, email)
  values (v_shop_id, 'Vikram Joshi (Demo)', '+919820044556', null)
  returning id into v_cust2_id;

  insert into public.devices (shop_id, customer_id, category, brand, model, condition_notes, accessories_received)
  values (v_shop_id, v_cust1_id, 'laptop', 'Apple', 'MacBook Pro 14 M2', 'Minor lid scuff', '67W USB-C Adapter')
  returning id into v_dev1_id;

  insert into public.devices (shop_id, customer_id, category, brand, model, condition_notes, accessories_received)
  values (v_shop_id, v_cust2_id, 'mobile', 'Samsung', 'Galaxy S23', 'Cracked corner glass', 'None')
  returning id into v_dev2_id;

  insert into public.repair_jobs (
    shop_id, job_code, customer_id, device_id, created_by, priority, status,
    reported_problem, expected_completion_at, is_demo
  )
  values (
    v_shop_id,
    public.generate_next_job_code(v_shop_id),
    v_cust1_id,
    v_dev1_id,
    v_owner_id,
    'urgent',
    'awaiting_customer_approval',
    'Internal display backlight flickers when lid opens past 70 degrees.',
    timezone('utc', now()) + interval '2 days',
    true
  )
  returning id into v_job1_id;

  insert into public.repair_jobs (
    shop_id, job_code, customer_id, device_id, created_by, priority, status,
    reported_problem, expected_completion_at, is_demo
  )
  values (
    v_shop_id,
    public.generate_next_job_code(v_shop_id),
    v_cust2_id,
    v_dev2_id,
    v_owner_id,
    'normal',
    'under_inspection',
    'OLED screen touch dead zone on bottom third after drop.',
    timezone('utc', now()) + interval '3 days',
    true
  )
  returning id into v_job2_id;

  insert into public.repair_updates (shop_id, repair_job_id, actor_id, actor_role, to_status, visibility, title, message)
  values
    (v_shop_id, v_job1_id, v_owner_id, 'owner', 'received', 'customer', 'Device received at service desk', 'MacBook Pro 14 M2 logged for display flex inspection.'),
    (v_shop_id, v_job1_id, v_owner_id, 'owner', 'awaiting_customer_approval', 'customer', 'Quotation v1 published', 'Display flex assembly replacement estimate ready for approval.'),
    (v_shop_id, v_job2_id, v_owner_id, 'owner', 'under_inspection', 'customer', 'Under bench inspection', 'Checking digitizer connector and frame alignment.');

  insert into public.estimates (
    shop_id, repair_job_id, version_number, status, diagnosis_notes, suggested_work,
    labour_paise, parts_paise, additional_paise, total_paise, currency, created_by, reviewed_by, published_at
  )
  values (
    v_shop_id, v_job1_id, 1, 'awaiting_customer_decision',
    'eDP display flex cable shows hairline fracture near hinge.',
    'Replace eDP flex assembly and recalibrate hinge tension.',
    150000, 495000, 0, 645000, 'INR', v_owner_id, v_owner_id, timezone('utc', now())
  )
  returning id into v_est1_id;

  insert into public.estimate_items (estimate_id, item_type, description, quantity, unit_price_paise, total_paise)
  values
    (v_est1_id, 'part', 'OEM eDP Display Flex Assembly', 1, 495000, 495000),
    (v_est1_id, 'labour', 'Micro-disassembly & hinge calibration', 1, 150000, 150000);
end $$;
