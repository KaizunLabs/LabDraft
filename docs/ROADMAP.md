# LabDraft — Forward Roadmap

Last Updated: 2026-09-28

New feature requests are added here before implementation, then moved to `CHANGELOG.md` + `FEATURES.md` once shipped.

> **Public Roadmap**: The user-facing release timeline lives in [`lib/release-notes.ts`](../lib/release-notes.ts) and renders at `/changelog`. This document serves as the internal developer backlog.

---

## High Priority (Near-Term Releases)

- **Signed-in Persistence for Custom Subjects** ([#4](https://github.com/KaizunLabs/LabDraft/issues/4)): Sync user-created custom subjects from `localStorage` into Supabase cloud storage so custom subjects follow users across devices.
- **General Lab Bulk Fan-out Wiring** ([#5](https://github.com/KaizunLabs/LabDraft/issues/5)): Wire `bulkIndex` and `bulkTotal` parameters into `/api/generate-general` to support Fast parallel fan-out mode in General Lab generation (matching Engineering Lab bulk modes).
- **DOCX Export Parity** ([#3](https://github.com/KaizunLabs/LabDraft/issues/3)): Certificate and 5-column Index page front matter for Word DOCX exports (matching existing PDF exporter capabilities).
- **Remaining Mobile Workstation Polish** ([#7](https://github.com/KaizunLabs/LabDraft/issues/7)): The homepage, header, cards, feedback controls, and searchable selector popups have dedicated narrow-screen coverage; dense bulk editors and preview action bars still need a broader device/browser pass.
- **Supabase Advisor Remediation Review** ([#2](https://github.com/KaizunLabs/LabDraft/issues/2)): Design and obtain approval for grant/RLS-safe changes covering the two flagged `SECURITY DEFINER` functions, leaked-password protection, unindexed foreign keys, unused indexes, and overlapping permissive policies before any remote migration or setting change.

---

## Medium Priority

- **Advanced Reference-PDF Fidelity**: Extend the shipped reference-PDF profile beyond institution/section/tone/terminal hints to more exact, safely bounded layout matching.
- **Generator Workstation Redesign**: Redesigned single-screen workstation combining subject picker, section customization, and live side-by-side editing.
- **Per-Figure Re-Roll**: Allow users to regenerate an individual screenshot figure or SVG diagram without regenerating the entire practical text.
- **Real Code Sandbox (Self-Hosted Piston)** ([#6](https://github.com/KaizunLabs/LabDraft/issues/6)): Production deployment of a self-hosted Piston execution node to enable live Code Studio execution and runtime-verified supported Engineering outputs by default. Until configured, Engineering expected output remains explicitly unverified.
- **Real Feedback Endpoint**: Direct database logging endpoint for user feedback to supplement the Gmail compose link.

---

## Low Priority & Exploratory

- **Streaming Section Generation**: Stream AI response chunks so sections appear progressively as generated.
- **More Tool-Skin Canvas Renderers**: Additional canvas tool skins for cybersecurity and forensic practicals (sqlmap, Ghidra, Hydra).
- **LaTeX / Overleaf Export**: Export generated practicals as `.tex` documents or direct Overleaf project archives.
- **Worker-Based Large Export**: Evaluate moving PDF assembly off the main thread if real-browser profiling on low-end devices shows the per-practical yielding approach is insufficient.
- **Classroom / Instructor Shared Syllabi**: Instructor portal to upload master course syllabi for student batch generation.
