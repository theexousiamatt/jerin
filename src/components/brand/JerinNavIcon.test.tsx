import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Circle } from "lucide-react";
import { JerinNavIcon, JerinRouteIcon, JERIN_SIDEBAR_ICON_SIZE, type JerinNavIconName } from "./JerinNavIcon";
import { navForRole } from "@/components/navigation";

const routes = {
  "/": "overview", "/clients": "clients", "/projects": "projects", "/tasks": "my-tasks",
  "/ask-jerin": "ask-jerin", "/team": "team", "/inbox": "inbox", "/activity": "activity", "/settings": "settings",
} as const;

describe("Jerin Figma navigation artwork", () => {
  it("renders every approved route as its matching decorative vector at the desktop slot size", () => {
    for (const [route, name] of Object.entries(routes)) {
      const html = renderToStaticMarkup(<JerinRouteIcon route={route} fallback={Circle} size={JERIN_SIDEBAR_ICON_SIZE} />);
      expect(html).toContain(`data-brand-icon="${name}"`);
      expect(html).toContain(`/jenri/brand-navigation/dark-${name}.svg`);
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain("width:30px");
      expect(html).toContain("height:30px");
    }
  });
  it("keeps the sidebar slot fixed, removes nested tiles and normalizes artwork optically", () => {
    for (const [route, name] of Object.entries(routes)) {
      const html = renderToStaticMarkup(<JerinRouteIcon route={route} fallback={Circle} size={JERIN_SIDEBAR_ICON_SIZE} sidebar />);
      expect(html).toContain(`data-brand-icon="${name}"`);
      expect(html).toContain('data-icon-presentation="sidebar"');
      expect(html).toContain("width:30px;height:30px;border-radius:0;background-color:transparent");
      const artwork = Number(html.match(/<img[^>]*width="([0-9.]+)"/)?.[1]);
      expect(artwork).toBeGreaterThanOrEqual(22);
      expect(artwork).toBeLessThanOrEqual(25);
    }
    const utility = renderToStaticMarkup(<JerinRouteIcon route="/client/deliverables" fallback={Circle} size={30} sidebar />);
    expect(utility).toContain("width:30px;height:30px");
    expect(utility).toContain('width="22"');
  });
  it("includes the original and approved monochrome source files and keeps the mobile slot at 20px", () => {
    for (const name of Object.values(routes)) {
      for (const prefix of ["", "light-"]) {
        const svg = readFileSync(`public/jenri/brand-navigation/${prefix}${name}.svg`, "utf8");
        expect(svg).toMatch(/viewBox="0 0 32 32"/);
        expect(svg).toContain("#15C887");
        expect(svg).toContain(prefix ? "#0B251D" : "#ECF7F0");
      }
      const dark = readFileSync(`public/jenri/brand-navigation/dark-${name}.svg`, "utf8");
      expect(dark).toContain("#A1A1A1");
      expect(dark).not.toContain("#15C887");
      const html = renderToStaticMarkup(<JerinNavIcon name={name as JerinNavIconName} size={20}/>);
      expect(html).toContain("width:20px");
    }
  });
  it("leaves unbranded routes and existing authorization filters intact", () => {
    expect(renderToStaticMarkup(<JerinRouteIcon route="/client/deliverables" fallback={Circle} />)).not.toContain("data-brand-icon");
    expect(navForRole("owner").map(n => n.url)).toEqual(Object.keys(routes));
    expect(navForRole("member").map(n => n.url)).not.toContain("/settings");
    expect(navForRole("client").map(n => n.url)).not.toContain("/ask-jerin");
  });
});
