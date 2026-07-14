import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Code Studio",
  description: "Simulate terminal output or generate code in Python, C++, Java, Terminal and more with an IDE-style workspace."
};

export default function CodeStudioLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
