import { extractJson } from "@/lib/api-security";

export type ParsedPracticalsPayload = {
  practicals?: { number: number; aim: string }[];
  confidence?: "high" | "low";
  reason?: string;
};

export function parsePracticalsPayload(content: string): ParsedPracticalsPayload | null {
  const parsed = JSON.parse(extractJson(content)) as ParsedPracticalsPayload;
  if (!Array.isArray(parsed?.practicals)) return null;
  return parsed;
}
