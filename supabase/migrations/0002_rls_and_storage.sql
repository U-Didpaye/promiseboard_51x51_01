-- ==============================================================================
-- PromiseBoard — 0002 Row Level Security (RLS) & Storage Policies
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- RLS Helper Functions
-- ------------------------------------------------------------------------------
create or replace function public.is_shop_member(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shop_members sm
    where sm.shop_id = p_shop_id
      and sm.user_id = auth.uid()
      and sm.is_active = true
  );
$$;

create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.shop_members sm
    where sm.shop_id = p_shop_id
      and sm.user_id = auth.uid()
      and sm.role = 'owner'
      and sm.is_active = true
  );
$$;

create or replace function public.is_assigned_technician(p_repair_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.repair_jobs rj
    join public.shop_members sm
      on sm.shop_id = rj.shop_id
     and sm.user_id = auth.uid()
     and sm.is_active = true
    where rj.id = p_repair_job_id
      and rj.assigned_technician_id = auth.uid()
  );
$$;

-- ------------------------------------------------------------------------------
-- Enable RLS on all 18 tables
-- ------------------------------------------------------------------------------
alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.shop_members enable row level security;
alter table public.technician_invitations enable row level security;
alter table public.customers enable row level security;
alter table public.devices enable row level security;
alter table public.repair_jobs enable row level security;
alter table public.job_assignments enable row level security;
alter table public.repair_updates enable row level security;
alter table public.estimates enable row level security;
alter table public.estimate_items enable row level security;
alter table public.estimate_responses enable row level security;
alter table public.attachments enable row level security;
alter table public.job_transfer_requests enable row level security;
alter table public.tracking_tokens enable row level security;
alter table public.customer_verification_sessions enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- ------------------------------------------------------------------------------
-- 1. shops
-- ------------------------------------------------------------------------------
create policy "shops_select_member" on public.shops
  for select using (public.is_shop_member(id));

create policy "shops_update_owner" on public.shops
  for update using (public.is_shop_owner(id))
  with check (public.is_shop_owner(id));

-- ------------------------------------------------------------------------------
-- 2. profiles
-- ------------------------------------------------------------------------------
create policy "profiles_select_self_or_coworker" on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1
      from public.shop_members sm1
      join public.shop_members sm2 on sm1.shop_id = sm2.shop_id
      where sm1.user_id = auth.uid()
        and sm2.user_id = profiles.id
        and sm1.is_active = true
    )
  );

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid());

-- ------------------------------------------------------------------------------
-- 3. shop_members
-- ------------------------------------------------------------------------------
create policy "shop_members_select_same_shop" on public.shop_members
  for select using (public.is_shop_member(shop_id));

create policy "shop_members_update_owner" on public.shop_members
  for update using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

-- ------------------------------------------------------------------------------
-- 4. technician_invitations (Owner only within shop)
-- ------------------------------------------------------------------------------
create policy "tech_invitations_owner_all" on public.technician_invitations
  for all using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

-- ------------------------------------------------------------------------------
-- 5. customers (Owner sees shop customers; Technician sees customers of assigned jobs)
-- ------------------------------------------------------------------------------
create policy "customers_select_owner_or_assigned" on public.customers
  for select using (
    public.is_shop_owner(shop_id)
    or exists (
      select 1 from public.repair_jobs rj
      where rj.customer_id = customers.id
        and rj.assigned_technician_id = auth.uid()
    )
  );

create policy "customers_insert_owner" on public.customers
  for insert with check (public.is_shop_owner(shop_id));

create policy "customers_update_owner" on public.customers
  for update using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

-- ------------------------------------------------------------------------------
-- 6. devices
-- ------------------------------------------------------------------------------
create policy "devices_select_owner_or_assigned" on public.devices
  for select using (
    public.is_shop_owner(shop_id)
    or exists (
      select 1 from public.repair_jobs rj
      where rj.device_id = devices.id
        and rj.assigned_technician_id = auth.uid()
    )
  );

create policy "devices_insert_owner" on public.devices
  for insert with check (public.is_shop_owner(shop_id));

create policy "devices_update_owner" on public.devices
  for update using (public.is_shop_owner(shop_id))
  with check (public.is_shop_owner(shop_id));

-- ------------------------------------------------------------------------------
-- 7. repair_jobs
-- ------------------------------------------------------------------------------
create policy "repair_jobs_select_owner_or_assigned" on public.repair_jobs
  for select using (
    public.is_shop_owner(shop_id)
    or assigned_technician_id = auth.uid()
  );

create policy "repair_jobs_insert_owner" on public.repair_jobs
  for insert with check (public.is_shop_owner(shop_id));

create policy "repair_jobs_update_owner_or_assigned" on public.repair_jobs
  for update using (
    public.is_shop_owner(shop_id)
    or assigned_technician_id = auth.uid()
  )
  with check (
    public.is_shop_owner(shop_id)
    or assigned_technician_id = auth.uid()
  );

