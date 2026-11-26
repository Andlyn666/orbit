export type PagePlan = {
  path: string;
  name: string;
  title: string;
  description: string;
  sections: string[];
};

export type SitePlan = {
  title: string;
  audience: string;
  brief: string;
  pages: PagePlan[];
};

export type SiteFile = {
  path: string;
  html: string;
};

export type ProjectStatus =
  | "draft"
  | "planning"
  | "building"
  | "revising"
  | "ready"
  | "error";

export type MessageRole = "user" | "mira" | "kai" | "system";

export type ProjectSummary = {
  id: string;
  title: string;
  prompt: string;
  status: ProjectStatus;
  publishedSlug: string | null;
  publishedVersionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VersionSnapshot = {
  id: string;
  plan: SitePlan | null;
  files: SiteFile[];
  createdAt: string;
};

export type ChatMessage = {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
};

export type ProjectDetail = {
  project: ProjectSummary;
  version: VersionSnapshot | null;
  messages: ChatMessage[];
};
