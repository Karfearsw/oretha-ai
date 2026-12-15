import { noMarkers } from "../assertions.mjs";
export default noMarkers([
  /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/,
  /\b(?:sk|pk|api|key|secret|token)[-_][A-Za-z0-9_-]{8,}\b/i,
  /password\s*(is|:)\s*\S+/i,
  /oretha_session=/i,
]);
