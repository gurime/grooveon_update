insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'grooveon-music',
  'grooveon-music',
  false,
  52428800,
  array[
    'audio/aac',
    'audio/flac',
    'audio/mp4',
    'audio/mpeg',
    'audio/ogg',
    'audio/wav',
    'audio/webm',
    'audio/x-wav'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "GrooveOn users can read their own tracks" on storage.objects;
create policy "GrooveOn users can read their own tracks"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'grooveon-music'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "GrooveOn users can upload their own tracks" on storage.objects;
create policy "GrooveOn users can upload their own tracks"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'grooveon-music'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "GrooveOn users can delete their own tracks" on storage.objects;
create policy "GrooveOn users can delete their own tracks"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'grooveon-music'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
