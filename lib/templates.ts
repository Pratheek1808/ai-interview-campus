export type Difficulty = "easy" | "medium" | "hard";

export interface DriveConfig {
  company: string;
  role: string;
  rounds: string[]; // e.g. ["aptitude","basic-technical","hr"]
  difficulty: Difficulty;
  questionCount: number;
}

export interface DriveTemplate {
  key: string;
  label: string;
  company: string;
  description: string;
  defaults: Omit<DriveConfig, "company" | "role"> & { role: string };
}

export const ROUND_OPTIONS = [
  "aptitude",
  "basic-technical",
  "role-technical",
  "dsa",
  "system-design",
  "behavioral",
  "hr",
] as const;

const IT_SERVICES = (company: string, description: string): DriveTemplate => ({
  key: company.toLowerCase(),
  label: company,
  company,
  description,
  defaults: {
    role: "Graduate Engineer Trainee",
    rounds: ["aptitude", "basic-technical", "hr"],
    difficulty: "easy",
    questionCount: 8,
  },
});

export const TEMPLATES: DriveTemplate[] = [
  {
    key: "tcs-nqt",
    label: "TCS (NQT style)",
    company: "TCS",
    description: "NQT pattern: aptitude reasoning, basic programming fundamentals, and an HR round.",
    defaults: {
      role: "Assistant System Engineer",
      rounds: ["aptitude", "basic-technical", "hr"],
      difficulty: "easy",
      questionCount: 8,
    },
  },
  IT_SERVICES("Infosys", "InfyTQ-style: aptitude, pseudo-code/programming basics, and HR."),
  IT_SERVICES("Wipro", "NLTH-style: aptitude, coding fundamentals, and HR."),
  IT_SERVICES("Accenture", "Cognitive + technical assessment pattern with a communication-focused HR round."),
  IT_SERVICES("Cognizant", "GenC pattern: aptitude, programming fundamentals, and HR."),
  IT_SERVICES("Capgemini", "Pseudo-code + English communication pattern with an HR round."),
  {
    key: "product",
    label: "Product / Startup (Flipkart, Zomato, Swiggy style)",
    company: "Product Company",
    description: "Product-company pattern: DSA problem discussion, system design, and behavioral rounds.",
    defaults: {
      role: "Software Development Engineer",
      rounds: ["dsa", "system-design", "behavioral"],
      difficulty: "hard",
      questionCount: 8,
    },
  },
  {
    key: "custom",
    label: "Custom",
    company: "Custom",
    description: "Define your own mix of rounds, difficulty, and question count.",
    defaults: {
      role: "Software Engineer",
      rounds: ["role-technical", "behavioral"],
      difficulty: "medium",
      questionCount: 8,
    },
  },
];

export function getTemplate(key: string): DriveTemplate {
  return TEMPLATES.find((t) => t.key === key) ?? TEMPLATES[TEMPLATES.length - 1];
}

/**
 * Builds the ordered category plan for an interview. The first question is
 * always grounded in the resume; the rest rotate across the drive's rounds
 * so the interview never fixates on one category.
 */
export function buildQuestionPlan(config: DriveConfig): string[] {
  const plan: string[] = ["resume-project"];
  const cycle = config.rounds.length ? config.rounds : ["role-technical"];
  let i = 0;
  while (plan.length < config.questionCount) {
    plan.push(cycle[i % cycle.length]);
    i++;
  }
  return plan.slice(0, config.questionCount);
}

export const CATEGORY_LABELS: Record<string, string> = {
  "resume-project": "Resume / Projects",
  aptitude: "Aptitude & Reasoning",
  "basic-technical": "Programming Fundamentals",
  "role-technical": "Role Technical",
  dsa: "Data Structures & Algorithms",
  "system-design": "System Design",
  behavioral: "Behavioral",
  hr: "HR",
  "follow-up": "Follow-up",
};
