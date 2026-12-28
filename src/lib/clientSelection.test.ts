import { describe, expect, it } from "vitest";
import { projectClientSelection, clientRecordOption } from "./clientSelection";

describe("client selection", () => {
  it("never treats a CRM record as a portal identity", () => {
    expect(projectClientSelection("record:abc")).toEqual({ client_record_id: "abc", client_id: null });
  });
  it("preserves legacy portal identities separately", () => {
    expect(projectClientSelection("portal:xyz")).toEqual({ client_record_id: null, client_id: "xyz" });
  });
  it("allows internal projects and clearing the selection", () => {
    expect(projectClientSelection("none")).toEqual({ client_record_id: null, client_id: null });
    expect(projectClientSelection("")).toEqual({ client_record_id: null, client_id: null });
  });
  it("labels client records without giving them portal membership", () => {
    expect(clientRecordOption({ id: "abc", name: "Studio", email: null }).value).toBe("record:abc");
  });
});
