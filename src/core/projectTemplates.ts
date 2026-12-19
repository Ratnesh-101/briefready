import { PROJECT_KIND_LABELS, type ProjectKind } from "./projectKind";
import type { Decision } from "./verifier";

export type ChecklistDecisionSpec = {
  decision: Decision;
  title: string;
};

export type TemplateQuestionSpec = {
  question: string;
  options: string[];
  briefLabel: string;
  briefValues: Record<string, string>;
};

export type EstimateItemSpec = {
  decision: Decision;
  label: string;
  minDays: number;
  maxDays: number;
};

export type EstimateModel = {
  hasRates: boolean;
  items: EstimateItemSpec[];
};

export type ProjectTemplate = {
  kind: ProjectKind;
  label: string;
  checklistDecisions: ChecklistDecisionSpec[];
  questionPriority: Decision[];
  questions: Partial<Record<Decision, TemplateQuestionSpec>>;
  estimateModel: EstimateModel;
};

const DESIGN_STYLE_QUESTION: TemplateQuestionSpec = {
  question: "What look and feel do you want?",
  options: [
    "Modern and minimal",
    "Warm and classic",
    "Bold and colourful",
    "I will share examples",
  ],
  briefLabel: "Design style",
  briefValues: {
    "Modern and minimal": "modern and minimal",
    "Warm and classic": "warm and classic",
    "Bold and colourful": "bold and colourful",
    "I will share examples": "client will share examples",
  },
};

const MAINTENANCE_QUESTION: TemplateQuestionSpec = {
  question: "Support after launch?",
  options: ["Not needed", "1 month included", "Monthly plan"],
  briefLabel: "Maintenance",
  briefValues: {
    "Not needed": "not needed",
    "1 month included": "1 month included",
    "Monthly plan": "monthly plan",
  },
};

const SHARED_QUESTIONS: Record<
  "budget" | "revisions" | "payment_terms" | "deadline",
  TemplateQuestionSpec
> = {
  budget: {
    question: "What budget range?",
    options: ["under ₹10k", "₹10–20k", "₹20–40k", "above ₹40k"],
    briefLabel: "Budget",
    briefValues: {
      "under ₹10k": "under ₹10k",
      "₹10–20k": "₹10–20k",
      "₹20–40k": "₹20–40k",
      "above ₹40k": "above ₹40k",
    },
  },
  revisions: {
    question: "How many rounds of changes?",
    options: ["1", "2", "3 or more"],
    briefLabel: "Revisions",
    briefValues: {
      "1": "1 round",
      "2": "2 rounds",
      "3 or more": "3 or more rounds",
    },
  },
  payment_terms: {
    question: "How would you like to pay?",
    options: [
      "50% advance, 50% on delivery",
      "100% on delivery",
      "Milestones",
      "Other",
    ],
    briefLabel: "Payment terms",
    briefValues: {
      "50% advance, 50% on delivery": "50% advance, 50% on delivery",
      "100% on delivery": "100% on delivery",
      Milestones: "by milestones",
      Other: "other arrangement, to be confirmed",
    },
  },
  deadline: {
    question: "What date do you need it by?",
    options: [],
    briefLabel: "",
    briefValues: {},
  },
};

