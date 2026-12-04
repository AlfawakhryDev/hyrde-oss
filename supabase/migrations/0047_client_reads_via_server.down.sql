create policy projects_select_client_member on public.projects for select to authenticated
  using (exists (select 1 from public.tickets t
                  where t.id = projects.ticket_id and public.is_client_member(t.company_id)));
create policy tasks_select_client_member on public.tasks for select to authenticated
  using (exists (select 1 from public.projects p join public.tickets t on t.id = p.ticket_id
                  where p.id = tasks.project_id and public.is_client_member(t.company_id)));

-- Back to the 0046 version of get_task_full.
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
