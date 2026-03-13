/**
 * Generates candidate Instagram usernames based on common patterns.
 * @param {string} name - The full name or part of a name.
 * @returns {string[]} An array of unique candidate usernames.
 */
export const generateUsernameCandidates = (name) => {
  if (!name) return [];

  const parts = name.toLowerCase().trim().split(/\s+/);
  const firstName = parts[0] || "";
  const lastName = parts.length > 1 ? parts[parts.length - 1] : "";
  const initial = firstName.charAt(0);

  const candidates = new Set();

  if (firstName && lastName) {
    // pattern: firstname + lastname (johnsmith)
    candidates.add(`${firstName}${lastName}`);
    // pattern: firstname + _ + lastname (john_smith)
    candidates.add(`${firstName}_${lastName}`);
    // pattern: firstname + . + lastname (john.smith)
    candidates.add(`${firstName}.${lastName}`);
    // pattern: firstinitial + lastname (jsmith)
    candidates.add(`${initial}${lastName}`);
    // pattern: lastname + firstname (smithjohn)
    candidates.add(`${lastName}${firstName}`);
  } else if (firstName) {
    candidates.add(firstName);
  }

  // Add some common number patterns if we have a base
  const bases = Array.from(candidates);
  const years = [new Date().getFullYear(), new Date().getFullYear() - 1, "123", "1"];
  
  bases.forEach(base => {
      years.forEach(suffix => {
          candidates.add(`${base}${suffix}`);
      });
  });

  // Limit to roughly top 20 as requested
  return Array.from(candidates).slice(0, 20);
};
