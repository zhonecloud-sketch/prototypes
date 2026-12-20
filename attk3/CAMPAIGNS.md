# Campaigns in ATTK III

Open **Council → New campaign** to choose a year. The six starts share the same 98 districts, roads and opening population estimates. Banners represent local control, including semi-independent commanders. The officers listed at a court are a selection. The game assigns officers without a recorded posting to one of that court’s districts. Once play begins, the council and the player can change the course of events.

| Spring | Opening | Historical basis and map choices |
| --- | --- | --- |
| 200 | The road to Guandu | [Yuan Shao](https://zh.wikisource.org/wiki/三國志/卷06) holds the northern provinces. Liu Bei’s party is represented at Ye. [Guan Yu](https://zh.wikisource.org/wiki/三國志/卷36) serves Cao Cao. Sun Ce still leads Jiangdong. |
| 208 | Before Red Cliffs | The original start. [Sun Quan](https://zh.wikisource.org/wiki/三國志/卷47) campaigns against Huang Zu. Liu Bei holds Xinye under Liu Biao. |
| 211 | The western coalition | [Ma Chao and Han Sui](https://zh.wikisource.org/wiki/三國志/卷01) share a command. Liu Zhang controls Chengdu. Jiangling represents Liu Bei’s base across the river at Gong’an. |
| 216 | After the Xiang accord | The [division of Jing](https://zh.wikisource.org/wiki/三國志/卷32) places Changsha and Guiyang under Sun Quan. Cao Cao holds Hanzhong. Moling represents Jianye. |
| 222 | Fire at Yiling | [Lu Xun](https://zh.wikisource.org/wiki/三國志/卷58) commands at Yiling. Yufu stands for Liu Bei’s advance through the gorges. Xiakou represents Sun Quan’s nearby court at Wuchang. |
| 228 | The first northern expedition | [Zhuge Liang](https://zh.wikisource.org/wiki/三國志/卷35) gathers at Hanzhong. The opening precedes [Jiang Wei’s transfer to Shu](https://zh.wikisource.org/wiki/三國志/卷44). The [Shi family’s districts](https://zh.wikisource.org/wiki/三國志/卷49) are now part of Wu. |

Frontier titles can stand for whole communities when a ruler’s name or dates are uncertain. Ratings, garrison sizes and some frontier boundaries are estimates for play. The [portrait sheets and their art direction](portraits/README.md) cover 198 opening characters and two additional successors. Faces are interpretations. The [Eastern Han figure at The Met](https://www.metmuseum.org/art/collection/search/52551) provides period context.

## Reading an offensive

Open a border city to see its target, current reserve, next grain delivery and the first condition preventing a march. One game month has 30 days. A city uses `(farmers + children + 2 × troops) / 400` grain a day. Reserve days measure stored grain at that rate before harvest or future deliveries.

- A normal offensive needs at least 121 full days of local grain. A front requests enough for 165 days or a larger march or siege budget, plus expected consumption during transit. Short raids and defensive interceptions use separate rules.
- Grain and pay travel from friendly depots. A field army carries its own provisions and consumes 35% more grain during a siege. Multiple convoys can reach the camp, provided their routes stay open and their cargo arrives in time.
- A Watch post can launch when the main camp is blocked in an established realm of at least 18 cities after day 4,200. Simultaneous offensives also require at least 12 officers and Roads level 2. A war order, a local commander, enough pay, an open route and a viable battle plan still matter.
- Reports use the opening combat estimate for an ordinary engagement and the actual chance for a sortie or ambush. A defeat above 70% adds a fictional story to the status message and Chronicle. The story draw leaves future battle rolls unchanged.

## Unifying China

**Realm** shows the number of traditional cities held and links to each missing city on the map. On taking all 41, choose **End campaign** or **Continue**. You can end later from Realm or Council while you hold all 41. The victory chronicle counts the additional districts still under your banner. The Cao, Liu Bei and Sun courts keep the names Wei, Shu Han and Wu through succession. Every other court receives the requested Jin dynasty seal (晋朝).

The goal follows the [earlier 41-sector inventory](../attk/docs/changes.md#current-complete-sector-to-seat-mapping) in sector order. This map groups some regions differently. In particular, Puyang, Fu and Gaoliang stand in for Shangdang, Jianwei and Yulin.

| Sectors | Seats on this map |
| --- | --- |
| 1–9 | Xiangping, Ji, Zhuo, Jinyang, Puyang, Ye, Nanpi, Linzi, Chenliu |
| 10–18 | Luoyang, Anyi, Chang'an, Jicheng, Yunwu, Wuwei, Xiapi, Xu, Pingyu |
| 19–28 | Wan, Xiangyang, Linxiang, Xiakou, Linyuan, Wu, Moling, Shanyin, Nanchang, Shouchun |
| 29–36 | Nanzheng, Jiameng, Jiangzhou, Fu, Chengdu, Qiongdu, Dianchi, Buwei |
| 37–41 | Panyu, Guangxin, Hepu, Gaoliang, Longbian |

Older 62- and 74-district saves retain their own roads. Where a seat is absent, Xicheng replaces Jicheng, Huaili replaces Wuwei and Xupu replaces Gaoliang.

Run `node tests/campaign.cjs` from this directory to check the six starts, the two late-game fronts, siege supply, routes, stories, portraits and victory rules.