export const PROJECT_TEMPLATES: Record<ProjectKind, ProjectTemplate> = {
  website: {
    kind: "website",
    label: PROJECT_KIND_LABELS.website,
    checklistDecisions: [
      { decision: "pages", title: "Pages / size" },
      { decision: "features", title: "Features (e.g. orders, payments)" },
      { decision: "deadline", title: "Deadline" },
      { decision: "budget", title: "Budget" },
      { decision: "content_provider", title: "Who provides the content" },
      { decision: "revisions", title: "Rounds of revisions" },
      { decision: "hosting_domain", title: "Hosting and domain" },
      { decision: "maintenance", title: "Maintenance after launch" },
      { decision: "payment_terms", title: "Payment terms" },
      { decision: "design_style", title: "Design style" },
    ],
    questionPriority: [
      "pages",
      "features",
      "content_provider",
      "budget",
      "revisions",
      "payment_terms",
      "hosting_domain",
      "maintenance",
      "deadline",
      "design_style",
    ],
    questions: {
      pages: {
        question: "How many pages?",
        options: ["1–2", "3–5", "6–8", "More"],
        briefLabel: "Pages",
        briefValues: {
          "1–2": "1–2",
          "3–5": "3–5",
          "6–8": "6–8",
          More: "more than 8",
        },
      },
      features: {
        question: "How should people order or pay?",
        options: [
          "WhatsApp button",
          "Order request form",
          "Online payment",
          "Other",
        ],
        briefLabel: "Ordering",
        briefValues: {
          "WhatsApp button": "WhatsApp button",
          "Order request form": "order request form",
          "Online payment": "online payment",
          Other: "other method, to be confirmed",
        },
      },
      content_provider: {
        question: "Who will provide the text and photos?",
        options: ["You'll send them", "I write them", "A mix"],
        briefLabel: "Content",
        briefValues: {
          "You'll send them": "client provides text and photos",
          "I write them": "written by the freelancer",
          "A mix": "shared between client and freelancer",
        },
      },
      hosting_domain: {
        question: "Hosting and domain?",
        options: ["I already have them", "Please set them up"],
        briefLabel: "Hosting and domain",
        briefValues: {
          "I already have them": "client already has them",
          "Please set them up": "freelancer sets them up",
        },
      },
      maintenance: {
        question: "Support after launch?",
        options: ["Not needed", "1 month included", "Monthly plan"],
        briefLabel: "Maintenance",
        briefValues: {
          "Not needed": "not needed",
          "1 month included": "1 month included",
          "Monthly plan": "monthly plan",
        },
      },
      ...SHARED_QUESTIONS,
      design_style: DESIGN_STYLE_QUESTION,
    },
    estimateModel: {
      hasRates: true,
      items: [
        { decision: "pages", label: "Pages & setup", minDays: 1, maxDays: 6 },
        { decision: "features", label: "Ordering / features", minDays: 0, maxDays: 4 },
        { decision: "content_provider", label: "Content preparation", minDays: 0, maxDays: 2 },
        { decision: "hosting_domain", label: "Hosting & domain setup", minDays: 0, maxDays: 0.5 },
      ],
    },
  },

  web_app: {
    kind: "web_app",
    label: PROJECT_KIND_LABELS.web_app,
    checklistDecisions: [
      { decision: "scope", title: "Modules & workflows" },
      { decision: "platform", title: "Browsers & devices" },
      { decision: "deadline", title: "Target launch date" },
      { decision: "budget", title: "Budget" },
      { decision: "revisions", title: "Rounds of revisions" },
      { decision: "maintenance", title: "Ongoing support & maintenance" },
      { decision: "payment_terms", title: "Payment terms" },
      { decision: "design_style", title: "UI & design style" },
    ],
    questionPriority: [
      "scope",
      "budget",
      "platform",
      "deadline",
      "revisions",
      "payment_terms",
      "maintenance",
      "design_style",
    ],
    questions: {
      scope: {
        question: "Which modules do you need?",
        options: [
          "Core modules only",
          "Core modules plus admin panel",
          "The full list as described",
        ],
        briefLabel: "Scope",
        briefValues: {
          "Core modules only": "core modules only",
          "Core modules plus admin panel": "core modules plus admin panel",
          "The full list as described": "full list as described",
        },
      },
      platform: {
        question: "Which platforms do you need?",
        options: ["Desktop browser only", "Mobile too", "Desktop and mobile"],
        briefLabel: "Platforms or formats",
        briefValues: {
          "Desktop browser only": "desktop browser only",
          "Mobile too": "mobile too",
          "Desktop and mobile": "desktop and mobile",
        },
      },
      ...SHARED_QUESTIONS,
      maintenance: MAINTENANCE_QUESTION,
      design_style: DESIGN_STYLE_QUESTION,
    },
    estimateModel: {
      hasRates: false,
      items: [
        { decision: "scope", label: "Core modules, API & auth", minDays: 3, maxDays: 12 },
        { decision: "platform", label: "Responsive & browser coverage", minDays: 1, maxDays: 3 },
        { decision: "revisions", label: "QA & revision rounds", minDays: 1, maxDays: 3 },
      ],
    },
  },

  mobile_app: {
    kind: "mobile_app",
    label: PROJECT_KIND_LABELS.mobile_app,
    checklistDecisions: [
      { decision: "platform", title: "Target platforms (Android / iOS)" },
      { decision: "scope", title: "App screens & backend scope" },
      { decision: "deadline", title: "Store launch deadline" },
      { decision: "budget", title: "Budget" },
      { decision: "revisions", title: "Rounds of revisions" },
      { decision: "maintenance", title: "App updates & support" },
      { decision: "payment_terms", title: "Payment terms" },
      { decision: "design_style", title: "App look & feel" },
    ],
    questionPriority: [
      "platform",
      "scope",
      "budget",
      "revisions",
      "deadline",
      "payment_terms",
      "maintenance",
      "design_style",
    ],
    questions: {
      scope: {
        question: "Which screens or features do you need?",
        options: [
          "Core screens only",
          "Core screens plus web admin",
          "The full list as described",
        ],
        briefLabel: "Scope",
        briefValues: {
          "Core screens only": "core screens only",
          "Core screens plus web admin": "core screens plus web admin",
          "The full list as described": "full list as described",
        },
      },
      platform: {
        question: "Which platforms do you need?",
        options: ["Android only", "iOS only", "Android and iOS"],
        briefLabel: "Platforms or formats",
        briefValues: {
          "Android only": "Android only",
          "iOS only": "iOS only",
          "Android and iOS": "Android and iOS",
        },
      },
      ...SHARED_QUESTIONS,
      maintenance: MAINTENANCE_QUESTION,
      design_style: DESIGN_STYLE_QUESTION,
    },
    estimateModel: {
      hasRates: false,
      items: [
        { decision: "scope", label: "App screens & backend integration", minDays: 4, maxDays: 14 },
        { decision: "platform", label: "Platform builds & store prep", minDays: 1, maxDays: 5 },
        { decision: "revisions", label: "Testing & revision rounds", minDays: 1, maxDays: 3 },
      ],
    },
  },

  design_branding: {
    kind: "design_branding",
    label: PROJECT_KIND_LABELS.design_branding,
    checklistDecisions: [
      { decision: "scope", title: "Design deliverables" },
      { decision: "platform", title: "File formats & sizes" },
      { decision: "deadline", title: "Delivery date" },
      { decision: "budget", title: "Budget" },
      { decision: "revisions", title: "Rounds of revisions" },
      { decision: "payment_terms", title: "Payment terms" },
      { decision: "design_style", title: "Visual style & colours" },
      { decision: "concept_count", title: "Number of initial concepts" },
      { decision: "usage_rights", title: "Usage rights & source files" },
    ],
    questionPriority: [
      "scope",
      "platform",
      "budget",
      "revisions",
      "payment_terms",
      "deadline",
      "design_style",
      "concept_count",
      "usage_rights",
    ],
    questions: {
      scope: {
        question: "What exactly do you need?",
        options: [
          "Logo only",
          "Logo plus brand colours and fonts",
          "Logo plus stationery or social media kit",
        ],
        briefLabel: "Scope",
        briefValues: {
          "Logo only": "logo only",
          "Logo plus brand colours and fonts": "logo plus brand colours and fonts",
          "Logo plus stationery or social media kit":
            "logo plus stationery or social media kit",
        },
      },
      platform: {
        question: "Which file formats do you need?",
        options: ["Vector and raster", "Raster only", "Print-ready PDF too"],
        briefLabel: "Platforms or formats",
        briefValues: {
          "Vector and raster": "vector and raster",
          "Raster only": "raster only",
          "Print-ready PDF too": "print-ready PDF too",
        },
      },
      ...SHARED_QUESTIONS,
      design_style: DESIGN_STYLE_QUESTION,
      concept_count: {
        question: "How many initial design concepts should be included?",
        options: ["1 concept", "2–3 concepts", "4 or more concepts"],
        briefLabel: "Initial concepts",
        briefValues: {
          "1 concept": "1 initial concept",
          "2–3 concepts": "2–3 initial concepts",
          "4 or more concepts": "4 or more initial concepts",
        },
      },
      usage_rights: {
        question: "What usage rights and source files should be handed over?",
        options: [
          "Full usage rights and editable source files",
          "Usage rights, no editable source files",
          "Discuss rights and files before handoff",
        ],
        briefLabel: "Usage rights & source files",
        briefValues: {
          "Full usage rights and editable source files":
            "full usage rights and editable source files",
          "Usage rights, no editable source files":
            "usage rights, no editable source files",
          "Discuss rights and files before handoff":
            "discuss rights and files before handoff",
        },
      },
    },
    estimateModel: {
      hasRates: false,
      items: [
        { decision: "scope", label: "Concepts & design deliverables", minDays: 1, maxDays: 5 },
        { decision: "platform", label: "Export formats & print prep", minDays: 0.5, maxDays: 1.5 },
        { decision: "revisions", label: "Revision rounds", minDays: 0.5, maxDays: 2 },
      ],
    },
  },
};

export function getProjectTemplate(kind: ProjectKind): ProjectTemplate {
  return PROJECT_TEMPLATES[kind] ?? PROJECT_TEMPLATES.website;
}
