export type Role = "student" | "professor" | "admin";

export type Genre = "novel" | "play" | "criticism" | "scenario" | "poetry";

export const GENRE_LABELS: Record<Genre, string> = {
  novel: "소설",
  play: "희곡",
  criticism: "문학비평",
  scenario: "시나리오·영상 비평",
  poetry: "시 및 시 비평",
};

export interface SystemSettings {
  id: "default";
  phase1_start: string; // ISO DateTime
  phase1_end: string;   // ISO DateTime
  phase2_start: string; // ISO DateTime
  phase2_end: string;   // ISO DateTime
  phase3_start: string; // ISO DateTime
  phase3_end: string;   // ISO DateTime
}

export interface User {
  id: string; // studentId or email
  role: Role;
  name: string;
  studentId?: string;
  password?: string;
  email?: string;
  phone?: string;
  assignedGenre?: Genre; // For professors
}

export interface Poem {
  title: string;
  content: string;
  publicationStatus?: "대기" | "수록" | "미수록";
}

export interface Submission {
  id: string; // studentId
  studentId: string;
  studentName: string;
  genre: Genre;
  phone: string;
  email: string;
  pubConsent: boolean; // 게재 동의 여부
  title?: string;      // Genre A
  content?: string;    // Genre A
  poems?: Poem[];      // Genre B (10 poems)
  poemsJson?: string;  // Serialized poems for storage backups
  plagiarismRate: number; // 0 ~ 100
  plagiarismFileName: string;
  plagiarismFileData?: string; // base64 string
  submittedAt: string; // ISO DateTime
  
  // Evaluation fields
  evaluationStatus: "대기" | "합격" | "불합격";
  publicationStatus: "대기" | "수록" | "미수록";
  evaluatorId?: string;
  evaluatedAt?: string;
  evaluationComment?: string;
}

export interface EmailLog {
  id: string;
  to: string;
  subject: string;
  body: string;
  sentAt: string;
}
