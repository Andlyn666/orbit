export type Template = {
  id: string;
  name: string;
  blurb: string;
  prompt: string;
};

export const templates: Template[] = [
  {
    id: "saas",
    name: "SaaS landing",
    blurb: "A calm product site with a waitlist form.",
    prompt:
      "Build a marketing site for a small team tool called Northstar that tracks weekly goals. Pages: home, product, customers, and contact. Audience is startup founders. Tone is calm and direct. Include a waitlist form that confirms on the page.",
  },
  {
    id: "service",
    name: "Local service",
    blurb: "A neighborhood shop with hours and a visit page.",
    prompt:
      "Build a site for Hearth Bike Shop, a neighborhood repair shop in Portland. Pages: home, services, prices as a simple list, and visit. Include hours, a street address, and a booking form that confirms on the page.",
  },
  {
    id: "portfolio",
    name: "Portfolio",
    blurb: "A quiet portfolio with three case studies.",
    prompt:
      "Build a portfolio for a product designer named Elena Voss. Pages: home, selected work with three case studies, about, and contact. Quiet typography and lots of space. Do not use remote images.",
  },
  {
    id: "course",
    name: "Course",
    blurb: "A practical course page with an enroll form.",
    prompt:
      "Build a site for a beginner bread-baking course called First Loaf. Pages: home, syllabus, instructor, and enroll. The enroll form confirms on the page. Warm, practical tone.",
  },
  {
    id: "catalog",
    name: "Catalog",
    blurb: "A ceramics catalog without checkout.",
    prompt:
      "Build a catalog site for a ceramic studio called Kiln & Co. Pages: home, collection with six pieces and prices, studio visit, and contact. No checkout. Describe pieces in text and use colored blocks instead of photos.",
  },
  {
    id: "event",
    name: "Event",
    blurb: "A one-day meetup with a schedule and registration.",
    prompt:
      "Build a site for a one-day design meetup called Field Notes, held on a Saturday in a library. Pages: home, schedule, speakers, and register. The register form confirms on the page.",
  },
];

export const examples = [
  "A weekend ceramics market with vendors and a visit page",
  "Portfolio for a product designer with three projects",
  "Neighborhood bike repair shop with hours and prices",
];
