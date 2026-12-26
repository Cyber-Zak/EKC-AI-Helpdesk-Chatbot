export const MAX_MESSAGE_LENGTH = 500;

export type FeedbackValue = "up" | "down";

export interface ChatSource {
  slug: string;
  title: string;
  heading: string;
  sourceDate: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources?: ChatSource[];
  feedback?: FeedbackValue;
}

export interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
  createdAt?: string;
  messages?: ChatMessage[];
}

export interface SuggestedQuestion {
  id: string;
  label: string;
  prompt: string;
  description: string;
}

export const SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  {
    id: "admissions",
    label: "Admissions",
    prompt: "How does the B.Tech admission process work?",
    description: "KEAM, management, and NRI enquiry overview",
  },
  {
    id: "courses",
    label: "Courses",
    prompt: "What engineering branches are offered at EKCTC?",
    description: "Departments and programmes overview",
  },
  {
    id: "fees",
    label: "Fees & Scholarships",
    prompt: "Where can I find the current fee structure and scholarships?",
    description: "Fee enquiries and scholarship guidance",
  },
  {
    id: "ktu",
    label: "KTU Academics",
    prompt: "Explain KTU attendance, exams, and activity points",
    description: "Regulations, grading, and portal guidance",
  },
  {
    id: "facilities",
    label: "Hostel & Transport",
    prompt: "Are hostel and college bus facilities available?",
    description: "Residential life, library, and campus amenities",
  },
  {
    id: "placements",
    label: "Placements",
    prompt: "Tell me about the Career Guidance & Placement Unit",
    description: "Training programs, internships, and career support",
  },
];