-- ------------------------------------------------------------------------------
-- 8. job_assignments
-- ------------------------------------------------------------------------------
create policy "job_assignments_select_owner_or_tech" on public.job_assignments
  for select using (
    public.is_shop_owner(shop_id)
    or technician_id = auth.uid()
    or public.is_assigned_technician(repair_job_id)
  );

create policy "job_assignments_insert_owner" on public.job_assignments
  for insert with check (public.is_shop_owner(shop_id));

-- ------------------------------------------------------------------------------
-- 9. repair_updates
-- ------------------------------------------------------------------------------
create policy "repair_updates_select_owner_or_assigned" on public.repair_updates
  for select using (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

create policy "repair_updates_insert_owner_or_assigned" on public.repair_updates
  for insert with check (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

-- ------------------------------------------------------------------------------
-- 10. estimates, 11. estimate_items, 12. estimate_responses
-- ------------------------------------------------------------------------------
create policy "estimates_select_owner_or_assigned" on public.estimates
  for select using (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

create policy "estimates_insert_owner_or_assigned" on public.estimates
  for insert with check (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

create policy "estimates_update_owner_or_assigned" on public.estimates
  for update using (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

create policy "estimate_items_select_via_estimate" on public.estimate_items
  for select using (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_items.estimate_id
        and (public.is_shop_owner(e.shop_id) or public.is_assigned_technician(e.repair_job_id))
    )
  );

create policy "estimate_items_insert_via_estimate" on public.estimate_items
  for insert with check (
    exists (
      select 1 from public.estimates e
      where e.id = estimate_items.estimate_id
        and (public.is_shop_owner(e.shop_id) or public.is_assigned_technician(e.repair_job_id))
    )
  );

create policy "estimate_responses_select_owner_or_assigned" on public.estimate_responses
  for select using (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

-- ------------------------------------------------------------------------------
-- 13. attachments
-- ------------------------------------------------------------------------------
create policy "attachments_select_owner_or_assigned" on public.attachments
  for select using (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

create policy "attachments_insert_owner_or_assigned" on public.attachments
  for insert with check (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(repair_job_id)
  );

-- ------------------------------------------------------------------------------
-- 14. job_transfer_requests
-- ------------------------------------------------------------------------------
create policy "transfers_select_owner_or_participant" on public.job_transfer_requests
  for select using (
    public.is_shop_owner(shop_id)
    or from_technician_id = auth.uid()
    or to_technician_id = auth.uid()
  );

create policy "transfers_insert_owner_or_assigned" on public.job_transfer_requests
  for insert with check (
    public.is_shop_owner(shop_id)
    or (from_technician_id = auth.uid() and public.is_assigned_technician(repair_job_id))
  );

-- ------------------------------------------------------------------------------
-- 15. tracking_tokens & 16. customer_verification_sessions
-- Server-side service_role only (no client/anon access)
-- ------------------------------------------------------------------------------
-- Intentionally no permissive policies for anon/authenticated on tracking_tokens
-- or customer_verification_sessions. All customer portal operations go through
-- server-side Route Handlers / Server Actions using the service-role client.

-- ------------------------------------------------------------------------------
-- 17. notifications
-- ------------------------------------------------------------------------------
create policy "notifications_select_owner_or_recipient" on public.notifications
  for select using (
    public.is_shop_owner(shop_id)
    or recipient_user_id = auth.uid()
  );

create policy "notifications_update_recipient" on public.notifications
  for update using (
    recipient_user_id = auth.uid() or public.is_shop_owner(shop_id)
  );

-- ------------------------------------------------------------------------------
-- 18. audit_logs
-- ------------------------------------------------------------------------------
create policy "audit_logs_select_owner" on public.audit_logs
  for select using (public.is_shop_owner(shop_id));

-- ------------------------------------------------------------------------------
-- Supabase Storage: Private Bucket for Repair Attachments
-- ------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'repair-attachments',
  'repair-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

create policy "storage_repair_attachments_select"
  on storage.objects for select
  using (
    bucket_id = 'repair-attachments'
    and exists (
      select 1 from public.shop_members sm
      where sm.user_id = auth.uid()
        and sm.is_active = true
        and sm.shop_id::text = (storage.foldername(name))[1]
    )
  );

create policy "storage_repair_attachments_insert"
  on storage.objects for insert
  with check (
    bucket_id = 'repair-attachments'
    and exists (
      select 1 from public.shop_members sm
      where sm.user_id = auth.uid()
        and sm.is_active = true
        and sm.shop_id::text = (storage.foldername(name))[1]
    )
  );

create policy "storage_repair_attachments_delete_owner"
  on storage.objects for delete
  using (
    bucket_id = 'repair-attachments'
    and exists (
      select 1 from public.shop_members sm
      where sm.user_id = auth.uid()
        and sm.role = 'owner'
        and sm.is_active = true
        and sm.shop_id::text = (storage.foldername(name))[1]
    )
  );
