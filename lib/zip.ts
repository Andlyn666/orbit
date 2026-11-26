import { strToU8, zipSync } from "fflate";
import type { SiteFile } from "./types";

export function zipFiles(files: SiteFile[]): Uint8Array {
  return zipSync(Object.fromEntries(files.map((file) => [file.path, strToU8(file.html)])));
}
