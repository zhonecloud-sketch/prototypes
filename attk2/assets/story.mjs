import {seededRandom} from './geography.mjs';

// These are literary settings on the campaign's Earth calendar. A novel can move
// through several of them during a long reign.
const storyEras = [
  {from:-Infinity, name:'Ancient world', room:'the ruler’s courtyard', light:'an oil lamp', message:'a courier’s packet', records:'the storehouse records', news:'the market'},
  {from:500, name:'Early medieval world', room:'the audience hall', light:'a last lamp', message:'a sealed dispatch', records:'the tribute rolls', news:'the market gate'},
  {from:1000, name:'Medieval world', room:'the council chamber', light:'a smoking lamp', message:'a folded letter', records:'the court registers', news:'the traders’ quarter'},
  {from:1500, name:'Early modern world', room:'the map room', light:'a guttering candle', message:'a written dispatch', records:'the treasury ledgers', news:'the messengers’ yard'},
  {from:1750, name:'Industrial age', room:'the ministry antechamber', light:'a desk lamp', message:'an official dispatch', records:'the ministry ledgers', news:'the print shops'},
  {from:1900, name:'Twentieth century', room:'the cabinet office', light:'a bare electric bulb', message:'a typed dispatch', records:'the cabinet files', news:'the morning papers'},
  {from:2000, name:'Contemporary world', room:'the cabinet briefing room', light:'a corridor light', message:'a secure message', records:'the cabinet archive', news:'the evening news'},
];

export const storyEraAt = year => storyEras.findLast(era => year >= era.from);

const firstNames = ['Aren','Dara','Ilan','Iria','Kavi','Lian','Maret','Neri','Oren','Rafi','Sela','Sorin','Tavi','Yara','Zerin'];
const familyNames = ['Anar','Dalen','Iven','Karel','Kemir','Namar','Oran','Rellan','Saren','Tarin','Valen','Zari'];

function storyCast(seed, reign) {
  const random = seededRandom(`novel:${seed}`);
  const nameCount = firstNames.length * familyNames.length;
  const offset = Math.floor(random() * nameCount);
  const nameAt = position => {
    const index = (offset + position * 17) % nameCount;
    return `${firstNames[index % firstNames.length]} ${familyNames[Math.floor(index / firstNames.length)]}`;
  };
  return {keeper:nameAt(2 * reign - 2), envoy:nameAt(2 * reign - 1)};
}

function openingScene(facts) {
  const {ruler, realm, capital, keeper, envoy, era} = facts;
  return [
    `On the first morning of ${realm}’s campaign, ${ruler} sent the witnesses out of ${era.room} at ${capital}. One had stayed behind. ${keeper}, a junior keeper of records, still held the page everyone had come to sign. The ruler read the names of the neighboring powers over the apprentice’s shoulder. “Which of them will come to congratulate us?”`,
    `“The ones who need something,” said ${envoy} from the doorway. The envoy and the apprentice had grown up on the same street. Only one of them had been invited into the hall. When the ruler called them both forward, ${keeper} moved a little to make room. It would be years before either one understood the cost of that courtesy.`,
  ];
}

function successionScene(facts) {
  const {ruler, realm, keeper, envoy, era, details} = facts;
  const first = details.sudden
    ? `${details.previousLeader} died before the household could agree who should be told first. By the time ${ruler} inherited ${realm}, two versions of the final hour were already making their way through ${era.news}.`
    : `After ${details.previousLeader} died, ${ruler} entered ${era.room} to inherit ${realm}. Someone had already moved the old ruler’s chair. No one would say who had given the order.`;
  const second = details.defending
    ? `There was still a frontier to defend. ${envoy}, newly summoned to advise the ruler, spread out the border reports. ${keeper} took down the names of the officers who pledged their allegiance. “Leave enough room for the ones who are late,” ${ruler} said.`
    : `The incoming record keeper, ${keeper}, brought a list of petitions left unanswered. The new envoy, ${envoy}, advised burning it. “Every name on that page will remember,” said ${ruler}, drawing the list closer. Neither adviser knew whose side the new ruler meant to take.`;
  const handover = `${facts.formerKeeper} had left a bundle from the previous reign. ${keeper} recognized the old hand from a note copied as a child. “Leave their order as it is,” said ${ruler}. “I want to see what mattered to them.”`;
  return [first, second, handover];
}

