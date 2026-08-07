-- ============================================================================
-- 014 — Subject catalog: global seeded subjects + per-user custom subjects
-- ============================================================================
--
-- Backs the Engineering Lab Manual subject picker (and, where it fits, the
-- General Practical one). Two tables rather than one:
--
--   subject_branches  the grouping a picker renders as its section headers.
--                     Pure reference data, global, never user-written.
--   subjects          the catalog itself. A row with user_id IS NULL is a
--                     global seeded subject visible to everyone including
--                     signed-out visitors; a row with user_id set is one
--                     user's private custom subject, visible only to them.
--
-- Why one table with a nullable owner rather than `subjects` +
-- `user_subjects`: the picker's core query is "everything I am allowed to
-- see, grouped by branch". Split across two tables that is a UNION in every
-- read path, plus a second set of RLS policies that has to be kept in step
-- with the first — which is exactly how one of them eventually ends up subtly
-- more permissive. One table makes the visibility rule a single predicate
-- that RLS enforces once.
--
-- NOTE ON SEARCH: there is deliberately no tsvector column and no GIN index
-- here. The global catalog is a few hundred rows of static reference data;
-- the picker loads it once and filters in memory, exactly as global search
-- already does with lib/search-index.ts. Per-keystroke round trips would be
-- slower, would not work signed-out/offline, and would buy nothing. If the
-- catalog ever grows past a few thousand rows, revisit — the shape here does
-- not prevent adding a generated tsvector later.
--
-- NOTE ON CODE STUDIO: `lab_type` is the existing public.lab_type enum, but
-- only 'programming' and 'general' are legal here (see the check constraint).
-- Code Studio picks a technology, not a subject, and has no picker to feed.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────
-- subject_branches
-- ─────────────────────────────────────────────────────────────────────────
--
-- Text primary key, not uuid. These ids are written into application code
-- (the picker's grouping, the seed below, deep-link params) and appear in
-- saved rows; a stable, readable slug is far easier to reason about in a
-- query or a bug report than a uuid, and the set is closed and small.
create table public.subject_branches (
  id text primary key,

  lab_type public.lab_type not null,
  label text not null,

  -- Display order within a lab type. Explicit rather than alphabetical so
  -- the branches a student is most likely to want lead the list.
  sort_order integer not null default 0,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint subject_branches_id_format
    check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint subject_branches_label_not_blank
    check (length(btrim(label)) > 0),
  constraint subject_branches_label_length
    check (length(label) <= 100),
  -- Code Studio has no subject picker; allowing it here would create rows
  -- nothing can ever read.
  constraint subject_branches_lab_type_supported
    check (lab_type in ('programming', 'general'))
);

comment on table public.subject_branches is
  'Grouping for the subject picker (branch for Engineering Lab Manual, '
  'discipline for General Practical). Global reference data: readable by '
  'everyone, writable only by service-role code.';

comment on column public.subject_branches.id is
  'Stable readable slug. Referenced from application code and from '
  'subjects.branch_id, so renaming one is a migration, not an edit.';
comment on column public.subject_branches.lab_type is
  'Which generator this branch belongs to. Only programming and general are '
  'legal; Code Studio picks a technology, not a subject.';

create index subject_branches_lab_type_idx
  on public.subject_branches (lab_type, sort_order, label);

-- ─────────────────────────────────────────────────────────────────────────
-- subjects
-- ─────────────────────────────────────────────────────────────────────────
create table public.subjects (
  id uuid primary key default gen_random_uuid(),

  -- NULL = global seeded subject, visible to everyone (including anon).
  -- Non-null = this user's private custom subject, visible only to them.
  -- Never promoted automatically: making a subject global is a deliberate
  -- service-role insert after someone emails us, not a state transition a
  -- user can trigger.
  user_id uuid references public.profiles (id) on delete cascade,

  branch_id text not null references public.subject_branches (id) on delete restrict,

  -- Denormalised from the branch so that every visibility and uniqueness
  -- predicate can be answered without a join. Kept honest by the composite
  -- FK below, which makes a subject whose lab_type disagrees with its
  -- branch's lab_type unrepresentable rather than merely unlikely.
  lab_type public.lab_type not null,

  name text not null,

  -- The short form students actually type: DAA, OOP, DBMS, SOM. Displayed
  -- beside the name in the picker, so it is a single canonical code rather
  -- than a list.
  abbreviation text,

  -- Additional match-only terms: alternate spellings, older syllabus names,
  -- second abbreviations. Never displayed — purely to make typeahead find
  -- the row. Kept out of `abbreviation` so the picker has one thing to show.
  aliases text[] not null default '{}',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint subjects_name_not_blank
    check (length(btrim(name)) > 0),
  constraint subjects_name_length
    check (length(name) <= 120),
  constraint subjects_abbreviation_length
    check (abbreviation is null or length(abbreviation) between 1 and 20),
  -- Bounds the alias list so a custom subject cannot be used as free storage.
  constraint subjects_aliases_bounded
    check (array_length(aliases, 1) is null or array_length(aliases, 1) <= 10),
  constraint subjects_lab_type_supported
    check (lab_type in ('programming', 'general'))
);

-- Composite FK: a subject's branch must exist AND agree with the subject's
-- lab_type. Without this, a General subject could point at an Engineering
-- branch and appear in the wrong picker with no constraint violation.
alter table public.subject_branches
  add constraint subject_branches_id_lab_type_key unique (id, lab_type);

alter table public.subjects
  add constraint subjects_branch_lab_type_fkey
  foreign key (branch_id, lab_type)
  references public.subject_branches (id, lab_type)
  on delete restrict;

comment on table public.subjects is
  'Subject catalog. user_id IS NULL rows are the global seeded catalog, '
  'readable by anon and authenticated alike; user_id rows are private custom '
  'subjects readable only by their owner. RLS enforces both.';

comment on column public.subjects.user_id is
  'NULL = global. Non-null = private to that user. A user can never write a '
  'NULL-owner row (see subjects_insert_own), so no self-promotion to global.';
comment on column public.subjects.abbreviation is
  'Canonical short code shown in the picker (DAA, OOP, DBMS).';
comment on column public.subjects.aliases is
  'Extra typeahead match terms. Never rendered.';

-- ─────────────────────────────────────────────────────────────────────────
-- Uniqueness
-- ─────────────────────────────────────────────────────────────────────────
--
-- Global: one canonical row per name per lab type, regardless of branch. A
-- subject taught in two branches gets assigned to exactly one, because two
-- identically-named rows in one dropdown is a bug the user sees. Scoped by
-- lab_type, not across it: "Bioinformatics" as an Engineering Lab practical
-- (write the pipeline) and as a General Practical (run the assay) are
-- genuinely different practicals, and both should exist.
create unique index subjects_global_name_key
  on public.subjects (lab_type, lower(name))
  where user_id is null;

-- Per user: a user cannot add the same custom subject twice. Deliberately
-- NOT unique against the global set — a user who adds a name that already
-- exists globally is prevented by the picker (which shows them the global
-- row first), and enforcing it here would need a subquery a unique index
-- cannot express.
create unique index subjects_user_name_key
  on public.subjects (user_id, lab_type, lower(name))
  where user_id is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- Indexes
-- ─────────────────────────────────────────────────────────────────────────
--
-- The catalog fetch: "every global subject for this lab type, grouped by
-- branch, alphabetical". Partial, so the index holds only global rows —
-- custom subjects are a rounding error by comparison but there is no reason
-- to carry them here.
create index subjects_global_catalog_idx
  on public.subjects (lab_type, branch_id, name)
  where user_id is null;

-- The companion fetch: "my custom subjects for this lab type". Leads with
-- user_id, matching how RLS already narrows the scan.
create index subjects_user_catalog_idx
  on public.subjects (user_id, lab_type, name)
  where user_id is not null;

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security — subject_branches
-- ─────────────────────────────────────────────────────────────────────────
--
-- Readable by anon as well as authenticated: the generator works signed out,
-- and a picker with no section headers is not a degraded experience, it is a
-- broken one. There is nothing user-specific in this table.
alter table public.subject_branches enable row level security;
alter table public.subject_branches force row level security;

create policy "subject_branches_select_all"
  on public.subject_branches for select
  to anon, authenticated
  using (true);

-- No INSERT/UPDATE/DELETE policy at all. Branches change through migrations,
-- not at runtime. With RLS forced and no write policy, service_role remains
-- the only writer.
revoke all on public.subject_branches from anon, authenticated;
grant select on public.subject_branches to anon, authenticated;

create trigger subject_branches_set_updated_at
  before update on public.subject_branches
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- Row Level Security — subjects
-- ─────────────────────────────────────────────────────────────────────────
alter table public.subjects enable row level security;
alter table public.subjects force row level security;

-- Two SELECT policies rather than one with an OR. Policies for the same
-- command are permissive and combine with OR anyway, and splitting them
-- means the global-read rule and the own-read rule can be read, tested and
-- revoked independently. It also lets anon hold the first without being
-- granted anything that mentions auth.uid().
create policy "subjects_select_global"
  on public.subjects for select
  to anon, authenticated
  using (user_id is null);

create policy "subjects_select_own"
  on public.subjects for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- `user_id is not null` is redundant against `auth.uid() = user_id` (NULL
-- would make the comparison NULL, which is not true, so it already fails)
-- but is stated explicitly: this is the line that stops a user promoting
-- their own subject to global, and it should not require reasoning about
-- three-valued logic to verify.
create policy "subjects_insert_own"
  on public.subjects for insert
  to authenticated
  with check (
    user_id is not null
    and (select auth.uid()) = user_id
  );

-- USING selects which rows may be updated, WITH CHECK what they may become.
-- Both are required: with only USING, a user could edit their own row and
-- reassign user_id — either to another account, or to NULL to make it global.
create policy "subjects_update_own"
  on public.subjects for update
  to authenticated
  using (
    user_id is not null
    and (select auth.uid()) = user_id
  )
  with check (
    user_id is not null
    and (select auth.uid()) = user_id
  );

create policy "subjects_delete_own"
  on public.subjects for delete
  to authenticated
  using (
    user_id is not null
    and (select auth.uid()) = user_id
  );

-- anon gets SELECT only: a signed-out visitor reads the global catalog and
-- keeps their own additions in localStorage (there is no account to attach
-- them to). authenticated gets full CRUD, bounded by the policies above to
-- rows it owns.
revoke all on public.subjects from anon, authenticated;
grant select on public.subjects to anon;
grant select, insert, update, delete on public.subjects to authenticated;

create trigger subjects_set_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

-- ============================================================================
-- SEED — branches
-- ============================================================================
--
-- ON CONFLICT DO NOTHING throughout so this migration is re-runnable against
-- a database that already has part of the catalog.

insert into public.subject_branches (id, lab_type, label, sort_order) values
  -- Engineering Lab Manual
  ('computer-science',        'programming', 'Computer Science & Engineering',       10),
  ('ai-data-science',         'programming', 'AI, Machine Learning & Data Science',  20),
  ('cybersecurity-networks',  'programming', 'Cybersecurity & Networks',             30),
  ('cloud-iot-embedded',      'programming', 'Cloud, IoT & Embedded Systems',        40),
  ('electronics',             'programming', 'Electronics & Communication',          50),
  ('electrical',              'programming', 'Electrical Engineering',               60),
  ('mechanical',              'programming', 'Mechanical Engineering',               70),
  ('civil',                   'programming', 'Civil Engineering',                    80),
  ('chemical',                'programming', 'Chemical Engineering',                 90),
  ('biotechnology',           'programming', 'Biotechnology & Biomedical',          100),

  -- General Practical
  ('mathematics-statistics',  'general',     'Mathematics & Statistics',             10),
  ('physics',                 'general',     'Physics',                              20),
  ('chemistry',               'general',     'Chemistry',                            30),
  ('life-sciences',           'general',     'Life Sciences',                        40),
  ('earth-applied-sciences',  'general',     'Earth & Applied Sciences',             50),
  ('health-sciences',         'general',     'Health & Medical Sciences',            60),
  ('pharmacy-ayurveda',       'general',     'Pharmacy & Ayurveda',                  70),
  ('design-applied-arts',     'general',     'Design & Applied Arts',                80)
on conflict (id) do nothing;

-- ============================================================================
-- SEED — subjects (global; user_id NULL)
-- ============================================================================

insert into public.subjects (user_id, lab_type, branch_id, name, abbreviation, aliases) values

-- ── Computer Science & Engineering ──────────────────────────────────────────
  (null, 'programming', 'computer-science', 'Data Structures and Algorithms', 'DSA', '{"Data Structures","DS"}'),
  (null, 'programming', 'computer-science', 'Design and Analysis of Algorithms', 'DAA', '{"Algorithms","ADA"}'),
  (null, 'programming', 'computer-science', 'Object Oriented Programming', 'OOP', '{"OOPS","Object Oriented Programming with Java"}'),
  (null, 'programming', 'computer-science', 'Database Management Systems', 'DBMS', '{"Databases","RDBMS"}'),
  (null, 'programming', 'computer-science', 'Operating Systems', 'OS', '{"OS Lab"}'),
  (null, 'programming', 'computer-science', 'Computer Networks', 'CN', '{"Networking","CCN"}'),
  (null, 'programming', 'computer-science', 'Theory of Computation', 'TOC', '{"Automata Theory","FLAT","Formal Languages and Automata Theory"}'),
  (null, 'programming', 'computer-science', 'Computer Organization and Architecture', 'COA', '{"Computer Architecture","CO"}'),
  (null, 'programming', 'computer-science', 'Software Engineering and Project Management', 'SEPM', '{"Software Engineering","SE"}'),
  (null, 'programming', 'computer-science', 'Compiler Design', 'CD', '{"Compilers","Compiler Construction"}'),
  (null, 'programming', 'computer-science', 'Programming for Problem Solving', 'PPS', '{"Problem Solving","Introduction to Programming"}'),
  (null, 'programming', 'computer-science', 'Discrete Mathematics', 'DM', '{"Discrete Structures","DMS"}'),
  (null, 'programming', 'computer-science', 'Web Technologies', 'WT', '{"Web Development","Web Programming"}'),
  (null, 'programming', 'computer-science', 'Full Stack Development', 'FSD', '{"MERN","Full Stack Web Development"}'),
  (null, 'programming', 'computer-science', 'C Programming', null, '{"Programming in C"}'),
  (null, 'programming', 'computer-science', 'C++ Programming', null, '{"Programming in C++","CPP"}'),
  (null, 'programming', 'computer-science', 'Java Programming', null, '{"Core Java","Programming in Java"}'),
  (null, 'programming', 'computer-science', 'Advanced Java Programming', 'AJP', '{"J2EE","Advanced Java"}'),
  (null, 'programming', 'computer-science', 'Python Programming', null, '{"Programming in Python"}'),
  (null, 'programming', 'computer-science', 'Digital Logic Design', 'DLD', '{"Digital Logic and Design","Switching Theory"}'),
  (null, 'programming', 'computer-science', 'Principles of Programming Languages', 'PPL', '{"Programming Paradigms"}'),
  (null, 'programming', 'computer-science', 'System Programming', 'SP', '{"System Software","SPOS"}'),
  (null, 'programming', 'computer-science', 'Distributed Systems', 'DS', '{"Distributed Computing"}'),
  (null, 'programming', 'computer-science', 'Computer Graphics', 'CG', '{"Graphics and Multimedia"}'),
  (null, 'programming', 'computer-science', 'Human Computer Interaction', 'HCI', '{"User Interface Design","UID"}'),
  (null, 'programming', 'computer-science', 'Data Mining and Warehousing', 'DMW', '{"Data Warehousing","DWM"}'),
  (null, 'programming', 'computer-science', 'Big Data Analytics', 'BDA', '{"Big Data","Hadoop"}'),
  (null, 'programming', 'computer-science', 'Mobile Application Development', 'MAD', '{"Android Development","App Development"}'),
  (null, 'programming', 'computer-science', 'Software Testing and Quality Assurance', 'STQA', '{"Software Testing","ST"}'),
  (null, 'programming', 'computer-science', 'Operations Research', 'OR', '{"Optimization Techniques"}'),
  (null, 'programming', 'computer-science', 'Unix and Shell Programming', 'USP', '{"Linux","Shell Scripting","Unix"}'),
  (null, 'programming', 'computer-science', 'Parallel Computing', 'PC', '{"Parallel Processing","HPC","High Performance Computing"}'),
  (null, 'programming', 'computer-science', 'Data Communication', 'DC', '{"Data Communication and Networking"}'),

-- ── AI, Machine Learning & Data Science ─────────────────────────────────────
  (null, 'programming', 'ai-data-science', 'Artificial Intelligence', 'AI', '{"AI Lab"}'),
  (null, 'programming', 'ai-data-science', 'Machine Learning', 'ML', '{"ML Lab"}'),
  (null, 'programming', 'ai-data-science', 'Deep Learning', 'DL', '{"Neural Networks and Deep Learning"}'),
  (null, 'programming', 'ai-data-science', 'Data Science', 'DS', '{"Introduction to Data Science"}'),
  (null, 'programming', 'ai-data-science', 'Natural Language Processing', 'NLP', '{"Text Analytics"}'),
  (null, 'programming', 'ai-data-science', 'Computer Vision', 'CV', '{"Image Processing","Digital Image Processing","DIP"}'),
  (null, 'programming', 'ai-data-science', 'Neural Networks', 'NN', '{"Artificial Neural Networks","ANN"}'),
  (null, 'programming', 'ai-data-science', 'Reinforcement Learning', 'RL', '{}'),
  (null, 'programming', 'ai-data-science', 'Pattern Recognition', 'PR', '{}'),
  (null, 'programming', 'ai-data-science', 'Data Analytics and Visualization', 'DAV', '{"Data Visualization","Data Analytics"}'),
  (null, 'programming', 'ai-data-science', 'Exploratory Data Analysis', 'EDA', '{"Data Preprocessing"}'),
  (null, 'programming', 'ai-data-science', 'Statistics for Data Science', null, '{"Applied Statistics","Statistical Methods"}'),
  (null, 'programming', 'ai-data-science', 'R Programming', null, '{"Programming in R"}'),
  (null, 'programming', 'ai-data-science', 'Soft Computing', 'SC', '{"Fuzzy Logic","Genetic Algorithms"}'),
  (null, 'programming', 'ai-data-science', 'Expert Systems', 'ES', '{"Knowledge Based Systems"}'),
  (null, 'programming', 'ai-data-science', 'Generative AI', 'GenAI', '{"Large Language Models","LLM"}'),
  (null, 'programming', 'ai-data-science', 'MLOps', null, '{"Machine Learning Operations"}'),
  (null, 'programming', 'ai-data-science', 'Time Series Analysis', 'TSA', '{"Forecasting"}'),
  (null, 'programming', 'ai-data-science', 'Recommender Systems', 'RS', '{"Recommendation Systems"}'),
  (null, 'programming', 'ai-data-science', 'Predictive Analytics', null, '{"Business Analytics"}'),

-- ── Cybersecurity & Networks ────────────────────────────────────────────────
  (null, 'programming', 'cybersecurity-networks', 'Cyber Security', 'CS', '{"Cybersecurity","Information Security","IS"}'),
  (null, 'programming', 'cybersecurity-networks', 'Cryptography and Network Security', 'CNS', '{"Cryptography","Network Security"}'),
  (null, 'programming', 'cybersecurity-networks', 'Ethical Hacking', 'EH', '{"Penetration Testing","Pen Testing"}'),
  (null, 'programming', 'cybersecurity-networks', 'Digital Forensics', 'DF', '{"Cyber Forensics","Computer Forensics"}'),
  (null, 'programming', 'cybersecurity-networks', 'Advanced Computer Networks', 'ACN', '{"Network Design"}'),
  (null, 'programming', 'cybersecurity-networks', 'Network Programming', 'NP', '{"Socket Programming"}'),
  (null, 'programming', 'cybersecurity-networks', 'Web Application Security', 'WAS', '{"Application Security","AppSec"}'),
  (null, 'programming', 'cybersecurity-networks', 'Wireless and Mobile Security', null, '{"Mobile Security","Wireless Security"}'),
  (null, 'programming', 'cybersecurity-networks', 'Malware Analysis', null, '{"Reverse Engineering"}'),
  (null, 'programming', 'cybersecurity-networks', 'Blockchain Technology', 'BCT', '{"Blockchain","Distributed Ledger"}'),
  (null, 'programming', 'cybersecurity-networks', 'TCP/IP Protocol Suite', null, '{"TCP IP","Internet Protocols"}'),
  (null, 'programming', 'cybersecurity-networks', 'Firewalls and VPN', null, '{"Network Perimeter Security"}'),
  (null, 'programming', 'cybersecurity-networks', 'Security Operations and Incident Response', 'SOC', '{"Incident Response","Blue Team"}'),

-- ── Cloud, IoT & Embedded Systems ───────────────────────────────────────────
  (null, 'programming', 'cloud-iot-embedded', 'Cloud Computing', 'CC', '{"Cloud"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Internet of Things', 'IoT', '{"IOT Lab"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Embedded Systems', 'ES', '{"Embedded C","Embedded System Design"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Edge Computing', null, '{"Fog Computing"}'),
  (null, 'programming', 'cloud-iot-embedded', 'DevOps', null, '{"CI CD","Continuous Integration"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Containerization and Orchestration', null, '{"Docker","Kubernetes"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Virtualization', null, '{"Hypervisors"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Serverless Computing', null, '{"Functions as a Service","FaaS"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Real Time Operating Systems', 'RTOS', '{"Real Time Systems"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Wireless Sensor Networks', 'WSN', '{"Sensor Networks"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Arduino Programming', null, '{"Arduino"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Raspberry Pi Programming', null, '{"Raspberry Pi"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Robotics and Automation', null, '{"Robotics","Industrial Automation"}'),
  (null, 'programming', 'cloud-iot-embedded', 'Mechatronics', null, '{}'),
  (null, 'programming', 'cloud-iot-embedded', 'SCADA and Industrial Control', 'SCADA', '{"PLC","Programmable Logic Controllers"}'),

-- ── Electronics & Communication ─────────────────────────────────────────────
  (null, 'programming', 'electronics', 'Analog Electronics', 'AE', '{"Analog Circuits"}'),
  (null, 'programming', 'electronics', 'Digital Electronics', 'DE', '{"Digital Circuits","DEC"}'),
  (null, 'programming', 'electronics', 'Electronic Devices and Circuits', 'EDC', '{"Electronic Devices"}'),
  (null, 'programming', 'electronics', 'Signals and Systems', 'SS', '{}'),
  (null, 'programming', 'electronics', 'Digital Signal Processing', 'DSP', '{}'),
  (null, 'programming', 'electronics', 'Analog Communication', 'AC', '{"Analog Communication Systems"}'),
  (null, 'programming', 'electronics', 'Digital Communication', 'DC', '{"Digital Communication Systems"}'),
  (null, 'programming', 'electronics', 'Communication Systems', 'CS', '{"Principles of Communication"}'),
  (null, 'programming', 'electronics', 'Microprocessors and Microcontrollers', 'MPMC', '{"Microprocessor","8085","8051"}'),
  (null, 'programming', 'electronics', 'VLSI Design', 'VLSI', '{"VLSI"}'),
  (null, 'programming', 'electronics', 'HDL Programming', 'HDL', '{"Verilog","VHDL"}'),
  (null, 'programming', 'electronics', 'Digital System Design', 'DSD', '{}'),
  (null, 'programming', 'electronics', 'Linear Integrated Circuits', 'LIC', '{"Op Amp","Operational Amplifiers"}'),
  (null, 'programming', 'electronics', 'Antenna and Wave Propagation', 'AWP', '{"Antennas"}'),
  (null, 'programming', 'electronics', 'Microwave Engineering', 'MWE', '{"Microwaves"}'),
  (null, 'programming', 'electronics', 'Optical Fiber Communication', 'OFC', '{"Fiber Optics"}'),
  (null, 'programming', 'electronics', 'Satellite Communication', null, '{"SatCom"}'),
  (null, 'programming', 'electronics', 'Wireless Communication', null, '{"Mobile Communication"}'),
  (null, 'programming', 'electronics', 'Electromagnetic Field Theory', 'EMFT', '{"Electromagnetics","EMT"}'),
  (null, 'programming', 'electronics', 'Instrumentation and Control', null, '{"Industrial Instrumentation"}'),

-- ── Electrical Engineering ──────────────────────────────────────────────────
  (null, 'programming', 'electrical', 'Basic Electrical Engineering', 'BEE', '{"Elements of Electrical Engineering"}'),
  (null, 'programming', 'electrical', 'Electrical Machines', 'EM', '{"Electrical Machines I","Electrical Machines II"}'),
  (null, 'programming', 'electrical', 'Power Systems', 'PS', '{"Power System Analysis","PSA"}'),
  (null, 'programming', 'electrical', 'Power Electronics', 'PE', '{}'),
  (null, 'programming', 'electrical', 'Control Systems', 'CS', '{"Control Engineering","Linear Control Systems"}'),
  (null, 'programming', 'electrical', 'Network Analysis', 'NA', '{"Circuit Theory","Electrical Circuit Analysis","Network Theory"}'),
  (null, 'programming', 'electrical', 'Electrical Measurements and Instrumentation', 'EMI', '{"Electrical Measurements"}'),
  (null, 'programming', 'electrical', 'Switchgear and Protection', null, '{"Power System Protection"}'),
  (null, 'programming', 'electrical', 'High Voltage Engineering', 'HVE', '{}'),
  (null, 'programming', 'electrical', 'Electric Drives', null, '{"Electrical Drives and Control"}'),
  (null, 'programming', 'electrical', 'Renewable Energy Systems', 'RES', '{"Solar Energy","Non Conventional Energy Sources"}'),
  (null, 'programming', 'electrical', 'Transmission and Distribution', null, '{"Power Transmission"}'),
  (null, 'programming', 'electrical', 'Electric Vehicles', 'EV', '{"EV Technology"}'),
  (null, 'programming', 'electrical', 'MATLAB Programming', null, '{"MATLAB","Simulink"}'),

-- ── Mechanical Engineering ──────────────────────────────────────────────────
  (null, 'programming', 'mechanical', 'Thermodynamics', null, '{"Engineering Thermodynamics","Applied Thermodynamics"}'),
  (null, 'programming', 'mechanical', 'Fluid Mechanics', 'FM', '{"Fluid Mechanics and Machinery","FMM"}'),
  (null, 'programming', 'mechanical', 'Strength of Materials', 'SOM', '{"Mechanics of Materials","MOM"}'),
  (null, 'programming', 'mechanical', 'Theory of Machines', 'TOM', '{"Kinematics of Machinery","KOM","Dynamics of Machinery","DOM"}'),
  (null, 'programming', 'mechanical', 'Machine Design', 'MD', '{"Design of Machine Elements","DME"}'),
  (null, 'programming', 'mechanical', 'Manufacturing Processes', 'MP', '{"Production Technology","Workshop Technology"}'),
  (null, 'programming', 'mechanical', 'Heat and Mass Transfer', 'HMT', '{"Heat Transfer"}'),
  (null, 'programming', 'mechanical', 'Internal Combustion Engines', 'ICE', '{"IC Engines"}'),
  (null, 'programming', 'mechanical', 'Refrigeration and Air Conditioning', 'RAC', '{"HVAC"}'),
  (null, 'programming', 'mechanical', 'Computer Aided Design', 'CAD', '{"CAD CAM","Computer Aided Manufacturing","CAM"}'),
  (null, 'programming', 'mechanical', 'CNC Machining', 'CNC', '{"Computer Numerical Control"}'),
  (null, 'programming', 'mechanical', 'Engineering Mechanics', 'EM', '{"Applied Mechanics"}'),
  (null, 'programming', 'mechanical', 'Material Science and Metallurgy', null, '{"Material Science","Metallurgy","Engineering Materials"}'),
  (null, 'programming', 'mechanical', 'Automobile Engineering', 'AE', '{"Automotive Engineering"}'),
  (null, 'programming', 'mechanical', 'Industrial Engineering', 'IE', '{"Industrial Engineering and Management"}'),
  (null, 'programming', 'mechanical', 'Metrology and Quality Control', 'MQC', '{"Metrology","Quality Control"}'),
  (null, 'programming', 'mechanical', 'Finite Element Analysis', 'FEA', '{"Finite Element Method","FEM"}'),
  (null, 'programming', 'mechanical', 'Power Plant Engineering', 'PPE', '{}'),
  (null, 'programming', 'mechanical', 'Welding Technology', null, '{"Joining Processes"}'),
  (null, 'programming', 'mechanical', 'Engineering Graphics', 'EG', '{"Engineering Drawing","ED"}'),

-- ── Civil Engineering ───────────────────────────────────────────────────────
  (null, 'programming', 'civil', 'Surveying', null, '{"Surveying and Geomatics"}'),
  (null, 'programming', 'civil', 'Building Materials and Construction', 'BMC', '{"Construction Materials"}'),
  (null, 'programming', 'civil', 'Structural Analysis', 'SA', '{"Theory of Structures"}'),
  (null, 'programming', 'civil', 'Reinforced Cement Concrete', 'RCC', '{"Design of RC Structures","RC Design"}'),
  (null, 'programming', 'civil', 'Design of Steel Structures', 'DSS', '{"Steel Structures"}'),
  (null, 'programming', 'civil', 'Geotechnical Engineering', 'GTE', '{"Soil Mechanics","SM"}'),
  (null, 'programming', 'civil', 'Transportation Engineering', 'TE', '{"Highway Engineering","Railway Engineering"}'),
  (null, 'programming', 'civil', 'Environmental Engineering', 'EE', '{"Water and Wastewater Engineering"}'),
  (null, 'programming', 'civil', 'Water Resources Engineering', 'WRE', '{"Irrigation Engineering"}'),
  (null, 'programming', 'civil', 'Hydraulics and Hydraulic Machines', null, '{"Hydraulics","Fluid Mechanics for Civil"}'),
  (null, 'programming', 'civil', 'Concrete Technology', 'CT', '{}'),
  (null, 'programming', 'civil', 'Estimation and Costing', null, '{"Quantity Surveying","Estimating and Costing"}'),
  (null, 'programming', 'civil', 'Construction Management', 'CM', '{"Construction Planning and Management"}'),
  (null, 'programming', 'civil', 'Bridge Engineering', null, '{}'),
  (null, 'programming', 'civil', 'Earthquake Engineering', null, '{"Seismic Design"}'),
  (null, 'programming', 'civil', 'Remote Sensing and GIS', 'GIS', '{"Remote Sensing","Geographic Information Systems"}'),
  (null, 'programming', 'civil', 'Engineering Geology', null, '{}'),

-- ── Chemical Engineering ────────────────────────────────────────────────────
  (null, 'programming', 'chemical', 'Chemical Process Calculations', 'CPC', '{"Process Calculations","Stoichiometry"}'),
  (null, 'programming', 'chemical', 'Chemical Engineering Thermodynamics', 'CET', '{}'),
  (null, 'programming', 'chemical', 'Chemical Reaction Engineering', 'CRE', '{"Reaction Engineering"}'),
  (null, 'programming', 'chemical', 'Mass Transfer', 'MT', '{"Mass Transfer Operations"}'),
  (null, 'programming', 'chemical', 'Fluid Flow Operations', null, '{"Fluid Flow"}'),
  (null, 'programming', 'chemical', 'Mechanical Operations', 'MO', '{"Particle Technology"}'),
  (null, 'programming', 'chemical', 'Unit Operations', null, '{}'),
  (null, 'programming', 'chemical', 'Process Dynamics and Control', 'PDC', '{"Process Control","Instrumentation and Process Control"}'),
  (null, 'programming', 'chemical', 'Process Equipment Design', 'PED', '{"Equipment Design"}'),
  (null, 'programming', 'chemical', 'Transport Phenomena', 'TP', '{}'),
  (null, 'programming', 'chemical', 'Petroleum Refining Engineering', null, '{"Petroleum Refining","Petrochemicals"}'),
  (null, 'programming', 'chemical', 'Polymer Technology', null, '{"Polymer Science","Polymer Engineering"}'),
  (null, 'programming', 'chemical', 'Corrosion Engineering', null, '{"Corrosion Science"}'),
  (null, 'programming', 'chemical', 'Catalysis and Reaction Kinetics', null, '{"Catalysis","Chemical Kinetics"}'),

-- ── Biotechnology & Biomedical ──────────────────────────────────────────────
  (null, 'programming', 'biotechnology', 'Bioprocess Engineering', 'BPE', '{"Bioprocess Technology"}'),
  (null, 'programming', 'biotechnology', 'Biochemical Engineering', 'BCE', '{}'),
  (null, 'programming', 'biotechnology', 'Genetic Engineering', 'GE', '{"Recombinant DNA Technology","rDNA"}'),
  (null, 'programming', 'biotechnology', 'Bioinformatics', null, '{"Computational Biology"}'),
  (null, 'programming', 'biotechnology', 'Enzyme Technology', null, '{"Enzymology"}'),
  (null, 'programming', 'biotechnology', 'Fermentation Technology', null, '{"Industrial Fermentation"}'),
  (null, 'programming', 'biotechnology', 'Downstream Processing', 'DSP', '{"Bioseparation"}'),
  (null, 'programming', 'biotechnology', 'Plant Tissue Culture', 'PTC', '{"Tissue Culture"}'),
  (null, 'programming', 'biotechnology', 'Biomedical Instrumentation', 'BMI', '{"Medical Instrumentation"}'),
  (null, 'programming', 'biotechnology', 'Biomedical Signal Processing', 'BSP', '{"Biosignal Processing"}'),
  (null, 'programming', 'biotechnology', 'Medical Imaging', null, '{"Medical Image Processing"}'),
  (null, 'programming', 'biotechnology', 'Biomaterials', null, '{"Biomaterials and Artificial Organs"}'),
  (null, 'programming', 'biotechnology', 'Biosensors', null, '{"Biosensor Technology"}'),
  (null, 'programming', 'biotechnology', 'Genomics and Proteomics', null, '{"Genomics","Proteomics"}'),
  (null, 'programming', 'biotechnology', 'Immunotechnology', null, '{"Immunology and Immunotechnology"}'),

-- ── Mathematics & Statistics (General) ──────────────────────────────────────
  (null, 'general', 'mathematics-statistics', 'Mathematics', null, '{"Maths","Engineering Mathematics"}'),
  (null, 'general', 'mathematics-statistics', 'Applied Mathematics', null, '{}'),
  (null, 'general', 'mathematics-statistics', 'Statistics', null, '{"Probability and Statistics"}'),
  (null, 'general', 'mathematics-statistics', 'Numerical Methods', 'NM', '{"Numerical Analysis","Computational Methods"}'),
  (null, 'general', 'mathematics-statistics', 'Linear Algebra', null, '{"Matrices"}'),
  (null, 'general', 'mathematics-statistics', 'Calculus', null, '{"Differential Calculus","Integral Calculus"}'),
  (null, 'general', 'mathematics-statistics', 'Differential Equations', null, '{"ODE","PDE"}'),
  (null, 'general', 'mathematics-statistics', 'Probability Theory', null, '{"Probability"}'),

-- ── Physics (General) ───────────────────────────────────────────────────────
  (null, 'general', 'physics', 'Physics', null, '{"General Physics"}'),
  (null, 'general', 'physics', 'Applied Physics', null, '{"Engineering Physics"}'),
  (null, 'general', 'physics', 'Optics', null, '{"Wave Optics","Geometrical Optics"}'),
  (null, 'general', 'physics', 'Mechanics', null, '{"Classical Mechanics"}'),
  (null, 'general', 'physics', 'Electricity and Magnetism', null, '{"Electromagnetism"}'),
  (null, 'general', 'physics', 'Thermal Physics', null, '{"Heat and Thermodynamics"}'),
  (null, 'general', 'physics', 'Modern Physics', null, '{"Quantum Physics","Quantum Mechanics"}'),
  (null, 'general', 'physics', 'Nuclear Physics', null, '{"Atomic and Nuclear Physics"}'),
  (null, 'general', 'physics', 'Solid State Physics', 'SSP', '{"Condensed Matter Physics"}'),
  (null, 'general', 'physics', 'Semiconductor Physics', null, '{"Solid State Devices"}'),
  (null, 'general', 'physics', 'Astrophysics', null, '{"Astronomy"}'),

-- ── Chemistry (General) ─────────────────────────────────────────────────────
  (null, 'general', 'chemistry', 'Chemistry', null, '{"General Chemistry"}'),
  (null, 'general', 'chemistry', 'Applied Chemistry', null, '{"Engineering Chemistry"}'),
  (null, 'general', 'chemistry', 'Organic Chemistry', null, '{}'),
  (null, 'general', 'chemistry', 'Inorganic Chemistry', null, '{}'),
  (null, 'general', 'chemistry', 'Physical Chemistry', null, '{}'),
  (null, 'general', 'chemistry', 'Analytical Chemistry', null, '{"Instrumental Analysis"}'),
  (null, 'general', 'chemistry', 'Polymer Chemistry', null, '{}'),
  (null, 'general', 'chemistry', 'Environmental Chemistry', null, '{"Green Chemistry"}'),

-- ── Life Sciences (General) ─────────────────────────────────────────────────
  (null, 'general', 'life-sciences', 'Biology', null, '{"General Biology"}'),
  (null, 'general', 'life-sciences', 'Botany', null, '{"Plant Science"}'),
  (null, 'general', 'life-sciences', 'Zoology', null, '{"Animal Science"}'),
  (null, 'general', 'life-sciences', 'Microbiology', null, '{}'),
  (null, 'general', 'life-sciences', 'Biotechnology', null, '{}'),
  (null, 'general', 'life-sciences', 'Biochemistry', null, '{}'),
  (null, 'general', 'life-sciences', 'Genetics', null, '{"Cytogenetics"}'),
  (null, 'general', 'life-sciences', 'Molecular Biology', null, '{}'),
  (null, 'general', 'life-sciences', 'Human Anatomy', null, '{"Anatomy"}'),
  (null, 'general', 'life-sciences', 'Human Physiology', null, '{"Physiology"}'),
  (null, 'general', 'life-sciences', 'Plant Physiology', null, '{}'),
  (null, 'general', 'life-sciences', 'Ecology', null, '{"Environmental Biology"}'),
  (null, 'general', 'life-sciences', 'Immunology', null, '{}'),
  (null, 'general', 'life-sciences', 'Bioinformatics', null, '{"Computational Biology"}'),

-- ── Earth & Applied Sciences (General) ──────────────────────────────────────
  (null, 'general', 'earth-applied-sciences', 'Geology', null, '{"Earth Science"}'),
  (null, 'general', 'earth-applied-sciences', 'Geography', null, '{}'),
  (null, 'general', 'earth-applied-sciences', 'Environmental Science', 'EVS', '{"Environmental Studies"}'),
  (null, 'general', 'earth-applied-sciences', 'Soil Science', null, '{"Soil Chemistry"}'),
  (null, 'general', 'earth-applied-sciences', 'Agricultural Science', null, '{"Agronomy","Agriculture"}'),
  (null, 'general', 'earth-applied-sciences', 'Horticulture', null, '{}'),
  -- Food Science and Food Technology stay SEPARATE rows, and the ampersand in
  -- "Nutrition & Dietetics" is preserved verbatim. Both were already subjects
  -- in the pre-catalog General list: merging or respelling them would orphan
  -- their section hints and break every saved practical and deep link using
  -- the old name. A catalog migration must not quietly rename user-facing data.
  (null, 'general', 'earth-applied-sciences', 'Food Science', null, '{"Food Chemistry"}'),
  (null, 'general', 'earth-applied-sciences', 'Food Technology', null, '{"Food Processing"}'),
  (null, 'general', 'earth-applied-sciences', 'Nutrition & Dietetics', null, '{"Nutrition","Dietetics"}'),
  (null, 'general', 'earth-applied-sciences', 'Dairy Science', null, '{"Dairy Technology"}'),
  (null, 'general', 'earth-applied-sciences', 'Fisheries Science', null, '{"Aquaculture"}'),
  (null, 'general', 'earth-applied-sciences', 'Forestry', null, '{}'),
  (null, 'general', 'earth-applied-sciences', 'Meteorology', null, '{"Climatology"}'),

-- ── Health & Medical Sciences (General) ─────────────────────────────────────
  (null, 'general', 'health-sciences', 'Pathology', null, '{"Clinical Pathology"}'),
  (null, 'general', 'health-sciences', 'Medical Laboratory Technology', 'MLT', '{"Clinical Laboratory Techniques"}'),
  (null, 'general', 'health-sciences', 'Nursing', null, '{"Nursing Practice"}'),
  (null, 'general', 'health-sciences', 'Biomedical Instrumentation', null, '{"Medical Instrumentation"}'),
  (null, 'general', 'health-sciences', 'Public Health', null, '{"Community Medicine","Epidemiology"}'),
  (null, 'general', 'health-sciences', 'Hematology', null, '{"Haematology"}'),
  (null, 'general', 'health-sciences', 'Clinical Biochemistry', null, '{}'),
  (null, 'general', 'health-sciences', 'Medical Microbiology', null, '{}'),

-- ── Pharmacy & Ayurveda (General) ───────────────────────────────────────────
  (null, 'general', 'pharmacy-ayurveda', 'Pharmacology', null, '{}'),
  (null, 'general', 'pharmacy-ayurveda', 'Pharmaceutics', null, '{"Physical Pharmaceutics"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Pharmaceutical Chemistry', null, '{"Medicinal Chemistry"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Pharmacognosy', null, '{}'),
  (null, 'general', 'pharmacy-ayurveda', 'Pharmaceutical Analysis', null, '{}'),
  (null, 'general', 'pharmacy-ayurveda', 'Pharmaceutical Microbiology', null, '{}'),
  (null, 'general', 'pharmacy-ayurveda', 'Ayurveda', null, '{"Ayurvedic Medicine"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Rasashastra and Bhaishajya Kalpana', null, '{"Rasashastra","Bhaishajya Kalpana"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Dravyaguna Vigyan', null, '{"Dravyaguna","Ayurvedic Pharmacology"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Panchakarma', null, '{}'),
  (null, 'general', 'pharmacy-ayurveda', 'Kayachikitsa', null, '{"Ayurvedic Internal Medicine"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Homeopathy', null, '{"Homoeopathy","Homeopathic Pharmacy"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Unani Medicine', null, '{"Unani"}'),
  (null, 'general', 'pharmacy-ayurveda', 'Siddha Medicine', null, '{"Siddha"}'),

-- ── Design & Applied Arts (General) ─────────────────────────────────────────
  (null, 'general', 'design-applied-arts', 'Design Thinking', null, '{"Design Process"}'),
  (null, 'general', 'design-applied-arts', 'Graphic Design', null, '{"Visual Design"}'),
  (null, 'general', 'design-applied-arts', 'Product Design', null, '{"Industrial Design"}'),
  (null, 'general', 'design-applied-arts', 'Interior Design', null, '{"Interior Architecture"}'),
  (null, 'general', 'design-applied-arts', 'Fashion Design', null, '{"Apparel Design"}'),
  (null, 'general', 'design-applied-arts', 'Textile Design', null, '{"Textile Technology"}'),
  (null, 'general', 'design-applied-arts', 'UI/UX Design', 'UI UX', '{"User Experience Design","User Interface Design"}'),
  (null, 'general', 'design-applied-arts', 'Animation and Multimedia', null, '{"Animation","Multimedia"}'),
  (null, 'general', 'design-applied-arts', 'Photography', null, '{"Digital Photography"}'),
  (null, 'general', 'design-applied-arts', 'Typography', null, '{}'),
  (null, 'general', 'design-applied-arts', 'Architectural Drawing', null, '{"Architecture","Architectural Design"}')

on conflict do nothing;
