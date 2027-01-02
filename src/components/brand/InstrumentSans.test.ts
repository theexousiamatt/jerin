import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Jerin's self-hosted brand typeface", () => {
  it("ships variable normal and italic WOFF2 files, including extended Latin", () => {
    for (const style of ["normal", "italic"]) {
      for (const subset of ["latin", "latin-ext"]) {
        const path = `public/fonts/instrument-sans/instrument-sans-${style}-${subset}.woff2`;
        expect(readFileSync(path).subarray(0, 4).toString()).toBe("wOF2");
      }
    }
    expect(readFileSync("public/fonts/instrument-sans/OFL.txt", "utf8")).toContain("SIL OPEN FONT LICENSE");
  });
  it("defines Instrument Sans as the default sans and uses the same stack in scoped surfaces", () => {
    const base = readFileSync("src/index.css", "utf8");
    expect(base).toContain('--jerin-font-family: "Instrument Sans", system-ui, sans-serif;');
    expect(base.match(/font-weight: 400 700;/g)).toHaveLength(4);
    expect(base).toContain("font-family: var(--jerin-font-family)");
    expect(readFileSync("tailwind.config.ts", "utf8")).toContain('sans: ["Instrument Sans", "system-ui", "sans-serif"]');
    for (const file of ["jenri.css", "jenri-home.css", "jenri-projects.css", "jenri-create-flow.css", "jerin-workspace.css", "jerin-mobile-nav.css"]) {
      const css = readFileSync(`src/styles/${file}`, "utf8");
      expect(css).toContain("font-family: var(--jerin-font-family)");
      expect(css).not.toContain("fonts.googleapis.com");
      expect(css).not.toContain("Circular Std");
    }
  });
});
