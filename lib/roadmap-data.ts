export type RoadmapData = {
  version: string;
  latestUpdates: string[];
  comingSoon: string[];
};

/**
 * Single source of truth for the homepage "What's New" card and its modal.
 * Bump `version` and edit the lists on each release — no UI changes needed.
 */
export const roadmap: RoadmapData = {
  version: "LabDraft v1.0.0 Beta",
  latestUpdates: [
    "Improved PDF generation",
    "Better formatting",
    "Code Studio improvements",
    "Security & reliability enhancements"
  ],
  comingSoon: [
    "Technology Stack Support",
    "General Practical Lab",
    "Animated Interactive Background",
    "More Programming Technologies",
    "Additional Export Formats"
  ]
};
