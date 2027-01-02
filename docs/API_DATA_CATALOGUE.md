# Torn API data catalogue — RC4

The released worker uses only the documented official v2 API. References: [OpenAPI](https://www.torn.com/swagger/openapi.json) (6.29.2), [API documentation](https://www.torn.com/api.html), [rules](https://www.torn.com/rules.php). Access is derived from key info; selection permission failures do not prevent unrelated reads.

| Purpose | GET resource | Local freshness target |
|---|---|---|
| Verify ownership and access | /v2/key/info | 30 min |
| Profile | /v2/user/basic | 5 min |
| Resources, cooldowns | /v2/user/bars, cooldowns | 30 sec |
| Travel, wallet | /v2/user/travel, money | 1, 5 min |
| Current holdings and refills | /v2/user/stocks, refills, travelinventory | 5 min |
| Account training and job | /v2/user/battlestats, gym, job, jobpoints, perks | 15–30 min |
| Finance | /v2/user/networth | 30 min |
| Account awards | /v2/user/honors, medals (category details), merits | 30–60 min |
| Historical progress | /v2/user/personalstats?stat=(10 documented names), optional timestamp | 30 min current; 12 h dated baseline |
| Selected activity journal | /v2/user/log?log=(catalogue-selected IDs)&from=...&to=... or nanostamp | 5 min today; 60 min yesterday |
| Published log types | /v2/torn/logtypes | 24 h; only when scoped journal is enabled |
| Planner | /v2/user/education, missions, organizedcrime, virus | 5 min |
| Skill, record and property | /v2/user/skills, criminalrecord, property, workstats | 15–30 min |
| Inventory | /v2/user/inventory?cat=CATEGORY&offset=0&limit=250 | 15 min |
| Public market | /v2/market/{itemId}/itemmarket | 15 min local; Torn cache may be 1 hour |
| Public catalogues | /v2/torn/items, companies, merits, education, museum, gyms, calendar | 24 h |
| Bank and stock catalogue | /v2/torn/bank, stocks | 30, 5 min |

The foreground scheduler runs core sync once per minute and extras every five minutes; deferred reads can resume per minute if the budget permits. Exact endpoint TTL and server cache timestamps govern actual HTTP. Automatic background is optional. Inventory auto-loads Candy, Booster, Drug, Special, Flower, Plushie, Artifact, Medical, Alcohol, Energy Drink, Supply Pack, Collectible and Other; other supported categories on demand. Inventory pages use the documented category and bounded pagination, validate schema and reject changed observations. A truncated or inaccessible category is not evidence of zero holdings.

Quotes resolve a compact list of verified supplies, shop-spread candidates, up to three unprotected inventory candidates and up to three stock payout items, not arbitrary mass scanning. Listing quantities are bounded; historical graphs use distinct server-cache observations.

All actual outgoing requests use a private Authorization header. The governor strips key query parameters before transmission, validates API origin, serializes HTTP reads, deduplicates, limits requests in rolling windows, reserves core capacity, backs off and preserves stale observations with warnings. The default 55/min budget cannot see other clients' calls. The key is not in exported diagnostics.

Missing data is shown as unavailable. Education, stock, travel, museum and merit recommendations are informational; no actual game actions or exact future results are promised. See [privacy](PRIVACY_AND_API_USAGE.md), [user guide](USER_GUIDE.md), [acceptance checklist](REAL_ACCOUNT_TEST_PLAN.md).

## Activity and progress coverage

The journal requests only catalogue-confirmed IDs matching exact supported gym, Xanax/Ecstasy use and energy/nerve refill titles. It intersects custom log permissions before sending requests. It does not request all logs or any target player, transfers or messages. Each UTC day is bounded to three 100-row pages, using the documented nanostamp cursor without following returned URLs. Exact titles and dynamic numeric energy fields may vary; unrecognized rows and missing energy are reported incomplete, not counted as zero. Only derived counts, observed energy, recent selected event kind/time, and coverage leave the reader; complete prior-day aggregates only are eligible for archival. An Ecstasy→gym time sequence is not proof of a Happy Jump.

Historical queries request at most ten canonical stat names. Baselines are dates 7/30 days before the current UTC day; the server chooses the actual historic observation. Comparisons require two valid different timestamps. Merit pace estimates additionally require exact award description, target, category and current-counter agreement, a positive measured pace and a recent current sample.

### RC11 additional projection / selected-log coverage

| Purpose | Same documented GET resource | Freshness / constraints |
|---|---|---|
| Optional crime outcome observations | /v2/user/log with explicit log IDs, from/to and nanostamp | 10 min current day, 2 h previous day; 3 × 100 records maximum; catalogue and key-scope intersection |
| Merit allocation | Existing /v2/user/merits and /v2/torn/merits | Reconcile spent points against levels; no assumption of missing zero levels unless reconciled |
| Observed flight | Existing /v2/user/travel | Current departed_at, arrival_at and recognized method only; no future method eligibility |
| Native row projection | Existing cached selections only | No DOM-triggered reads or new endpoint; exact visible labels only |

References: [official API schema](https://www.torn.com/swagger/openapi.json), [key permissions](https://www.torn.com/api.html), [Torn scripting rules](https://www.torn.com/forums.php?p=threads&t=16037108), [merit reference](https://wiki.torn.com/wiki/Merit). Dynamic selected-log payloads are not a stable typed general schema; unsupported families/fields are unknown rather than inferred. Public evidence for recognized pairs is used only to support the bounded parser, not to request other players' information.


### RC12 verified official schemas (2027-01-02)

| Selection | Access/cache | Projection and limitations |
|---|---|---|
| torn/crimes | Public / 24h | Crime IDs, names, enhancer identifiers/names and unique totals; ID allowlist. |
| torn/{crimeId}/subcrimes | Public / 24h | Subcrime ID/name/nerve cost, not current eligibility. |
| user/{crimeId}/crimes | Minimal, verified key owner / 60m | Total/success/fail/critical_fail and subcrime counters, nerve_spent, skill, rewards.money, distinct unique count; no raw unique IDs or miscellaneous payload. Lifetime reported money is not net profit. |
| user/races | Minimal, verified key owner / 60m | One bounded recent page; own finished result, reported skill gain, track, start, used car class, placement/crash. No other participants or race/car instance identifiers. |
| user/racingrecords | Minimal, key owner / 60m | Track and personal lap record comparison by car. Current Swagger integer unit unspecified; no verified duration claim. |
| user/bars.bars.chain | Existing short TTL / no extra request | Nullable own faction chain, current/max/start/cooldown, timeout seconds. Local expiry cannot establish broken/completed state. |

Source: [official OpenAPI](https://www.torn.com/swagger/openapi.json), schemas UserCrimesResponse, TornCrimesResponse, TornSubcrimesResponse, UserRacingRecordsResponse, UserRacesResponse, RacerDetails, UserBars and FactionOngoingChain. No unverified travel stock/cost, training gains, or faction-war targeting.

## RC13 bounded additions — official OpenAPI 6.29.2
- Existing `GET /v2/user/personalstats` (authorized `personalstats` selection) accepts up to ten names. Separate bounded current/7/30 day requests for `strength,speed,defense,dexterity,respectforfaction,rankedwarhits,racingskill,timespenttraveling,itemmarketrevenue,itemmarketfees`. Use the response's own timestamp; no interpolation. Exact whole-day energy pairing demands complete matching gym log sample totals, otherwise unavailable. It does not establish causal gains/cost.
- `GET /v2/faction/chainreport` only when fresh key-info confirms own faction and `chainreport` selection. Project matching owner attack totals, war/assist/retaliation/bonus counts and respect total. Drop all other member data before cache; never target other players.
- Crime public catalogue unique IDs match own unique records worker-side; unmatched or malformed data cannot imply completion. Optional `inventory?cat=Enhancer` / `Tool` reads share normal bounded inventory governor. Explicit inventory timestamp/completeness required before displaying zero. Enhancers are not proven prerequisites.
- `user/travelinventory` projects capacity and slot occupancy only; existing `user/travel` timestamps and method describe the scheduled flight. Current property/stock/job entitlement checks use public published free-flight references, not actual trip receipts. Foreign availability and realized profit unknown.
- Selected log dynamic data is not schema-typed: only recognized existing crime record types and explicit validated money-gained/lost are counted, with separate sample counts. No arbitrary data fields, inferred expenses or full net-profit claim. No added game actions or network outside official API GET.
