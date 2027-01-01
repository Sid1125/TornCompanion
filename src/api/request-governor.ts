/** All reads go through this governor, including pagination. No key in cache identifiers. */
export type ReadResult<T = unknown> =
  | { ok: true; data: T; updatedAt: number; stale: boolean; warning?: string }
  | { ok: false; error: string; errorCode?: number };
export interface CacheEntry { data: unknown; updatedAt: number }
export interface GovernorState { calls: number[]; blockedUntil: number }
export interface GovernorStorage {
  read(id: string): Promise<CacheEntry | undefined>;
  write(id: string, entry: CacheEntry): Promise<void>;
  readBudget(): Promise<GovernorState | undefined>;
  writeBudget(state: GovernorState): Promise<void>;
}
export const DEAD_KEY_CODES = [1, 2, 10, 13, 18];
export class ApiFailure extends Error {
  constructor(message: string, readonly code?: number) { super(message); }
}
export function redact(value: unknown, secret: string): unknown {
  if (typeof value === "string") {
    let safe = secret ? value.split(secret).join("[redacted]") : value;
    safe = safe.replace(/([?&](?:key|api_key|apikey)=)[^&#\s]*/gi, "$1[redacted]");
    return safe;
  }
  if (Array.isArray(value)) return value.map(x => redact(x, secret));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .filter(([k]) => !/^(?:key|api_key|apikey|authorization|tornApiKey)$/i.test(k))
    .map(([k, v]) => [k, redact(v, secret)]));
  return value;
}
export class RequestGovernor {
  private inFlight = new Map<string, Promise<ReadResult>>();
  private cache = new Map<string, CacheEntry>();
  private denied = new Map<string, { until: number; error: ApiFailure }>();
  private queue: Promise<unknown> = Promise.resolve();
  private controller = new AbortController();
  private invalid = false;
  private failures = 0;
  private state?: GovernorState;
  constructor(private secret: string, private storage: GovernorStorage, private budget: () => number,
              private fetcher: typeof fetch = fetch, private now = Date.now) {}
  evict(prefix:string) { for(const id of this.cache.keys())if(id.startsWith(prefix))this.cache.delete(id); }
  stop() { this.invalid = true; this.controller.abort(); this.cache.clear(); }
  private check() { if (this.invalid) throw new ApiFailure("Connection changed or key disabled.", 2); }
  private async network(url: string, reserve=0): Promise<unknown> {
    const run = this.queue.then(async () => {
      this.check();
      const address = new URL(url);
      if (address.origin !== "https://api.torn.com" || !address.pathname.startsWith("/v2/") || address.username || address.password)
        throw new ApiFailure("Blocked unexpected API address.");
      address.searchParams.delete("key");
      address.searchParams.delete("api_key");
      const now = this.now();
      const state = this.state ??= await this.storage.readBudget() ?? { calls: [], blockedUntil: 0 };
      state.calls = state.calls.filter(t => t > now - 60_000 && t <= now);
      if (state.blockedUntil > now) throw new ApiFailure("API cooling down; will retry automatically.", 5);
      const ceiling=Math.max(1,this.budget()-reserve);
      if (state.calls.length >= ceiling) throw new ApiFailure(reserve?"Optional sync deferred to reserve core account budget.":"Local request budget reached; will retry automatically.", 5);
      state.calls.push(now);
      await this.storage.writeBudget(state);
      this.check();
      try {
        // Native browser fetch is a Web IDL method: invoking it as this.fetcher(...)
        // binds the RequestGovernor instance and throws "Illegal invocation" in
        // a Chrome worker. Call it detached; injected test transports work too.
        const fetcher = this.fetcher;
        const response = await fetcher(address.toString(), {
          method: "GET", cache: "no-store", credentials: "omit", redirect: "error",
          headers: { Authorization: "ApiKey " + this.secret },
          signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(15_000)])
        });
        const payload = await response.json() as { error?: { code?: number } };
        this.check();
        if (!response.ok || payload?.error) {
          const code = payload?.error?.code;
          if (DEAD_KEY_CODES.includes(code ?? -1)) { this.stop(); throw new ApiFailure("API key invalid, paused or unavailable. Reconnect in the workspace.", code); }
          if (code === 16) throw new ApiFailure("This selection is not included in your API key.", code);
          if (response.status === 429 || [5, 8, 9, 14, 17, 24].includes(code ?? -1) || response.status >= 500) {
            this.failures++;
            state.blockedUntil = this.now() + Math.min(15 * 60_000, 60_000 * 2 ** Math.min(4, this.failures - 1));
            await this.storage.writeBudget(state);
          }
          throw new ApiFailure(code !== undefined ? "Torn API error " + code + "." : "Torn API request failed (HTTP " + response.status + ").", code);
        }
        this.failures = 0;
        return redact(payload, this.secret);
      } catch (error) {
        if (error instanceof ApiFailure) throw error;
        if (this.invalid) this.check();
        this.failures++;
        state.blockedUntil = this.now() + Math.min(300_000, 15_000 * 2 ** Math.min(5, this.failures - 1));
        await this.storage.writeBudget(state);
        // Never propagate a fetch exception: URLs and request headers may contain credentials.
        throw new ApiFailure("Torn API is unreachable; will retry automatically.");
      }
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
  /** Cache-only observation for rebuilding optional candidate lists after MV3
   * worker suspension. Does not consume a request or advance the observation. */
  async peek(id:string,ttl:number):Promise<ReadResult|undefined>{
    if(this.invalid)return undefined;
    try{
      const entry=this.cache.get(id)??await this.storage.read(id),now=this.now();
      if(!entry||this.invalid)return undefined;
      return {ok:true,data:entry.data,updatedAt:entry.updatedAt,stale:now<entry.updatedAt||now-entry.updatedAt>=ttl};
    }catch{return undefined;}
  }
  read<T>(id: string, ttl: number, loader: (get: (url: string) => Promise<unknown>) => Promise<T>, reserve=0): Promise<ReadResult<T>> {
    const existing = this.inFlight.get(id);
    if (existing) return existing as Promise<ReadResult<T>>;
    const task = this.load(id, ttl, loader, reserve);
    this.inFlight.set(id, task);
    void task.finally(() => this.inFlight.delete(id));
    return task;
  }
  private async load<T>(id: string, ttl: number, loader: (get: (url: string) => Promise<unknown>) => Promise<T>, reserve=0): Promise<ReadResult<T>> {
    let cached: CacheEntry | undefined;
    try {
      this.check();
      cached = this.cache.get(id) ?? await this.storage.read(id);
      this.check();
      if (cached && this.now() >= cached.updatedAt && this.now() - cached.updatedAt < ttl)
        return { ok: true, data: cached.data as T, updatedAt: cached.updatedAt, stale: false };
      const blocked = this.denied.get(id);
      if (blocked && blocked.until > this.now()) throw blocked.error;
      const data = await loader(url => this.network(url,reserve));
      this.check();
      const entry = { data: redact(data, this.secret), updatedAt: this.now() };
      this.cache.set(id, entry);
      await this.storage.write(id, entry).catch(() => undefined); // session quota is not fatal
      this.check();
      return { ok: true, data: entry.data as T, updatedAt: entry.updatedAt, stale: false };
    } catch (err) {
      const e = err instanceof ApiFailure ? err : new ApiFailure("Response could not be safely interpreted.");
      if (e.code === 16 || e.code === 21 || e.code === 4) this.denied.set(id, { until: this.now() + 60 * 60_000, error: e });
      if (!this.invalid && e.code !== 16 && cached) return { ok: true, data: cached.data as T, updatedAt: cached.updatedAt, stale: true, warning: e.message };
      return { ok: false, error: e.message, errorCode: e.code };
    }
  }
}