function warScenes(facts) {
  const {id, ruler, realm, other, otherRuler, keeper, envoy, era, details} = facts;
  const outgoing = details.attacker === id;
  const adversary = otherRuler ? `${otherRuler} of ${other}` : other;
  const declaration = (outgoing
    ? `${ruler} sent a declaration of war to ${adversary}.`
    : `The declaration of war from ${adversary} reached ${ruler} behind the closed doors of ${era.room}.`) +
    (details.brokenOath ? ' It broke the oath that had bound the two courts.' : '');
  return [
    [declaration, details.brokenOath
      ? `${keeper} laid the old oath of allegiance beside the order. ${envoy} had once carried that oath in person. The envoy asked for it back and waited while ${ruler} finished reading the signatures.`
      : `${envoy} had spent half a lifetime making friends across that border. There would be families there who heard the news through people the envoy had introduced to each other. When ${ruler} asked how they might respond, ${envoy} gave an answer fit for the record and kept the other one.`],
    [`${keeper} had been counting future grain deliveries when the order came. ${declaration}`,
      `While the councillors argued over the border, the keeper asked who would take in the carters’ children. ${ruler} began to answer, then turned the grain list around and read the names for the first time.`],
    [`The doors of ${era.room} were still open when the news escaped. ${declaration} In ${era.news}, people had started to take sides before they knew what had been said.`,
      `Outside, ${envoy} tore an invitation from the other side of the border into pieces small enough to fit in a palm. Inside, ${keeper} opened a new register under the name of ${realm}.`],
    [`${envoy} had left a meal untouched. By the time ${keeper} found it cold, the question that had occupied the council all morning had an answer. ${declaration}`,
      `“Who is going to visit the first family?” ${envoy} asked. ${ruler} reached for a cup and let it stand where it was. “You and I can start.”`],
  ];
}

function frontScenes({ruler, realm, other, place, keeper, envoy, era, details}) {
  const shift = `The front between ${realm} and ${other} shifted to ${details.originName} and ${place}.`;
  return [
    [`${shift} ${keeper} had to turn the map around to follow the road the officers meant to use.`,
      `${envoy} sent an aide after the messenger. The ruler’s last orders still named the old rendezvous.`],
    [`Travelers had begun asking which bridges were still open when ${ruler} got the report. ${shift}`,
      `${keeper} read the new dispatch in ${era.room}. The account mentioned the military posts first. ${envoy} wanted the names of the villages between them.`],
  ];
}

function unfinishedWarScenes({ruler, realm, other, keeper, envoy, era, details, id}) {
  const fallen = details.countryId === id ? realm : other;
  const ending = `The war between ${realm} and ${other} ended when ${fallen} fell elsewhere.`;
  return [
    [`${ending} When ${envoy} brought the news, ${ruler} was still reading a dispatch from before the fall.`,
      `${keeper} asked where the court should send the reply. The ruler gave the town’s name. Nobody could say who would open a letter there now.`],
    [`The troops did not receive terms to carry back. ${ending}`,
      `In ${era.room}, ${keeper} and ${envoy} went down the names of the men and women who could still be contacted across the old front.`],
  ];
}

function battleOutcome(facts) {
  const {id, other, details, place} = facts;
  const won = details.winner === id;
  if (won) return details.attacker === id ? `took ${place} from ${other}` : `held ${place} against ${other}`;
  return details.attacker === id ? `was repelled by ${other} at ${place}` : `lost ${place} to ${other}`;
}

function battleScenes(facts) {
  const {id, ruler, keeper, envoy, era, details, place} = facts;
  const outcome = battleOutcome(facts);
  const army = `${ruler}’s army`;
  const losses = details.winner === id ? details.winnerCasualties : details.loserCasualties;
  const tally = losses > 0 ? `The tally put ${losses.toLocaleString('en-US')} among the casualties.` : 'The tally listed no casualties on their side.';
  return [
    [`${keeper} tried to lay every report flat beneath ${era.light}. The reports disagreed on almost everything that had happened before ${army} ${outcome}. ${tally}`,
      `${ruler} asked who had seen the last orders carried out. ${envoy} set a muddy dispatch on the table. “The person who wrote that saw enough. Give them a chair before you ask them to say it again.”`],
    [`By the time word came that ${army} ${outcome}, ${envoy} and ${keeper} had each promised a different account to the town. ${tally}`,
      `The ruler called them both into ${era.room}. “Read each other’s account first.” There was a long silence as the keeper found the places where the envoy had been kind and the envoy found the places where the keeper had been right.`],
    [`${ruler} had asked for the report from ${place} in the soldier’s own words. The soldier told them that ${army} ${outcome}, then stopped to ask whether a friend could come in. ${tally}`,
      `For the rest of that afternoon ${keeper} admitted people in pairs. It became the one day in ${era.room} when nobody asked a witness to stand alone.`],
    [`${envoy} brought word that ${army} ${outcome}. ${tally} ${ruler} had been studying the map long enough for its creases to show through the colored ink.`,
      `At the edge of the table ${keeper} had drawn a path from two villages to the nearest road. “The first people we send back should know which way to look,” said the keeper. The ruler asked for the pencil.`],
    [`At ${era.news}, the outcome was already being polished into a story people could bear to tell. In ${era.room}, ${ruler} read the quieter account. The army ${outcome}. ${tally}`,
      `When ${keeper} brought the public notice for approval, ${envoy} pointed to the witness line. The two advisers had disputed the wording all afternoon. They put their names there together.`],
  ];
}

