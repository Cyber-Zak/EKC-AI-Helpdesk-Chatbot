/**
 * Phase 2 mock response generator.
 * Intentionally avoids inventing fees, dates, seat counts, contacts, rules, or placement statistics.
 * Replaced by verified Supabase pgvector retrieval + Gemini streaming in Phases 3 and 4.
 */
export function buildMockReply(question: string): string {
  const q = question.toLowerCase();

  if (q.includes("admission") || q.includes("keam") || q.includes("join") || q.includes("eligib")) {
    return (
      "[Preview — Mock Response]\n\n" +
      "I received your admission question. In Phase 4, this answer will come directly from the verified EKCTC admissions knowledge base.\n\n" +
      "Until then, please confirm current admission dates, eligibility criteria, required documents, and application steps directly with the EKCTC admissions office."
    );
  }

  if (q.includes("course") || q.includes("branch") || q.includes("department") || q.includes("bca")) {
    return (
      "[Preview — Mock Response]\n\n" +
      "I received your question about courses and departments. Verified programme lists and approved intake details will be connected once the Phase 3 knowledge base is approved.\n\n" +
      "For current programme offerings and intake, please check the official EKCTC website or contact the college office."
    );
  }

  if (q.includes("fee") || q.includes("scholarship") || q.includes("tuition") || q.includes("waiver")) {
    return (
      "[Preview — Mock Response]\n\n" +
      "I cannot share unverified fee amounts or scholarship eligibility rules. No 2026–27 fee schedule is confirmed yet in this preview build.\n\n" +
      "Please contact the EKCTC admissions or accounts office directly for official tuition, hostel, transport, and scholarship details."
    );
  }

  if (q.includes("ktu") || q.includes("attendance") || q.includes("exam") || q.includes("activity") || q.includes("pass")) {
    return (
      "[Preview — Mock Response]\n\n" +
      "I received your KTU academics question. Academic rules depend on your KTU regulation scheme and batch, so verified scheme-specific documents will be loaded in Phase 3 before giving exact numbers.\n\n" +
      "Please check the official KTU regulations for your batch or ask the Exam Cell."
    );
  }

  if (q.includes("hostel") || q.includes("bus") || q.includes("transport") || q.includes("library") || q.includes("facilit")) {
    return (
      "[Preview — Mock Response]\n\n" +
      "I received your campus facilities question. Verified hostel, transport, and library details will be connected in Phase 3–4.\n\n" +
      "For current availability, routes, timings, or charges, please check with the college office."
    );
  }

  if (q.includes("placement") || q.includes("recruit") || q.includes("intern") || q.includes("training")) {
    return (
      "[Preview — Mock Response]\n\n" +
      "I received your placements and training question. I will not invent recruiter counts or package figures — verified placement details will be connected once approved.\n\n" +
      "For official placement information, please reach out to the Career Guidance & Placement Unit."
    );
  }

  return (
    "[Preview — Mock Response]\n\n" +
    `Thanks for your question: "${question.trim()}"\n\n` +
    "This Phase 2 preview uses a mock streaming API while the verified knowledge base and RAG pipeline are being built in Phases 3 and 4. No college facts are invented here — please verify important details directly with the EKCTC college office."
  );
}

export function chunkTextForStream(text: string, wordsPerChunk = 3): string[] {
  const tokens = text.split(/(\s+)/);
  const chunks: string[] = [];
  let buffer = "";
  let wordCount = 0;

  for (const token of tokens) {
    buffer += token;
    if (token.trim().length > 0) {
      wordCount += 1;
    }
    if (wordCount >= wordsPerChunk) {
      chunks.push(buffer);
      buffer = "";
      wordCount = 0;
    }
  }
  if (buffer.length > 0) {
    chunks.push(buffer);
  }
  return chunks;
}
