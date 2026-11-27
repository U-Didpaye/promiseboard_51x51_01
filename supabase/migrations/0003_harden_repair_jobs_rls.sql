-- ==============================================================================
-- PromiseBoard — 0003 Harden repair_jobs Technician UPDATE Authorization
-- ==============================================================================

-- Tighten the RLS UPDATE policy so technicians must also be active shop members
drop policy if exists "repair_jobs_update_owner_or_assigned" on public.repair_jobs;

create policy "repair_jobs_update_owner_or_assigned" on public.repair_jobs
  for update using (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(id)
  )
  with check (
    public.is_shop_owner(shop_id)
    or public.is_assigned_technician(id)
  );

-- Enforce permitted fields and status transitions at the database level
create or replace function public.enforce_repair_job_update_security()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed_tech_targets text[] := array[
    'under_inspection',
    'waiting_for_parts',
    'repair_in_progress',
    'quality_testing',
    'ready_for_collection'
  ];
  v_valid_transition boolean := false;
begin
  -- Server-side service_role calls have auth.uid() = NULL
  if v_uid is null then
    return new;
  end if;

  -- Shop Owners retain full update authority within their shop
  if public.is_shop_owner(old.shop_id) then
    return new;
  end if;

  -- Must be the active assigned technician
  if not public.is_assigned_technician(old.id) then
    raise exception 'Unauthorized: only the shop owner or active assigned technician may update this repair';
  end if;

  -- Technicians cannot alter owner-controlled or immutable columns
  if new.shop_id is distinct from old.shop_id
    or new.job_code is distinct from old.job_code
    or new.customer_id is distinct from old.customer_id
    or new.device_id is distinct from old.device_id
    or new.assigned_technician_id is distinct from old.assigned_technician_id
    or new.created_by is distinct from old.created_by
    or new.priority is distinct from old.priority
    or new.reported_problem is distinct from old.reported_problem
    or new.expected_completion_at is distinct from old.expected_completion_at
    or new.closed_at is distinct from old.closed_at
    or new.retention_expires_at is distinct from old.retention_expires_at
    or new.retention_notified_at is distinct from old.retention_notified_at
    or new.is_anonymized is distinct from old.is_anonymized
    or new.is_demo is distinct from old.is_demo
  then
    raise exception 'Unauthorized: technicians cannot modify protected repair job fields';
  end if;

  -- Enforce technician status transition rules
  if new.status is distinct from old.status then
    if not (new.status = any(v_allowed_tech_targets)) then
      raise exception 'Unauthorized: technicians cannot set repair status to "%"', new.status;
    end if;

    v_valid_transition := case old.status
      when 'received' then new.status in ('under_inspection')
      when 'under_inspection' then new.status in ('waiting_for_parts', 'repair_in_progress')
      when 'awaiting_customer_approval' then new.status in ('waiting_for_parts', 'repair_in_progress', 'under_inspection')
      when 'waiting_for_parts' then new.status in ('repair_in_progress')
      when 'repair_in_progress' then new.status in ('waiting_for_parts', 'quality_testing')
      when 'quality_testing' then new.status in ('repair_in_progress', 'ready_for_collection')
      else false
    end;

    if not v_valid_transition then
      raise exception 'Invalid status transition from "%" to "%"', old.status, new.status;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_repair_job_update_security on public.repair_jobs;

create trigger trg_enforce_repair_job_update_security
  before update on public.repair_jobs
  for each row execute function public.enforce_repair_job_update_security();
