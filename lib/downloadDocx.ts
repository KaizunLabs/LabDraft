"use client";

import type { Document } from "docx";
import { Packer } from "docx";

/** Browser-only helper: packs a docx Document to a Blob and triggers a
 *  download via a temporary anchor element. Kept in its own client-only
 *  module so the server-safe builders in labManualDocx.ts never pull in
 *  browser globals (document, URL.createObjectURL). */
export async function downloadDocx(doc: Document, filename: string): Promise<void> {
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