function diplomacyScenes(facts) {
  const {id, ruler, realm, other, keeper, envoy, era, details} = facts;
  let decision;
  switch (details.eventId) {
    case 'vassalage': decision = details.countryId === id
      ? `${realm} swore allegiance to ${other} and owed it a fifth of its income.`
      : `${other} swore allegiance to ${realm} and owed it a fifth of its income.`; break;
    case 'vassalage-refused': decision = `The talks between ${realm} and ${other} ended without an oath of allegiance.`; break;
    case 'vassalage-ended': decision = details.countryId === id
      ? `The fall of ${other} ended ${realm}’s tribute obligations.`
      : `With the fall of ${realm}, ${other} no longer owed its court tribute.`; break;
    case 'peace-rejected': decision = details.countryId === id
      ? `${other} refused the peace ${ruler} had offered.`
      : `${ruler} refused the peace ${other} had offered.`; break;
    case 'alliance-formed': decision = details.countryId === id
      ? `The neighboring realms formed an alliance against ${realm}.`
      : `${realm} joined a border alliance against ${other}.`; break;
    case 'alliance-dissolved': decision = `The border alliance against ${details.countryId === id ? realm : other} dissolved.`; break;
    case 'alliance-changed': decision = `The terms of membership in the alliance against ${details.countryId === id ? realm : other} had to be read again.` +
      (details.joined ? ` The names added to the council roll were ${details.joined}.` : '') +
      (details.left ? ` The names removed were ${details.left}.` : ''); break;
  }
  if (!decision) return null;
  return [
    [`${decision} In ${era.room}, ${envoy} set both hands on the table and asked who would take responsibility for the words they had used in private.`,
      `${keeper} had written down more of those words than either side knew. That evening the keeper showed the page to ${ruler}. The ruler considered sending it to the other court, then asked for a copy to be kept close at hand.`],
    [`Someone had brought a gift in the hope that the doors would open. It was still sitting at the threshold when the news came. ${decision}`,
      `After the news reached the attendants, ${ruler} asked ${envoy} to have the gift returned. ${keeper} went along. They walked in silence until the envoy admitted to having picked it out.`],
    [`The talks had drawn a crowd to ${era.news}. The first to hear what had happened was a child who had climbed high enough to see the messengers leave. ${decision}`,
      `By the time ${ruler} sent for the public announcement, ${keeper} and ${envoy} had heard three versions of the bargain. The envoy wanted the cruelest one denied first. The keeper pointed out that the cruelest one was true in every telling.`],
    [`${keeper} brought ${era.message} to the table. ${decision}`,
      `“What do we owe the people who heard our first promise?” asked ${envoy}. The ruler pushed the report back across the table. “Write down their names while we still remember them.” The keeper had done so already.`],
  ];
}

function peaceMotive(side) {
  if (side.revolt) return `${side.ruler} needed troops back to deal with a revolt at home.`;
  if (side.otherWars) return `${side.ruler} still had ${side.otherWars === 1 ? 'another war' : `${side.otherWars} other wars`} to fight and needed troops for those fronts.`;
  if (side.balance < 0) return `${side.ruler} had lost more battles than won and needed time to shore up the defenses.`;
  if (side.balance > 0) return `${side.ruler} could end the war from a position of strength and consolidate the gains.`;
  return `With no advantage on the battlefield, ${side.ruler} stood to gain more from a pause than from another campaign.`;
}

