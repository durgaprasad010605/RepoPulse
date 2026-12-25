create table public.organizers (
 user_id uuid primary key references auth.users on delete cascade,
 email text unique not null, created_at timestamptz default now()
);
create table public.teams (
 id uuid primary key default gen_random_uuid(),
 team_name text not null check(length(trim(team_name)) between 1 and 100),
 leader_name text not null check(length(trim(leader_name)) between 1 and 100),
 leader_github text not null check(leader_github ~ '^[a-zA-Z0-9-]{1,39}$'),
 member_usernames text[] not null default '{}', member_names text[] not null default '{}',
 github_owner text not null check(github_owner ~ '^[a-zA-Z0-9-]{1,39}$'),
 github_repo text not null check(github_repo ~ '^[a-zA-Z0-9_.-]{1,100}$' and github_repo not in ('.','..')),
 repository_url text generated always as ('https://github.com/'||github_owner||'/'||github_repo) stored,
 description text check(length(description)<=2000),
 created_at timestamptz default now(),updated_at timestamptz not null default now(),
 cache jsonb, synced_at timestamptz, lease_until timestamptz
);
create unique index unique_repository on teams(lower(github_owner),lower(github_repo));
create table public.repo_snapshots(
 id bigint generated always as identity primary key, team_id uuid not null references teams on delete cascade,
 commit_count int not null, contributor_count int not null, open_prs int, closed_prs int, merged_prs int,
 open_issues int,closed_issues int,stars int,forks int,last_commit_at timestamptz,captured_at timestamptz default now()
);
create table public.sync_logs(
 id bigint generated always as identity primary key, team_id uuid not null references teams on delete cascade,
 status text not null check(status in ('success','error')),error_message text,synced_at timestamptz default now()
);
create index on sync_logs(team_id,synced_at desc);
create index on repo_snapshots(team_id,captured_at desc);
alter table organizers enable row level security;
create policy self on organizers for select to authenticated using(user_id=auth.uid());
revoke all on organizers,teams,repo_snapshots,sync_logs from anon,authenticated;
grant select on organizers to authenticated;
do $$ declare t text; begin
 foreach t in array array['teams','repo_snapshots','sync_logs'] loop
 execute format('alter table %I enable row level security',t);
 execute format('grant select,insert,update,delete on %I to authenticated',t);
 execute format('create policy organizers_only on %I for all to authenticated using (exists(select 1 from public.organizers where user_id=auth.uid())) with check (exists(select 1 from public.organizers where user_id=auth.uid()))',t);
 end loop;
end $$;
create function public.team_change() returns trigger language plpgsql set search_path=public as $$
begin
 new.updated_at=clock_timestamp();
 if (new.github_owner,new.github_repo) is distinct from (old.github_owner,old.github_repo) then
 new.cache=null; new.synced_at=null; new.lease_until=null;
 delete from repo_snapshots where team_id=old.id;
 delete from sync_logs where team_id=old.id;
 end if;
 return new;
end $$;
create trigger team_change before update on teams for each row execute function team_change();
create function public.finish_sync(target uuid, lease timestamptz, payload jsonb, failure text)
returns void language plpgsql security invoker set search_path=public as $$
declare s jsonb:=payload->'stats';
begin
 update teams set lease_until=null,cache=coalesce(payload,cache),
 synced_at=case when failure is null then now() else synced_at end
 where id=target and lease_until=lease;
 if not found then raise exception 'Expired sync'; end if;
 if failure is null then
 insert into repo_snapshots(team_id,commit_count,contributor_count,open_prs,closed_prs,merged_prs,open_issues,closed_issues,stars,forks,last_commit_at)
 values(target,(s->>'commits')::int,(s->>'contributors')::int,(s->>'openPR')::int,(s->>'closedPR')::int,(s->>'merged')::int,(s->>'openIssues')::int,(s->>'closedIssues')::int,(s->>'stars')::int,(s->>'forks')::int,(s->>'last')::timestamptz);
 end if;
 insert into sync_logs(team_id,status,error_message) values(target,case when failure is null then 'success' else 'error' end,failure);
end $$;
revoke execute on function public.finish_sync from public;
grant execute on function public.finish_sync to authenticated;
