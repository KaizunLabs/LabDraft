"use client";

import { useState } from "react";
import { BrandingProvider } from "@/components/BrandingContext";
import BrandingModal from "@/components/BrandingModal";
import MainNavbar from "@/components/MainNavbar";
import PageBackground, { type PageBackgroundVariant } from "@/components/PageBackground";
import PracticalBulkForm from "@/components/PracticalBulkForm";
import PracticalBulkMethodPicker from "@/components/PracticalBulkMethodPicker";
import PracticalSingleForm from "@/components/PracticalSingleForm";
import PracticalWelcomeModal from "@/components/PracticalWelcomeModal";
import { useBulkPracticalGeneration, type BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { useSinglePracticalForm } from "@/hooks/useSinglePracticalForm";

type EntryChoice = null | "single" | "multiple";

export default function PracticalGeneratorPage() {
  const [entryChoice, setEntryChoice] = useState<EntryChoice>(null);
  const [bulkMethod, setBulkMethod] = useState<BulkInputMethod>(null);

  const singleForm = useSinglePracticalForm();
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
            <PracticalSingleForm
              form={singleForm}
              onBack={() => {
                setEntryChoice(null);
                singleForm.resetOutput();
              }}
            />
          ) : null}
        </div>
      </main>
    </BrandingProvider>
  );
}
