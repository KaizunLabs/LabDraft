# LabDraft — Forward Roadmap

Last Updated: 2026-08-08

New feature requests are added here before implementation, then moved to `CHANGELOG.md` + `FEATURES.md` once shipped.

> **Public Roadmap**: The user-facing release timeline lives in [`lib/release-notes.ts`](../lib/release-notes.ts) and renders at `/changelog`. This document serves as the internal developer backlog.

---

## High Priority (Near-Term Releases)

- **Signed-in Persistence for Custom Subjects (v2.0.1)**: Sync user-created custom subjects from `localStorage` into Supabase cloud database (`user_id = auth.uid()`) so custom subjects follow users across devices.
- **General Lab Bulk Fan-out Wiring**: Wire `bulkIndex` and `bulkTotal` parameters into `/api/generate-general` to support Fast parallel fan-out mode in General Lab generation (matching Engineering Lab bulk modes).
- **DOCX Export Parity**: Certificate and 5-column Index page front matter for Word DOCX exports (matching existing PDF exporter capabilities).
- **Mobile Layout Polish Pass**: Mobile touch optimization for bulk editors, subject typeahead dropdowns, and workstation preview action bars.

---

## Medium Priority

- **Sample-PDF Format Ingest (v2.1)**: Ingest sample lab manual PDFs to parse institution formatting rules and match custom section layouts.
- **Generator Workstation Redesign**: Redesigned single-screen workstation combining subject picker, section customization, and live side-by-side editing.
- **Per-Figure Re-Roll**: Allow users to regenerate an individual screenshot figure or SVG diagram without regenerating the entire practical text.
- **Real Code Sandbox (Self-Hosted Piston)**: Production deployment of a self-hosted Piston execution node to enable live code execution in Code Studio by default.
- **Real Feedback Endpoint**: Direct database logging endpoint for user feedback to supplement the Gmail compose link.

---

## Low Priority & Exploratory

- **Streaming Section Generation**: Stream AI response chunks so sections appear progressively as generated.
- **More Tool-Skin Canvas Renderers**: Additional canvas tool skins for cybersecurity and forensic practicals (sqlmap, Ghidra, Hydra).
- **LaTeX / Overleaf Export**: Export generated practicals as `.tex` documents or direct Overleaf project archives.
- **Classroom / Instructor Shared Syllabi**: Instructor portal to upload master course syllabi for student batch generation.
