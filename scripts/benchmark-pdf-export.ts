import { performance } from "node:perf_hooks";

import {
  buildCombinedLabManualPdf,
  buildCombinedLabManualPdfResponsive
} from "@/lib/labManualPdf";
import type { PracticalResult } from "@/lib/ai-types";

const result: PracticalResult = {
  title: "Backtracking analysis",
  problemStatement: "Implement and analyze a backtracking algorithm.",
  aim: "To implement and analyze a backtracking algorithm.",
  theory: "Backtracking explores a decision tree and restores state before trying the next choice. ".repeat(24),
  algorithm: Array.from({ length: 12 }, (_, index) => `${index + 1}. Process decision ${index + 1}.`).join("\n"),
  code: 'public class Main { public static void main(String[] args) { System.out.println("done"); } }',
  expectedOutput: "done",
  outputVerification: {
    status: "unverified",
    engine: "model",
    note: "Expected output has not been executed."
  },
  conclusion: "The backtracking procedure completed."
};

const items = Array.from({ length: 10 }, (_, index) => ({
  practicalNumber: index + 1,
  result: { ...result, title: `Backtracking analysis ${index + 1}` }
}));

async function measureSync() {
  const samples: Array<{ buildMs: number; firstTimerDelayMs: number; pages: number }> = [];
  for (let iteration = 0; iteration < 5; iteration += 1) {
    const startedAt = performance.now();
    let firstTimerDelayMs = 0;
    const timer = new Promise<void>((resolve) => {
      setTimeout(() => {
        firstTimerDelayMs = performance.now() - startedAt;
        resolve();
      }, 0);
    });
    const document = buildCombinedLabManualPdf("Algorithms", "Java", items);
    const buildMs = performance.now() - startedAt;
    await timer;
    samples.push({
      buildMs: Number(buildMs.toFixed(1)),
      firstTimerDelayMs: Number(firstTimerDelayMs.toFixed(1)),
      pages: document.getNumberOfPages()
    });
  }
  return samples;
}

async function measureResponsive() {
  const samples: Array<{ buildMs: number; firstTimerDelayMs: number; yields: number; pages: number }> = [];
  for (let iteration = 0; iteration < 5; iteration += 1) {
    const startedAt = performance.now();
    let firstTimerDelayMs = 0;
    let yields = 0;
    const timer = new Promise<void>((resolve) => {
      setTimeout(() => {
        firstTimerDelayMs = performance.now() - startedAt;
        resolve();
      }, 0);
    });
    const document = await buildCombinedLabManualPdfResponsive(
      "Algorithms",
      "Java",
      items,
      undefined,
      undefined,
      "ide",
      undefined,
      "mac",
      async () => {
        yields += 1;
        await new Promise<void>((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => {
            channel.port1.close();
            channel.port2.close();
            resolve();
          };
          channel.port2.postMessage(undefined);
        });
      }
    );
    const buildMs = performance.now() - startedAt;
    await timer;
    samples.push({
      buildMs: Number(buildMs.toFixed(1)),
      firstTimerDelayMs: Number(firstTimerDelayMs.toFixed(1)),
      yields,
      pages: document.getNumberOfPages()
    });
  }
  return samples;
}

console.log(JSON.stringify({
  synchronous: await measureSync(),
  responsive: await measureResponsive()
}, null, 2));
