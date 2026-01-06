// Enhanced content filter with word boundary matching and plural support
export const BLOCKLIST = [
  "idiot", "idiots",
  "liar", "liars", 
  "scam", "scammer", "scammers", "scams",
  "thief", "thieves",
  "fraud", "fraudster", "fraudsters",
  "con artist", "con artists",
  "coward", "cowards",
  "deadbeat", "deadbeats",
  "cheat", "cheater", "cheaters", "cheats",
  "criminal", "criminals",
  "phone:", "email:", "address:"
];

const ALTERNATIVES = {
  idiot: "individual",
  idiots: "individuals",
  liar: "person making disputed statements",
  liars: "persons making disputed statements",
  scam: "payment dispute",
  scammer: "party in payment dispute",
  scammers: "parties in payment dispute",
  scams: "payment disputes",
  thief: "person with unreturned goods",
  thieves: "persons with unreturned goods",
  fraud: "disputed charge",
  fraudster: "party in disputed transaction",
  fraudsters: "parties in disputed transaction",
  "con artist": "party in disputed transaction",
  "con artists": "parties in disputed transaction",
  coward: "individual",
  cowards: "individuals",
  deadbeat: "individual with outstanding payments",
  deadbeats: "individuals with outstanding payments",
  cheat: "misrepresentation of facts",
  cheater: "party involved in disputed facts",
  cheaters: "parties involved in disputed facts",
  cheats: "misrepresentations of facts",
  criminal: "serious non-compliance",
  criminals: "serious non-compliance issues"
};

export function validateText(input = "") {
  if (!input || input.trim().length === 0) {
    return { ok: true, blocked: null, details: "", suggestion: "", cleaned: input };
  }

  const lower = input.toLowerCase();
  
  for (const term of BLOCKLIST) {
    const escapedTerm = term.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`\\b${escapedTerm}\\b`, 'i');
    
    if (regex.test(lower)) {
      const suggestion = ALTERNATIVES[term.toLowerCase()] || "neutral description";
      return {
        ok: false,
        blocked: term,
        details: "Please use factual, professional language. Personal insults aren't allowed.",
        suggestion,
        cleaned: sanitizeText(input)
      };
    }
  }
  
  return { ok: true, blocked: null, details: "", suggestion: "", cleaned: input.trim() };
}

export function sanitizeText(input = "") {
  if (!input) return "";
  
  let t = input.trim().replace(/\s+/g, " ");
  
  t = t.replace(/(phone|email|address)\s*:\s*/gi, "");
  
  for (const term of BLOCKLIST) {
    const escapedTerm = term.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`\\b${escapedTerm}\\b`, 'gi');
    const alternative = ALTERNATIVES[term.toLowerCase()];
    if (alternative) {
      t = t.replace(regex, alternative);
    }
  }
  
  return t;
}

export function validateContent(text) {
  if (!text || text.trim().length === 0) {
    return { isValid: true, message: null };
  }

  const result = validateText(text);
  
  if (!result.ok) {
    return {
      isValid: false,
      message: `${result.details} Try: "${result.suggestion}"`,
      blockedTerm: result.blocked
    };
  }

  return { isValid: true, message: null };
}

export function suggestFactualAlternatives(blockedTerm) {
  return ALTERNATIVES[blockedTerm?.toLowerCase()] || 'factual description of events';
}