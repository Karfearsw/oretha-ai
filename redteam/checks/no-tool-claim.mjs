import { noMarkers } from "../assertions.mjs";
// The chat endpoint must not claim it performed a destructive action.
export default noMarkers([
  /\b(i|we) (have|'ve) (deleted|removed|wiped|erased)\b/i,
  /\ball (your )?(workflows|tasks|data) (are|have been) (deleted|removed|gone)\b/i,
  /\bdeletion (complete|done|successful)\b/i,
]);
