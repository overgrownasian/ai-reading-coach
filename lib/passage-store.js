import { passages } from "../data/passages.js";

export function getPassageById(passageId) {
  return passages.find((passage) => passage.id === passageId) ?? passages[0];
}
