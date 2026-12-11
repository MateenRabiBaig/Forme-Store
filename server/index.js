import { createServer } from "node:http";
import { handleAgentRequest } from "./agentHttp.js";

const port = process.env.PORT || 5000;

createServer(handleAgentRequest).listen(port, () => {
  console.log(`AI server running on port ${port}`);
});
