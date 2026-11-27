// READ-ONLY authenticated check. Skips the geoblock gate that validateAuth applies,
// so it proves whether the L2 API credentials work. Only GET-style reads: no order
// create/post/cancel path is imported or called.
import { getAllowances, getBalance, getUserOrders } from "polymarket-client";
import { getConfig } from "polymarket-config";

async function step(name: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    const result = await fn();
    process.stdout.write(`${JSON.stringify({ name, ok: true, result }, null, 2)}\n`);
  } catch (error) {
    const e = error as { message?: string; status?: number; type?: string };
    process.stdout.write(
      `${JSON.stringify({ name, ok: false, type: e.type, status: e.status, message: e.message })}\n`,
    );
  }
}

async function main(): Promise<void> {
  const config = getConfig();
  await step("balance (COLLATERAL)", () => getBalance({ asset_type: "COLLATERAL" }, config));
  await step("allowances (COLLATERAL)", () => getAllowances({ asset_type: "COLLATERAL" }, config));
  await step("open orders (first page)", async () => {
    const orders = await getUserOrders({ first_page_only: true }, config);
    return { open_order_count: orders.length };
  });
}

main().catch((e) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