function truceReport(facts) {
  const {details, ruler, otherRuler, realm, other} = facts;
  const [attacker, defender] = details.sides;
  const proposer = details.sides.find(side => side.id === details.proposer);
  let decision;
  switch (details.reason) {
    case 'negotiated':
      decision = `${proposer.ruler} sent the offer. ${details.sides.find(side => side !== proposer).ruler} accepted it.`;
      break;
    case 'alliance':
      decision = `${ruler} and ${otherRuler} made peace so their border alliance could turn against ${details.allianceTarget}.`;
      break;
    case 'frontier':
      decision = `The armies no longer had a usable front. ${realm} and ${other} withdrew from the fighting.`;
      break;
    case 'shortage':
      decision = `${attacker.ruler} had been unable to field enough troops for six months and abandoned the offensive. ${defender.ruler} let the retreat end the fighting.`;
      break;
    case 'battles':
      decision = `After ${details.battles} engagements, ${ruler} and ${otherRuler} signed a truce.`;
      break;
  }
  const balance = details.sides.map(peaceMotive).join(' ');
  const casualties = details.sides.filter(side => side.losses > 0)
    .map(side => `${side.name} counted ${side.losses.toLocaleString('en-US')} casualties`).join(' and ');
  const redeployments = details.sides.map(side => {
    const releases = side.released
      ? `${side.name} released ${side.released.toLocaleString('en-US')} troops from this front. ` : '';
    const priority = side.revolt ? `${side.name} could turn to its revolt.` :
      side.otherWars ? `${side.name} could reinforce its other fronts.` : '';
    return releases + priority;
  }).filter(Boolean).join(' ');
  const border = 'The terms transferred no land.' + (details.territoryTaken.length
    ? ` During the war, ${details.territoryTaken.join(', ')} changed hands.` : '');
  return {
    decision,
    reasons:`${balance}${casualties ? ` The rolls recorded the price. ${casualties}.` : ''}`,
    aftermath:[redeployments,border,`The two realms could not declare war on each other for ${details.months} months.`].filter(Boolean).join(' '),
  };
}

function truceScenes(facts) {
  const {details, realm, other, ruler, keeper, envoy, era} = facts;
  if (details.eventId === 'truce-expired') return [
    [`The truce between ${realm} and ${other} expired. ${keeper} moved its copy out of the active files. ${envoy} asked for the original to stay within reach.`,
      `At ${era.news}, a trader asked whether the border would close again. The two advisers had received the same reports. Only one of them was willing to make a prediction.`],
    [`On the day the truce with ${other} expired, ${ruler} asked when the frontier had last been quiet enough to hear a market open.`,
      `The first message from the border asked whether the court would send troops. ${envoy} sent back a question of their own. How long had the people there been waiting for an answer?`],
  ];
  if (!facts.truce) return null;
  const {decision,reasons,aftermath} = facts.truce;
  return [
    [`${decision} In ${era.room}, ${envoy} asked the rulers’ representatives what each court thought it had bought. ${reasons}`,
      `${aftermath} ${keeper} made a second copy for the people still waiting to learn which court would hear their petitions.`],
    [`In ${era.news}, everyone said they had known how the war would end. ${decision} The accounts ${keeper} had collected told a more anxious story. ${reasons}`,
      `${aftermath} The first person to ask ${envoy} what came next was getting a wagon ready and wanted to know which road would be safe in the morning.`],
    [`The last reports of the war arrived in the same hour as the terms. ${ruler} asked ${keeper} to read them together. ${decision} ${reasons}`,
      `${aftermath} When the commanders left ${era.room}, ${envoy} stayed to ask who would answer the letters from the families.`],
  ];
}

function revoltScenes(facts) {
  const {id, ruler, realm, other, keeper, envoy, era, details, place} = facts;
  let rising;
  switch (details.eventId) {
    case 'revolt-started': rising = `An uprising began at ${place}. The petitions that had gone unanswered suddenly had names the court wanted to learn.`; break;
    case 'revolt-displaced': rising = `The revolt at ${place} came to an end when the province changed hands. The court knew where the old banners had gone and far less about the people who had carried them.`; break;
    case 'revolt-dispersed': rising = `The revolt at ${place} dispersed. The court’s last count put the rebels at ${details.defenseSize.toLocaleString('en-US')}.`; break;
    case 'revolt-battle': rising = details.contained
      ? `The ruler’s army contained the revolt at ${place}. Survivors began to arrive with accounts of how the fighting started.`
      : `The rebels defeated the ruler’s army at ${place}. For the first time the court had to hear the names of their leaders spoken aloud.`; break;
    case 'revolt-independence': rising = details.countryId === id
      ? `${realm} broke away from ${other} at ${place}.`
      : `${details.leader} led ${other} to independence from ${realm} at ${place}.`; break;
    default: return null;
  }
  if (details.territoryChanges?.length > 1) rising += ` The break also took in ${details.territoryChanges.map(change => change.name).filter(name => name !== place).join(', ')}.`;
  return [
    [rising, `${keeper} knew one of the signatures on an old petition. It belonged to someone who had shared a roof with the keeper when they were young. ${envoy} advised rubbing out the name. ${ruler} asked why there was a reason to be ashamed of knowing it.`],
    [`The first report from ${place} arrived folded around a private letter. ${rising}`,
      `${envoy} had promised the writer a fair hearing. At ${era.room}, the envoy asked ${ruler} to hear the letter before opening any other dispatch. The keeper had already recognized the writing and quietly drew the doors shut.`],
    [rising, `“Someone told them we had forgotten them,” said ${envoy}. ${keeper} searched ${era.records} and found the requests that had been left unanswered. The ruler waited while the keeper read out who had initialed each one.`],
  ];
}

