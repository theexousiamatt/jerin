import {supabase} from "@/integrations/supabase/client";
import {parseAiResult,type AiRequest,type AiResult} from "../../supabase/functions/_shared/client-ai";
export async function requestClientAI(request:AiRequest):Promise<AiResult>{
 const {data,error}=await supabase.functions.invoke("jerin-client-ai",{body:request});
 if(error){
  let detail="Jerin could not generate a response. Please try again.";
  try{const failure=await error.context?.json();if(typeof failure?.error==="string")detail=failure.error;}catch{}
  throw new Error(detail);
 }
 if(!data?.result)throw new Error("Jerin did not return a response.");
 return parseAiResult(request.mode,JSON.stringify(data.result));
}
