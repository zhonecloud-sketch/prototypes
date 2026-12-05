# Historical founding catalog

## Historical starts and territory sources

Historical starts uses [Cliopatria, Seshat Global History Databank](https://doi.org/10.1038/s41597-025-04516-9),
licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The
bundled [territories.yaml](../attributes/territories.yaml) adapts the
boundaries to whole playable provinces using the [Chronoglobe Cliopatria
geometry shards](https://github.com/stfn3000/world-history/tree/main/public/borders).
The source covers 3400 BCE–2024 CE. Coverage varies by period and region.
Historical borders, especially for ancient and poorly documented societies,
are approximate. A small state may lack a playable province at this scale.

To regenerate the YAML from a local copy of the index and geometry shards, run
`node tools/import-historical.mjs <shards-directory> attributes/territories.yaml`
from `attk2`. The conversion samples province land in the Equal Earth
projection. A polity needs substantial overlap to own a province. A sourced
capital that overlaps its polity can receive priority. For competing claims,
the stronger overlap takes precedence and the smaller polity breaks ties.
Composite outlines and relationship polygons are omitted. Province assignments
are year-level estimates and do not represent territorial changes within a year.

Catalog cross-checks include the Qin emperor’s reign and the Western and
Eastern Han periods, the Tangut Xia polity before the Western Xia imperial
declaration, the Qing capital shift to Beijing in 1644, and the early United
States seats of government. [Qin](https://content.ucpress.edu/chapters/11340.excerpt.pdf#page=2) ·
[Han](https://www.metmuseum.org/essays/han-dynasty-206-b-c-220-a-d) ·
[Tangut Xia](https://libraetd.lib.virginia.edu/downloads/h415pb10b?filename=1_Huang_Chih-Jung_2019_SJD.pdf#page=160) ·
[Qing](https://api.pageplace.de/preview/DT0400.9781136680625_A23855986/preview-9781136680625_A23855986.pdf#page=12) ·
[United States](https://www.archives.gov/founding-docs/constitution-q-and-a)

The remaining Peloponnesian holdings map to the Despotate of the Morea after
the fall of Constantinople in 1453 and to the Ottoman Empire after the fall of
Mistra in 1460. [The Cambridge History of the Byzantine Empire](https://www.thetbs.org/study-materials/wp-content/uploads/2023/03/The-Cambridge-History-of-the-Byzantine-Empire-c.500-1492-z-lib.org_.pdf#page=869)

## Country and ruler sources

The Earth roster combines hand-authored entries with two published historical
atlases. Even together, they leave gaps in regions and periods with sparse or
disputed records. The leader YAML includes named people with usable dates and
a founding or ruling association. Realms with no eligible ruler get a generated
leader. Approximate historical dates and the new rulers' default trait scores
are game inputs.

## Sources

- **WhenAtlas, Open Dataset.** The December 2026 download supplies polity
  names, dates, and geographical points. Its published data is licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  [WhenAtlas Open Dataset](https://whenatlas.com/dataset)
- **Bennett, Mutch, Chalstrey et al., Cliopatria v0.2.2.** The Seshat Global
  History Databank supplies additional polity names, dated observations, and
  historical polygons. The atlas is licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  [Cliopatria v0.2.2](https://github.com/Seshat-Global-History-Databank/cliopatria/releases/tag/v0.2.2)
- **Wikidata contributors.** Structured founder, birth, and death claims
  supply some of the named founder links. Wikidata structured data is
  released under CC0. [Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)
- **Mani, Traces of Buddhism in Sumatra.** The Kedukan Bukit and Talang Tuwo
  inscriptions provide the early Srivijaya dates used for Dapunta Hyang.
  [UNESCO Silk Roads archive](https://en.unesco.org/silkroad/sites/default/files/knowledge-bank-article/traces_of_buddhism_in_sumatra_an_archaeological_perspective.pdf)

## How the catalog maps to the game

- Hand-authored entries come first. Where a historical capital is known, its
  coordinates are mapped to a playable province. Dated rows can represent
  different capitals or names for the same realm ID.
- WhenAtlas points and interior points from the earliest Cliopatria polygons
  supply starting locations for other entries. These are starting provinces for
  the simulation. When a historical capital is missing, the app shows the name
  of the province where the realm forms.
- Imported ranges are inclusive. Some source date ranges describe the years a
  polity appears in the atlas. An imported record with no reliable end date or
  evidence of continuity is limited to its recorded opening year. BCE years
  use a minus sign in the YAML and the displayed calendar skips year zero.
- For ruler entries marked `attested`, the period records a window of known
  activity. The game estimates the ruler's birth and death from that window.
  Early state entries such as Xia use traditional date ranges and a geographic
  starting point for play.
- Source spellings, normalized aliases, and Wikidata IDs help combine records
  across sources. Distinct states and dated phases can still share similar
  names. The simulation checks ownership of founding provinces and reserves
  historical identities while their realms survive.

## Americas review

The bundled atlas has a playable province for every founding ID in the
catalog. This check verifies map references and date formats. Historical
coverage is incomplete, and many early polities have only archaeological
date ranges or have no named rulers in the surviving record. Approximate
periods below are inclusive gameplay windows.

| Record | Period or correction | Sources |
| --- | --- | --- |
| Copán | 426–822 covers the attested royal dynasty. | [Met chronology](https://www.metmuseum.org/toah/ht/05/caa), [Price et al.](https://www.sciencedirect.com/science/article/pii/S027841650900049X) |
| Chichén Itzá and Mayapán | About 1000–1200 and 1200–1441. The atlas places both sites in its Yucatán province. | [Met chronology](https://82nd-and-fifth.metmuseum.org/toah/ht/07/caa.html), [Mayapán revolt](https://artistproject.metmuseum.org/toah/ht/08/cana.html) |
| K’iche’ Kingdom | About 1200 through the 1524 conquest. The seat marks the Quiché region. | [Met chronology](https://82nd-and-fifth.metmuseum.org/toah/ht/07/caa.html), [Thomas F. Babcock, *Utatlán*](https://upcolorado.com/media/acfupload/9781607321552.pdf) |
| Powhatan Chiefdom | An approximate late-1500s opening and the 1646 treaty ending its independence. | [U.S. National Park Service](https://www.nps.gov/people/powhatan.htm), [1646 treaty and political aftermath](https://www.nps.gov/cajo/getinvolved/upload/SignificanceStatement-2.pdf) |
| Chaco and Haudenosaunee | Chaco uses the 850–1250 regional system. The Haudenosaunee entry keeps the atlas’s approximate opening year and has an open end because the confederacy continues. Its exact founding date is unknown. | [UNESCO Chaco Culture](https://whc.unesco.org/en/list/353), [Haudenosaunee Confederacy](https://www.haudenosauneeconfederacy.com/who-we-are/) |
| Wari | Uses the Middle Horizon window of about 600–1000 and the capital site in present-day Ayacucho. | [*Antiquity*](https://www.cambridge.org/core/journals/antiquity/article/early-imperialism-in-the-andes-wari-colonisation-of-nasca/26211E836214FF4A39194FAF8EEAC360), [Met essay](https://www.metmuseum.org/pt/essays/wari-imperial-art) |
| Neo-Inca State | 1537–1572. The seat is Vitcos through 1538 and Vilcabamba from 1539. Both map to the atlas’s Cusco province. | [Brian S. Bauer et al., *Vilcabamba: Last Stronghold of the Inca*](https://academic.oup.com/edited-volume/34666/chapter-abstract/295374406) |
| Chincha Kingdom | About 1150–1476, using one published chronology for its incorporation into the Inca Empire. | [Met chronology](https://82nd-and-fifth.metmuseum.org/toah/ht/08/sanc.html), [UCLA Cotsen Institute](https://ioa.ucla.edu/sites/default/files/backdirt2014_full_lr_update.pdf), [Sandweiss and Reid](https://doi.org/10.1080/15564894.2015.1105885) |
| New France | Uses the founding of Québec in 1608 through the 1763 cession. The province now points to Québec. | [Parks Canada](https://parks.canada.ca/lhn-nhs/qc/saintlouisforts/culture/histoire-history/natcul1?wbdisable=true) |
| Hawaiʻi and Tollan | Consolidated duplicate entries. The Kingdom of Hawaiʻi uses the 1893 overthrow as its final year. Tollan retains the curated approximate range. | [U.S. Office of the Historian](https://history.state.gov/historicaldocuments/frus1894app2/d80), [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria/releases/tag/v0.2.2) |

The editable data is in [countries.yaml](../attributes/countries.yaml) and
[leaders.yaml](../attributes/leaders.yaml).
