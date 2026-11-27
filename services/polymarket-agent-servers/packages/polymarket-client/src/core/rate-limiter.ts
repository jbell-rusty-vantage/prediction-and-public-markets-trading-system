export type CheckResult = { ok: boolean; skipped?: boolean; message?: string };
export type EndpointGroup = "gamma" | "clobPublic" | "clobAuth" | "data";
export type QueryValue =
  | string
  | number
  | boolean
  | Array<string | number | boolean>
  | undefined;
export type QueryParams = Record<string, QueryValue>;

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_RETRIES = 2;
export const SAFE_BODY_LIMIT = 2_000;

export const groupDelaysMs: Record<EndpointGroup, number> = {
  gamma: 150,
  clobPublic: 100,
  clobAuth: 250,
  data: 150,
};

export class InMemoryRateLimiter {
  private readonly nextAvailableAt = new Map<EndpointGroup, number>();
  private readonly chains = new Map<EndpointGroup, Promise<void>>();

  async acquire(group: EndpointGroup): Promise<void> {
    const previous = this.chains.get(group) ?? Promise.resolve();
    const current = previous.then(async () => {
      const now = Date.now();
      const waitMs = Math.max(0, (this.nextAvailableAt.get(group) ?? 0) - now);
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }

      this.nextAvailableAt.set(group, Date.now() + groupDelaysMs[group]);
    });

    this.chains.set(
      group,
      current.catch(() => {
        // Keep the limiter queue alive after caller failures.
      }),
    );

    await current;
  }
}

export const defaultRateLimiter = new InMemoryRateLimiter();
