import type { Server } from "node:http";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";
import { createPolymarketMcpServer } from "./mcp-server.js";

const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 3333;

export async function startPolymarketMcpHttpServer(): Promise<void> {
  const host = process.env.POLYMARKET_MCP_HOST ?? DEFAULT_HOST;
  const port = Number.parseInt(process.env.POLYMARKET_MCP_PORT ?? String(DEFAULT_PORT), 10);
  const app = createMcpExpressApp({ host });

  app.disable("x-powered-by");

  app.get("/healthz", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.all("/mcp", async (req: Request, res: Response) => {
    try {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined
      });
      const server = createPolymarketMcpServer();

      res.on("close", () => {
        void transport.close();
      });

      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (res.headersSent) {
        res.end();
        return;
      }

      res.status(500).json({ error: message });
    }
  });

  const httpServer = await new Promise<Server>((resolve, reject) => {
    const server = app.listen(port, host, (error?: Error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(server);
    });
  });

  process.on("SIGINT", () => {
    httpServer.close(() => process.exit(0));
  });
  process.on("SIGTERM", () => {
    httpServer.close(() => process.exit(0));
  });

  process.stderr.write(`polymarket-mcp listening at http://${host}:${port}/mcp\n`);
}
