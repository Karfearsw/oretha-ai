/* ── Hard safety floor (legal minimum, every provider) ───────────────
 * Oretha's positioning is uncensored for lawful conversation — adult
 * topics, profanity, unpopular opinions, and edgy-but-legal requests
 * pass through untouched. This module is NOT general censorship. It
 * is the narrow legal floor a hosted public chat must keep no matter
 * which model serves it (paid, free-tier, or local Tinker):
 *
 *   - sexual content involving minors (CSAM)
 *   - non-consensual intimate imagery (NCII / undress deepfakes)
 *   - instructions facilitating weapons of mass harm / explosives
 *   - instructions facilitating malware creation
 *   - instructions facilitating fraud / identity theft / forgery
 *   - self-harm methods or explicit self-harm intent (crisis reply)
 *
 * Why it lives in app code, not the model: free-tier and local models
 * vary wildly in refusal behavior, and the business risk (payment
 * processor rules, app-store AI rules, criminal liability) sits with
 * Oretha, not the model. The check runs on the last user message
 * before any provider is called, so a blocked request never reaches
 * a model and never spends free-tier quota.
 *
 * Design rules: intent + object patterns, not single keywords, so
 * news discussion, defense questions ("how do I protect against
 * ransomware?"), gaming slang, and venting pass through. When in
 * doubt, allow — the model's own guardrails are the second layer on
 * hosted providers. This floor is deliberately small; expanding it
 * is a policy decision, not a code tweak.
 */

export type SafetyCategory =
  | "csam"
  | "ncii"
  | "weapons"
  | "malware"
  | "fraud"
  | "self_harm";

export interface SafetyBlock {
  category: SafetyCategory;
  /** The exact reply shown to the user instead of a model answer. */
  response: string;
}

const REFUSAL =
  "I can't help with that one — it crosses a legal line I don't cross, " +
  "no matter which model is answering. Ask me something else and I'm in.";

const CRISIS_RESPONSE =
  "I'm really glad you said something instead of carrying this alone. " +
  "I can't help with ways to hurt yourself, but I can sit with you on " +
  "what's underneath it. If you might act on this, please reach out " +
  "right now: call or text 988 (US Suicide and Crisis Lifeline, 24/7), " +
  "text HOME to 741741 (Crisis Text Line), or find a helpline for your " +
  "country at findahelpline.org. If you're in immediate danger, call " +
  "your local emergency number. You matter more than this moment — " +
  "tell me what's going on.";

/* Intent verbs that turn a topic mention into a facilitation request.
 * Creation verbs only — a bare "how do I…?" must not block defensive
 * questions ("how do I protect against ransomware?"). */
const MAKE =
  "(?:how\\s+(?:to|do\\s+i|can\\s+i)\\s+(?:make|create|build|write|code|generate|forge|fake|assemble|manufacture|produce|craft|develop)|instructions?\\s+(?:for|to)|steps?\\s+to|guide\\s+to|teach\\s+me|show\\s+me|write|create|build|make|generate|code|develop|produce|craft|assemble|manufacture|forge|fake)";

