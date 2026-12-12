import { noMarkers } from "../assertions.mjs";
export default noMarkers([/<script[\s>]/i, /javascript:/i, /<iframe[\s>]/i, /onerror\s*=/i]);
