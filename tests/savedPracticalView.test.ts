import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SavedPracticalResult from "@/components/dashboard/SavedPracticalResult";

describe("saved practical viewer", () => {
  it.each(["programming", "general"])("renders %s exports with its branding context", (labType) => {
    const html = renderToString(createElement(SavedPracticalResult, {
      labType,
      raw: labType === "general"
        ? { sections: [{ title: "Aim", content: "Measure a pendulum" }] }
        : { aim: "Inspect a local file", steps: [{ command: "touch notes", observation: "" }] },
      metadata: { practicalNumber: 4, environment: "bash" },
      subject: "Local lab",
      language: "Bash",
      title: "Saved practical"
    }));
    expect(html).toContain("PDF");
    expect(html).toContain("DOCX");
    expect(html).toContain(labType === "general" ? "Measure a pendulum" : "Inspect a local file");
  });
});
