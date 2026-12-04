-- Reverses 0046_fde_core.sql. Drops only what 0046 created.
create trigger trg_enforce_task_limit before insert on public.tasks
  for each row execute function public.enforce_task_limit();

create or replace function public.get_task_full(p_task_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(t)
    || jsonb_build_object(
         'deliverable_text',
         case when auth.uid() = t.poster_id or auth.uid() = t.claimed_by_user_id or t.payment_status = 'paid'
              then t.deliverable_text else null end,
         'agent_deliverable',
         case when auth.uid() = t.poster_id or auth.uid() = t.claimed_by_user_id or t.payment_status = 'paid'
              then t.agent_deliverable else null end)
  from public.tasks t where t.id = p_task_id;
$$;

drop policy if exists tasks_select_client_member on public.tasks;
drop policy if exists projects_select_client_member on public.projects;
drop function if exists public.approve_ticket(uuid), public.approve_milestone_price(uuid),
  public.apply_as_engineer(text[], text);
drop table if exists public.stripe_payments, public.engineers, public.milestone_reviews,
  public.milestone_pricing;
alter table public.tasks drop column if exists price_approved_at;
alter table public.projects drop column if exists ticket_id;
drop table if exists public.tickets, public.pain_points, public.pain_reports,
  public.customer_interviews;
drop function if exists public.is_client_member(uuid);
drop table if exists public.client_members, public.client_companies, public.pricing_settings;
