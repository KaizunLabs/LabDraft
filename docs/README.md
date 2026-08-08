# LabDraft Documentation Index

Last Updated: 2026-08-08

Welcome to the LabDraft engineering and product documentation. Use the guide below to find the specific documentation file for your task:

---

## Index of Documentation Files

| File | Canonical Domain & Purpose |
|---|---|
| [`ARCHITECTURE.md`](file:///e:/IDES/LabDraft/docs/ARCHITECTURE.md) | **System Architecture & Design**: Tech stack, folder tree, main React components, AI Gateway pipeline, bulk modes, Supabase Auth architecture, API endpoints table, and PDF/DOCX export flows. |
| [`DATABASE.md`](file:///e:/IDES/LabDraft/docs/DATABASE.md) | **Database & Security Schema**: Supabase Postgres ER diagram, 14 SQL migrations breakdown, subject catalog (`subject_branches` + `subjects`), Row Level Security (RLS) rules, column security guards, and test harness (`npm run test:db`). |
| [`FEATURES.md`](file:///e:/IDES/LabDraft/docs/FEATURES.md) | **Product Feature Specifications**: Present-tense description of all platform capabilities (App Shell, Accounts & Dashboard, Engineering Lab, Subject Picker, Bulk Modes, General Lab, Code Studio, PDF/DOCX Exports, `/about` Tutorial). |
| [`KNOWN_ISSUES.md`](file:///e:/IDES/LabDraft/docs/KNOWN_ISSUES.md) | **Accepted Limitations & Constraints**: Technical and operational constraints (AI provider limits, Fast vs. Accurate bulk trade-offs, Piston sandbox status, client-side PDF export memory usage). |
| [`BUGS.md`](file:///e:/IDES/LabDraft/docs/BUGS.md) | **Bug Log & Historical Fixes**: Append-only log of all reported issues (BUG-001 to BUG-012), including root causes, affected files, fixes, and verification status. |
| [`ROADMAP.md`](file:///e:/IDES/LabDraft/docs/ROADMAP.md) | **Forward Developer Backlog**: Forward-looking roadmap covering upcoming releases (v2.0.1 custom subject cloud sync, v2.1 sample-PDF ingest, workstation redesign, General Lab bulk fan-out). |
| [`CHANGELOG.md`](file:///e:/IDES/LabDraft/docs/CHANGELOG.md) | **Version History**: Immutable historical record of past releases and shipped updates. |
| [`archive/`](file:///e:/IDES/LabDraft/docs/archive/) | **Historical Audits & Release Notes**: Archived historical documentation files including prior QA audits (`QA_AUDIT_2026-07-23.md`) and legacy release notes (`RELEASE_NOTES_v1.0.6.md`). |

---

## Recommended Entry Points

- **For New Developers**: Start with [`ARCHITECTURE.md`](file:///e:/IDES/LabDraft/docs/ARCHITECTURE.md) and [`DATABASE.md`](file:///e:/IDES/LabDraft/docs/DATABASE.md).
- **For Product & QA Engineers**: Review [`FEATURES.md`](file:///e:/IDES/LabDraft/docs/FEATURES.md) and [`KNOWN_ISSUES.md`](file:///e:/IDES/LabDraft/docs/KNOWN_ISSUES.md).
- **For Bug Triage**: Consult [`BUGS.md`](file:///e:/IDES/LabDraft/docs/BUGS.md).
