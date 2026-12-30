create policy "creators can delete their sessions"
on public.sessions
for delete
to authenticated
using (creator_id = auth.uid());

grant delete on public.sessions to authenticated;
