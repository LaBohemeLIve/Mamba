drop policy "Admins manage artists" on public.artists;
create policy "Admins manage artists" on public.artists
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy "Admins manage contacts" on public.contacts;
create policy "Admins manage contacts" on public.contacts
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