function civilScenes(facts) {
  const {ruler, realm, capital, keeper, envoy, era, details, type, place} = facts;
  let change;
  switch (type) {
    case 'rename': change = `${details.previousName} took the name ${details.newName}.`; break;
    case 'realm': change = `The court of ${realm} moved to ${capital}.`; break;
    case 'research': change = `The council marked a new milestone in ${details.field} for ${realm}.`; break;
    case 'settle': change = `${realm} laid claim to ${place}.`; break;
    case 'war': if (details.eventId === 'supply-loss') change = `Overstretched supplies near ${place} had cost ${realm} ${details.lost.toLocaleString('en-US')} troops.`; break;
  }
  if (!change) return null;
  const question = {
    rename:'“How long do you think it takes people to stop using the old name?”',
    realm:'“Who will tell the people still bringing their petitions to the old court?”',
    research:'“Who gets the benefit first?”',
    settle:'“Have we asked the people who live there what they need from us?”',
    war:'“Did they know we had put their names down for rations we never sent?”',
  }[type];
  return [
    [change, `${envoy} waited for the councillors to stop arguing about the report. ${question} ${keeper} left a blank space in the register. By the end of the meeting, ${ruler} had written a name in it in a hand that looked like anyone else’s.`],
    [`${keeper} found the news already written into ${era.records}. ${change}`,
      `Over a late meal, ${envoy} asked ${question} The ruler sent for the person who had brought the original report and gave them the remaining chair.`],
    [`${ruler} heard the news just as the last visitor was leaving ${era.room}. ${change}`,
      `${keeper} and ${envoy} were asked to stay. One had prepared a speech about what it meant for the realm. The other had brought a single question. ${question} They had never agreed before about which of them should speak first.`],
  ];
}

function worldEventScenes(facts) {
  const {id, ruler, realm, keeper, envoy, era, details} = facts;
  const affectedRuler = details.leaders?.[details.realmIds.indexOf(id)] ?? ruler;
  const event = {
    death:[`News of ${affectedRuler}’s sudden death traveled through ${era.news}. Anyone who claimed to have been there could find a listener.`, `${keeper} spent the day turning away people selling accounts of the final hour. The death had already been entered in the register. At ${envoy}’s suggestion, the keeper began a separate list of witnesses who had asked for nothing.`],
    maimed:[`The court heard that ${affectedRuler} had been wounded in battle. An aide asked to repeat the news in private and then could barely bring themselves to say it.`, `${envoy} proposed a short announcement. ${keeper} had seen the injured soldiers waiting outside and asked that a line be added for them. It was the first point of the day the two agreed on.`],
    charm:[`A scandal reached ${affectedRuler} before the doors of ${era.room} had opened. A confidential exchange was being quoted by people who had never been allowed inside.`, `${keeper} found the missing copy clipped to a packet the envoy had signed out. ${envoy} said who had requested it and asked for time to warn a friend. The keeper gave them until the next knock at the door.`],
    epidemic:[`An epidemic reached ${realm}. The briefings grew shorter as the list of people who could still give them grew shorter too.`, `${ruler} found ${keeper} checking the addresses of the absent. ${envoy} came in with news of the outer districts and took a seat beside the keeper. They worked down the list until one of them found a name they knew.`],
    technology:[`Word reached ${ruler} of an advance in ${details.field}. In ${era.news}, people were already selling promises on the strength of it.`, `${keeper} brought the people responsible into ${era.room} one by one. ${envoy} had expected them to ask for a reward. They asked first to be allowed to finish the work.`],
    revolt:[`The report of ${details.eventTitle.toLowerCase()} brought word of unrest in ${realm}. ${ruler} asked how often the council had heard from those towns before.`, `${envoy} recognized a name in the report. ${keeper} found an earlier petition from the same household and left it where the ruler would see it.`],
    stability:[`The news of ${details.eventTitle.toLowerCase()} ${details.amount < 0 ? 'shook' : 'steadied'} the government of ${realm}. ${ruler} started the next meeting by asking who had changed their mind.`, `${keeper} counted the people willing to speak. ${envoy} was watching the ones who let their neighbors speak for them.`],
    tide:[`The war’s fortunes shifted in favor of ${realm}. ${envoy} heard the officers start to use the word inevitable about a position they had argued against a week before.`, `“Keep their earlier letters,” ${ruler} told ${keeper}. The envoy volunteered to carry the packet to ${era.room}. The keeper insisted on going along.`],
    happiness:[`News of ${details.eventTitle.toLowerCase()} passed from house to house in ${realm}. For an afternoon the usual petitioners had something else to talk about.`, `${envoy} found ${keeper} among the crowd in ${era.news}. They could hear a neighbor retelling an old grudge and laughing halfway through. They stayed out a little longer than they meant to.`],
    treasury:[`The news of ${details.eventTitle.toLowerCase()} meant more money in the treasury of ${realm}. Within a day there were more claims on it than there was money.`, `Under ${era.light}, ${keeper} laid the smallest petitions on top. ${envoy} moved one back down the pile. It was signed by someone who had once done the envoy a favor.`],
  }[details.effect];
  if (!event) return null;
  return [
    event,
    [`The report of ${details.eventTitle.toLowerCase()} had gone unanswered for an hour. ${envoy} arrived in ${era.room} and found ${ruler} still listening to the person who had delivered it.`,
      `On the floor between them was a rough drawing. The witness was showing the ruler which roads the men and women had taken to bring the news. ${keeper} put the finished copy with ${era.records}, and the envoy asked where the witness would go next.`],
  ];
}

