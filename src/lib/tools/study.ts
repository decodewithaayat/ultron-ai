export interface StudySummaryOutline {
  subject: string;
  wordCount: number;
  estimatedReadMinutes: number;
  structuredPromptGuidance: string;
  extractedKeyLines: string[];
}

export function prepareStudyNotesAnalysis(
  rawNotes: string,
  subject = 'General Study Notes'
): StudySummaryOutline {
  const cleaned = rawNotes.trim();
  const words = cleaned ? cleaned.split(/\s+/).length : 0;
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 12);

  const extractedKeyLines = lines.slice(0, 12);

  return {
    subject,
    wordCount: words,
    estimatedReadMinutes: Math.max(1, Math.ceil(words / 180)),
    extractedKeyLines,
    structuredPromptGuidance:
      'Produce: (1) Concise Executive Summary, (2) Key Takeaways & Definitions, (3) Exam-Ready Revision Bullet Points, and (4) 3 Self-Test Flashcard Q&As.',
  };
}
