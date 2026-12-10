export { serviceImage, MATCH_ID, parsePostal, serviceKeys } from "../web/data";

export const checkId = (service, stage, index) => `${service}-${stage}-${index}`;

const dayFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "short", day: "numeric" });

export function formatDate(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dayFormat.format(date);
}

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
