# Torn API data catalogue — RC3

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
| Planner | /v2/user/education, missions, organizedcrime, virus | 5 min |
| Skill, record and property | /v2/user/skills, criminalrecord, property, workstats | 15–30 min |
| Inventory | /v2/user/inventory?cat=CATEGORY&offset=0&limit=250 | 15 min |
| Public market | /v2/market/{itemId}/itemmarket | 15 min local; Torn cache may be 1 hour |
| Public catalogues | /v2/torn/items, companies, merits, education, museum, gyms, calendar | 24 h |
| Bank and stock catalogue | /v2/torn/bank, stocks | 30, 5 min |

The foreground scheduler runs core sync once per minute and extras every five minutes; deferred reads can resume per minute if the budget permits. Exact endpoint TTL and server cache timestamps govern actual HTTP. Automatic background is optional. Inventory auto-loads Candy, Booster, Drug, Special, Flower, Plushie, Artifact, Medical, Alcohol, Energy Drink, Supply Pack; other supported categories on demand. Inventory pages use the documented category and bounded pagination, validate schema and reject changed observations. A truncated or inaccessible category is not evidence of zero holdings.

Quotes resolve a compact list of verified supplies and shop-spread candidates, not arbitrary mass scanning. Listing quantities are bounded; historical graphs use distinct server-cache observations.

All actual outgoing requests use a private Authorization header. The governor strips key query parameters before transmission, validates API origin, serializes HTTP reads, deduplicates, limits requests in rolling windows, reserves core capacity, backs off and preserves stale observations with warnings. The default 55/min budget cannot see other clients' calls. The key is not in exported diagnostics.

Missing data is shown as unavailable. Education, stock, travel, museum and merit recommendations are informational; no actual game actions or exact future results are promised. See [privacy](PRIVACY_AND_API_USAGE.md), [user guide](USER_GUIDE.md), [acceptance checklist](REAL_ACCOUNT_TEST_PLAN.md).
