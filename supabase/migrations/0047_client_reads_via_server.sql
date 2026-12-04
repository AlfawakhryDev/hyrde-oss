-- 0047 — Clients read milestones through the server, not the REST API
--
-- tasks.amount_cents is the engineer's payout (it is what the engineer
-- dashboard shows). The client price is payout + margin and is computed on the
-- server for the client portal. Letting client members SELECT tasks directly
-- would expose the payout, and therefore Hyrde's margin, to anyone who calls
-- the REST API with their session. 0047_client_reads_via_server.down.sql
-- restores the policies.
drop policy if exists tasks_select_client_member on public.tasks;
drop policy if exists projects_select_client_member on public.projects;

-- get_task_full returns every task column. Only Hyrde and the engineer may see
-- the payout; anyone else gets the row without amount_cents.
create or replace function public.get_task_full(p_task_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with gate as (
    select t.*,
      (auth.uid() = t.poster_id or auth.uid() = t.claimed_by_user_id or public.am_i_admin()) as is_party,
      (exists (select 1 from public.projects p join public.tickets tk on tk.id = p.ticket_id
                where p.id = t.project_id and public.is_client_member(tk.company_id))
       and exists (select 1 from public.milestone_reviews r
                    where r.task_id = t.id and r.decision = 'approved'
                      and not exists (select 1 from public.milestone_reviews r2
                                       where r2.task_id = t.id and r2.created_at > r.created_at))) as reviewed_for_client
    from public.tasks t where t.id = p_task_id
  )
  select (to_jsonb(g) - 'is_party' - 'reviewed_for_client'
          - case when g.is_party then '' else 'amount_cents' end)
    || jsonb_build_object(
         'deliverable_text',  case when g.is_party or g.reviewed_for_client then g.deliverable_text  else null end,
         'agent_deliverable', case when g.is_party or g.reviewed_for_client then g.agent_deliverable else null end)
  from gate g;
$$;
revoke execute on function public.get_task_full(uuid) from public, anon;
grant execute on function public.get_task_full(uuid) to authenticated;
