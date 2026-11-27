-- ==============================================================================
-- PromiseBoard — 0001 Initial Normalized Schema & Atomic Functions
-- ==============================================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------------------------
-- Utility Trigger: updated_at
-- ------------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ------------------------------------------------------------------------------
-- 1. shops
-- ------------------------------------------------------------------------------
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique,
  logo_url text,
  contact_phone text not null,
  contact_email text,
  address text,
  currency text not null default 'INR' check (currency = 'INR'),
  job_prefix text not null default 'PB' check (char_length(trim(job_prefix)) between 2 and 6),
  next_job_seq integer not null default 26001 check (next_job_seq >= 1),
  notification_preferences jsonb not null default '{"in_app": true, "email": false, "sms": false}'::jsonb,
  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_shops_updated_at
  before update on public.shops
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. profiles (extends auth.users)
-- ------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null,
  phone text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. shop_members
-- ------------------------------------------------------------------------------
create table public.shop_members (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'technician')),
  specialization text not null default 'multiple' check (specialization in ('laptop', 'desktop', 'mobile', 'multiple')),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (shop_id, user_id)
);

create index idx_shop_members_user on public.shop_members(user_id);
create index idx_shop_members_shop_role on public.shop_members(shop_id, role, is_active);

create trigger trg_shop_members_updated_at
  before update on public.shop_members
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. technician_invitations
-- ------------------------------------------------------------------------------
create table public.technician_invitations (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 120),
  email text not null,
  phone text,
  specialization text not null check (specialization in ('laptop', 'desktop', 'mobile', 'multiple')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_tech_invitations_shop on public.technician_invitations(shop_id, created_at desc);

-- ------------------------------------------------------------------------------
-- 5. customers
-- ------------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text,
  is_anonymized boolean not null default false,
  anonymized_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index idx_customers_shop_phone_active
  on public.customers(shop_id, phone)
  where is_anonymized = false;

create index idx_customers_shop on public.customers(shop_id, created_at desc);

create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. devices
-- ------------------------------------------------------------------------------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  category text not null check (category in ('laptop', 'desktop', 'mobile')),
  brand text not null,
  model text not null,
  serial_or_imei text,
  condition_notes text,
  accessories_received text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_devices_shop_customer on public.devices(shop_id, customer_id);

create trigger trg_devices_updated_at
  before update on public.devices
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 7. repair_jobs
-- ------------------------------------------------------------------------------
create table public.repair_jobs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  job_code text not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  device_id uuid not null references public.devices(id) on delete restrict,
  assigned_technician_id uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  status text not null default 'received' check (
    status in (
      'received',
      'under_inspection',
      'estimate_sent',
      'awaiting_customer_approval',
      'waiting_for_parts',
      'repair_in_progress',
      'quality_testing',
      'ready_for_collection',
      'delivered',
      'cancelled'
    )
  ),
  reported_problem text not null,
  diagnosis_summary text,
  collection_instructions text,
  expected_completion_at timestamptz,
  closed_at timestamptz,
  retention_expires_at timestamptz,
  retention_notified_at timestamptz,
  is_anonymized boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (shop_id, job_code)
);

create index idx_repair_jobs_shop_status on public.repair_jobs(shop_id, status, created_at desc);
create index idx_repair_jobs_tech on public.repair_jobs(shop_id, assigned_technician_id, status);
create index idx_repair_jobs_retention on public.repair_jobs(retention_expires_at)
  where retention_expires_at is not null and is_anonymized = false;

create trigger trg_repair_jobs_updated_at
  before update on public.repair_jobs
  for each row execute function public.set_updated_at();

-- Retention trigger: 15-day countdown starts ONLY on Delivered or Cancelled
create or replace function public.sync_repair_retention()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('delivered', 'cancelled') and (old.status is distinct from new.status) then
    if new.closed_at is null then
      new.closed_at = timezone('utc', now());
    end if;
    new.retention_expires_at = new.closed_at + interval '15 days';
  elsif new.status not in ('delivered', 'cancelled') then
    new.closed_at = null;
    new.retention_expires_at = null;
  end if;
  return new;
end;
$$;

create trigger trg_repair_jobs_retention
  before update on public.repair_jobs
  for each row execute function public.sync_repair_retention();

