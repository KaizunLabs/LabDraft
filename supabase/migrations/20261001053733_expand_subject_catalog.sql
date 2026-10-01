-- 015 — Expand the global Engineering subject catalog.
--
-- This migration adds curriculum-backed programming, imaging and security
-- subjects without changing the subjects table, its grants, or its RLS
-- policies. Global rows keep user_id null and remain read-only to application
-- users under the policies introduced by migration 014.

insert into public.subjects
  (user_id, lab_type, branch_id, name, abbreviation, aliases)
values
  (null, 'programming', 'computer-science', 'Object-Oriented Programming with Python', 'Python OOP', '{"OOP with Python","Python Object Oriented Programming"}'),
  (null, 'programming', 'ai-data-science', 'Digital Image Processing', 'DIP', '{"Image Processing","Computational Imaging"}'),
  (null, 'programming', 'cybersecurity-networks', 'Penetration Testing and Security Tools', 'PT', '{"Kali Linux","Metasploit","Security Testing","Offensive Security Lab"}'),
  (null, 'programming', 'cybersecurity-networks', 'Mobile Application Security', 'MAS', '{"Android Application Security","iOS Application Security","Mobile AppSec"}'),
  (null, 'programming', 'cybersecurity-networks', 'Cyber-Physical Systems Security', 'CPS Security', '{"Industrial Control Systems Security","ICS Security"}'),
  (null, 'programming', 'cybersecurity-networks', 'Cloud Security', null, '{"Cloud Infrastructure Security","Cloud Platform Security"}'),
  (null, 'programming', 'cybersecurity-networks', 'Internet of Things Security', 'IoT Security', '{"Embedded Device Security","IoT Cybersecurity"}'),
  (null, 'programming', 'cybersecurity-networks', 'Secure Software Development', 'SSD', '{"Software Security","Secure Coding","Secure SDLC"}'),
  (null, 'programming', 'cybersecurity-networks', 'Privacy Engineering', null, '{"Privacy Enhancing Technologies","PETs","Data Privacy Engineering"}'),
  (null, 'programming', 'cybersecurity-networks', 'AI Security and Adversarial Machine Learning', 'AI Security', '{"Adversarial Machine Learning","ML Security","Machine Learning Security"}')
on conflict do nothing;
