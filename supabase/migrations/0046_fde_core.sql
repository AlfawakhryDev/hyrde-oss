-- 0046 — Forward deployed engineers, Phase 1 core
--
-- Hyrde now sells discovery and delivery to US real estate and construction
-- software companies: discovery calls with their customers become quantified
-- pain points, pain points become tickets, approved tickets are broken into
-- milestones, and a Hyrde delivery lead approves every milestone before the
-- client sees it. Additive only; 0046_fde_core.down.sql reverses it.
--
-- Milestones stay rows in `tasks` so the engineer dashboard, matching emails
-- and actuals capture keep working. Hyrde is the poster of those tasks (an
-- admin creates them); clients see them through client_members, never as the
-- poster, so the old "poster can update anything" policy never applies to them.

-- ── Prices, all configurable ─────────────────────────────────────────
create table public.pricing_settings (
  id                       boolean primary key default true check (id),
  discovery_sprint_cents   integer not null default 300000 check (discovery_sprint_cents >= 0),
  continuous_monthly_cents integer not null default 200000 check (continuous_monthly_cents >= 0),
  margin_bps               integer not null default 2000 check (margin_bps between 0 and 10000),
  updated_at               timestamptz not null default now()
);
insert into public.pricing_settings default values;

-- ── Clients ──────────────────────────────────────────────────────────
-- A null price means "use pricing_settings"; 0 is a design partner.
create table public.client_companies (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null,
  website                  text,
  discovery_sprint_cents   integer check (discovery_sprint_cents >= 0),
  continuous_monthly_cents integer check (continuous_monthly_cents >= 0),
  margin_bps               integer check (margin_bps between 0 and 10000),
  stripe_customer_id       text,
  created_at               timestamptz not null default now()
);

create table public.client_members (
  company_id uuid not null references public.client_companies(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  primary key (company_id, user_id)
);
create index client_members_user_idx on public.client_members (user_id);

create function public.is_client_member(p_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.client_members
                  where company_id = p_company and user_id = auth.uid());
$$;

-- ── Discovery ────────────────────────────────────────────────────────
-- Transcripts hold the client's customers' words, so only Hyrde reads them.
create table public.customer_interviews (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.client_companies(id) on delete cascade,
  interviewee_name text,
  interviewee_role text,
  account_name     text,
  held_on          date,
  consent          boolean not null default false,
  notes            text,
  transcript       text,
  created_by       uuid references auth.users(id),
  created_at       timestamptz not null default now()
);
create index customer_interviews_company_idx on public.customer_interviews (company_id);

create table public.pain_reports (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.client_companies(id) on delete cascade,
  summary      text not null,
  model        text,
  published_at timestamptz,
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now()
);
create index pain_reports_company_idx on public.pain_reports (company_id);

-- Every number is nullable: unknown stays unknown rather than invented.
create table public.pain_points (
  id                          uuid primary key default gen_random_uuid(),
  company_id                  uuid not null references public.client_companies(id) on delete cascade,
  report_id                   uuid references public.pain_reports(id) on delete set null,
  interview_id                uuid references public.customer_interviews(id) on delete set null,
  title                       text not null,
  description                 text,
  evidence_quote              text,
  hours_lost_per_week         numeric check (hours_lost_per_week >= 0),
  accounts_affected           integer check (accounts_affected >= 0),
  workaround_tools            text,
  workaround_cost_cents_month integer check (workaround_cost_cents_month >= 0),
  revenue_at_risk_cents       integer check (revenue_at_risk_cents >= 0),
  status                      text not null default 'draft' check (status in ('draft','published')),
  ai_generated                boolean not null default false,
  created_at                  timestamptz not null default now()
);
create index pain_points_company_idx on public.pain_points (company_id);

-- ── Tickets ──────────────────────────────────────────────────────────
create table public.tickets (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.client_companies(id) on delete cascade,
  pain_point_id       uuid references public.pain_points(id) on delete set null,
  title               text not null,
  problem             text,
  acceptance_criteria text,
  integrations        text[] not null default '{}',
  status              text not null default 'draft'
                        check (status in ('draft','proposed','approved','in_build','delivered','rejected')),
  approved_by         uuid references auth.users(id),
  approved_at         timestamptz,
  created_at          timestamptz not null default now()
);
create index tickets_company_idx on public.tickets (company_id);

alter table public.projects add column ticket_id uuid references public.tickets(id) on delete set null;
create index projects_ticket_idx on public.projects (ticket_id);

-- ── Milestone money and review ───────────────────────────────────────
-- tasks.amount_cents is the one price the client sees. What the engineer is
-- paid and Hyrde's margin live here, where only admins can read them.
create table public.milestone_pricing (
  task_id          uuid primary key references public.tasks(id) on delete cascade,
  payout_cents     integer not null check (payout_cents >= 0),
  margin_bps       integer not null check (margin_bps between 0 and 10000),
  paid_out_at      timestamptz,
  payout_reference text
);

alter table public.tasks add column price_approved_at timestamptz;
grant select (price_approved_at) on public.tasks to authenticated;

create table public.milestone_reviews (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id),
  decision    text not null check (decision in ('approved','changes_requested')),
  notes       text,
  created_at  timestamptz not null default now()
);
create index milestone_reviews_task_idx on public.milestone_reviews (task_id);

