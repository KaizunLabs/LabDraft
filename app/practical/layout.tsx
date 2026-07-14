import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Lab Manual Generator",
  description: "Generate complete lab manuals, theory, algorithms, code, and expected output instantly with AI."
};

export default function PracticalLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
