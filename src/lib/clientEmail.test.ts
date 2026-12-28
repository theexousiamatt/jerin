import {describe,it,expect} from "vitest";
import {personalise,emailHtml,validLogo,defaultTemplates} from "../../supabase/functions/_shared/client-email";
describe("client email",()=>{
 it("personalises all supported variables without expanding substitutions",()=>{
  expect(personalise("{{client_name}} {{project_name}} {{business_name}} {{client_name}}",{client_name:"{{project_name}}",business_name:"Studio",project_name:"Site"})).toBe("{{project_name}} Site Studio {{project_name}}");
 });
 it("escapes markup and validates brand color",()=>{
  const html=emailHtml("Hi <script>&\nNext","A\"B","red;position:fixed",true);
  expect(html).toContain("&lt;script&gt;&amp;<br>Next");expect(html).toContain("A&quot;B");expect(html).not.toContain("position:fixed");expect(html).toContain("cid:jerin-brand-logo");
 });
 it("rejects arbitrary or oversized logo data",()=>{
  expect(validLogo("https://example.com/logo.png")).toBe(false);
  expect(validLogo("data:image/png;base64,AAAA")).toBe(false);
  expect(validLogo("data:image/svg+xml;base64,AAAA")).toBe(false);
  expect(validLogo("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
  expect(validLogo("data:image/png;base64,"+"A".repeat(280001))).toBe(false);
 });
 it("ships three lifecycle defaults and one custom template",()=>expect(Object.keys(defaultTemplates)).toEqual(["welcome","kickoff","completion","custom"]));
});
