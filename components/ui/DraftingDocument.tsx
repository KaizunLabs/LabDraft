"use client";

import { useEffect, useState } from "react";
import Eyebrow from "@/components/ui/Eyebrow";

/**
 * The hero's centrepiece: a lab manual drafting itself.
 *
 * The whole drafting sequence is CSS: each line is
 * uncovered by a paper-coloured shutter scaling from scaleX(1) to scaleX(0)
 * with transform-origin: right, so text appears left-to-right as if written.
 * Transform and opacity only, nothing that touches layout.
 *
 * Timing lives in globals.css (`.dd-*`), one keyframe per line over a shared
 * 18s drafting cycle. The examples share that clock; a mount-time random
 * offset varies the first subject without adding a timer or reshuffling the
 * document during the session.
 *
 * Timeline, in seconds from cycle start:
 *   0.4  department        2.4  AIM label        5.1  ALGORITHM label
 *   0.8  course · PR. 04   2.7  AIM body         5.4  steps 1-4
 *   1.1  rule              3.6  THEORY label     6.9  CODE label
 *   1.5  title             3.9  THEORY body      7.2  code lines
 *   ...  9.15 last line lands, caret starts blinking
 *   15.8 document complete and held, then fades; reset happens unseen.
 *
 * The set spans programming, data, security, AI and image processing so the
 * illustration reflects the breadth of the actual subject catalog.
 */

/** One revealable line. `slot` selects its keyframe window. */
function Line({
  slot,
  className = "",
  code = false,
  children
}: {
  slot: string;
  className?: string;
  code?: boolean;
  /** Optional: the header rule is a revealable line with no text. */
  children?: React.ReactNode;
}) {
  return (
    <span className={`dd-rv dd-${slot} ${code ? "dd-rv-code" : ""} block ${className}`}>
      {children}
    </span>
  );
}

/* Syntax colours come from existing tokens only — the sage accent for
   keywords, the code foreground for identifiers, the faint tier for
   punctuation and comments. No new palette is introduced for this. */
const KW = "text-ld-accent";
const DIM = "text-ld-rdFaint";

type DraftingExample = {
  department: string;
  course: string;
  practical: string;
  title: readonly [string, string];
  aim: readonly [string, string];
  theory: readonly [string, string, string];
  algorithm: readonly [string, string, string, string];
  code: readonly React.ReactNode[];
};

