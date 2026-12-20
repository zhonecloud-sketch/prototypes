/* Late Han • Jian'an 13. Sites are geographic anchors for catchments.
   Strengths, orbit of influence, ratings and stores are scenario estimates.
   Population weights use the Hou Hanshu commandery registers, not a 208 census. */
(function (host) {
  'use strict';
  const cities = [], factions = [], owners = [], capitals = [], links = [];
  const id = name => {
    const index = cities.findIndex(c => c.name === name);
    if (index < 0) throw Error('Unknown campaign anchor ' + name);
    return index;
  };
  // Register in thousands incl. adjacent districts. Reach is a model of
  // administrative access after war and displacement, not a survival rate.
  // Military strength includes forces in winter quarters before the campaigns.
  const trainingBySeat = {
    Ye:78, Xu:73, Wan:79, Xinye:83, Hefei:76, Jinyang:68, Liucheng:64,
    Xiangyang:74, Jiangling:71, Xiakou:68, Linxiang:69, Chaisang:81, Wu:75, Dantu:70,
    Huaili:82, Yunwu:74, Jiameng:68, Chengdu:63, Nanzheng:72, Xiangping:70,
    Longbian:62, Guangxin:49, Dianchi:47, Buwei:45, Qiongdu:47
  };
  function seat(name, lon, lat, terrain, register, reach, levy, days, fort,
                loyalty, yieldIndex, commerce, note, owner=factions.length-1) {
    const population = Math.round(register * reach / 100) * 1000;
    const troops = levy * 100;
    const training = trainingBySeat[name] ?? [65,75,65,61,70,55,59,62,51][owner];
    const food = Math.round(troops * days / 200);
    const capital = capitals.length < factions.length;
    const gold = Math.round((90 + Math.sqrt(population) * 1.1) * commerce + (capital ? 185 : 0));
    if (capital) capitals.push(cities.length);
    owners.push(owner);
    cities.push({name, lon, lat, x:(lon - 76)/70, y:(55 - lat)/41, terrain, population,
      registerWeight:register * 1000, reach, troops, training, food, gold, fort, loyalty, yield:yieldIndex, commerce, note});
  }
  // The first person is the head of this command. Explicit bases are anchors,
  // not evidence that the named person governed every town in their district.
  function power(name, sigil, color, note, roster) {
    const officers = roster.map(([name,command,governance,city]) =>
      city ? {name,command,governance,city} : {name,command,governance});
    factions.push({name,sigil,color,ruler:officers[0].name,officers,note});
  }

  power('Central Plains','曹','#2257ae',
    'Cao Cao holds the emperor’s court at Xu. Grain colonies sustain the largest host, but the northern garrisons and a long southern march compete for men.', [
    ['Cao Cao',97,95,'Ye'],['Xun Yu',56,98,'Xu'],['Xun You',84,91],['Jia Xu',88,86],
    ['Cheng Yu',82,85],['Cao Ren',92,77,'Wan'],['Cao Hong',80,68],['Yu Jin',88,76],
    ['Zhang Liao',94,75],['Yue Jin',87,66],['Xu Huang',91,72],['Zhang He',90,73],
    ['Xiahou Dun',82,86,'Ye'],['Xiahou Yuan',88,70],['Zang Ba',84,77,"Pengcheng"],['Li Dian',85,79],
    ['Man Chong',81,88,"Pingyu"],['Xu Chu',77,51,"Ye"],['Cao Chun',84,68,"Wan"],['Zhu Ling',79,72],
    ['Li Tong',82,72,"Pingyu"],['Cao Xiu',75,64,"Xu"],['Cao Zhen',77,63],['Cao Pi',64,76,"Ye"],
    ['Zhong Yao',74,93,"Chang'an"],['Liu Fu',73,95,'Hefei'],['Liang Xi',73,89,'Jinyang'],
    ['Tian Chou',74,80,'Ji'],['Cui Yan',51,90],['Mao Jie',55,85],['Dong Zhao',60,87],
    ['Liu Ye',77,88],['He Kui',58,88,"Huang"],['Chen Qun',49,90,"Xu"],['Hua Xin',44,86],
    ['Wang Lang',51,86],['Jia Kui',78,83],['Zhang Ji',71,89,"Chang'an"],['Du Ji',72,92,'Anyi']
  ]);
  seat('Ye',114.60,36.30,'plains',1486,43,269,920,83,74,1.30,1.32,
    'Cao Cao’s headquarters in Wei commandery. At Xuanwu Pond, northern soldiers learn to fight from boats before the southern expedition.');
  seat('Xu',113.94,34.00,'plains',1437,42,190,965,81,81,1.46,1.34,
    'The Han court sits here. Military farms near Xu helped restore the grain supply after years of fighting.');
  seat('Wan',112.52,33.00,'plains',1920,27,213,635,72,66,1.22,1.06,
    'Zhang Xiu’s submission opened northern Nanyang to Cao Cao. Roads south lead straight to Liu Bei’s advance camp.');
  seat('Luoyang',112.64,34.73,'river',1011,15,98,470,56,59,.86,.81,
    'Dong Zhuo’s forced evacuation and burning of the old imperial capital left a much smaller tax base.');
  seat("Chang'an",108.87,34.34,'plains',431,34,129,590,71,63,1.08,1.10,
    'Zhong Yao represents the Han court in Guanzhong. The western commanders retain armies of their own.');
  seat('Anyi',111.07,35.06,'plains',770,36,64,820,61,71,1.16,1.29,
    'Hedong supplies salt from the lake basin. Du Ji’s administration connects the river crossings to the north.');
  seat('Jinyang',112.45,37.72,'mountain',328,48,69,560,74,58,.91,.87,
    'Liang Xi governs a recently secured frontier. The Fen valley feeds a string of garrisons along the mountain roads.');
  seat('Ji',116.34,39.89,'plains',716,43,76,610,65,63,.99,1.04,
    'You province faces the steppe. Cao Cao’s victory against the Wuhuan is less than a year old.');
  seat('Zhuo',115.97,39.49,'plains',634,42,45,640,48,63,1.11,.95,
    'Farms south of Ji support the route to the old Yuan heartland. Liu Bei came from this district.');
  seat('Liucheng',120.40,41.56,'mountain',135,24,38,420,44,41,.67,.69,
    'An approximate anchor for the Liaoxi campaign of 207. The defeated Wuhuan have dispersed and control of the hinterland is thin.');
  seat('Lunu',115.00,38.52,'plains',1289,36,64,730,58,60,1.18,1.03,
    'The central Hebei road crosses Zhongshan and Changshan, lands recently held by the Yuan family.');
  seat('Nanpi',116.71,38.04,'plains',1741,29,66,580,60,55,1.12,1.03,
    'The fall of Yuan Tan here in 205 opened the eastern approaches to Ji province.');
  seat('Pingyuan',116.45,37.17,'river',1763,31,70,690,53,61,1.21,1.09,
    'A river crossing between the Hebei grain districts and Qing province. Refugee movement has reduced taxable households.');
  seat('Linzi',118.34,36.87,'plains',1369,41,78,780,59,67,1.17,1.30,
    'The old Qi capital draws on central Shandong’s workshops, markets and farming villages.');
  seat('Huang',120.53,37.64,'coast',1338,29,43,590,46,61,.95,1.20,
    'Donglai faces Liaodong by sea. Salt works and coastal traffic give this outlying district commercial value.');
  seat('Puyang',115.05,35.74,'river',1261,29,77,675,64,68,1.18,1.07,
    'The East commandery ferry roads have seen repeated fighting since Cao Cao’s struggle with Lü Bu.');
  seat('Chenliu',114.53,34.66,'plains',1301,31,87,835,63,72,1.26,1.20,
    'A crossroads east of the court and a collecting point for the harvests of Yan and Yu provinces.');
  seat('Pengcheng',117.18,34.27,'river',1475,30,85,655,65,57,1.11,1.15,
    'The Si River links this old Xu province centre to the lower Huai. Earlier campaigns ravaged its countryside.');
  seat('Xiapi',117.94,34.23,'river',1317,27,71,580,58,59,1.03,.98,
    'A low-lying stronghold on the Si. Flooding helped Cao Cao break Lü Bu’s last defence here in 198.');
  seat('Pingyu',114.63,32.96,'plains',2101,24,104,720,55,62,1.28,1.00,
    'The vast Runan register predates decades of rebellion. Rich fields remain, but local support is divided.');
  seat('Qiao',115.78,33.87,'plains',1251,34,86,850,59,79,1.17,1.11,
    'Cao Cao’s home county in Pei links the court’s supplies to the Huai front.');
  seat('Shouchun',116.79,32.60,'river',310,34,105,550,73,58,.91,.81,
    'Yuan Shu’s collapse left Huainan impoverished. Its river crossings still command the road south.');
  seat('Hefei',117.27,31.86,'river',365,40,146,590,87,79,1.38,1.04,
    'Liu Fu’s military farms and irrigation works support a fortified position guarding the approach from the Yangzi.');
  seat('Guangling',119.43,32.39,'river',410,37,78,565,62,60,1.08,1.25,
    'This Huai–Yangzi corridor lies across the river from Sun Quan’s naval bases.');

  power('Xinye','刘','#147b39',
    'A guest of Liu Biao, Liu Bei leads a veteran field army at Xinye. His experienced commanders have only a single district to feed them.', [
    ['Liu Bei',86,85,'Xinye'],['Guan Yu',94,76],['Zhang Fei',91,57],['Zhao Yun',88,78],
    ['Zhuge Liang',83,98],['Xu Shu',78,84],['Mi Zhu',51,87],['Mi Fang',63,67],
    ['Sun Qian',54,85],['Jian Yong',48,80]
  ]);
  seat('Xinye',112.36,32.52,'plains',220,41,108,445,54,79,1.12,.81,
    'Liu Biao entrusted this part of southern Nanyang to Liu Bei. The separate banner marks his field command within Jing province.');

  power('Jiangdong','孙','#bd3328',
    'Sun Quan’s river fleet can concentrate rapidly. The lower Yangzi’s markets fund campaigns, though inland communities still resist his officials.', [
    ['Sun Quan',80,91,'Wu'],['Zhou Yu',97,88,'Chaisang'],['Cheng Pu',88,78],['Huang Gai',85,71,"Chaisang"],
    ['Lu Su',80,93,"Wu"],['Zhang Zhao',59,95,'Wu'],['Zhuge Jin',65,86,"Wu"],['Lü Meng',87,75,'Chaisang'],
    ['Gan Ning',89,58,"Chaisang"],['Ling Tong',82,68,"Chaisang"],['Dong Xi',81,64,"Chaisang"],['Zhou Tai',82,59],
    ['Han Dang',84,71],['Jiang Qin',81,70],['Lü Fan',76,84],['He Qi',87,80],
    ['Sun Yu',78,78,"Wanling"],['Zhang Hong',53,90,"Wu"],['Gu Yong',55,91,"Shanyin"],
    ['Bu Zhi',67,86],['Lu Xun',76,83],['Yu Fan',56,83]
  ]);
  seat('Wu',120.62,31.31,'plains',470,69,132,885,69,83,1.32,1.44,
    'Sun Quan’s early headquarters lie among the waterways of the Taihu plain. He moves to Moling only in 211.');
  seat('Shanyin',120.58,30.00,'coast',481,61,61,760,55,71,1.20,1.32,
    'Kuaiji’s lowlands yield rice and textiles. Control weakens beyond the settled coastal plain.');
  seat('Dantu',119.46,32.19,'river',231,67,80,620,68,74,1.12,1.22,
    'The Jingkou anchorage commands a crossing from Guangling into the lower Yangzi lands.');
  seat('Moling',118.84,31.87,'river',224,54,65,610,49,63,1.10,1.09,
    'The county stands south of the later fortified city of Jianye. Its present value is access to the river.');
  seat('Wanling',118.76,30.94,'forest',407,43,49,570,47,55,.97,.86,
    'The Danyang interior supplies timber and recruits. Mountain communities limit the reach of the administration.');
  seat('Chaisang',115.88,29.68,'river',330,59,142,670,73,72,1.09,1.31,
    'Ships assemble near the outlet of Lake Poyang. From here Sun Quan’s fleet can sail upstream against Huang Zu.');
  seat('Nanchang',115.83,28.69,'river',795,55,81,860,59,68,1.28,1.18,
    'A storehouse on the Gan River in Yuzhang. Sun Quan secured the region only a few years ago.');
  seat('Xichang',114.88,26.79,'forest',544,35,37,560,43,52,.96,.84,
    'The Luling district connects the upper Gan valley to the southern passes. Its uplands resist direct control.');

  power('Hanzhong','张','#8b44b4',
    'Zhang Lu’s religious administration keeps grain on the mountain roads. His army can hold the passes more easily than it can project power beyond them.', [
    ['Zhang Lu',68,89,'Nanzheng'],['Zhang Wei',73,63],
    ['Yang Ang',76,56],['Yan Pu',64,87]
  ]);
  seat('Nanzheng',107.02,33.07,'mountain',188,85,132,675,88,88,1.23,1.06,
    'Zhang Lu rules the Hanzhong basin from here. The western approach over Yangping Pass is folded into its defences.');
  seat('Xicheng',109.02,32.69,'river',79,75,43,540,56,61,.93,.81,
    'Lower Han valley seat of eastern Hanzhong. The model groups autonomous local families into Zhang Lu’s sphere.');

  power('Western Hosts','马','#b57010',
    'Ma Teng at Huaili and Han Sui in Jincheng are autonomous commanders, grouped for play. Horses and veterans are plentiful, taxable farms scarce.', [
    ['Ma Teng',82,75,'Huaili'],['Ma Chao',92,55,'Huaili'],['Pang De',88,60,'Huaili'],
    ['Han Sui',81,74,'Yunwu'],['Ma Xiu',63,60],['Ma Tie',64,56,"Huaili"]
  ]);
  seat('Huaili',108.49,34.28,'plains',93,86,136,365,67,72,1.09,1.16,
    'Ma Teng’s camp in Youfufeng before his summons east. A heavy cavalry establishment strains the district’s grain and payroll.');
  seat('Yunwu',102.85,36.32,'mountain',49,82,71,380,55,65,.82,1.08,
    'One proposed site for Jincheng’s seat marks Han Sui’s independent following. The link east crosses other commanders’ lands.');

  power('Yi Province','刘','#994353',
    'Liu Zhang controls the prosperous Sichuan basin. Mountain passes slow attacks, but powerful local families limit his authority away from Chengdu.', [
    ['Liu Zhang',50,72,'Chengdu'],['Zhang Song',57,85,"Chengdu"],['Fa Zheng',86,84,"Chengdu"],
    ['Huang Quan',82,87],['Pang Xi',77,72,'Langzhong'],['Zhang Su',58,80],
    ['Yan Yan',82,70,"Jiangzhou"],['Zhang Ren',85,65,"Jiameng"],['Meng Da',77,69],
    ['Liu Xun',65,62],['Wang Lei',53,77],['Liu Gui',75,62],['Fei Guan',62,73],
    ['Yin Pu',53,73,"Chengdu"],['Li Yi',71,64],['Dong He',62,89,'Dianchi']
  ]);
  seat('Chengdu',104.06,30.66,'plains',1350,59,207,1040,83,72,1.49,1.43,
    'Irrigation on the Min River and the Shu silk trade support a large reserve behind the mountain passes.');
  seat('Fu',104.74,31.47,'river',369,62,69,890,64,65,1.30,1.05,
    'The Fu River route links the Sichuan grain plain to the northern mountain road.');
  seat('Jiameng',105.72,32.32,'mountain',140,52,78,570,81,60,.89,.83,
    'The pass above the Jialing valley blocks movement from Hanzhong. A strong garrison needs supplies from farther south.');
  seat('Langzhong',105.98,31.58,'river',282,58,66,650,64,59,1.09,.97,
    'Pang Xi commands the northern Ba front. Many local households have ties to Zhang Lu.');
  seat('Jiangzhou',106.58,29.56,'river',606,51,95,790,70,62,1.16,1.32,
    'The confluence of the Jialing and Yangzi funnels boats from the basin into the gorges.');
  seat('Yufu',109.57,31.04,'mountain',198,46,52,570,71,59,.82,1.10,
    'The upper mouth of the Three Gorges guards the water route between Yi and Jing.');
  seat('Qiongdu',102.27,27.89,'mountain',623,19,32,545,44,47,.84,.72,
    'The Anning valley opens a passage toward the southwest. Local leaders control much of the countryside.');
  seat('Dianchi',102.75,24.68,'plains',111,55,24,560,39,43,1.00,.94,
    'The Han seat on the lake’s southern plain stands for a network of regional chiefs with limited obligations to Chengdu.');
  seat('Buwei',99.18,25.04,'mountain',1897,5,17,455,35,38,.72,1.01,
    'Yongchang links the basin to routes farther west. Its enormous transmitted register is disputed and few communities answer directly to Chengdu.');

  power('Jing Province','刘','#138497',
    'Liu Biao holds the middle Yangzi and shelters Liu Bei. His two sons have rival supporters, putting the defence of a rich province at risk.', [
    ['Liu Biao',68,89,'Xiangyang'],['Liu Qi',68,74,'Xiangyang'],['Liu Cong',42,57,'Xiangyang'],
    ['Cai Mao',73,76,'Xiangyang'],['Kuai Yue',76,90,'Xiangyang'],['Huo Jun',74,64],
    ['Wen Ping',88,76,"Jiangling"],['Huang Zu',73,60,'Xiakou'],['Huang Zhong',88,65,'Linxiang'],
    ['Wang Can',40,81],['Liu Pan',79,62,'Linxiang'],['Deng Yi',54,81],['Zhang Yun',70,61,"Xiangyang"],
    ['Wang Wei',74,62],['Wu Ju',70,59,'Guangxin'],['Lai Gong',47,75],['Fu Xun',56,81]
  ]);
  seat('Xiangyang',112.14,32.01,'river',579,61,174,910,84,73,1.29,1.35,
    'Liu Biao’s seat guards the Han River. Migrants from the north bring both skills and demands for grain.');
  seat('Jiangling',112.18,30.35,'river',330,76,131,1005,78,72,1.37,1.29,
    'The main arsenal and supply depot on the middle Yangzi controls access to the river fleets.');
  seat('Yiling',111.28,30.71,'mountain',138,54,41,615,64,66,.85,1.02,
    'The river leaves the Three Gorges here. Narrow passages favour small defensive forces.');
  seat('Xiakou',114.27,30.57,'river',265,59,83,565,64,59,1.03,1.10,
    'Huang Zu’s Jiangxia defences at the Han–Yangzi confluence face Sun Quan’s spring offensive. This marker denotes the river base.');
  seat('Linxiang',112.97,28.20,'river',1059,48,92,925,63,69,1.34,1.25,
    'The seat of Changsha commandery lies on the Xiang. Its lowland farms supply the river garrisons.');
  seat('Linyuan',111.69,29.04,'river',251,49,44,615,51,59,1.03,.92,
    'Wuling commands approaches from the Yuan valley. Rugged tributary districts contribute unevenly.');
  seat('Quanling',111.61,26.23,'river',1002,35,53,730,49,63,1.16,.93,
    'Lingling’s upper Xiang valley carries traffic over the divide to the south. Local households furnish much of its defence.');
  seat('Chen',113.03,25.79,'forest',501,41,42,670,49,58,1.04,1.06,
    'Guiyang’s commandery seat controls timber, metals and the inland road across the southern mountains.');
  seat('Guangxin',111.40,23.44,'river',467,38,37,625,48,48,1.01,1.18,
    'Liu Biao appointed Wu Ju to Cangwu. This autonomous outpost is grouped with its patron. The exact site near Wuzhou and Fengkai is debated.');

  power('Liaodong','公孙','#576782',
    'Gongsun Kang governs beyond the Liao. He recognised the northern court after defeating the Yuan fugitives, while keeping his own army and officials.', [
    ['Gongsun Kang',77,77,'Xiangping'],['Gongsun Gong',45,59,"Xiangping"],
    ['Gongsun Mo',74,66],['Zhang Chang',71,72,"Chaoxian"]
  ]);
  seat('Xiangping',123.17,41.27,'plains',273,54,89,625,75,74,1.01,1.12,
    'The seat of the Gongsun house in the Liao valley. Its population weight uses the earlier Han register because the later total is incomplete.');
  seat('Gaogouli',124.03,41.85,'mountain',43,75,38,480,56,59,.84,.76,
    'Xuantu’s relocated seat, shown at one proposed site near Fushun. The independent kingdom of Goguryeo lies farther east.');
  seat('Chaoxian',125.73,38.99,'coast',257,36,39,545,54,56,1.00,1.15,
    'Lelang’s seat near today’s Pyongyang. The Gongsun administration also organised Daifang farther south during Jian’an, but its exact founding year is uncertain.');

  power('Jiaozhi','士','#668020',
    'Shi Xie and his brothers control key ports around the Gulf of Tonkin. Maritime trade sustains their small garrisons far from the imperial court.', [
    ['Shi Xie',59,91,'Longbian'],['Shi Yi',63,77,'Hepu'],['Shi Wei',58,72,'Xupu'],
    ['Shi Wu',63,72,'Panyu'],['Zhang Min',49,74],['Shi Hui',65,61,"Longbian"]
  ]);
  seat('Longbian',106.05,21.04,'river',746,46,72,895,64,81,1.32,1.40,
    'Shi Xie’s Red River base in present-day Bắc Ninh. The Lũng Khê site is associated with both Long Biên and Luy Lâu. Its ancient name is debated.');
  seat('Xupu',105.76,19.86,'river',210,48,28,715,42,66,1.18,.95,
    'Tư Phố near Thanh Hóa was the seat of Jiuzhen. Shi Xie recommended his brother to administer the Mã River district.');
  seat('Hepu',109.19,21.64,'coast',87,72,29,680,52,71,1.01,1.42,
    'Shi Yi’s district faces the Gulf of Tonkin. Seaborne exchange and pearls compensate for a small farming hinterland.');
  seat('Panyu',113.27,23.13,'coast',250,66,43,740,59,68,1.09,1.47,
    'Nanhai’s port connects the Pearl River basin to maritime trade. Shi Wu’s appointment places it in the family’s sphere.');

  // Append seats so earlier saves keep the same city, force and event IDs.
  // These frontier commands represent local allegiances for play. In particular,
  // the Liang commanderies were never a single domain under Ma Teng.
  seat('Jicheng',105.33,34.75,'mountain',130,46,19,435,67,57,.96,1.07,
    'Ji in Hanyang commandery controls the upper Wei valley. Its local officials and troops are grouped with the Western Hosts for this campaign.',4);
  seat('Bengu',103.39,23.37,'mountain',42,40,7,510,44,46,.88,1.15,
    'Mines in the Bengu district supplied metals. The road south follows the Red River drainage through country governed largely by local families.',5);
  seat('Jinsang',103.84,22.72,'river',56,21,6,435,40,43,.84,1.03,
    'A staging point on the route from Yi to Jiaozhi. Its location in the border hills above the Red River is approximate.',5);
  seat('Fuling',108.43,29.42,'mountain',74,43,12,560,57,55,.89,.95,
    'This Ba district in the Wu River valley traded cinnabar. Rough paths across the divide lead toward Wuling.',5);
  seat('Gaoliang',111.95,21.86,'coast',31,52,8,535,38,53,1.07,1.18,
    'A coastal county of Hepu on the way to Panyu. The local communities are loosely grouped with Shi Xie’s ports.',8);
  seat('Nanye',114.36,25.41,'forest',109,34,12,560,47,51,.98,1.01,
    'The upper Gan route reaches the southern mountains here. Porters cross the divide toward the Pearl River tributaries.',2);
  seat('Tuyin',118.17,39.82,'plains',53,46,11,495,53,57,1.04,.90,
    'The seat of Youbeiping supports the eastern march from Ji. The precise route through the frontier passes varied with conditions.',0);
  seat('Shang',110.88,33.53,'mountain',69,41,13,540,66,61,.88,.98,
    'The Dan valley road runs past Shang through Wu Pass, then descends toward the Nanyang basin.',0);
  seat('Yeyu',100.17,25.71,'river',144,17,9,520,46,48,1.03,1.14,
    'Communities by Lake Erhai link the highland trade paths to Yongchang. Local chiefs retain considerable autonomy.',5);
  seat('Huiwu',102.25,26.66,'mountain',84,28,9,555,49,52,.93,1.06,
    'Ironworking and caravan traffic support this stop south of Qiongdu. The road crosses the upper Yangzi on the way to Dianchi.',5);
  seat('Maoniu',102.62,29.34,'mountain',64,30,8,475,49,50,.85,.94,
    'A post in the Dadu valley between the Chengdu plain and the roads of Yuexi. Pack animals carry supplies over the mountain paths.',5);
  seat('Hongnong',110.89,34.61,'river',123,38,14,565,69,58,1.05,1.12,
    'The Yellow River narrows below the passes between the two former imperial capitals. A garrison can check movement in either direction.',0);

  function route(...names) {
    for (let i=1; i<names.length; ++i) links.push([id(names[i-1]), id(names[i])]);
  }
  route('Ji','Tuyin','Liucheng','Xiangping','Gaogouli');
  route('Xiangping','Chaoxian');
  route('Ji','Zhuo','Lunu','Ye','Puyang','Chenliu','Xu','Wan','Xinye','Xiangyang');
  route('Zhuo','Nanpi','Pingyuan','Linzi','Huang');
  route('Lunu','Nanpi');
  route('Ye','Pingyuan','Puyang','Pengcheng','Xiapi','Guangling','Dantu','Wu','Shanyin');
  route('Linzi','Xiapi');
  route('Ye','Jinyang','Anyi','Luoyang','Ye');
  route("Chang'an",'Anyi');
  route("Chang'an",'Hongnong','Luoyang','Chenliu','Qiao','Pengcheng');
  route('Hongnong','Anyi');
  route("Chang'an",'Shang','Wan','Luoyang','Xu','Pingyu','Wan');
  route('Xu','Qiao','Pingyu','Shouchun','Hefei','Guangling');
  route('Qiao','Shouchun','Guangling');
  route('Hefei','Moling','Dantu');
  route('Xiakou','Xiangyang','Jiangling','Xiakou');
  route('Hefei','Chaisang','Xiakou','Linxiang','Chaisang');
  route('Moling','Wanling','Wu');
  route('Wanling','Chaisang','Nanchang','Xichang','Nanye','Panyu','Gaoliang','Hepu','Longbian','Xupu');
  route('Xichang','Chen','Linxiang','Quanling','Chen','Panyu');
  route('Jiangling','Linxiang','Linyuan','Jiangling','Yiling','Yufu','Jiangzhou');
  route('Linyuan','Yiling');
  route('Quanling','Guangxin','Panyu');
  route('Guangxin','Hepu');
  route('Yunwu','Jicheng','Huaili',"Chang'an",'Nanzheng','Xicheng','Xiangyang');
  route('Huaili','Nanzheng','Jiameng','Langzhong','Jiangzhou','Chengdu','Fu','Jiameng');
  route('Langzhong','Fu');
  route('Chengdu','Maoniu','Qiongdu','Huiwu','Dianchi','Yeyu','Buwei');
  route('Huiwu','Yeyu');
  route('Dianchi','Bengu','Jinsang','Longbian');
  route('Jiangzhou','Fuling','Linyuan');

  const scenarios = [{name:'Before Red Cliffs',year:208,owners,capitals}];
  const method = [
    'Spring 208, before the showdown at Xiakou. Banners show military influence, including client commands and autonomous hosts. The Han emperor still reigns.',
    'Each banner covers a district and its hinterland. Population weights draw mainly on registers from around 140 CE, adjusted for disruption and local reach. Positions and travel routes are approximate.',
    'The Records of the Three Kingdoms guide affiliations and relative army sizes. Stores, garrisons, ratings and officer postings are estimates for play. The campaign can diverge from history.'
  ];
  const world = {cities,links,factions,scenarios,method};
  if (typeof module !== 'undefined' && module.exports) module.exports = world;
  if (host) host.HanWorld = world;
})(typeof window !== 'undefined' ? window : null);