-- ------------------------------------------------------------------------------
-- 8. job_assignments
-- ------------------------------------------------------------------------------
create table public.job_assignments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  technician_id uuid not null references public.profiles(id) on delete restrict,
  assigned_by uuid not null references public.profiles(id) on delete restrict,
  assignment_type text not null check (
    assignment_type in ('initial', 'reassignment', 'transfer_accepted', 'owner_override')
  ),
  note text,
  is_current boolean not null default true,
  assigned_at timestamptz not null default timezone('utc', now()),
  unassigned_at timestamptz
);

create index idx_job_assignments_job on public.job_assignments(repair_job_id, assigned_at desc);
create unique index idx_job_assignments_one_current
  on public.job_assignments(repair_job_id)
  where is_current = true;

-- ------------------------------------------------------------------------------
-- 9. repair_updates (separates internal notes from customer-visible updates)
-- ------------------------------------------------------------------------------
create table public.repair_updates (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text not null check (actor_role in ('owner', 'technician', 'customer', 'system')),
  from_status text,
  to_status text,
  visibility text not null check (visibility in ('customer', 'internal')),
  title text not null,
  message text,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_repair_updates_job_vis on public.repair_updates(repair_job_id, visibility, created_at asc);

-- ------------------------------------------------------------------------------
-- 10. estimates (versioned quotations)
-- ------------------------------------------------------------------------------
create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  status text not null check (
    status in (
      'draft',
      'pending_owner_review',
      'published',
      'awaiting_customer_decision',
      'approved',
      'rejected',
      'superseded'
    )
  ),
  diagnosis_notes text not null,
  suggested_work text not null,
  labour_paise bigint not null default 0 check (labour_paise >= 0),
  parts_paise bigint not null default 0 check (parts_paise >= 0),
  additional_paise bigint not null default 0 check (additional_paise >= 0),
  total_paise bigint not null default 0 check (total_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  notes text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  reviewed_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (repair_job_id, version_number)
);

create index idx_estimates_shop_status on public.estimates(shop_id, status, created_at desc);
create index idx_estimates_job on public.estimates(repair_job_id, version_number desc);

create trigger trg_estimates_updated_at
  before update on public.estimates
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 11. estimate_items
-- ------------------------------------------------------------------------------
create table public.estimate_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.estimates(id) on delete cascade,
  item_type text not null check (item_type in ('labour', 'part', 'additional')),
  description text not null,
  quantity integer not null default 1 check (quantity >= 1),
  unit_price_paise bigint not null check (unit_price_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_estimate_items_estimate on public.estimate_items(estimate_id);

-- ------------------------------------------------------------------------------
-- 12. estimate_responses
-- ------------------------------------------------------------------------------
create table public.estimate_responses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  estimate_id uuid not null references public.estimates(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  decision text not null check (decision in ('approved', 'rejected', 'clarification_requested')),
  customer_note text,
  verification_session_id uuid,
  responded_at timestamptz not null default timezone('utc', now())
);

create index idx_estimate_responses_estimate on public.estimate_responses(estimate_id, responded_at desc);

-- ------------------------------------------------------------------------------
-- 13. attachments
-- ------------------------------------------------------------------------------
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  category text not null check (category in ('intake', 'progress', 'document', 'receipt')),
  visibility text not null default 'internal' check (visibility in ('customer', 'internal')),
  storage_bucket text not null default 'repair-attachments',
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_attachments_job on public.attachments(repair_job_id, is_deleted);

-- ------------------------------------------------------------------------------
-- 14. job_transfer_requests
-- ------------------------------------------------------------------------------
create table public.job_transfer_requests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  from_technician_id uuid not null references public.profiles(id) on delete restrict,
  to_technician_id uuid not null references public.profiles(id) on delete restrict,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  reason text not null check (char_length(trim(reason)) >= 3),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  response_note text,
  responded_by uuid references public.profiles(id) on delete set null,
  is_owner_override boolean not null default false,
  requested_at timestamptz not null default timezone('utc', now()),
  responded_at timestamptz,
  check (from_technician_id <> to_technician_id)
);

-- Prevent duplicate active transfer requests on the same job
create unique index idx_transfer_one_pending_per_job
  on public.job_transfer_requests(repair_job_id)
  where status = 'pending';

create index idx_transfer_requests_shop on public.job_transfer_requests(shop_id, status, requested_at desc);

-- ------------------------------------------------------------------------------
-- 15. tracking_tokens
-- ------------------------------------------------------------------------------
create table public.tracking_tokens (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  token_hash text not null unique,
  is_revoked boolean not null default false,
  revoked_at timestamptz,
  expires_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_tracking_tokens_job on public.tracking_tokens(repair_job_id);

-- ------------------------------------------------------------------------------
-- 16. customer_verification_sessions
-- ------------------------------------------------------------------------------
create table public.customer_verification_sessions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid not null references public.repair_jobs(id) on delete cascade,
  tracking_token_id uuid not null references public.tracking_tokens(id) on delete cascade,
  phone text not null,
  otp_hash text,
  otp_expires_at timestamptz,
  attempts integer not null default 0,
  resend_after timestamptz,
  verified_at timestamptz,
  session_token_hash text unique,
  session_expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_cvs_job on public.customer_verification_sessions(repair_job_id, created_at desc);

-- ------------------------------------------------------------------------------
-- 17. notifications
-- ------------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid references public.repair_jobs(id) on delete set null,
  recipient_user_id uuid references public.profiles(id) on delete cascade,
  recipient_contact text,
  channel text not null check (channel in ('in_app', 'sms', 'email', 'whatsapp_link')),
  event_type text not null,
  title text not null,
  body text not null,
  status text not null default 'unread' check (
    status in ('unread', 'read', 'queued', 'sent', 'failed', 'unconfigured')
  ),
  provider_ref text,
  error_message text,
  created_at timestamptz not null default timezone('utc', now()),
  read_at timestamptz
);

create index idx_notifications_user on public.notifications(recipient_user_id, status, created_at desc);
create index idx_notifications_shop on public.notifications(shop_id, created_at desc);

-- ------------------------------------------------------------------------------
-- 18. audit_logs
-- ------------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  repair_job_id uuid references public.repair_jobs(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_audit_logs_shop on public.audit_logs(shop_id, created_at desc);
create index idx_audit_logs_job on public.audit_logs(repair_job_id, created_at desc);

-- ------------------------------------------------------------------------------
-- Atomic Job Code Generator (Collision-Safe)
-- ------------------------------------------------------------------------------
create or replace function public.generate_next_job_code(p_shop_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_seq integer;
begin
  update public.shops
  set next_job_seq = next_job_seq + 1
  where id = p_shop_id
  returning job_prefix, next_job_seq - 1 into v_prefix, v_seq;

  if v_prefix is null then
    raise exception 'Shop not found';
  end if;

  return v_prefix || '-' || v_seq::text;
end;
$$;

-- ------------------------------------------------------------------------------
-- Atomic Transfer Resolution (Prevents Race Conditions)
-- ------------------------------------------------------------------------------
create or replace function public.resolve_job_transfer(
  p_transfer_id uuid,
  p_actor_id uuid,
  p_action text, -- 'accept' | 'reject' | 'cancel' | 'override_approve' | 'override_reject'
  p_response_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.job_transfer_requests%rowtype;
  v_job public.repair_jobs%rowtype;
  v_actor_member public.shop_members%rowtype;
  v_recipient_member public.shop_members%rowtype;
  v_device_category text;
  v_is_override boolean := false;
begin
  select * into v_req
  from public.job_transfer_requests
  where id = p_transfer_id
  for update;

  if not found then
    raise exception 'Transfer request not found';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Transfer request is already %', v_req.status;
  end if;

  select * into v_job
  from public.repair_jobs
  where id = v_req.repair_job_id
  for update;

  if v_job.status in ('delivered', 'cancelled') then
    raise exception 'Delivered or cancelled jobs cannot be transferred';
  end if;

  select * into v_actor_member
  from public.shop_members
  where shop_id = v_req.shop_id and user_id = p_actor_id and is_active = true;

  if not found then
    raise exception 'Unauthorized actor';
  end if;

  if p_action = 'cancel' then
    if v_req.requested_by <> p_actor_id and v_actor_member.role <> 'owner' then
      raise exception 'Only the requester or owner can cancel this transfer';
    end if;

    update public.job_transfer_requests
    set status = 'cancelled',
        response_note = p_response_note,
        responded_by = p_actor_id,
        responded_at = timezone('utc', now())
    where id = p_transfer_id;

    insert into public.audit_logs(shop_id, repair_job_id, actor_id, actor_role, action, entity_type, entity_id, metadata)
    values (v_req.shop_id, v_req.repair_job_id, p_actor_id, v_actor_member.role, 'transfer_cancelled', 'job_transfer_request', p_transfer_id, jsonb_build_object('note', p_response_note));

    return jsonb_build_object('status', 'cancelled', 'repair_job_id', v_req.repair_job_id);
  end if;

  if p_action in ('reject', 'override_reject') then
    if p_action = 'reject' and v_req.to_technician_id <> p_actor_id and v_actor_member.role <> 'owner' then
      raise exception 'Only the recipient technician or owner can reject';
    end if;
    if p_action = 'override_reject' and v_actor_member.role <> 'owner' then
      raise exception 'Only owner can override';
    end if;

    update public.job_transfer_requests
    set status = 'rejected',
        response_note = p_response_note,
        responded_by = p_actor_id,
        is_owner_override = (p_action = 'override_reject'),
        responded_at = timezone('utc', now())
    where id = p_transfer_id;

    insert into public.audit_logs(shop_id, repair_job_id, actor_id, actor_role, action, entity_type, entity_id, metadata)
    values (v_req.shop_id, v_req.repair_job_id, p_actor_id, v_actor_member.role, 'transfer_rejected', 'job_transfer_request', p_transfer_id, jsonb_build_object('override', (p_action = 'override_reject'), 'note', p_response_note));

    return jsonb_build_object('status', 'rejected', 'repair_job_id', v_req.repair_job_id);
  end if;

  if p_action in ('accept', 'override_approve') then
    v_is_override := (p_action = 'override_approve');
    if not v_is_override and v_req.to_technician_id <> p_actor_id then
      raise exception 'Only the recipient technician can accept this transfer';
    end if;
    if v_is_override and v_actor_member.role <> 'owner' then
      raise exception 'Only the owner can override-approve a transfer';
    end if;

    select * into v_recipient_member
    from public.shop_members
    where shop_id = v_req.shop_id and user_id = v_req.to_technician_id and is_active = true;

    if not found then
      raise exception 'Recipient technician is inactive or not a shop member';
    end if;

    select category into v_device_category from public.devices where id = v_job.device_id;

    if not v_is_override and v_recipient_member.specialization <> 'multiple' and v_recipient_member.specialization <> v_device_category then
      raise exception 'Recipient specialization (%) does not match device category (%)', v_recipient_member.specialization, v_device_category;
    end if;

    update public.job_transfer_requests
    set status = 'accepted',
        response_note = p_response_note,
        responded_by = p_actor_id,
        is_owner_override = v_is_override,
        responded_at = timezone('utc', now())
    where id = p_transfer_id;

    update public.job_assignments
    set is_current = false,
        unassigned_at = timezone('utc', now())
    where repair_job_id = v_req.repair_job_id and is_current = true;

    insert into public.job_assignments(shop_id, repair_job_id, technician_id, assigned_by, assignment_type, note, is_current)
    values (
      v_req.shop_id,
      v_req.repair_job_id,
      v_req.to_technician_id,
      p_actor_id,
      case when v_is_override then 'owner_override' else 'transfer_accepted' end,
      p_response_note,
      true
    );

    update public.repair_jobs
    set assigned_technician_id = v_req.to_technician_id
    where id = v_req.repair_job_id;

    insert into public.repair_updates(shop_id, repair_job_id, actor_id, actor_role, visibility, title, message)
    values (
      v_req.shop_id,
      v_req.repair_job_id,
      p_actor_id,
      v_actor_member.role,
      'internal',
      case when v_is_override then 'Transfer approved by Owner override' else 'Technician transfer accepted' end,
      coalesce(p_response_note, 'Job reassigned via transfer workflow.')
    );

    insert into public.audit_logs(shop_id, repair_job_id, actor_id, actor_role, action, entity_type, entity_id, metadata)
    values (
      v_req.shop_id,
      v_req.repair_job_id,
      p_actor_id,
      v_actor_member.role,
      'transfer_accepted',
      'job_transfer_request',
      p_transfer_id,
      jsonb_build_object('to_technician_id', v_req.to_technician_id, 'override', v_is_override)
    );

    return jsonb_build_object('status', 'accepted', 'repair_job_id', v_req.repair_job_id, 'assigned_technician_id', v_req.to_technician_id);
  end if;

  raise exception 'Invalid transfer action: %', p_action;
end;
$$;
