"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BrandingProvider } from "@/components/BrandingContext";
import BrandingModal from "@/components/BrandingModal";
import BulkQueue from "@/components/generator/BulkQueue";
import GeneratorChrome from "@/components/generator/GeneratorChrome";
import Eyebrow from "@/components/ui/Eyebrow";
import StageBar from "@/components/ui/StageBar";
import GeneratorPreview from "@/components/generator/GeneratorPreview";
import GeneralBulkForm from "@/components/GeneralBulkForm";
import GeneralPracticalForm from "@/components/GeneralPracticalForm";
import LabTypeSelector from "@/components/LabTypeSelector";
import PracticalBulkForm from "@/components/PracticalBulkForm";
import PracticalBulkMethodPicker from "@/components/PracticalBulkMethodPicker";
import PracticalSingleForm from "@/components/PracticalSingleForm";
import { type PracticalStep } from "@/components/PracticalStepper";
import PracticalWelcomeModal from "@/components/PracticalWelcomeModal";
import { useBulkGeneralPracticalGeneration } from "@/hooks/useBulkGeneralPracticalGeneration";
import { useBulkPracticalGeneration, type BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { useGeneralPracticalForm } from "@/hooks/useGeneralPracticalForm";
import { useSinglePracticalForm } from "@/hooks/useSinglePracticalForm";
import { readPracticalDeepLink } from "@/lib/deep-link";
import type { LabType } from "@/lib/general-practical";

type EntryChoice = null | "single" | "multiple";

function PracticalGeneratorInner() {
  // Deep links come from two places and share one vocabulary
  // (lib/search-index.ts's PRACTICAL_PARAMS, parsed by lib/deep-link.ts):
  //
  //   • Homepage hero CTAs send `type` only — that pre-selects step 1 (Mode)
  //     and nothing else, so the user still picks Single/Multiple themselves,
  //     exactly as before.
  //   • Global search sends the complete selection (`type` + `mode` +
  //     `language`, or + `category`/`subject`) so the result lands on a form
  //     that is ready to generate with nothing left to re-pick.
  //
  // Anything unknown is dropped by the parser, so a hand-edited URL can only
  // ever degrade to the normal flow. No param -> the normal two-step flow.
  const searchParams = useSearchParams();
  const link = readPracticalDeepLink(searchParams);
  const linkedLabType: LabType | null = link.labType;

  // Step 1 (Mode): Programming Lab vs General Practical Lab — chosen before
  // anything else, via the labTypeChosen gate below. Step 2 (Single/Multiple)
  // is entryChoice, scoped to whichever type was picked in step 1. The two
  // steps are independent: changing labType later (the in-app tab switcher)
  // doesn't touch entryChoice, and going back from step 2 doesn't re-ask step 1.
  const [labTypeChosen, setLabTypeChosen] = useState(Boolean(linkedLabType));
  const [labType, setLabType] = useState<LabType>(linkedLabType ?? "programming");
  // Step 2 is only skipped when the link actually specified it — a `mode`
  // param without a `type` would be meaningless, so it is ignored.
  const [entryChoice, setEntryChoice] = useState<EntryChoice>(
    linkedLabType && link.mode ? link.mode : null
  );
  // A "Multiple Practicals" search result promises a form that is ready to
  // fill in, so it also picks the most direct input method (type the aims
  // one by one). Paste/upload stay one click away via "Change input method".
  const [bulkMethod, setBulkMethod] = useState<BulkInputMethod>(
    linkedLabType && link.mode === "multiple" ? "onebyone" : null
  );

  const linkedLanguage = linkedLabType === "programming" ? link.language ?? undefined : undefined;
  const linkedGeneral = linkedLabType === "general" ? link.general ?? undefined : undefined;

  const singleForm = useSinglePracticalForm({ language: linkedLanguage });
  const generalForm = useGeneralPracticalForm(linkedGeneral);
  const bulk = useBulkPracticalGeneration(bulkMethod, { language: linkedLanguage });
  const generalBulk = useBulkGeneralPracticalGeneration(bulkMethod, linkedGeneral);

  function chooseLabType(next: LabType) {
    setLabType(next);
    setLabTypeChosen(true);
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
        
        <BrandingModal />

        {showLabTypeGate ? (
          <div className="relative z-[1] flex min-h-[calc(100vh-72px)] items-center justify-center px-6 py-12">
            <div className="w-full max-w-xl">
              <StageBar current="mode" className="mb-10" />
              <Eyebrow>Lab manual generator</Eyebrow>
              <h1 className="mt-3 font-display text-ldTitle font-bold text-ld-text">
                What kind of practical are you generating?
              </h1>
              <p className="mt-3 max-w-md text-ld13 leading-relaxed text-ld-text2">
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

        <div className="relative z-[1] mx-auto max-w-6xl px-6 py-12 md:py-16">
          {/* Persistent chrome: stage bar, lab-type tabs, SINGLE/BULK switch.
              Replaces PracticalStepper's pill row here. Every callback maps
              onto a state setter this page already had, so the underlying
              flow is unchanged — this only adds entry points into it.

              Switching to BULK deliberately leaves bulkMethod null, which
              routes through the existing method picker rather than guessing
              an input method on the user's behalf. */}
          {showBulkApp || showSingleApp ? (
            <GeneratorChrome
              step={appStep}
              labType={labType}
              onLabTypeChange={setLabType}
              mode={showBulkApp ? "multiple" : "single"}
              onModeChange={(next) => {
                if (next === "single") {
                  setEntryChoice("single");
                  setBulkMethod(null);
                } else {
                  setEntryChoice("multiple");
                  setBulkMethod(null);
                }
              }}
            />
          ) : null}

          {/* Bulk: input editors left, queue right. Same split as the single
              flow, and the same rule — the queue is a sibling that only READS
              hook state, so the paste/upload/one-by-one editors, the 20-item
              server cap, the inter-request pause, 429 backoff, retry, cancel
              and the draft restore are all untouched.

              The queue moves ABOVE the editors below lg rather than being
              hidden: unlike the single flow's preview it is real progress
              information, and hiding it on a phone would hide the only
              feedback a long run has. */}
          {showBulkApp && bulkMethod ? (
            <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.78fr)] lg:gap-14">
              <div className="order-2 min-w-0 lg:order-1">
                {labType === "programming" ? (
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
                ) : (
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
                )}
              </div>

              <aside className="order-1 min-w-0 lg:order-2">
                <div className="lg:sticky lg:top-6">
                  {/* Normalised here rather than inside BulkQueue: the two
                      flows label an item differently (`aim` vs `title`) and
                      carry different result types, and the queue has no
                      business knowing which produced its rows. */}
                  <BulkQueue
                    items={
                      labType === "programming"
                        ? bulk.bulkPracticalsList.map((p) => ({
                            number: p.number,
                            label: p.aim
                          }))
                        : generalBulk.bulkPracticalsList.map((p) => ({
                            number: p.number,
                            label: p.title
                          }))
                    }
                    progress={
                      labType === "programming" ? bulk.bulkProgress : generalBulk.bulkProgress
                    }
                    doneNumbers={
                      new Set(
                        (labType === "programming"
                          ? bulk.bulkResults
                          : generalBulk.bulkResults
                        )?.map((r) => r.practicalNumber) ?? []
                      )
                    }
                    failedNumbers={
                      new Set(
                        (labType === "programming"
                          ? bulk.failedItems
                          : generalBulk.failedItems
                        ).map((f) => f.number)
                      )
                    }
                    generating={
                      labType === "programming"
                        ? bulk.bulkGenerating
                        : generalBulk.bulkGenerating
                    }
                  />
                </div>
              </aside>
            </div>
          ) : null}

          {/* Two-column split: form left, live preview right. The preview is a
              sticky sibling rather than something the forms render, so their
              internals — validation, rate-limit handling, screenshot slots,
              export flow — are untouched by this layout.

              Single column below lg: the preview is illustrative, and at that
              width it would push the form's actions off-screen. */}
          {showSingleApp ? (
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:gap-14">
              <div className="min-w-0">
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
              </div>

              <aside className="hidden min-w-0 lg:block">
                <div className="sticky top-6">
                  <GeneratorPreview
                    labType={labType}
                    subject={labType === "programming" ? singleForm.subject : generalForm.subject}
                    practicalNumber={
                      labType === "programming"
                        ? singleForm.practicalNumber
                        : generalForm.practicalNumber
                    }
                    aim={labType === "programming" ? singleForm.aim : generalForm.aim}
                    loading={labType === "programming" ? singleForm.loading : generalForm.loading}
                    hasResult={Boolean(
                      labType === "programming" ? singleForm.result : generalForm.result
                    )}
                  />
                </div>
              </aside>
            </div>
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
