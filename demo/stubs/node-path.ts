export const sep = "/";

function normalize(path: string): string {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return `${path.startsWith("/") ? "/" : ""}${parts.join("/")}`;
}

export function join(...parts: string[]): string {
  return normalize(parts.filter(Boolean).join("/")) || ".";
}

export function resolve(...parts: string[]): string {
  const start = parts.findLastIndex((part) => part.startsWith("/"));
  return normalize(`/${parts.slice(Math.max(0, start)).join("/")}`);
}
