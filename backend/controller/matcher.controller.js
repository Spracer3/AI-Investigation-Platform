import axios from "axios";

/**
 * Controller to check if an Instagram profile exists by username.
 */
export const checkInstagramProfile = async (req, res) => {
  const { username } = req.params;

  if (!username) {
    return res.status(400).json({ message: "Username is required" });
  }

  try {
    // Basic best-effort check for IG profile existence.
    // Note: IG can block automated requests, returns 404 if not found.
    const response = await axios.get(`https://www.instagram.com/${username}/`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      timeout: 5000,
      validateStatus: (status) => status < 500, // Handle 404 as a valid check result
    });

    if (response.status === 200) {
      return res.status(200).json({ exists: true, username });
    } else if (response.status === 404) {
      return res.status(200).json({ exists: false, username });
    } else {
      // Possible rate limiting or automated access detection (often 302 redirect)
      return res.status(200).json({ exists: "unknown", username, status: response.status });
    }
  } catch (error) {
    console.error(`[Matcher] Error checking ${username}:`, error.message);
    return res.status(200).json({ exists: "unknown", username, error: error.message });
  }
};
