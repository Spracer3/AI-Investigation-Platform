/**
 * Calculates a confidence score (0-100) for an Instagram account match.
 * @param {Object} account - The account being checked.
 * @param {Object} input - User provided search data { name, email, phone }.
 * @returns {Object} { score, signals }
 */
export const calculateConfidenceScore = (username, input) => {
  let score = 0;
  const signals = [];

  const cleanInputName = (input.name || "").toLowerCase().trim();
  const cleanUsername = username.toLowerCase().trim();

  // 1. Name Similarity (+30)
  // Simple check: if username contains significant parts of the name
  if (cleanInputName) {
    const parts = cleanInputName.split(/\s+/);
    const matchesCount = parts.filter(p => cleanUsername.includes(p)).length;
    if (matchesCount > 0) {
      const nameWeight = Math.min(30, (matchesCount / parts.length) * 30);
      score += nameWeight;
      signals.push("Name similarity");
    }
  }

  // 2. Email Prefix Match (+50)
  // If the username matches the part before @ in the email
  if (input.email && input.email.includes("@")) {
    const prefix = input.email.split("@")[0].toLowerCase();
    if (cleanUsername.startsWith(prefix) || prefix.startsWith(cleanUsername)) {
      score += 50;
      signals.push("Email prefix match");
    }
  }

  // 3. Phone Suffix Match (+20)
  // Check if last 4 digits of phone appear in the username (common for accounts with numbers)
  if (input.phone && input.phone.length >= 4) {
    const suffix = input.phone.slice(-4);
    if (cleanUsername.includes(suffix)) {
      score += 20;
      signals.push("Phone suffix match");
    }
  }

  return {
    score: Math.min(100, Math.round(score)),
    signals: signals.length > 0 ? signals.join(", ") : "Pattern match"
  };
};
