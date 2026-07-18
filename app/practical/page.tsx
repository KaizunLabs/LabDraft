"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BrandingProvider } from "@/components/BrandingContext";
import BrandingModal from "@/components/BrandingModal";
import MainNavbar from "@/components/MainNavbar";
import PageBackground, { type PageBackgroundVariant } from "@/components/PageBackground";
import GeneralPracticalForm from "@/components/GeneralPracticalForm";
import LabTypeSelector from "@/components/LabTypeSelector";
import PracticalBulkForm from "@/components/PracticalBulkForm";
import PracticalBulkMethodPicker from "@/components/PracticalBulkMethodPicker";
import PracticalSingleForm from "@/components/PracticalSingleForm";
import PracticalWelcomeModal from "@/components/PracticalWelcomeModal";
import { useBulkPracticalGeneration, type BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { useGeneralPracticalForm } from "@/hooks/useGeneralPracticalForm";
import { useSinglePracticalForm } from "@/hooks/useSinglePracticalForm";
import type { LabType } from "@/lib/general-practical";

type EntryChoice = null | "single" | "multiple";

function PracticalGeneratorInner() {
  // Homepage CTAs deep-link the lab type (/practical?type=programming|general):
  // land directly in the single-practical view with the right tab active, so
  // nobody has to re-choose what they already clicked. No param -> the normal
  // welcome flow.
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const linkedLabType: LabType | null =
    typeParam === "general" ? "general" : typeParam === "programming" ? "programming" : null;

  const [entryChoice, setEntryChoice] = useState<EntryChoice>(linkedLabType ? "single" : null);
  const [bulkMethod, setBulkMethod] = useState<BulkInputMethod>(null);
  // "programming" preserves the pre-existing generator untouched; "general"
  // swaps the single-practical form for the General Practical Lab (Phase 2).
  // Both forms' hooks live here, so switching back and forth loses nothing.
  const [labType, setLabType] = useState<LabType>(linkedLabType ?? "programming");

  const singleForm = useSinglePracticalForm();
  const generalForm = useGeneralPracticalForm();
  const bulk = useBulkPracticalGeneration(bulkMethod);

  const showWelcome = entryChoice === null;
  const showBulkMethodPicker = entryChoice === "multiple" && bulkMethod === null;
  const showSingleApp = entryChoice === "single";
  const showBulkApp = entryChoice === "multiple" && bulkMethod !== null;

  const bgVariant: PageBackgroundVariant = showWelcome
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
      <main className="page-fade-in relative min-h-screen bg-ld-bg text-ld-text">
        <PageBackground variant={bgVariant} />
        <MainNavbar />
        <BrandingModal />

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
          {showBulkApp && bulkMethod ? (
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
