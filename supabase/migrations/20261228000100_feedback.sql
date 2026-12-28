create extension if not exists pg_cron;
create schema if not exists feedback_private;
revoke all on schema feedback_private from public, anon, authenticated;
create table feedback_private.attempts (
    token text not null,
    attempted_at timestamptz not null default now()
);
create index on feedback_private.attempts (token, attempted_at);

create function public.take_feedback_slot(bucket text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
    perform pg_advisory_xact_lock(hashtextextended(bucket, 0));
    if (select count(*) from feedback_private.attempts
        where token = bucket and attempted_at > now() - interval '1 hour') >= 3 then
        return false;
    end if;
    insert into feedback_private.attempts(token) values (bucket);
    return true;
end;
$$;
revoke all on function public.take_feedback_slot(text) from public, anon, authenticated;
grant execute on function public.take_feedback_slot(text) to service_role;
select cron.schedule('clean-feedback-attempts', '*/5 * * * *',
    $$delete from feedback_private.attempts where attempted_at <= now() - interval '1 hour'$$);