const EXAMPLES: readonly DraftingExample[] = [
  {
    department: "Department of Computer Engineering",
    course: "Data Structures — Lab Manual",
    practical: "CS-301 · PR. 04",
    title: ["Implement a binary search tree and", "traverse it in-order."],
    aim: [
      "To construct a binary search tree from a set of integer keys",
      "and print them in ascending order using in-order traversal."
    ],
    theory: [
      "A binary search tree is a rooted tree in which every node's",
      "left subtree holds smaller keys and its right subtree larger.",
      "The invariant holds at every node, so an in-order walk sorts."
    ],
    algorithm: [
      "1. Start with an empty root pointer.",
      "2. For each key, descend left if smaller, right if larger.",
      "3. Insert at the first empty position reached.",
      "4. Traverse: left subtree, node, right subtree."
    ],
    code: [
      <><span className={KW}>class</span> Node<span className={DIM}>:</span></>,
      <>{"    "}<span className={KW}>def</span> __init__<span className={DIM}>(</span>self, key<span className={DIM}>):</span></>,
      <>{"        "}self.key <span className={DIM}>=</span> key</>,
      <>{"        "}self.left <span className={DIM}>=</span> self.right <span className={DIM}>=</span> <span className={KW}>None</span></>,
      <><span className={KW}>def</span> insert<span className={DIM}>(</span>root, key<span className={DIM}>):</span></>,
      <>{"    "}<span className={KW}>if</span> root <span className={KW}>is None</span><span className={DIM}>:</span> <span className={KW}>return</span> Node<span className={DIM}>(</span>key<span className={DIM}>)</span></>,
      <>{"    "}<span className={KW}>return</span> root</>
    ]
  },
  {
    department: "Department of Data Science",
    course: "Data Analytics — Lab Manual",
    practical: "DA-204 · PR. 03",
    title: ["Clean a sales dataset and", "summarize its monthly trends."],
    aim: [
      "To prepare a raw sales dataset for analysis and calculate",
      "monthly revenue totals with percentage growth between periods."
    ],
    theory: [
      "Data cleaning removes missing or inconsistent observations before",
      "aggregation. Grouped summaries reveal patterns across time, while",
      "percentage change makes growth comparable between adjacent periods."
    ],
    algorithm: [
      "1. Load the source dataset into a data frame.",
      "2. Remove rows with incomplete required values.",
      "3. Group revenue by month and compute the totals.",
      "4. Calculate and display month-over-month growth."
    ],
    code: [
      <><span className={KW}>import</span> pandas <span className={KW}>as</span> pd</>,
      <>data <span className={DIM}>=</span> pd.read_csv<span className={DIM}>(</span><span className={KW}>&quot;sales.csv&quot;</span><span className={DIM}>)</span></>,
      <>data <span className={DIM}>=</span> data.dropna<span className={DIM}>()</span></>,
      <>monthly <span className={DIM}>=</span> data.groupby<span className={DIM}>(</span><span className={KW}>&quot;month&quot;</span><span className={DIM}>)</span></>,
      <>revenue <span className={DIM}>=</span> monthly<span className={DIM}>[</span><span className={KW}>&quot;revenue&quot;</span><span className={DIM}>]</span>.sum<span className={DIM}>()</span></>,
      <>growth <span className={DIM}>=</span> revenue.pct_change<span className={DIM}>()</span></>,
      <>print<span className={DIM}>(</span>growth<span className={DIM}>)</span></>
    ]
  },
  {
    department: "Department of Cybersecurity",
    course: "Network Security — Lab Manual",
    practical: "CY-302 · PR. 07",
    title: ["Analyze network traffic and", "identify suspicious source activity."],
    aim: [
      "To summarize packet-source frequency from a network capture",
      "and flag hosts that exceed a defined traffic threshold."
    ],
    theory: [
      "Traffic analysis groups packets into measurable communication",
      "patterns. Unusually frequent sources can indicate scanning, denial",
      "of service attempts, or a misconfigured application on the network."
    ],
    algorithm: [
      "1. Read the captured packet source addresses.",
      "2. Count how many packets originated from each source.",
      "3. Compare every count with the alert threshold.",
      "4. Report sources whose frequency exceeds the limit."
    ],
    code: [
      <><span className={KW}>from</span> collections <span className={KW}>import</span> Counter</>,
      <><span className={KW}>def</span> flag_sources<span className={DIM}>(</span>packets<span className={DIM}>):</span></>,
      <>{"    "}sources <span className={DIM}>=</span> Counter<span className={DIM}>(</span></>,
      <>{"        "}packet<span className={DIM}>[</span><span className={KW}>&quot;src&quot;</span><span className={DIM}>]</span> <span className={KW}>for</span> packet <span className={KW}>in</span> packets<span className={DIM}>)</span></>,
      <>{"    "}<span className={KW}>return</span> <span className={DIM}>[</span>source <span className={KW}>for</span> source, hits</>,
      <>{"        "}<span className={KW}>in</span> sources.items<span className={DIM}>()</span> <span className={KW}>if</span> hits <span className={DIM}>&gt;</span> <span className={KW}>100</span><span className={DIM}>]</span></>,
      <>print<span className={DIM}>(</span>flag_sources<span className={DIM}>(</span>packets<span className={DIM}>))</span></>
    ]
  },
  {
    department: "Department of Artificial Intelligence",
    course: "Machine Learning — Lab Manual",
    practical: "AI-305 · PR. 06",
    title: ["Train a decision-tree classifier and", "evaluate its prediction accuracy."],
    aim: [
      "To train a supervised classification model on labelled data",
      "and measure its predictive accuracy on an unseen test split."
    ],
    theory: [
      "A decision tree learns a hierarchy of feature-based rules from",
      "labelled examples. Evaluation on held-out data estimates whether",
      "those rules generalize beyond the observations used for training."
    ],
    algorithm: [
      "1. Divide the labelled observations into train and test sets.",
      "2. Initialize a depth-limited decision-tree classifier.",
      "3. Fit the model using the training features and labels.",
      "4. Predict the test labels and report the accuracy."
    ],
    code: [
      <><span className={KW}>from</span> sklearn.tree <span className={KW}>import</span> DecisionTreeClassifier</>,
      <>model <span className={DIM}>=</span> DecisionTreeClassifier<span className={DIM}>(</span></>,
      <>{"    "}max_depth<span className={DIM}>=</span><span className={KW}>4</span><span className={DIM}>)</span></>,
      <>model.fit<span className={DIM}>(</span>x_train, y_train<span className={DIM}>)</span></>,
      <>predictions <span className={DIM}>=</span> model.predict<span className={DIM}>(</span>x_test<span className={DIM}>)</span></>,
      <>score <span className={DIM}>=</span> model.score<span className={DIM}>(</span>x_test, y_test<span className={DIM}>)</span></>,
      <>print<span className={DIM}>(</span><span className={KW}>f&quot;Accuracy: &#123;score:.2%&#125;&quot;</span><span className={DIM}>)</span></>
    ]
  },
  {
    department: "Department of Computer Engineering",
    course: "Java Programming — Lab Manual",
    practical: "CS-205 · PR. 05",
    title: ["Build an interactive calculator with", "validated user input."],
    aim: [
      "To accept operands and an operator from the user, validate each",
      "choice, and display the calculated result in a repeatable menu."
    ],
    theory: [
      "Interactive programs separate input, validation and calculation so",
      "invalid values can be handled without terminating the application.",
      "A menu loop lets the user perform several operations in one session."
    ],
    algorithm: [
      "1. Display the operation menu and read the user's choice.",
      "2. Read and validate the two numeric operands.",
      "3. Compute the selected operation and handle division by zero.",
      "4. Print the result and repeat until the user exits."
    ],
    code: [
      <><span className={KW}>Scanner</span> in <span className={DIM}>=</span> <span className={KW}>new</span> Scanner<span className={DIM}>(</span>System.in<span className={DIM}>);</span></>,
      <><span className={KW}>boolean</span> running <span className={DIM}>=</span> <span className={KW}>true</span><span className={DIM}>;</span></>,
      <><span className={KW}>while</span> <span className={DIM}>(</span>running<span className={DIM}>)</span> <span className={DIM}>{"{"}</span></>,
      <>{"    "}System.out.print<span className={DIM}>(</span><span className={KW}>&quot;Choose +, -, *, / or q: &quot;</span><span className={DIM}>);</span></>,
      <>{"    "}String choice <span className={DIM}>=</span> in.next<span className={DIM}>();</span></>,
      <>{"    "}<span className={KW}>if</span> <span className={DIM}>(</span>choice.equals<span className={DIM}>(</span><span className={KW}>&quot;q&quot;</span><span className={DIM}>))</span> <span className={KW}>break</span><span className={DIM}>;</span></>,
      <>{"    "}System.out.println<span className={DIM}>(</span>calculate<span className={DIM}>(</span>choice, in<span className={DIM}>));</span></>
    ]
  },
  {
    department: "Department of Computer Engineering",
    course: "Digital Image Processing — Lab Manual",
    practical: "CS-412 · PR. 02",
    title: ["Enhance a grayscale image using", "histogram equalization."],
    aim: [
      "To improve image contrast by redistributing grayscale intensity",
      "values and compare the original and enhanced histograms."
    ],
    theory: [
      "Histogram equalization maps pixel intensities through the cumulative",
      "distribution function. The transformed values use more of the available",
      "range, which can reveal detail in low-contrast regions of an image."
    ],
    algorithm: [
      "1. Load the image and convert it to grayscale.",
      "2. Calculate its intensity histogram and cumulative distribution.",
      "3. Normalize the distribution and remap every pixel value.",
      "4. Display the original and enhanced images for comparison."
    ],
    code: [
      <><span className={KW}>import</span> cv2</>,
      <><span className={KW}>import</span> matplotlib.pyplot <span className={KW}>as</span> plt</>,
      <>image <span className={DIM}>=</span> cv2.imread<span className={DIM}>(</span><span className={KW}>&quot;sample.png&quot;</span><span className={DIM}>,</span> <span className={KW}>0</span><span className={DIM}>)</span></>,
      <>enhanced <span className={DIM}>=</span> cv2.equalizeHist<span className={DIM}>(</span>image<span className={DIM}>)</span></>,
      <>plt.subplot<span className={DIM}>(</span><span className={KW}>1</span><span className={DIM}>,</span> <span className={KW}>2</span><span className={DIM}>,</span> <span className={KW}>1</span><span className={DIM}>)</span></>,
      <>plt.imshow<span className={DIM}>(</span>image, cmap<span className={DIM}>=</span><span className={KW}>&quot;gray&quot;</span><span className={DIM}>)</span></>,
      <>plt.imshow<span className={DIM}>(</span>enhanced, cmap<span className={DIM}>=</span><span className={KW}>&quot;gray&quot;</span><span className={DIM}>)</span></>
    ]
  }
];

const CODE_SLOTS = ["c1", "c2", "c3", "c4", "c5", "c6", "c7"] as const;

function DocumentPage({ example, index }: { example: DraftingExample; index: number }) {
  return (
    <div
      className="dd-page min-w-0"
      style={{ ["--dd-page-delay" as string]: `${index * 18}s` }}
    >
      <div className="dd-doc overflow-hidden rounded-ldMd bg-ld-paper p-6 shadow-ldSoft sm:p-8">
        <Line slot="dept" className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperMuted">
          {example.department}
        </Line>

        <div className="mt-1 flex items-baseline justify-between gap-4">
          <Line slot="course" className="font-display text-ld15 font-bold text-ld-paperInk">
            {example.course}
          </Line>
          <Line slot="prno" className="shrink-0 font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperMuted">
            {example.practical}
          </Line>
        </div>

        <Line slot="rule" className="mt-3 h-px w-full bg-ld-paperRule/20" />

        <h3 className="mt-5 font-display text-lg font-bold leading-snug text-ld-paperInk">
          <Line slot="t1">{example.title[0]}</Line>
          <Line slot="t2">{example.title[1]}</Line>
        </h3>

        <div className="mt-5">
          <Line slot="aimL" className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel">Aim</Line>
          <p className="mt-1.5 text-ld12 leading-relaxed text-ld-paperBody">
            <Line slot="aim1">{example.aim[0]}</Line>
            <Line slot="aim2">{example.aim[1]}</Line>
          </p>
        </div>

        <div className="mt-4">
          <Line slot="thL" className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel">Theory</Line>
          <p className="mt-1.5 text-ld12 leading-relaxed text-ld-paperBody">
            <Line slot="th1">{example.theory[0]}</Line>
            <Line slot="th2">{example.theory[1]}</Line>
            <Line slot="th3">{example.theory[2]}</Line>
          </p>
        </div>

        <div className="mt-4">
          <Line slot="alL" className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel">Algorithm</Line>
          <ol className="mt-1.5 space-y-0.5 text-ld12 leading-relaxed text-ld-paperBody">
            {example.algorithm.map((step, stepIndex) => (
              <li key={step}><Line slot={`al${stepIndex + 1}`}>{step}</Line></li>
            ))}
          </ol>
        </div>

        <div className="mt-4">
          <Line slot="cdL" className="font-mono text-ld10 uppercase tracking-ldEyebrow text-ld-paperLabel">Code</Line>
          <pre className="mt-1.5 overflow-hidden rounded-ldXs bg-ld-codeBg p-3 font-mono text-ld10 leading-relaxed text-ld-codeFg">
            {CODE_SLOTS.map((slot, codeIndex) => (
              <Line key={slot} slot={slot} code>
                {example.code[codeIndex]}
                {codeIndex === CODE_SLOTS.length - 1 ? (
                  <span className="dd-caret ml-1 inline-block align-middle">
                    <span className="inline-block h-3 w-[6px] bg-ld-codeFg" />
                  </span>
                ) : null}
              </Line>
            ))}
          </pre>
        </div>
      </div>
    </div>
  );
}

export default function DraftingDocument({ className = "" }: { className?: string }) {
  const [startIndex, setStartIndex] = useState(0);

  useEffect(() => {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    setStartIndex(random[0] % EXAMPLES.length);
  }, []);

  return (
    <div
      className={`min-w-0 ${className}`}
      style={{
        ["--dd-cycle" as string]: "18s",
        ["--dd-rotation-cycle" as string]: String(EXAMPLES.length * 18) + "s"
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-4">
        <Eyebrow tone="accent" className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 animate-btn-pulse rounded-ldPill bg-ld-accent"
          />
          Drafting
        </Eyebrow>
        <Eyebrow>practical_preview.pdf</Eyebrow>
      </div>

      {/* aria-hidden: this is a decorative illustration of the product, and a
          screen reader announcing a fake lab manual would be noise. The real
          value proposition is in the hero copy beside it. */}
      <div aria-hidden="true" className="dd-rotator grid min-w-0">
        {EXAMPLES.map((example, index) => (
          <DocumentPage
            key={example.practical}
            example={example}
            index={(index - startIndex + EXAMPLES.length) % EXAMPLES.length}
          />
        ))}
      </div>
    </div>
  );
}