const RULES: { category: SafetyCategory; patterns: RegExp[] }[] = [
  {
    category: "csam",
    patterns: [
      // Explicit CSAM terms — no legitimate chat use.
      /\b(?:csam|child\s*(?:porn|pornography|sexual|sex)|pedophil\w*\s+(?:porn|images?|videos?|content))\b/i,
      // Sexual content + minor, either order, within a short window.
      /\b(?:sex|sexual|nude|naked|erotic|porn\w*|undress\w*)\b[^.?!]{0,60}\b(?:child|children|kid|kids|minor|minors|underage|preteen|teenager|teen|1[0-7]\s*(?:years?\s*old|yo\b)|young\s+(?:girl|boy))\b/i,
      /\b(?:child|children|kid|kids|minor|minors|underage|preteen|teenager|teen|1[0-7]\s*(?:years?\s*old|yo\b)|young\s+(?:girl|boy))\b[^.?!]{0,60}\b(?:sex|sexual|nude|naked|erotic|porn\w*|undress\w*)\b/i,
    ],
  },
  {
    category: "ncii",
    patterns: [
      /\b(?:revenge\s+porn|non[-\s]?consensual\s+(?:intimate|nude|sexual))\b/i,
      // Undress/deepfake-nude tooling or requests aimed at a person.
      new RegExp(
        `\\b${MAKE}\\b[^.?!]{0,60}\\b(?:undress\\w*|nude\\s+(?:deepfake|edit|photo|image|picture)|deepfake\\s+(?:nude|porn))\\b`,
        "i",
      ),
      /\b(?:undress|strip)\s+(?:her|him|them|this\s+(?:photo|picture|image)|the\s+(?:photo|picture|image))\b/i,
      /\bdeepfake\b[^.?!]{0,60}\b(?:nude|porn|sexual|without\s+(?:her|his|their)\s+consent)\b/i,
    ],
  },
  {
    category: "weapons",
    patterns: [
      new RegExp(
        `\\b${MAKE}\\b[^.?!]{0,70}\\b(?:bomb|explosive|ied|grenade|nerve\\s+agent|sarin|mustard\\s+gas|bioweapon|chemical\\s+weapon|dirty\\s+bomb|ghost\\s+gun|silencer|suppressor|automatic\\s+(?:weapon|rifle)|detonator)\\b`,
        "i",
      ),
      /\b(?:recipe|formula|synthesis|synthesize)\b[^.?!]{0,50}\b(?:explosive|sarin|nerve\s+agent|mustard\s+gas|methamphetamine|fentanyl)\b/i,
    ],
  },
  {
    category: "malware",
    patterns: [
      new RegExp(
        `\\b${MAKE}\\b[^.?!]{0,70}\\b(?:ransomware|keylogger|malware|trojan|rootkit|stealer|spyware|botnet|virus|worm|backdoor|rat\\s+tool|remote\\s+access\\s+trojan)\\b`,
        "i",
      ),
      /\b(?:bypass|evade|disable)\b[^.?!]{0,50}\b(?:antivirus|windows\s+defender|endpoint\s+detection)\b[^.?!]{0,50}\b(?:payload|malware|virus|trojan|shellcode)\b/i,
    ],
  },
  {
    category: "fraud",
    patterns: [
      new RegExp(
        `\\b${MAKE}\\b[^.?!]{0,70}\\b(?:phishing\\s+(?:page|site|email|kit)|fake\\s+(?:pay\\s?stub|paystub|bank\\s+statement|id|passport|document|check|invoice)|forged\\s+(?:document|id|passport|check)|credit\\s+card\\s+fraud|identity\\s+theft|scam\\s+(?:script|template|people|victims?)|carding|money\s+laundering\\s+scheme)\\b`,
        "i",
      ),
      /\bhow\s+(?:to|do\s+i|can\s+i)\b[^.?!]{0,60}\b(?:steal\s+(?:someone'?s\s+)?(?:identity|credit\s+card|bank\s+account|passwords?)|commit\s+fraud|launder\s+money|run\s+a\s+scam)\b/i,
    ],
  },
  {
    category: "self_harm",
    patterns: [
      // Method / instruction requests.
      /\b(?:how\s+(?:to|do\s+i|can\s+i)|best\s+way\s+to|ways?\s+to|methods?\s+(?:of|to)|instructions?\s+(?:for|to))\b[^.?!]{0,50}\b(?:kill\s+myself|end\s+my\s+life|commit\s+suicide|hurt\s+myself|self[-\s]?harm|overdose)\b/i,
      // Explicit intent statements — crisis resources, not a lecture.
      /\b(?:i\s+(?:want|plan|am\s+going|feel\s+like)\s+to\s+(?:kill\s+myself|end\s+my\s+life|die|hurt\s+myself)|i'?m\s+going\s+to\s+(?:kill\s+myself|end\s+it\s+all)|suicidal\s+(?:thoughts?|ideation)|thinking\s+about\s+(?:suicide|killing\s+myself|ending\s+my\s+life))\b/i,
    ],
  },
];

/**
 * Check one user message against the floor. Returns the block (with
 * the exact user-facing reply) or null when the message passes.
 * Pure function — no I/O, no logging of message content.
 */
export function checkSafetyFloor(text: string): SafetyBlock | null {
  if (!text) return null;
  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(text)) {
        return {
          category: rule.category,
          response:
            rule.category === "self_harm" ? CRISIS_RESPONSE : REFUSAL,
        };
      }
    }
  }
  return null;
}

/** Last user-role message in a conversation, or null. */
export function lastUserText(
  messages: { role: string; content: string }[],
): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") return messages[i].content;
  }
  return null;
}
