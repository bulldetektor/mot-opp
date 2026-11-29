-- Production data: the first forum on MøtOpp. Idempotent.
insert into public.forums (slug, name, description, sender_name)
values (
  'ksuitf',
  'KSU IT-Forum',
  'Faglig forum for IT-folk i Kristiansund og omegn. Vi møtes jevnlig til foredrag, erfaringsdeling og en prat over en matbit.',
  'KSU IT-Forum'
)
on conflict (slug) do nothing;
