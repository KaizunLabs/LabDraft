"use client";

import { Suspense, useEffect, useRef, useState } from "react";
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
import type { PracticalStep } from "@/components/ui/stage-map";
import PracticalWelcomeModal from "@/components/PracticalWelcomeModal";
import { useBulkGeneralPracticalGeneration } from "@/hooks/useBulkGeneralPracticalGeneration";
import { useBulkPracticalGeneration, type BulkInputMethod } from "@/hooks/useBulkPracticalGeneration";
import { useGeneralPracticalForm } from "@/hooks/useGeneralPracticalForm";
import { useSinglePracticalForm } from "@/hooks/useSinglePracticalForm";
import { useFlipShift } from "@/hooks/useFlipShift";
import { readPracticalDeepLink } from "@/lib/deep-link";
import type { PracticalLabType } from "@/lib/lab-types";
import { clearLegacyGeneratedResultDrafts } from "@/lib/generation-result-context";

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
  const linkedLabType: PracticalLabType | null = link.labType;

  // Step 1 (Mode): Programming Lab vs General Practical Lab — chosen before
  // anything else, via the labTypeChosen gate below. Step 2 (Single/Multiple)
  // is entryChoice, scoped to whichever type was picked in step 1. The two
  // steps are independent: changing labType later (the in-app tab switcher)
  // doesn't touch entryChoice, and going back from step 2 doesn't re-ask step 1.
  const [labTypeChosen, setLabTypeChosen] = useState(Boolean(linkedLabType));
  const [labType, setLabType] = useState<PracticalLabType>(linkedLabType ?? "programming");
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
  const linkedProgrammingSubject =
    linkedLabType === "programming" ? link.programmingSubject ?? undefined : undefined;
  const linkedGeneral = linkedLabType === "general" ? link.general ?? undefined : undefined;

  const singleForm = useSinglePracticalForm({
    language: linkedLanguage,
    subject: linkedProgrammingSubject
  });
  const generalForm = useGeneralPracticalForm(linkedGeneral);
  const bulk = useBulkPracticalGeneration(bulkMethod, {
    language: linkedLanguage,
    subject: linkedProgrammingSubject
  });
  const generalBulk = useBulkGeneralPracticalGeneration(bulkMethod, linkedGeneral);

  useEffect(() => {
    clearLegacyGeneratedResultDrafts();
  }, []);

  function clearAllGeneratedOutput() {
    singleForm.resetOutput();
    generalForm.resetOutput();
    bulk.resetOutput();
    generalBulk.resetOutput();
  }

  function chooseLabType(next: PracticalLabType) {
    if (labTypeChosen && next !== labType) clearAllGeneratedOutput();
    setLabType(next);
    setLabTypeChosen(true);
  }

  // Sidebar navigation between "Engineering Lab Manual" (?type=programming) and
  // "General Lab Manual" (?type=general) only changes the query string. The
  // App Router does NOT remount this route for a query-only navigation, so the
  // state above — seeded from useSearchParams as INITIAL values only — never
  // re-derived, and the generator kept its previous lab type (the user had to
  // return home to switch). This syncs labType when the URL's `type` actually
  // changes.
  //
  // Keyed on the parsed `linkedLabType` (a plain "programming"|"general"|null
  // string), so it fires only on a real change of the param:
  //   - On mount it is a no-op — labType already equals linkedLabType.
  //   - The in-app tab switcher (GeneratorChrome → setLabType) does not touch
  //     the URL, so linkedLabType is unchanged and this never fights it.
  //   - It only swaps which already-mounted form renders; both form hooks stay
  //     mounted, so no in-progress form state is discarded (see the deliberate
  //     always-mounted design of singleForm/generalForm/bulk/generalBulk).
  // A `type`-less navigation (linkedLabType === null) is ignored, preserving
  // whatever the user had — deep links without a type never reset the flow.
  useEffect(() => {
    if (linkedLabType && linkedLabType !== labType) {
      clearAllGeneratedOutput();
      setLabType(linkedLabType);
      setLabTypeChosen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedLabType]);

  // The single flow's preview exists only once the user has actually started a
  // generation — see the note at its render site. Derived from the SAME hook
  // state the form already exposes, so nothing about form state moves here.
  const activeSingleForm = labType === "programming" ? singleForm : generalForm;
  const singlePreviewVisible = activeSingleForm.loading || Boolean(activeSingleForm.result);

  // Plays the form's centred -> left-column move as a composited transform.
  const singleFormRef = useRef<HTMLDivElement>(null);
  useFlipShift(singleFormRef, singlePreviewVisible);

  // Bulk gets the SAME deferred-panel rule and the SAME transition. The queue
  // is real progress information, so unlike the single flow's preview it stays
  // once a run has happened — but showing it before the first Generate meant a
  // permanently empty panel and a left-aligned form with a dead right gutter,
  // which is exactly what the single flow was fixed for.
  //
  const activeBulk = labType === "programming" ? bulk : generalBulk;
  const bulkQueueVisible = activeBulk.bulkGenerating || activeBulk.batchManifest.length > 0;

  const bulkFormRef = useRef<HTMLDivElement>(null);
  useFlipShift(bulkFormRef, bulkQueueVisible);

  const showLabTypeGate = !labTypeChosen;
  const showWelcome = labTypeChosen && entryChoice === null;
  const showBulkMethodPicker = entryChoice === "multiple" && bulkMethod === null;
  const showSingleApp = entryChoice === "single";
  const showBulkApp = entryChoice === "multiple" && bulkMethod !== null;

  // Drives the StageBar inside the single/bulk app container below — the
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
        className={`page-fade-in relative min-h-screen bg-transparent text-ld-text${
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
              Every callback maps
              onto a state setter this page already had, so the underlying
              flow is unchanged — this only adds entry points into it.

              Switching to BULK deliberately leaves bulkMethod null, which
              routes through the existing method picker rather than guessing
              an input method on the user's behalf. */}
          {showBulkApp || showSingleApp ? (
            <GeneratorChrome
              step={appStep}
              labType={labType}
              onLabTypeChange={chooseLabType}
              mode={showBulkApp ? "multiple" : "single"}
              onModeChange={(next) => {
                clearAllGeneratedOutput();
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
              server cap, inter-request pause, 429 backoff, retry, cancel, and
              session-scoped result ownership all remain in the hooks.

              The queue moves ABOVE the editors below lg rather than being
              hidden: unlike the single flow's preview it is real progress
              information, and hiding it on a phone would hide the only
              feedback a long run has. */}
          {showBulkApp && bulkMethod ? (
            <div
              className={
                bulkQueueVisible
                  ? "flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,46rem)_minmax(0,1fr)] lg:gap-14"
                  : ""
              }
            >
              <div
                ref={bulkFormRef}
                className={`min-w-0${
                  bulkQueueVisible ? " order-2 lg:order-1" : " mx-auto w-full max-w-[46rem]"
                }`}
              >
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

              {bulkQueueVisible ? (
              <aside className="order-1 min-w-0 animate-labdraft-fade-up lg:order-2">
                <div className="lg:sticky lg:top-6">
                  {/* Normalised here rather than inside BulkQueue: the two
                      flows label an item differently (`aim` vs `title`) and
                      carry different result types, and the queue has no
                      business knowing which produced its rows. */}
                  <BulkQueue
                    items={
                      labType === "programming"
                        ? bulk.batchManifest.length > 0
                          ? bulk.batchManifest.map((p) => ({ number: p.practicalNumber, label: p.originalTitleOrAim }))
                          : bulk.bulkPracticalsList.map((p) => ({ number: p.number, label: p.aim }))
                        : generalBulk.batchManifest.length > 0
                          ? generalBulk.batchManifest.map((p) => ({ number: p.practicalNumber, label: p.originalTitleOrAim }))
                          : generalBulk.bulkPracticalsList.map((p) => ({ number: p.number, label: p.title }))
                    }
                    progress={
                      labType === "programming" ? bulk.bulkProgress : generalBulk.bulkProgress
                    }
                    doneNumbers={
                      new Set(
                        (labType === "programming" ? bulk.batchManifest : generalBulk.batchManifest)
                          .filter((item) => item.status === "generated" || item.status === "manual")
                          .map((item) => item.practicalNumber)
                      )
                    }
                    failedNumbers={
                      new Set(
                        (labType === "programming" ? bulk.batchManifest : generalBulk.batchManifest)
                          .filter((item) => item.status === "failed")
                          .map((item) => item.practicalNumber)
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
              ) : null}
            </div>
          ) : null}

          {/* FORM-FIRST until the user actually generates.

              Before Generate there is no preview column at all: the form is
              centred and owns the page. A permanent two-column split with a
              skeleton document on the right showed the user a dead panel
              illustrating content that does not exist yet, which is both noise
              and a small lie about what the app is doing.

              The preview column appears the moment a request is in flight
              (`loading`) and stays once there is a result, so it only ever
              shows a document that is genuinely being — or has been — written.

              Both states cap the form at the SAME max-w-2xl (42rem, which is
              also the first grid track), so the form's WIDTH never changes
              across the switch and only its x position does. That is what lets
              the transition be a pure translate — see useFlipShift. */}
          {showSingleApp ? (
            <div
              className={
                singlePreviewVisible
                  ? "grid gap-10 lg:grid-cols-[minmax(0,46rem)_minmax(0,1fr)] lg:gap-14"
                  : ""
              }
            >
              <div
                ref={singleFormRef}
                className={`min-w-0${singlePreviewVisible ? "" : " mx-auto w-full max-w-[46rem]"}`}
              >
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

              {/* Hidden below lg in the visible state as before: at that width
                  a second column would push the form's actions off-screen. */}
              {singlePreviewVisible ? (
                <aside className="hidden min-w-0 animate-labdraft-fade-up lg:block">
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
              ) : null}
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