-- ── Engineers ────────────────────────────────────────────────────────
create table public.engineers (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  skills        text[] not null default '{}',
  note          text,
  status        text not null default 'applied' check (status in ('applied','trial','approved','rejected')),
  trial_task_id uuid references public.tasks(id) on delete set null,
  decided_by    uuid references auth.users(id),
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);

-- ── Payments (Stripe Checkout) ───────────────────────────────────────
create table public.stripe_payments (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.client_companies(id) on delete cascade,
  kind                text not null check (kind in ('discovery','subscription','milestone')),
  task_id             uuid references public.tasks(id) on delete set null,
  checkout_session_id text not null unique,
  amount_cents        integer not null check (amount_cents >= 0),
  status              text not null default 'pending' check (status in ('pending','paid','expired')),
  created_at          timestamptz not null default now(),
  paid_at             timestamptz
);
create index stripe_payments_company_idx on public.stripe_payments (company_id);

-- ── Row level security ───────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['pricing_settings','client_companies','client_members','customer_interviews',
    'pain_reports','pain_points','tickets','milestone_pricing','milestone_reviews','engineers','stripe_payments']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.am_i_admin()) with check (public.am_i_admin())', t || '_admin', t);
  end loop;
end $$;

create policy client_companies_member on public.client_companies for select to authenticated
  using (public.is_client_member(id));
create policy client_members_self on public.client_members for select to authenticated
  using (user_id = auth.uid());
create policy pain_reports_member on public.pain_reports for select to authenticated
  using (published_at is not null and public.is_client_member(company_id));
create policy pain_points_member on public.pain_points for select to authenticated
  using (status = 'published' and public.is_client_member(company_id));
create policy tickets_member on public.tickets for select to authenticated
  using (status <> 'draft' and public.is_client_member(company_id));
create policy stripe_payments_member on public.stripe_payments for select to authenticated
  using (public.is_client_member(company_id));
create policy engineers_self on public.engineers for select to authenticated
  using (user_id = auth.uid());
create policy pricing_settings_read on public.pricing_settings for select to authenticated
  using (true);

create policy projects_select_client_member on public.projects for select to authenticated
  using (exists (select 1 from public.tickets t
                  where t.id = projects.ticket_id and public.is_client_member(t.company_id)));
create policy tasks_select_client_member on public.tasks for select to authenticated
  using (exists (select 1 from public.projects p join public.tickets t on t.id = p.ticket_id
                  where p.id = tasks.project_id and public.is_client_member(t.company_id)));

-- ── What clients and engineers may do ───────────────────────────────
create function public.approve_ticket(p_ticket uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.tickets set status = 'approved', approved_by = auth.uid(), approved_at = now()
   where id = p_ticket and status = 'proposed' and public.is_client_member(company_id);
  return found;
end $$;

create function public.approve_milestone_price(p_task uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.tasks set price_approved_at = now()
   where id = p_task and price_approved_at is null
     and exists (select 1 from public.projects p join public.tickets t on t.id = p.ticket_id
                  where p.id = tasks.project_id and public.is_client_member(t.company_id));
  return found;
end $$;

-- An engineer can apply and update their skills; status is Hyrde's to change.
create function public.apply_as_engineer(p_skills text[], p_note text)
returns void language sql security definer set search_path = public as $$
  insert into public.engineers (user_id, skills, note)
  values (auth.uid(), coalesce(p_skills, '{}'), left(p_note, 2000))
  on conflict (user_id) do update set skills = excluded.skills, note = excluded.note;
$$;

-- The review gate. A client member sees a deliverable only after a delivery
-- lead approved it. Hyrde (poster/admin) and the engineer always see it.
create or replace function public.get_task_full(p_task_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with gate as (
    select t.*, (
      auth.uid() = t.poster_id or auth.uid() = t.claimed_by_user_id or public.am_i_admin()
      or (exists (select 1 from public.projects p join public.tickets tk on tk.id = p.ticket_id
                   where p.id = t.project_id and public.is_client_member(tk.company_id))
          and exists (select 1 from public.milestone_reviews r
                       where r.task_id = t.id and r.decision = 'approved'
                         and not exists (select 1 from public.milestone_reviews r2
                                          where r2.task_id = t.id and r2.created_at > r.created_at)))
    ) as can_see
    from public.tasks t where t.id = p_task_id
  )
  select to_jsonb(g) - 'can_see'
    || jsonb_build_object(
         'deliverable_text',  case when g.can_see then g.deliverable_text  else null end,
         'agent_deliverable', case when g.can_see then g.agent_deliverable else null end)
  from gate g;
$$;

-- Supabase grants EXECUTE to anon and authenticated directly, so revoke
-- explicitly. Each of these checks the caller itself.
revoke execute on function public.is_client_member(uuid), public.approve_ticket(uuid),
  public.approve_milestone_price(uuid), public.apply_as_engineer(text[], text),
  public.get_task_full(uuid) from public, anon;
grant execute on function public.is_client_member(uuid), public.approve_ticket(uuid),
  public.approve_milestone_price(uuid), public.apply_as_engineer(text[], text),
  public.get_task_full(uuid) to authenticated;

-- The marketplace's free-project cap counted the poster's subscription. Hyrde
-- is now the poster of every milestone, so the cap would block delivery.
drop trigger if exists trg_enforce_task_limit on public.tasks;
