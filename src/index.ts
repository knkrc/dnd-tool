// Entry point of the bundled engine: an MCP server on stdio.
// stdout carries the protocol, so never log there; use stderr.
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server.js";

await createServer().connect(new StdioServerTransport());