function endingScene(facts) {
  const {id, ruler, realm, capital, other, keeper, envoy, era, details, type} = facts;
  if (details.eventId === 'realm-fallen') {
    const defeat = other ? `${other} took the last of ${realm} at ${capital}.` : `${realm} lost its last home at ${capital}.`;
    return details.countryId === id ? [
      defeat + ` When ${ruler} turned to give an order, the people who had always taken the orders were looking at one another. ${keeper} shut ${era.records} and asked where they should go.`,
      `${envoy} was waiting outside with a way out for whoever chose to take it. ${ruler} handed over the records. “Start with the addresses,” said the ruler. Down the road, people were already asking what had become of their families.`,
    ] : [
      `With the fall of ${other}, people expected ${realm} to celebrate. ${ruler} spent the first hours listening to what the last soldiers out of ${facts.place} had seen.`,
      `${keeper} asked where the other court’s papers should go. ${envoy} suggested keeping them together, so people coming to look for someone would know where to begin.`,
    ];
  }
  if (type !== 'victory') return null;
  return [
    details.countryId === id
      ? `When ${realm} was declared the victor, ${ruler} asked for the earliest campaign papers to be brought into ${era.room}. Of everyone named on the first page, how many would recognize the realm now?`
      : `As ${other} was declared the victor, ${ruler} asked ${keeper} to bring in ${era.records}. ${realm} still had the petitions laid before it that morning.`,
    `${envoy} and ${keeper} stayed until the last of the visitors had gone. When the keeper asked what to enter for the following day, ${ruler} handed over a petition waiting at the bottom of the stack.`,
  ];
}

function storyVariants(facts) {
  const {details, type, ruler, keeper, envoy, era} = facts;
  if (details.eventId === 'campaign-start') return [openingScene(facts)];
  if (details.eventId === 'succession') return [successionScene(facts)];
  const ending = endingScene(facts);
  if (ending) return [ending];
  if (type === 'battle') return battleScenes(facts);
  if (details.eventId === 'war-declared') return warScenes(facts);
  if (details.eventId === 'front-moved') return frontScenes(facts);
  if (details.eventId === 'war-ended-fall') return unfinishedWarScenes(facts);
  if (type === 'revolt') return revoltScenes(facts);
  if (type === 'truce') return truceScenes(facts);
  if (type === 'court') return diplomacyScenes(facts);
  if (type === 'event' || type === 'history') return worldEventScenes(facts) ?? [[
    `Word of ${details.eventTitle} reached ${ruler} in ${era.room}. ${envoy} brought in the first people willing to say what they had seen.`,
    `${keeper} gave everyone the same amount of time to speak. The attempt pleased nobody until ${ruler} agreed to the same rule.`,
  ]];
  return civilScenes(facts);
}

