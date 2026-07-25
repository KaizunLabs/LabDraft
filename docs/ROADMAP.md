# LabDraft — Roadmap

New feature requests are added here before implementation, then moved to
CHANGELOG.md + FEATURES.md once shipped.

> **Public roadmap:** the user-facing roadmap and release timeline live in
> [`lib/release-notes.ts`](../lib/release-notes.ts) and render at `/changelog`.
> This file is the fuller internal backlog; the public one is a curated subset.
> Keep the two directionally consistent when a milestone changes status.

## High Priority

- Verify and clean the deployment's `NEXT_PUBLIC_SITE_URL` (see BUG-008)
- Mobile layout optimization pass (stepper, bulk editors, result sections)
- Certificate + Index front matter for DOCX export (parity with PDF)
- Enable a self-hosted Piston endpoint so Code Studio runs real code by default
- Confirm Redis-backed rate limiting is configured in production

## Medium Priority

- Persist generated practicals locally so a reload doesn't lose a bulk session
- Real feedback submission endpoint instead of `mailto:`
- More tool skins for auto-generated screenshots (sqlmap, hydra, Ghidra)
- Let the user re-roll a single generated figure without regenerating the practical
- Export preview before download
- Reduced-motion support across cursor, reveals and theme transition

## Low Priority

- More general-lab subjects and per-subject section templates
- Per-practical section presets saved as named profiles
- Copy-to-clipboard for individual sections
- Light/dark screenshot skins matched to the app theme

## Future Ideas

- Optional accounts with cloud-saved manuals and branding
- Team/class mode: an instructor shares a syllabus, students generate from it
- LaTeX export
- Streaming generation so sections appear as they are produced
- Plagiarism-aware rephrasing pass across a batch of practicals
- Offline/PWA generation queue
