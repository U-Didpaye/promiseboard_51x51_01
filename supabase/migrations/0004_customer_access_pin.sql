-- ==============================================================================
-- PromiseBoard — 0004 Customer Access PIN & Atomic Credential Rotation
-- ==============================================================================

alter table public.tracking_tokens
  add column if not exists access_pin_hash text,
  add column if not exists pin_failed_attempts integer not null default 0 check (pin_failed_attempts >= 0),
  add column if not exists pin_locked_until timestamptz;

-- Atomic credential rotation: revokes prior tokens & sessions and inserts new
-- hashed token + hashed 6-digit access PIN inside a single transaction.
create or replace function public.rotate_tracking_credentials(
  p_shop_id uuid,
  p_repair_job_id uuid,
  p_token_hash text,
  p_pin_hash text,
  p_expires_at timestamptz,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.repair_jobs%rowtype;
  v_now timestamptz := timezone('utc', now());
  v_new_token_id uuid;
begin
  select * into v_job
  from public.repair_jobs
  where id = p_repair_job_id
    and shop_id = p_shop_id
  for update;

  if not found then
    raise exception 'Repair job not found';
  end if;

  if v_job.is_anonymized then
    raise exception 'Cannot rotate credentials for an anonymized repair';
  end if;

  update public.tracking_tokens
  set is_revoked = true,
      revoked_at = v_now
  where repair_job_id = p_repair_job_id
    and is_revoked = false;

  update public.customer_verification_sessions
  set revoked_at = v_now
  where repair_job_id = p_repair_job_id
    and revoked_at is null;

  insert into public.tracking_tokens (
    shop_id,
    repair_job_id,
    token_hash,
    access_pin_hash,
    expires_at
  )
  values (
    p_shop_id,
    p_repair_job_id,
    p_token_hash,
    p_pin_hash,
    p_expires_at
  )
  returning id into v_new_token_id;

  insert into public.audit_logs (
    shop_id,
    repair_job_id,
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    p_shop_id,
    p_repair_job_id,
    p_actor_id,
    'owner',
    'tracking_credentials_regenerated',
    'tracking_token',
    v_new_token_id,
    jsonb_build_object('job_code', v_job.job_code)
  );

  return v_new_token_id;
end;
$$;