function continuingScenes(facts, count, repetition, offset) {
  const {entry, type, ruler, keeper, envoy, era} = facts;
  const dispatch = facts.truce?.decision ?? (type === 'battle' ? `The army ${battleOutcome(facts)}.` :
    entry.text + (facts.details.brokenOath ? ' The old oath of allegiance had been broken.' : ''));
  const openings = [
    `A courier with a hurt foot caught up with ${envoy} at ${era.news}. The dispatch could wait, the envoy said, until they had found somewhere to sit.`,
    `${keeper} heard the news from a kitchen worker who knew the words by heart. They had heard their father practicing what to tell the court and wanted to go in his place.`,
    `A petitioner met ${ruler} on the way to ${era.room}. They had the latest news already and wanted to know whether any of it would change the answer to an old question.`,
    `${envoy} found ${era.message} beside a bowl gone cold. An aide had let their meal spoil while they waited to learn whose name should go on the reply.`,
    `${keeper} was helping a young clerk sort ${era.records}. When the report came in, the clerk fetched a chair of their own accord and sat down before opening it.`,
    `The person who brought the report asked to see ${ruler} alone. They changed their mind when they saw ${envoy}. “You should hear it too. You were there when I left.”`,
    `A witness tried to finish the report in the passage outside ${era.room}, in public. Nobody moved to have them taken away. ${keeper} began to take it down where they stood.`,
    `${ruler} had a private visitor when the word came. The visitor offered to come back later. The ruler asked them to stay and listen, to see what an ordinary day at court sounded like.`,
  ];
  const replies = [
    `${ruler} asked ${keeper} to take the reply out in person. The keeper understood it as a reprimand until the ruler reached for a coat and followed.`,
    `The council wanted to announce the news at once. ${envoy} asked for an hour to tell one person in private. They were given twenty minutes and took the hour.`,
    `${keeper} looked up when ${envoy} made the case for a witness nobody liked. The envoy would remember that look the next time the council had reason to doubt them.`,
    `${ruler} turned the account over. On the other side was a child’s drawing, reused by someone short of supplies. The keeper was told to file it with the picture facing up.`,
    `At the end of the conversation ${envoy} asked who would go first to speak with the families. ${keeper} reached for the list. The envoy reached for it too.`,
    `After the meeting ${keeper} found a stranger waiting with a correction in their own handwriting. The keeper made room for it in the register without asking whom it would embarrass.`,
  ];
  const opening = openings[offset % openings.length];
  const reply = replies[Math.floor(offset / openings.length) % replies.length];
  const tally = repetition > 1
    ? `It sounded like an older dispatch. ${keeper} knew which one without looking. There were ${count.toLocaleString('en-US')} of that kind in the records now.`
    : `${keeper} added it to the records alongside the ${(count - 1).toLocaleString('en-US')} already there.`;
  const paragraphs = [`${opening} ${dispatch} ${tally}`, reply];
  if (facts.truce) paragraphs.push(facts.truce.reasons, facts.truce.aftermath);
  return paragraphs;
}

const voices = {
  founding:['the sworn names and the place from which orders would go out','who had been let into the room and who was still waiting outside'],
  succession:['the inheritance and the first orders issued in the new reign','the sound of the old ruler’s chair being taken away'],
  territory:['the province, the court that now held it, and who would answer for the levies','which sign would be on the door when families next came with their petitions'],
  war:['the opposing courts and the officers who would answer for the front','who would be leaving home when the orders went out'],
  battle:['the field, the verdict, and the reports from the soldiers who returned','the faces at the gate searching the soldiers for someone they knew'],
  truce:['the terms by which fighting ended and the orders that followed','the first hour the frontier was quiet enough to hear a wagon'],
  diplomacy:['the commitments made between the courts and who could enforce them','what the visitors could say in public after the doors opened'],
  revolt:['the districts named in the report and the orders sent to them','the names of the houses everyone now pretended had always stood apart'],
  illness:['the names of those affected and what the court could still carry out','the empty seats people kept setting places for'],
  prosperity:['the resources at the court’s disposal and who could actually receive them','the people in the queue who expected to hear their names called first'],
  knowledge:['the change in what the realm could produce or defend','whether the people who had done the work would be invited to see it used'],
  court:['the order in which witnesses were heard and what the ruler was told','the way one familiar face stopped greeting another'],
  ending:['the final position of the realm and the fate of the records','the papers each household thought worth carrying away'],
};

function storySubject({type,details}) {
  if (type === 'event' || type === 'history') return ({
    death:'succession', maimed:'illness', charm:'court', epidemic:'illness', technology:'knowledge',
    revolt:'revolt', tide:'war', happiness:'prosperity', stability:'court', treasury:'prosperity',
  })[details.effect] ?? 'court';
  switch (details.eventId) {
    case 'campaign-start': return 'founding';
    case 'succession': return 'succession';
    case 'realm-fallen': return 'ending';
    case 'capital-moved': return 'territory';
  }
  return ({settle:'territory', battle:'battle', war:'war', truce:'truce', court:'diplomacy', revolt:'revolt',
    research:'knowledge', victory:'ending'})[type] ?? 'court';
}

