alter table feedback_private.attempts enable row level security;

-- Return only the four feedback settings to the server-side function.
create function public.feedback_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_object_agg(name, decrypted_secret)
    from vault.decrypted_secrets
    where name in ('FEEDBACK_ELMA','FEEDBACK_NICK','FEEDBACK_RAJIV','FEEDBACK_RATE_SECRET');
$$;
revoke all on function public.feedback_settings() from public, anon, authenticated;
grant execute on function public.feedback_settings() to service_role;
