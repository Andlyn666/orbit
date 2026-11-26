import type { ProjectStatus } from "./types";

export function statusLabel(status: ProjectStatus): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "planning":
      return "Planning";
    case "building":
      return "Building";
    case "revising":
      return "Revising";
    case "ready":
      return "Ready";
    default:
      return "Needs attention";
  }
}
