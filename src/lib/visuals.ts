/** Curated photography per taxonomy group (Unsplash licence; see public/images/CREDITS.md). */
export const GROUP_IMAGE: Record<string, string> = {
  "on-demand": "microphone", "safety-plans": "crowd-hands", readiness: "event-hall", "event-day": "concert-confetti", "crowds-vip": "festival",
  risk: "conference-setup", emergency: "crowd-hands", governance: "panel-stage", retainers: "keynote", training: "audience", standards: "panel-stage",
  "post-event": "keynote", proposed: "gala-hall", "venue-build": "conference-setup", production: "hero-stage", "guest-ops": "catering",
  "safety-support": "festival-lights", sectors: "banquet-hall", "marketing-umbrella": "filming-crowd", strategy: "keynote", digital: "filming-crowd",
  media: "panel-stage", attendance: "festival",
};
export const KIND_IMAGE: Record<string, string> = { CONSULTING: "panel-stage", ADDITIONAL: "gala-hall", EXECUTIVE: "banquet-hall", MARKETING: "filming-crowd" };
export const img = (name: string) => `/images/${name}.webp`;
