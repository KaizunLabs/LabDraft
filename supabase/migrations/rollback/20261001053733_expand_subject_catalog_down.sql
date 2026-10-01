-- ROLLBACK 015 — Remove only the global catalog rows added by migration 015.
-- User-created subjects with the same names have a non-null user_id and are
-- intentionally left untouched.

delete from public.subjects
where user_id is null
  and lab_type = 'programming'
  and name in (
    'Object-Oriented Programming with Python',
    'Digital Image Processing',
    'Penetration Testing and Security Tools',
    'Mobile Application Security',
    'Cyber-Physical Systems Security',
    'Cloud Security',
    'Internet of Things Security',
    'Secure Software Development',
    'Privacy Engineering',
    'AI Security and Adversarial Machine Learning'
  );
