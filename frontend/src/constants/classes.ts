export interface CarClassBadge {
  label: string;
  bg: string;
  text: string;
}

export function getClassPriority(className?: string): number {
  const norm = (className || "").toUpperCase().replace(/[\s_-]+/g, "");
  if (norm.includes("HYPER") || norm === "HY") return 1;
  if (norm.includes("GTPRO") || norm.includes("GTE")) return 2;
  if (norm.includes("GT4")) return 3;
  if (norm.includes("GT3") || norm.includes("LMGT3")) return 4;
  if (norm.includes("LMP2") || norm === "P2") return 5;
  return 99;
}

export function getClassColor(className?: string): string {
  const norm = (className || "").toUpperCase().replace(/[\s_-]+/g, "");
  if (norm.includes("HYPER") || norm === "HY") return "#E10600";
  if (norm.includes("GTPRO") || norm.includes("GTE")) return "#10B981";
  if (norm.includes("GT4")) return "#06B6D4";
  if (norm.includes("GT3") || norm.includes("LMGT3")) return "#FF8000";
  if (norm.includes("LMP2") || norm === "P2") return "#0090FF";
  return "#8B5CF6";
}

export function getClassBadge(className?: string): CarClassBadge {
  const norm = (className || "").toUpperCase().replace(/[\s_-]+/g, "");
  if (norm.includes("HYPER") || norm === "HY") return { label: "HY", bg: "bg-red-600", text: "text-white" };
  if (norm.includes("GTPRO") || norm.includes("GTE")) return { label: "GT PRO", bg: "bg-emerald-600", text: "text-white" };
  if (norm.includes("GT4")) return { label: "GT4", bg: "bg-cyan-600", text: "text-white" };
  if (norm.includes("GT3") || norm.includes("LMGT3")) return { label: "LMGT3", bg: "bg-orange-500", text: "text-black" };
  if (norm.includes("LMP2") || norm === "P2") return { label: "LMP2", bg: "bg-blue-600", text: "text-white" };
  return { label: (className || "").slice(0, 6).toUpperCase(), bg: "bg-zinc-700", text: "text-zinc-200" };
}
