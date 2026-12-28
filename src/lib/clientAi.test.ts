import {describe,it,expect} from "vitest";
import {validAiRequest,parseAiResult,sanitizePlan} from "../../supabase/functions/_shared/client-ai";
const ids={workspaceId:"a1000000-0000-4000-8000-000000000001",clientId:"a1000000-0000-4000-8000-000000000002"};
describe("Jerin client AI constraints",()=>{
 it("validates scoped IDs, question limits and project requirement for kickoff",()=>{
  expect(validAiRequest({...ids,mode:"summary"})).toBe(true);
  expect(validAiRequest({...ids,mode:"draft",kind:"kickoff"})).toBe(false);
  expect(validAiRequest({...ids,mode:"draft",kind:"kickoff",projectId:ids.clientId})).toBe(true);
  expect(validAiRequest({...ids,mode:"summary",question:"a".repeat(601)})).toBe(false);
  expect(validAiRequest({...ids,mode:"summary",clientId:"other"})).toBe(false);
 });
 it("does not accept a draft with header injection, invalid structure or unbounded text",()=>{
  expect(()=>parseAiResult("draft",JSON.stringify({subject:"Hello\r\nBcc: hidden",body:"Hi"}))).toThrow();
  expect(()=>parseAiResult("draft",JSON.stringify({subject:"Hi",body:"x".repeat(10001)}))).toThrow();
  expect(()=>parseAiResult("summary",JSON.stringify({summary:"x",nextSteps:[1],limits:"none"}))).toThrow();
 });
 it("returns only validated draft or suggestion fields even when model adds actions",()=>{
  expect(parseAiResult("draft",JSON.stringify({subject:"Hello",body:"Review me",send:true}))).toEqual({mode:"draft",subject:"Hello",body:"Review me"});
  expect(parseAiResult("followup",JSON.stringify({summary:"Project overdue",nextSteps:["Review schedule"],limits:"No incoming messages"}))).toEqual({mode:"followup",summary:"Project overdue",nextSteps:["Review schedule"],limits:"No incoming messages"});
 });
 it("filters unrequested plan types and unsafe offsets",()=>{
  const raw=[{type:"task",title:"Review",due_offset_days:2,priority:"high"},{type:"milestone",title:"Launch"},{type:"task",title:"Bad offset",due_offset_days:500},{type:"task",title:""},{type:"other",title:"Do not add"}];
  const items=sanitizePlan(raw,{tasks:true,milestones:false,timeline:true},10);
  expect(items.map(i=>i.title)).toEqual(["Review","Bad offset"]);
  expect(items[0].due_offset_days).toBe(2);
  expect(items[1].due_offset_days).toBeUndefined();
  expect(sanitizePlan(raw,{tasks:true,milestones:false,timeline:false})[0].due_offset_days).toBeUndefined();
 });
});
