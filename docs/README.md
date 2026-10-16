# LabDraft Documentation Index

Last Updated: 2026-10-17

Welcome to the LabDraft engineering and product documentation. Use the guide below to find the specific documentation file for your task:

---

## Index of Documentation Files

| File | Canonical Domain & Purpose |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | **System Architecture & Design**: Tech stack, folder tree, main React components, AI Gateway pipeline, bulk modes, Supabase Auth architecture, API endpoints table, and PDF/DOCX export flows. |
| [`DATABASE.md`](DATABASE.md) | **Database & Security Schema**: Supabase Postgres ER diagram, 15 SQL migrations breakdown, subject catalog, Row Level Security (RLS) rules, column security guards, and test harness (`npm run test:db`). |
| [`FEATURES.md`](FEATURES.md) | **Product Feature Specifications**: Current source-backed capabilities, including v2.0.3 permanent bulk manifests, failure recovery, evidence validation, and reserved-page export behavior. |
| [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) | **Accepted Limitations & Constraints**: Technical and operational constraints (AI provider limits, Fast vs. Accurate bulk trade-offs, Piston sandbox status, client-side PDF export memory usage). |
| [`LAUNCH_READINESS.md`](LAUNCH_READINESS.md) | **Traffic and Ads Readiness**: Shared rate-limit setup, staged capacity testing, and the gates before loading a future ad provider. |
| [`BUGS.md`](BUGS.md) | **Bug Log & Historical Fixes**: Append-only log of reported issues, root causes, fixes, and verification status. |
| [`ROADMAP.md`](ROADMAP.md) | **Forward Developer Backlog**: Forward-looking roadmap for remaining workstation, export, execution, and collaboration work. |
| [`CHANGELOG.md`](CHANGELOG.md) | **Version History**: Immutable historical record of past releases and shipped updates. |
| [`releases/v2.0.9.md`](releases/v2.0.9.md) | **Next Release Candidate**: Traffic preparation, security and privacy changes, scrollbars, Code Studio selector, and verification limits. |
| [`releases/v2.0.8-audit.md`](releases/v2.0.8-audit.md) | **Current Published Release Audit**: Code Studio terminal appearances, technology choices, contrast, output capture, and verification. |
| [`releases/v2.0.7.md`](releases/v2.0.7.md) | **Previous Release Record**: Search, input-quality, catalog, library-link, preview, and reliability updates. |
| [`releases/v2.0.6.md`](releases/v2.0.6.md) | **Previous Release Record**: Shipped bulk input and capacity recovery fixes. |
| [`releases/v2.0.3.md`](releases/v2.0.3.md) | **Historical Release Record**: DAA/MFW reliability work and Supabase/Vercel reconciliation. |
| [`releases/v2.0.2.md`](releases/v2.0.2.md) | **Earlier Release Record**: Scope and verification for v2.0.2. |
| [`archive/`](archive/) | **Historical Audits & Snapshots**: Dated audits, the 2026-08-13 state snapshot, and legacy release notes retained for provenance rather than current guidance. |

---

## Recommended Entry Points

- **For New Developers**: Start with [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`DATABASE.md`](DATABASE.md).
- **For Product & QA Engineers**: Review [`FEATURES.md`](FEATURES.md) and [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md).
- **For Bug Triage**: Consult [`BUGS.md`](BUGS.md).
