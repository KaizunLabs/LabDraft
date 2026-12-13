drop function if exists public.issue_pdf_download(uuid, text, text);
drop function if exists public.credit_pdf_ad_reward(uuid, text, timestamptz);
drop function if exists public.get_pdf_plan(uuid);
drop table if exists public.pdf_ad_rewards;
drop table if exists public.pdf_downloads;