export function readStoryScene(scene, style) {
  if (style !== 'court' && style !== 'witness') return scene.paragraphs;
  const {entry, keeper, envoy, era, subject, count, repetition, truce} = scene;
  const [official, personal] = voices[subject];
  const stamp = repetition > 1 ? `Those words had now appeared ${repetition.toLocaleString('en-US')} times. ` : '';
  let opening, reflection;
  if (style === 'court') {
    opening = [
      `I filed the account with ${era.records}. The essential finding was entered in plain words. ${entry.text}`,
      `I copied one sentence before admitting the people who wanted the wording changed. ${entry.text}`,
      `The record I was asked to read back to the council began as follows. ${entry.text}`,
    ][(count - 1) % 3];
    reflection = `${stamp}I kept a separate note on ${official}. Anyone taking my place would need that much to understand the orders left on the table.`;
  } else {
    opening = [
      `I heard it first at ${era.news}. People passed the news down the line until someone who could read told us what the notice actually said. ${entry.text}`,
      `When the word came, I thought first of the people who would have to hear it from a stranger. The news was this. ${entry.text}`,
      `I remember the pause before anyone in the room spoke. The words were ordinary enough on paper. ${entry.text}`,
    ][(count - 1) % 3];
    reflection = `${stamp}I remember ${personal}. That was what people asked me about afterward.`;
  }
  return [style === 'court' ? `From the private papers of ${keeper}` : `As recalled by ${envoy}`,
    opening, ...(truce ? [`${truce.decision} ${truce.reasons}`,truce.aftermath] : []), reflection];
}

const scenesPerPage = 16;

export class RealmNovel {
  constructor(archive, seed) {
    this.archive = archive;
    this.seed = `${seed}:${archive.id}`;
    this.pages = [];
    this.scenes = [];
    this.length = 0;
    this.counts = new Map();
    this.repetitions = new Map();
    this.courtSecret = null;
    this.pageIndex = 0;
  }

  update() {
    while (this.length < this.archive.events.length) {
      this.addScene(this.archive.events[this.length]);
      this.length++;
    }
  }

  addScene(snapshot) {
    const {entry, reign, ruler} = snapshot;
    const {details, type, year} = entry;
    const era = storyEraAt(year);
    let page = this.pages.at(-1);
    if (!page || page.reign !== reign || page.scenes.length >= scenesPerPage) {
      const part = page?.reign === reign ? page.part + 1 : 1;
      page = {ruler, reign, part, scenes:[]};
      this.pages.push(page);
    }
    const cast = storyCast(this.seed,reign);
    const facts = {...snapshot, ...cast, details, type, era, id:this.archive.id};
    if (type === 'truce' && details.sides) facts.truce = truceReport(facts);
    if (details.eventId === 'succession') facts.formerKeeper = storyCast(this.seed,reign - 1).keeper;
    const subject = storySubject(facts);
    const otherId = details.realmIds?.find(id => id !== facts.id);
    const focus = otherId && (type === 'war' || type === 'battle' || type === 'truce') ? otherId : '';
    const kind = `${type}:${type === 'event' || type === 'history' ? details.effect : details.eventId ?? ''}:${focus}`;
    const count = (this.counts.get(kind) ?? 0) + 1;
    const match = `${kind}:${entry.text}`;
    const repetition = (this.repetitions.get(match) ?? 0) + 1;
    this.counts.set(kind,count);
    this.repetitions.set(match,repetition);
    const variants = storyVariants(facts);
    const decisive = details.eventId === 'succession' || details.eventId === 'realm-fallen' && details.countryId === facts.id;
    const paragraphs = decisive ? [...variants[0]] : count <= (variants?.length ?? 0) ? [...variants[count - 1]]
      : continuingScenes(facts,count,repetition,count - (variants?.length ?? 0) - 1);
    if (this.courtSecret && (type === 'truce' || type === 'war' || details.eventId === 'succession')) {
      const {keeper, envoy} = this.courtSecret;
      paragraphs.push(details.eventId === 'succession'
        ? `The packet on top bore ${keeper}’s personal mark. Inside was the name ${envoy} had asked to keep private. ${ruler} folded it again before admitting the witnesses.`
        : `Before the day was over, ${envoy} asked whether ${keeper} had given up the source of the leaked letter. “I wrote down the name,” the keeper said. “As long as nobody else pays for the silence, it stays with me.”`);
      this.courtSecret = null;
    }
    if (details.effect === 'charm' && count === 1) this.courtSecret = cast;
    const moves = details.territoryChanges ?? [];
    const movement = moves.length ? moves[0].from === facts.id ? 'territory lost' : 'territory gained' : '';
    const scene = {entry, backdrop:era.name, paragraphs, ...cast, era, subject, count, repetition, truce:facts.truce,
      pageIndex:this.pages.length - 1, searchText:[entry.text, type, subject, details.warId && 'war', details.eventId?.replaceAll('-',' '), movement,
        snapshot.place, ruler, snapshot.otherRuler, entry.year, ...(snapshot.names ?? []), ...moves.map(move => move.name)].join(' ').toLowerCase()};
    page.scenes.push(scene);
    this.scenes.push(scene);
  }
}
