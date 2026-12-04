# Historical founding catalog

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
  names. The simulation uses YAML order to resolve eligible matches and stops
  later realms from reusing an assigned name or founding province.

The editable data is in [countries.yaml](../attributes/countries.yaml) and
[leaders.yaml](../attributes/leaders.yaml).
