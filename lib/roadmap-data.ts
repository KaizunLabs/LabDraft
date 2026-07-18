import { APP_VERSION_LABEL } from "@/lib/app-version";

export type RoadmapData = {
  version: string;
  latestUpdates: string[];
  comingSoon: string[];
};

/**
 * Single source of truth for the homepage "What's New" card and its modal.
 * The version comes from lib/app-version.ts — bump it there on each
 * release; edit the lists here. No UI changes needed either way.
 */
export const roadmap: RoadmapData = {
  version: APP_VERSION_LABEL,
  latestUpdates: [
    "General Practical Lab",
    "Technology Stack Support",
    "Improved PDF generation",
    "Code Studio improvements",
    "Security & reliability enhancements"
  ],
  comingSoon: [
    "Animated Interactive Background",
    "More Programming Technologies",
    "Additional Export Formats"
  ]
};
