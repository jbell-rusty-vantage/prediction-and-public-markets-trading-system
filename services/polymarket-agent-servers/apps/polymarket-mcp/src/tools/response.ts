import { normalizePolymarketError } from "polymarket-client";

export type ToolTextResult = { content: Array<{ type: "text"; text: string }> };
export type ToolHandler = (input: unknown) => Promise<unknown>;

export function toolText(data: unknown): ToolTextResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

export async function runTool(handler: ToolHandler, input: unknown): Promise<ToolTextResult> {
  try {
    return toolText({
      success: true,
      data: await handler(input)
    });
  } catch (error) {
    return toolText({
      success: false,
      error: normalizePolymarketError(error)
    });
  }
}
