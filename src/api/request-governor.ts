/** All reads go through this governor, including pagination. No key in cache identifiers. */
export type FailureKind="key"|"permission"|"budget"|"rate-limit"|"offline"|"service"|"api"|"schema"|"storage"|"paused"|"internal";
export interface FailureInfo {kind:FailureKind;code?:number;httpStatus?:number;retryAt?:number}
export type ReadResult<T = unknown> =
  | { ok: true; data: T; updatedAt: number; stale: boolean; warning?: string; failure?:FailureInfo }
  | { ok: false; error: string; errorCode?: number; failure?:FailureInfo };
export function failureKind(code?:number,status?:number):FailureKind{
 if(DEAD_KEY_CODES.includes(code??-1)||status===401)return "key";
 if(code===7||code===16||status===403)return "permission";
 if(code===5||code===8||status===429)return "rate-limit";
 if([9,12,14,17,24].includes(code??-1)||status!==undefined&&status>=500)return "service";
 return "api";
}
export function failureFrom(result:ReadResult|undefined):FailureInfo|undefined{
 if(!result)return;
 if(result.failure)return result.failure;
 if(!result.ok)return {kind:result.errorCode!==undefined?failureKind(result.errorCode):"internal",code:result.errorCode};
}
export const FAILURE_LABELS:Record<FailureKind,string>={key:"API key unavailable",permission:"Permission unavailable",budget:"Deferred by local budget", "rate-limit":"Torn rate limit",offline:"Network / offline",service:"Torn service unavailable",api:"Torn API rejected request",schema:"Response schema unavailable",storage:"Local storage unavailable",paused:"Sync paused",internal:"Companion internal error"};
export function failureLabel(r:ReadResult|undefined):string{
 const f=failureFrom(r);return f?FAILURE_LABELS[f.kind]:"Not observed";
}
export interface CacheEntry { data: unknown; updatedAt: number }
export interface GovernorState { calls: number[]; blockedUntil: number; blockedBy?:FailureKind }
export interface GovernorStorage {
  read(id: string): Promise<CacheEntry | undefined>;
  write(id: string, entry: CacheEntry): Promise<void>;
  readBudget(): Promise<GovernorState | undefined>;
  writeBudget(state: GovernorState): Promise<void>;
  readDenial?(id:string):Promise<{until:number;failure:FailureInfo}|undefined>;
  writeDenial?(id:string,value:{until:number;failure:FailureInfo}):Promise<void>;
}
export const DEAD_KEY_CODES = [1, 2, 10, 13, 18];
export class ApiFailure extends Error {
  constructor(message: string, readonly code?: number, readonly info:FailureInfo={kind:code===undefined?"schema":failureKind(code),code}) { super(message); }
}
export function redact(value: unknown, secret: string): unknown {
  if (typeof value === "string") {
    let safe = secret ? value.split(secret).join("[redacted]") : value;
    safe = safe.replace(/([?&](?:key|api_key|apikey)=)[^&#\s]*/gi, "$1[redacted]");
    return safe;
  }
  if (Array.isArray(value)) return value.map(x => redact(x, secret));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .filter(([k]) => !/^(?:key|api_key|apikey|authorization|tornApiKey|token|access_token|secret)$/i.test(k)&&(!secret||!k.includes(secret)))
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
  private telemetry=new Map<string,{ttl:number;hits:number;misses:number;requests:number;lastFetch?:number;lastAttempt?:number;reason?:string;failure?:FailureInfo}>();
  diagnostics(){return [...this.telemetry.entries()].map(([id,v])=>({endpoint:id.replace(/^(quote|torn:subcrime|user:crime-stat):\d+$/,"$1").replace(/^(activity|crime):day:.+$/,"$1:day").replace(/^faction:own-chain:.+$/,"faction:own-chain").replace(/^(progress:(?:detail:)?historic:\d+):.+$/,"$1"),...v}));}
  private metric(id:string,ttl:number){let m=this.telemetry.get(id);if(!m){m={ttl,hits:0,misses:0,requests:0};if(this.telemetry.size>=500)this.telemetry.delete(this.telemetry.keys().next().value!);this.telemetry.set(id,m);}return m;}
  private state?: GovernorState;
  constructor(private secret: string, private storage: GovernorStorage, private budget: () => number,
              private fetcher: typeof fetch = fetch, private now = Date.now) {}
  evict(prefix:string) { for(const id of this.cache.keys())if(id.startsWith(prefix))this.cache.delete(id); }
  stop() { this.invalid = true; this.controller.abort(); this.cache.clear(); }
  private check() { if (this.invalid) throw new ApiFailure("Connection changed or key disabled.", 2); }
  private async network(url: string, reserve=0, onRequest?:()=>void): Promise<unknown> {
    const run = this.queue.then(async () => {
      this.check();
      const address = new URL(url);
      if (address.origin !== "https://api.torn.com" || !address.pathname.startsWith("/v2/") || address.username || address.password)
        throw new ApiFailure("Blocked unexpected API address.");
      address.searchParams.delete("key");
      address.searchParams.delete("api_key");
      const now = this.now();
      let state:GovernorState;
      try{state=this.state??=await this.storage.readBudget()??{calls:[],blockedUntil:0};}
      catch{throw new ApiFailure("Local request budget could not be read. No request sent.",undefined,{kind:"storage"});}
      state.calls = state.calls.filter(t => t > now - 60_000 && t <= now);
      if (state.blockedUntil > now) throw new ApiFailure("API cooling down; will retry automatically.", 5,{kind:state.blockedBy??"rate-limit",retryAt:state.blockedUntil});
      const ceiling=Math.max(1,this.budget()-reserve);
      if (state.calls.length >= ceiling) throw new ApiFailure(reserve?"Optional sync deferred to reserve core account budget.":"Local request budget reached; will retry automatically.", 5,{kind:"budget",retryAt:Math.min(...state.calls)+60_000});
      state.calls.push(now);
      try{await this.storage.writeBudget(state);}catch{throw new ApiFailure("Request budget could not be persisted. No request sent.",undefined,{kind:"storage"});}
      this.check();
      try {
        // Native browser fetch is a Web IDL method: invoking it as this.fetcher(...)
        // binds the RequestGovernor instance and throws "Illegal invocation" in
        // a Chrome worker. Call it detached; injected test transports work too.
        onRequest?.();
        const fetcher = this.fetcher;
        const response = await fetcher(address.toString(), {
          method: "GET", cache: "no-store", credentials: "omit", redirect: "error",
          headers: { Authorization: "ApiKey " + this.secret },
          signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(15_000)])
        });
        // Parse HTTP-level failures even if Torn/proxy returned HTML or an
        // empty body. Never persist raw response text or exception details.
        let payload:unknown;try{payload=await response.json();}catch{/* HTTP status remains available */}
        this.check();
        const root=payload&&typeof payload==="object"&&!Array.isArray(payload)?payload as {error?:{code?:unknown}}:undefined;
        if(!response.ok||root?.error){
          const code=typeof root?.error?.code==="number"?root.error.code:undefined;
          const kind=failureKind(code,response.status);
          const info:FailureInfo={kind,code,httpStatus:response.status};
          if(DEAD_KEY_CODES.includes(code??-1)||response.status===401){this.stop();throw new ApiFailure("API key invalid, paused or unavailable. Reconnect in the workspace.",DEAD_KEY_CODES.includes(code??-1)?code:2,info);}
          if(kind==="permission")throw new ApiFailure("This selection is not included in your API key.",code??16,info);
          if(kind==="rate-limit"||kind==="service"){
            this.failures++;
            // Honour Retry-After when present, while retaining a bounded backoff.
            const header=response.headers?.get("Retry-After"),numericRetry=header!==null&&header!==undefined&&/^\d+$/.test(header)?Number(header)*1000:header?Date.parse(header)-this.now():0;
            state.blockedUntil=this.now()+Math.min(15*60_000,Math.max(Number.isFinite(numericRetry)?numericRetry:0,60_000*2**Math.min(4,this.failures-1)));
            info.retryAt=state.blockedUntil;state.blockedBy=kind;
            await this.storage.writeBudget(state).catch(()=>undefined);
          }
          throw new ApiFailure(code!==undefined?"Torn API error "+code+".":"Torn API request failed (HTTP "+response.status+").",code??(response.status===429?5:undefined),info);
        }
        if(!root)throw new ApiFailure("Torn API response was not a recognized JSON object.",undefined,{kind:"schema"});
        this.failures = 0;
        return redact(payload, this.secret);
      } catch (error) {
        if (error instanceof ApiFailure) throw error;
        if (this.invalid) this.check();
        this.failures++;
        state.blockedBy="offline";
        state.blockedUntil = this.now() + Math.min(300_000, 15_000 * 2 ** Math.min(5, this.failures - 1));
        await this.storage.writeBudget(state).catch(()=>undefined);
        // Never propagate a fetch exception: URLs and request headers may contain credentials.
        throw new ApiFailure("Torn API is unreachable; will retry automatically.",undefined,{kind:"offline",retryAt:state.blockedUntil});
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
    const metric=this.metric(id,ttl);
    try {
      this.check();
      cached = this.cache.get(id) ?? await this.storage.read(id).catch(()=>undefined);
      this.check();
      if (cached && this.now() >= cached.updatedAt && this.now() - cached.updatedAt < ttl){
        metric.hits++;metric.lastFetch=cached.updatedAt;metric.reason="fresh cache";metric.failure=undefined;
        return { ok: true, data: cached.data as T, updatedAt: cached.updatedAt, stale: false };}
      metric.misses++;metric.reason=cached?"expired":"missing";
      const persisted=await this.storage.readDenial?.(id).catch(()=>undefined);
      if(persisted&&persisted.until>this.now())throw new ApiFailure("Selection unavailable; permission recheck deferred.",persisted.failure.code,persisted.failure);
      const blocked = this.denied.get(id);
      if (blocked && blocked.until > this.now()) throw blocked.error;
      const data = await loader(url => this.network(url,reserve,()=>{metric.requests++;metric.lastAttempt=this.now();}));
      this.check();
      const entry = { data: redact(data, this.secret), updatedAt: this.now() };
      this.cache.set(id, entry);metric.lastFetch=entry.updatedAt;metric.failure=undefined;
      await this.storage.write(id, entry).catch(() => undefined); // session quota is not fatal
      this.check();
      return { ok: true, data: entry.data as T, updatedAt: entry.updatedAt, stale: false };
    } catch (err) {
      const e = err instanceof ApiFailure ? err : new ApiFailure("Response could not be safely interpreted.",undefined,{kind:"internal"});
      let failure=e.info;
      if (e.info.kind==="permission" || e.code===21 || e.code===4){
        const until=e.info.retryAt??this.now()+60*60_000;failure={...e.info,retryAt:e.info.retryAt??until};
        const next=new ApiFailure(e.message,e.code,failure);
        this.denied.set(id,{until,error:next});
        // A cached denial must not extend every time it is read.
        if(e.info.retryAt===undefined)await this.storage.writeDenial?.(id,{until,failure}).catch(()=>undefined);
      }
      metric.failure=failure;
      if (!this.invalid && e.info.kind !== "permission" && e.info.kind !== "key" && cached) return { ok: true, data: cached.data as T, updatedAt: cached.updatedAt, stale: true, warning: e.message, failure };
      return { ok: false, error: e.message, errorCode: e.code, failure };
    }
  }
}
