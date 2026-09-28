/** Per-document branding applied to every exported page (PDF + DOCX). */
export type Branding = {
  logoDataUrl: string | null;
  logoW: number;
  logoH: number;
  logoFormat: "PNG" | "JPEG";
  rollNo: string;
  /** Institution/university name shown on the certificate page. */
  institution: string;
  /** Optional certificate identity fields. Blank values intentionally render
   * as fill-in lines for users who complete the certificate by hand. */
  studentName?: string;
  department?: string;
  academicYear?: string;
  submissionDate?: string;
  /** Front-matter toggles (PDF export only for now). */
  includeCertificate: boolean;
  includeIndex: boolean;
};

export const EMPTY_BRANDING: Branding = {
  logoDataUrl: null,
  logoW: 0,
  logoH: 0,
  logoFormat: "PNG",
  rollNo: "",
  institution: "",
  studentName: "",
  department: "",
  academicYear: "",
  submissionDate: "",
  includeCertificate: false,
  includeIndex: false
};

const KEY = "labdraft_branding";

/** Max source file accepted before processing. Base64 adds ~33% so we downscale hard after. */
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
/** Longest edge (px) we keep after downscaling — plenty for a ~40px header render. */
const MAX_LOGO_EDGE = 360;

export function loadBranding(): Branding {
  if (typeof window === "undefined") return { ...EMPTY_BRANDING };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY_BRANDING };
    const parsed = JSON.parse(raw) as Partial<Branding>;
    return {
      logoDataUrl: typeof parsed.logoDataUrl === "string" ? parsed.logoDataUrl : null,
      logoW: typeof parsed.logoW === "number" ? parsed.logoW : 0,
      logoH: typeof parsed.logoH === "number" ? parsed.logoH : 0,
      logoFormat: parsed.logoFormat === "JPEG" ? "JPEG" : "PNG",
      rollNo: typeof parsed.rollNo === "string" ? parsed.rollNo : "",
      institution: typeof parsed.institution === "string" ? parsed.institution : "",
      studentName: typeof parsed.studentName === "string" ? parsed.studentName : "",
      department: typeof parsed.department === "string" ? parsed.department : "",
      academicYear: typeof parsed.academicYear === "string" ? parsed.academicYear : "",
      submissionDate: typeof parsed.submissionDate === "string" ? parsed.submissionDate : "",
      includeCertificate: parsed.includeCertificate === true,
      includeIndex: parsed.includeIndex === true
    };
  } catch {
    return { ...EMPTY_BRANDING };
  }
}

/** Persists branding. Returns false if the write failed (e.g. quota exceeded)
 *  so the caller can fall back to session-only and warn the user. */
export function saveBranding(branding: Branding): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(branding));
    return true;
  } catch {
    return false;
  }
}

/**
 * Applies signed-in account branding without disturbing per-document choices
 * such as the uploaded logo, certificate, or index toggles.
 */
export function mergeAccountBranding(
  branding: Branding,
  institution: string,
  rollNo: string
): Branding {
  return { ...branding, institution, rollNo };
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be loaded."));
    img.src = src;
  });
}

export type ProcessedLogo = {
  dataUrl: string;
  width: number;
  height: number;
  format: "PNG" | "JPEG";
};

/**
 * Validates a user-supplied logo (PNG/JPEG, ≤2MB), downscales it to keep
 * localStorage small, and re-encodes. Runs client-side only.
 */
export async function processLogoFile(file: File): Promise<ProcessedLogo> {
  if (file.type !== "image/png" && file.type !== "image/jpeg") {
    throw new Error("Please choose a PNG or JPEG image.");
  }
  if (file.size > MAX_LOGO_BYTES) {
    throw new Error("That image is over 2 MB. Please choose a smaller file.");
  }

  const sourceUrl = await readAsDataUrl(file);
  const img = await loadImage(sourceUrl);
  if (!img.width || !img.height) throw new Error("That image appears to be empty.");

  const scale = Math.min(1, MAX_LOGO_EDGE / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image in this browser.");
  ctx.drawImage(img, 0, 0, width, height);

  const isPng = file.type === "image/png";
  const dataUrl = isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85);

  return { dataUrl, width, height, format: isPng ? "PNG" : "JPEG" };
}

/** Converts a data URL to bytes for docx's ImageRun (which can't take a data URL directly). */
export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
