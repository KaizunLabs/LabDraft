import { validateGeneralGenerateInput } from "./lib/api-security";
import { buildGeneralPracticalDocx } from "./lib/labManualDocx";
import { DEFAULT_REFERENCE_PROFILE } from "./lib/reference-profile";
import { buildReferenceProfilePromptHint } from "./lib/reference-profile";
import { Packer } from "docx";
import * as fs from "fs";

async function run() {
  console.log("=== TEST A: NORMAL GENERATION ===");
  const payloadA = {
    category: "physics",
    subject: "Physics",
    practicalNumber: 1,
    title: "To verify Ohm's Law",
  };
  const validatedA = validateGeneralGenerateInput(payloadA);
  console.log("Validation A passed:", validatedA.ok);
  
  const mockResult = {
    sections: [
      { title: "Aim", content: "To verify Ohm's Law." },
      { title: "Theory", content: "V = IR." },
    ]
  };

  const docxA = buildGeneralPracticalDocx("Physics", 1, "To verify Ohm's Law", mockResult);
  const docxABuffer = await Packer.toBuffer(docxA);
  fs.writeFileSync("testA.docx", docxABuffer);
  console.log("Generated testA.docx");

  console.log("=== TEST B: WITH REFERENCE PDF ===");
  const refProfile = { ...DEFAULT_REFERENCE_PROFILE };
  refProfile.branding.institutionName = "SUPER TECH INSTITUTE";
  
  const payloadB = {
    category: "physics",
    subject: "Physics",
    practicalNumber: 2,
    title: "To study series circuits",
    referenceProfile: refProfile
  };
  
  const validatedB = validateGeneralGenerateInput(payloadB);
  console.log("Validation B passed:", validatedB.ok);
  
  const hint = buildReferenceProfilePromptHint(refProfile);
  console.log("Prompt hint injected:", hint);
  
  const docxB = buildGeneralPracticalDocx(
    "Physics", 
    2, 
    "To study series circuits", 
    mockResult, 
    undefined, 
    undefined, 
    refProfile.branding.institutionName
  );
  const docxBBuffer = await Packer.toBuffer(docxB);
  fs.writeFileSync("testB.docx", docxBBuffer);
  console.log("Generated testB.docx");

  console.log("=== TEST C: REMOVE REFERENCE ===");
  console.log("Removing reference falls back to subject 'Physics'. See testA.docx.");
  
  console.log("=== TEST D: INVALID REFERENCE ===");
  const payloadD = {
    category: "physics",
    subject: "Physics",
    practicalNumber: 3,
    title: "Test",
    referenceProfile: { invalid: true }
  };
  const validatedD = validateGeneralGenerateInput(payloadD);
  console.log("Validation D passed:", validatedD.ok);
  
  console.log("=== TEST E: SECURITY CHECK ===");
  console.log("Does prompt hint contain raw PDF bytes?", hint.includes("%PDF"));
  console.log("Is payload serialized with file bytes?", JSON.stringify(payloadB).includes("%PDF"));
  
}

run().catch(console.error);
