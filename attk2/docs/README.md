# Crown & Cartography

Open [index.html](../index.html) with the rest of the project folder beside it.
The direct-file launch uses the bundled default data and works offline. The
browser reads the live YAML files on each load when the folder is served over
HTTP. From the project directory:

```sh
python3 -m http.server 8080
```

Open `http://localhost:8080/` in a browser. After you edit the game, a
strategy, the Earth map or any YAML file, rebuild the offline game and
the optimiser's version file for static hosting.

```sh
node assets/build-offline.mjs
```

## North Song optimiser

Open the [North Song optimiser](https://zhonecloud-sketch.github.io/prototypes/attk2/optimiser/)
and select **Autoplay**. For local play on macOS, double-click
[Start North Song.command](../Start%20North%20Song.command) in the `attk2` folder.
Keep the Terminal window open while you play locally.
The [optimiser guide](../optimiser/README.md) explains how to compare
strategies, review saved campaigns and run tests.

## Play

1. Open **Menu**, then **New campaign**, to choose a map, 1–100 founding
   realms, a start year, a starting layout, and a victory rule. A generated map uses a fresh seed
   when the seed field is blank. Select **Regenerate map** to try a new
   preview, or enter a seed to reproduce a world.
   On Earth, **Historical starts** uses the selected year to determine the roster and its territories.
2. Select **Found the realms** to start the new campaign. Close the setup
   panel to return to the current campaign. Role selection opens immediately
   with the default presentation settings.
3. Choose **Spectator** or a founding realm. You may enter a custom name for
   your own realm. Open **Menu** to see the latest event. Select **World
   chronicle** for the full list and **Back to map** to return.
4. Use the header to play or pause. Open **Menu** to step one month, choose
   a speed, or inspect **Leading realms**. At 1× the simulation advances one
   month about every 260 ms in the foreground. Higher speeds advance several
   months per update. Select a realm on the map or in the rankings to view
   its details. A land click also shows its province resources.
5. While ruling, use **Claimable province** in Realm details or select a
   neutral province on the map and choose **Claim province**. You can also
   set a research focus and foreign policy, declare war, or choose which
   belligerent receives a peace offer.
   Drag to pan and zoom in to inspect small territories. In **Menu**, check
   **Focus country** to frame the selected realm and its immediate neighbors,
   including sea-route connections. On Earth, focus stays on the capital
   region when land is separated by wide gaps or the map edge. The camera
   refits after border changes. Uncheck **Focus country**
   to pan or zoom to remote provinces. On mobile,
   the Earth overview shows at most 90% of playable land at launch and reset.
   Reset keeps the selected realm in frame while focus is active.
   Uniform red circles mark capitals, sized below the smallest province.
   The overview shows the selected and player
   capitals. Zoom in to reveal nearby capitals with room for a marker.

| Starting layout | Initial ownership |
| --- | --- |
| Isolated starts (default) | One founding province per realm. Other land is unclaimed. |
| Divide all land | Every province is assigned. Connected regions grow with priority given to the realm with the least land. |
| Historical starts (Earth only) | Dated historical boundaries assign whole playable provinces to documented realms. The year determines the starting roster and land without a recorded owner stays unclaimed. |

AI rulers compare routes across adjoining neutral provinces and sea links.
A small province can open a route to larger ones. Each ruler checks the
route again before each claim. A stable realm with enough funds can use
Expansion to claim land each month. The player chooses where to expand.
After campaign setup, only a successful revolt creates a new realm. Isolated Earth campaigns
with at least two initial realms reserve one procedural founder for mainland
North America and one for mainland South America. Larger rosters also
reserve founders for large landmasses outside the historical starting
roster, such as mainland Australia.
Short crossings follow the shoreline, including the Torres Strait.

| Victory rule | Winning condition |
| --- | --- |
| Time limit | Most land at the deadline. Population breaks ties. |
| Total conquest | One realm holds every playable province. |
| Land dominance | A realm reaches the chosen share of playable land. The default is 20%. |

Ranking and victory use the area of each province. Earth uses fixed
administrative polygons in Equal Earth projection. Generated worlds
build a coastline from an elevation field, then group land into irregular
provinces using weighted sites. The owner layer, shoreline and click
detection use the same geometry. Antarctica is outside the playable
Earth map. Sea routes connect otherwise separated land.
Country names fit a horizontal line or shallow arch across the largest
connected part of each realm. The names are recalculated as borders move.
Armies converge on a marked battlefield. On transferred land the previous
owner's solid color fades into the new owner's color. Smaller labels
appear as you zoom.

Earth terrain uses NASA Blue Marble elevation projected to Equal Earth.
High ridges and valleys cast directional shadows while plains get a
lighter treatment. Terrain and shaded relief use separate layers so
relief stays visible through ownership changes. Lowland, desert, rock,
and snow colors are stylized. Generated worlds use procedural relief.

## Mobile performance

The map reuses realm shapes and redraws borders only in affected areas. Earth
uses fewer vertices for display while province selection and simulation still
use the full boundary data. Battle animations run on a separate map layer,
with up to ten simultaneous encounters on narrow or touch screens.

Higher simulation speeds spread month updates across frames. On busy maps
the campaign may advance more slowly than the selected speed while the map
remains responsive. The campaign waits while its browser tab is hidden.

## Edit the YAML

All data files are in [attributes](../attributes/). Dated records use
quoted, inclusive periods such as `'0985-1014'` or `'-0221--0206'`
for 221–206 BCE. A lifespan can cross eras, as in `'-0063-0014'`.
Coordinates use decimal degrees. Founding borders can diverge from
historical borders immediately.

- Country `id`, `name`, optional `capital`, `period`, `lon`, `lat`, and
  optional `foundingProvinces` containing playable Earth IDs. The order of
  these IDs is the order of preference among eligible seats. A matching
  row can change a realm's name and capital when its period ends.
  [countries.yaml](../attributes/countries.yaml)
- `country` ID, ruler `name`, lifespan `period`, optional `reign`,
  `preferredCountryName`, `charm`, `intelligence`, `lifespan` in years,
  `warmongering`, and `people` orientation. Optional `id` identifies the
  same person across rows. Optional `preferredCountry` supplies the ID of
  the preferred realm when it differs from `country`. System orientation
  is `100 - people`.
  [leaders.yaml](../attributes/leaders.yaml)
- Province `id`, `name`, `period`, and `resource1` through `resource4`.
  An alternate `resources` list is supported. The catalog and weights
  govern procedural resources.
  [provinces.yaml](../attributes/provinces.yaml)
- Historical territory `id`, `name`, `period`, and `provinces` (playable Earth IDs).
  Each province has at most one owner per year. A matching country ID in the
  country catalog supplies the dated name, capital and ruler association.
  [territories.yaml](../attributes/territories.yaml)
- Reviewed opening claims and province subdivisions for the selected year.
  [scenarios.yaml](../attributes/scenarios.yaml) · [Sources and map rebuild](HISTORICAL-SOURCES.md#reviewed-openings-in-1000-ce-and-1000-bce)
- Era `period`, baseline population per province, starting tech levels,
  workforce shares, and technology cost, rates, gains and duration.
  [eras.yaml](../attributes/eras.yaml)
- Global monthly draw chance, weighted random events, and dated events
  with either a country ID or a location and radius.
  [events.yaml](../attributes/events.yaml)
- Per-event cards, pauses and their durations.
  [presentation.yaml](../attributes/presentation.yaml)

Historical names and rulers apply to Earth. Starting realms and revolts both
check the current year and the founding province IDs. The first eligible
living ruler in the leader YAML gets the role. Eligible historical names
follow YAML order, with unused names ahead of names from fallen realms. A
ruler's preferred name can replace the provisional name within the same
group and triggers a **Realm renamed** chronicle event. Names and historical
realm IDs remain reserved while the realm that claimed them survives.
Historical leaders can appear once per campaign. A founding without an
eligible historical name gets a procedural name.

Historical starts uses dated territorial records from [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria).
Coverage runs from 3400 BCE to 2024 CE and varies by year and region. The
conversion maps approximate historical boundaries onto whole playable
provinces. Named rulers in this layout require a matching reign in the leader
YAML. Ordinary simulation rules take over once the campaign begins.

A historical succession also checks the ruler's reign period when supplied.
Generated maps use procedural identities and the shared era rules.
[Historical coverage and sources](HISTORICAL-SOURCES.md)

Open a province panel to see its ID. Earth IDs such as `E-MY-5780` match
the bundled boundary snapshot. IDs such as `P-30jc8tep-3-36` are stable for
the same generated seed. Multiple dated rows can share an ID. Legacy
coordinate-based Earth rows are still supported, and explicit ID rows
take priority. Different seeds let different generated YAML rows apply.

```yaml
provinces:
  - id: E-MY-5780
    name: Malacca Strait
    period: '1400-9999'
    resources: [Spices, Fish, Salt]
```

Starting workforce shares are 10% soldiers, 80% farmers, 5% craftsmen, and
5% businessmen in the medieval default era. Later eras have different
starting shares. Farming advances free workers for craft and trade. The
era's enlistment share and local supply determine how many people can serve.

Military might is soldiers times `(1 + military level / 100)`. Economic
might is population times `(1 + economy level / 100)`. Levels 1, 2, and
100 give multipliers of 1.01, 1.02, and 2.00. Economic might drives monthly
revenue, adjusted by happiness and resources. The treasury pays army
upkeep before funding new research. Wartime troops cost more to maintain.

Farming technology raises each province's population capacity by the
same linear multiplier. At the campaign's starting level, a province
can support twice its starting population. A province above its new
owner's capacity loses population gradually after a transfer.

Intelligence reduces base research duration to 50–90%. Higher levels
and a human-oriented government increase research time.

Stability is a reserve of 0–200 points. Each month it changes by
`(people focus − 50) / 12 + (previous happiness − 50) / 12`. Happiness
stays within 0–100 and changes by `(charm − 50) / 12` minus the
month's war-battle casualties as a percentage of the realm's starting
population for that month. War-related civilian population changes, army supply
attrition, and revolt-suppression losses are handled separately.
At 100–200 stability, monthly revolt risk is zero. Below 100 it is
`(100 − stability) / 1200`, so 70 points give a 2.5% monthly chance. A
realm needs four provinces to split. The
12-month cooldown pauses further revolts unless stability reaches zero.
An uprising has 6–12 months to secure independence. Rebel strength is 10%
of the combined population of its provinces, multiplied by the share of
stability missing from 100. At 50 stability, 20,000 people yield 1,000
rebels. An uprising needs at least 1,000 rebels to take territory. It
disperses at the deadline if it remains below that threshold. A government
detachment assembles until its strength at the revolt site reaches the
rebel headcount or the deadline is due. The standard battle odds then
apply. Rebels meeting the threshold can declare independence if they win or
if defenders are absent at the deadline. A revolt threatening a supply
cut redirects nearby offensive troops to containment and preserves
active defensive posts. Realm details show the current rebel headcount
and remaining time.

Intelligence improves combat odds. Stability points above 100 serve as
a reserve, and the readiness bonus reaches its maximum at 100 points.
Succession deducts the previous ruler's charm from the stability reserve,
whether the death is scheduled or sudden. A realm defending against an
active war pays zero stability points for the succession.

### How AI rulers choose orders

The same strategy runs for every computer-controlled realm, including
new realms that form after revolts. It uses the current map and up to six
annual observations. It weighs the ruler's traits and the victory rule.

- In a timed game, rulers compare their land with the largest rival.
  They estimate how a shrinking lead could change over the next 18 months.
  They also check whether sustained losses could erase their advantage
  within five years. They protect a safe lead near the deadline.
- In a dominance game, rulers react when a realm approaches the target.
  In a conquest game, they keep looking for ways to take the remaining land.
- Before each research project, a ruler checks the military gap at the
  borders, active threats, the farm capacity and the cost of maintaining
  a full army for 18 months. The game finishes the current project first.
- Warmongering affects how often a ruler considers war and the limit on
  voluntary fronts. A ruler avoids new fronts during an uprising. The
  decision also depends on the army already committed, supplies and unrest.
- A ruler ranks neighbors by land value and strength. The best candidates
  get a deployment check. The ruler estimates the time to gather soldiers
  and cross the border, the likely defenders and the land at stake.
  Taking land from a close rival can change both sides of the race.
- A ruler can seek peace to protect exposed territory, contain a revolt
  or leave a stalled or losing front. In peacetime, rulers compare the
  income from eligible vassals. A shortage can prompt a search further away.

The game checks the same legal orders for every realm. The strategy
uses the normal rules for troops, resources, battles and victory.
Players keep control of settlement, research settings, foreign policy,
peace offers and vassalage.

### Peace and deployment

The offering leader's charm helps an offer
succeed. An opponent's warmongering makes peace harder to secure, and
battlefield leverage or pressure on the opponent's other fronts makes
it easier. A truce frees the troops assigned to that border. Players
choose when to use the court's **Offer peace** action.

Armies march over friendly province links and sea routes. Earth uses
great-circle distance, and generated maps use distance in map units scaled
to a world map. Monthly movement allows about 450 km on land and 1,100 km
at sea, with extra time for embarkation. Troops assigned to a front must
reach it before fighting. Each connected group of friendly provinces supplies its own troops. The
regional supply limit is 10% of population. Formations exceeding the limit
keep their assignments, with excess troops suffering attrition as the
shortage continues. Regional strength returns to the supportable level
after three months if the shortage persists. Friendly sea routes count
toward supply. A country needs enough soldiers in the same connected
region to field an additional offensive front after reserving troops for
other fronts and border garrisons. Defenders prioritize crossings by how
many troops would become undersupplied if the crossing fell, with relief
time and enemy strength influencing garrison size. Combat uses the troops
present at the engagement. A successful attack transfers the contested
province. If it was a capital, the surviving realm moves its court.
Decisive wars can end in a truce.

In peacetime, a realm with at least five times a prospective vassal's
military might can propose vassalage. The liege's charm affects acceptance.
Players can request tribute or offer allegiance through the court. Each
month the vassal pays 20% of its own gross income to the liege before
upkeep and research. Both realms keep their rulers, identities, and
territory. A war between them or the elimination of either realm ends
the relationship.

The **Army** button in **Menu** toggles deployed formations and reserves.
The layer is hidden by default at widths of 600 px and below. A marks attack,
D defense, G garrison, R reserve, and S revolt suppression. Arrows
show the current leg of a march. Select a marker or realm to see troop
counts, objectives, and garrison relief times. The map reduces overlapping
markers at low zoom, while realm details list all deployment orders.

When the strongest military has more than twice the might of the runner-up,
its neighbors form a border alliance if there are at least two. Military
might uses the same national combat power shown in realm details. Members
make peace with one another, and eligible AI members join the defense if
the target attacks a member. Players choose whether to join the fighting.
Membership follows current borders. The alliance lasts until the target
loses first place in military might, even if its lead falls below double.

### Events

Random scopes are `country`, `severalCountries`, `leader`, and
`severalLeaders`. A multi-target event can specify `count`. Supported
effects are `death`, `maimed`, `charm`, `epidemic`, `revolt`,
`technology`, `tide`, `happiness`, `stability`, and `treasury`.
Technology effects take a `field` of `economy`, `military`, or
`farming`. Use `factor` for epidemic survival, `amount` for additive
effects, and `months` for the duration of an advantage.

Historical events require `year` and a `month` from 1 through 12. A
`country` filters by historical ID. For coordinates, `radius` is
measured in projected map units and selects realms holding land in that
area. Wounds and tide events select belligerents. Random uprisings
require low stability and enough land to secede.

### Event display and pauses

Each category in `presentation.yaml` has independent `display` and
`pause` switches. A `spawn` card displays the new nation's ruler,
population, military, technology, and workforce. Both switches default
to false for every category. Victory still stops the simulation and the
map chronicle still records campaign events.

`durationSeconds` supplies the default duration. Set `seconds` on a category
to give it its own duration. Use `eventOverrides` with an ID from
`events.yaml` to change a specific scripted or random event. Pauses queue
in order. During fast play, display-only notices keep the latest pending
card so the chronicle remains the place to read intermediate entries.

```yaml
durationSeconds: 5
presentation:
  spawn: {display: true, pause: false}
  battle: {display: false, pause: true, seconds: 2}
eventOverrides:
  plague: {display: true, pause: true, seconds: 3}
```

The World chronicle lists the most recent 1,200 entries. **Your realm**
retains the chosen realm’s event history. Pause an Allegiance campaign and
open **Story telling**. **Novel** follows the people who lived through the
campaign. **Detailed chronicle** includes the figures behind it. You can also
read a **Court memoir** or **Witness account**. The index links back to each
event. See [Reviewing the narration](STORY-TEMPLATES.md) to edit the prose,
names and conditions or replay the reviewed campaign.

## Verify

Run the tests from this directory with Node.js:

```sh
node --test tests/*.test.mjs
```

The engine suite covers projection, both starting layouts, 100 founders,
seed determinism, province IDs, date ranges, traits, resources, research,
succession, events, battles, diplomacy, spawns and victory thresholds.
It simulates full conquests on both map types. The offline bootstrap
suite tests immediate role selection, card and pause overrides, battle
overlays, chronicle navigation, and updated YAML loading.

For a live browser check, use 320 × 568, 390 × 844, 844 × 390,
and a desktop viewport. With **Menu** closed, check that the map covers more
than 80% of the viewport. Open **Menu** to check the map legend and expand
**Leading realms**. Found one
or two realms and verify that role selection opens immediately. Start a
campaign and check zoom, province selection, player centering, battles, and
solid-color handover fades. Use **World chronicle** and **Back to map**. Enable a timed card and
confirm the date holds only when its `pause` switch is on.
Open over HTTP after editing a YAML value and confirm the data updates.

## Compare AI decisions

Run `node tools/strategy-study.mjs` from this directory to compare the
updated rulers with the previous decision rules. The study runs 24 games
on generated maps with a 25-year time limit. Each world has six rulers
using each strategy. All 12 rulers compete independently.

The study uses six seeds. It tests both isolated and divided starts.
It swaps the strategies between starting positions for the second game
of each pair. A new revolt state inherits its parent’s strategy. The game
awards victory to one realm. The study counts the strategy of that realm.
The updated rulers won all 12 isolated games and 10 of the 12 divided
games in the initial trial. These results describe these matchups only.

## Stability succession trials

`node tools/stability-study.mjs 1` replays the first paired round and
writes JSON Lines. Pass a round number from 1 to 10. Each pair starts
with the same Earth seed and follows the first-ranked realm at the
first peaceful handover after month 300. The two profiles set the
recorded ruler traits, happiness, and stability at handover. Each run
ends after 300 months, earlier elimination, or an additional succession.
The primary threshold is a net loss of at least one-third of inherited
land area. The results also record net province count and losses of
original province IDs.

- [Trial summary](../analysis/stability-succession.csv)
- [Monthly and event logs](../analysis/stability-succession.jsonl)

## Provenance

The bundled Earth map contains 4,554 playable subdivisions from the QGIS
World Map GeoPackage, based on Natural Earth Admin 1 v4.1.0. This is a
fixed modern administrative snapshot. The importer accepts the GeoPackage
from QGIS and projects its polygons to Equal Earth. [Boundary source][qgis].

```sh
python3 tools/import-earth.py world_map.gpkg assets/earth-provinces.json
node assets/build-offline.mjs
```

The projection example comes from the [Equal Earth documentation][equal-earth].
The reference video informed the political map, hillshade treatment,
ranked kingdoms and changing frontiers. The Earth raster comes from
Reto Stockli, NASA Earth Observatory. The app uses its 3,840-pixel
grayscale derivative and bundles the rendered WebP layers.
[Topography source][topography]

To regenerate the terrain, supply the downloaded NASA image and a Python
environment with NumPy, Pillow and SciPy.

```sh
python3 tools/art-earth.py 3840px-Srtm_ramp2.world.21600x10800.jpg assets
```

The YAML parser is js-yaml 4.1.1. [MIT license](../assets/js-yaml.LICENSE)

[equal-earth]: https://proj.org/en/stable/operations/projections/eqearth.html
[qgis]: https://github.com/qgis/QGIS/blob/master/resources/data/README_world_map.md
[topography]: https://commons.wikimedia.org/wiki/File:Srtm_ramp2.world.21600x10800.jpg
[reference]: https://www.youtube.com/watch?v=Td7jEswQkdc

[I Gave 100 Kingdoms 1,000 Years to Conquer the World][reference]
