-- Students sign in with an account; a name is no longer a credential.
drop function public.practice_identify(text);
drop function public.normalize_student_name(text);
drop table public.practice_identity_tokens;
drop table public.practice_join_failures;
