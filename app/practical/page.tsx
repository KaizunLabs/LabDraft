"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BrandingProvider } from "@/components/BrandingContext";
import BrandingModal from "@/components/BrandingModal";
import GeneralBulkForm from "@/components/GeneralBulkForm";
import GeneralPracticalForm from "@/components/GeneralPracticalForm";
import LabTypeSelector from "@/components/LabTypeSelector";
import MainNavbar from "@/components/MainNavbar";
import PageBackground, { type PageBackgroundVariant } from "@/components/PageBackground";
import PracticalBulkForm from "@/components/PracticalBulkForm";
import PracticalBulkMethodPicker from "@/components/PracticalBulkMethodPicker";
import PracticalSingleForm from "@/components/PracticalSingleForm";
import PracticalStepper, { type PracticalStep } from "@/components/PracticalStepper";
import PracticalWelcomeModal from "@/components/PracticalWelcomeModal";
import { useBulkGeneralPracticalGeneration } from "@/hooks/useBulkGeneralPracticalGeneration";
import { useBulkPracticalGeneration, type BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { useGeneralPracticalForm } from "@/hooks/useGeneralPracticalForm";
import { useSinglePracticalForm } from "@/hooks/useSinglePracticalForm";
import type { LabType } from "@/lib/general-practical";

type EntryChoice = null | "single" | "multiple";

function PracticalGeneratorInner() {
  // Homepage CTAs deep-link the lab type (/practical?type=programming|general):
  // that only pre-selects step 1 (Mode) so the gate is skipped — the user
  // still goes through step 2 (Single/Multiple) themselves, same as anyone
  // who lands on /practical directly. No param -> the normal two-step flow.
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const linkedLabType: LabType | null =
    typeParam === "general" ? "general" : typeParam === "programming" ? "programming" : null;

  // Step 1 (Mode): Programming Lab vs General Practical Lab — chosen before
  // anything else, via the labTypeChosen gate below. Step 2 (Single/Multiple)
  // is entryChoice, scoped to whichever type was picked in step 1. The two
  // steps are independent: changing labType later (the in-app tab switcher)
  // doesn't touch entryChoice, and going back from step 2 doesn't re-ask step 1.
  const [labTypeChosen, setLabTypeChosen] = useState(Boolean(linkedLabType));
  const [labType, setLabType] = useState<LabType>(linkedLabType ?? "programming");
  const [entryChoice, setEntryChoice] = useState<EntryChoice>(null);
  const [bulkMethod, setBulkMethod] = useState<BulkInputMethod>(null);

  const singleForm = useSinglePracticalForm();
  const generalForm = useGeneralPracticalForm();
  const bulk = useBulkPracticalGeneration(bulkMethod);
  const generalBulk = useBulkGeneralPracticalGeneration(bulkMethod);

  function chooseLabType(next: LabType) {
    setLabType(next);
    setLabTypeChosen(true);
  }

  // Backs the stepper's clickable steps (Mode / Single-Multiple) — same
  // "go back a screen" behavior as the existing "← Change number of
  // practicals" / "Start over" text links, just reachable from the stepper too.
  function navigateToStep(step: PracticalStep) {
    if (step === "mode") {
      setLabTypeChosen(false);
      setEntryChoice(null);
      setBulkMethod(null);
    } else if (step === "count") {
      setEntryChoice(null);
      setBulkMethod(null);
    }
  }

  const showLabTypeGate = !labTypeChosen;
  const showWelcome = labTypeChosen && entryChoice === null;
  const showBulkMethodPicker = entryChoice === "multiple" && bulkMethod === null;
  const showSingleApp = entryChoice === "single";
  const showBulkApp = entryChoice === "multiple" && bulkMethod !== null;

  // Drives PracticalStepper inside the single/bulk app container below — the
  // gate/welcome/method-picker screens each know their own fixed step.
  const appStep: PracticalStep = (() => {
    if (showBulkApp) {
      const active = labType === "programming" ? bulk : generalBulk;
      if (active.bulkGenerating) return "generate";
      if (active.bulkResults && active.bulkResults.length > 0) return "export";
      return "details";
    }
    if (showSingleApp) {
      const active = labType === "programming" ? singleForm : generalForm;
      if (active.loading) return "generate";
      if (active.result) return "export";
      return "details";
    }
    return "details";
  })();

  const bgVariant: PageBackgroundVariant = showLabTypeGate
    ? "practical-welcome"
    : showWelcome
      ? "practical-welcome"
      : showBulkMethodPicker
        ? "practical-bulk-method"
        : showBulkApp
          ? "practical-bulk-form"
          : showSingleApp
            ? "practical-single"
            : "practical-welcome";

  return (
    <BrandingProvider>
      {/* `data-lab` scopes the entire General Practical visual identity (the
          blueprint field, drafting-sheet cards, flask badge and measuring
          focus animation — all the `[data-lab="general"]` rules in
          globals.css). Undefined for the Programming Lab, so that workflow
          renders exactly as it always has. */}
      <main
        className={`page-fade-in relative min-h-screen bg-ld-bg text-ld-text${
          labType === "general" ? " lab-blueprint" : ""
        }`}
        data-accent={labType === "general" ? "rust" : undefined}
        data-lab={labType === "general" ? "general" : undefined}
      >
        <PageBackground variant={bgVariant} />
        <MainNavbar />
        <BrandingModal />

        {showLabTypeGate ? (
          <div className="relative z-[1] flex min-h-[calc(100vh-72px)] items-center justify-center px-6 py-12">
            <div className="w-full max-w-xl text-center">
              <PracticalStepper current="mode" />
              <p className="section-kicker label-pulse-dot">— LAB MANUAL GENERATOR</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-ld-text sm:text-3xl">
                What kind of practical are you generating?
              </h1>
              <p className="mx-auto mt-3 max-w-md text-sm text-ld-text2">
                Choose a lab type, then how many practicals you want to generate.
              </p>
              <div className="mt-8">
                <LabTypeSelector value={labType} onChange={chooseLabType} />
              </div>
            </div>
          </div>
        ) : null}

        {showWelcome ? (
          <PracticalWelcomeModal
            onChooseSingle={() => {
              setEntryChoice("single");
              setBulkMethod(null);
            }}
            onChooseMultiple={() => setEntryChoice("multiple")}
          />
        ) : null}

        {showBulkMethodPicker ? (
          <PracticalBulkMethodPicker
            onBack={() => {
              setEntryChoice(null);
              setBulkMethod(null);
            }}
            onChooseMethod={(method) => setBulkMethod(method)}
          />
        ) : null}

        <div className="relative z-[1] mx-auto max-w-5xl px-6 py-12 md:py-16">
          {showBulkApp || showSingleApp ? (
            <PracticalStepper current={appStep} onNavigate={navigateToStep} />
          ) : null}

          {showBulkApp && bulkMethod && labType === "programming" ? (
            <PracticalBulkForm
              bulkMethod={bulkMethod}
              bulk={bulk}
              onStartOver={() => {
                setEntryChoice(null);
                setBulkMethod(null);
                bulk.resetAll();
              }}
              onChangeInputMethod={() => {
                setBulkMethod(null);
                bulk.resetMethodSwitch();
              }}
              onSwitchToOneByOne={() => setBulkMethod("onebyone")}
            />
          ) : null}

          {showBulkApp && bulkMethod && labType === "general" ? (
            <GeneralBulkForm
              bulkMethod={bulkMethod}
              bulk={generalBulk}
              onStartOver={() => {
                setEntryChoice(null);
                setBulkMethod(null);
                generalBulk.resetAll();
              }}
              onChangeInputMethod={() => {
                setBulkMethod(null);
                generalBulk.resetMethodSwitch();
              }}
              onSwitchToOneByOne={() => setBulkMethod("onebyone")}
            />
          ) : null}

          {showSingleApp ? (
            <>
              <LabTypeSelector value={labType} onChange={setLabType} />
              {labType === "programming" ? (
                <PracticalSingleForm
                  form={singleForm}
                  onBack={() => {
                    setEntryChoice(null);
                    singleForm.resetOutput();
                  }}
                />
              ) : (
                <GeneralPracticalForm
                  form={generalForm}
                  onBack={() => {
                    setEntryChoice(null);
                    generalForm.resetOutput();
                  }}
                />
              )}
            </>
          ) : null}
        </div>
      </main>
    </BrandingProvider>
  );
}

export default function PracticalGeneratorPage() {
  // useSearchParams requires a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <PracticalGeneratorInner />
    </Suspense>
  );
}
