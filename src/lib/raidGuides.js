// Emerald Nightmare (Mythic) raid guides: the raid leader's notes, cleaned up and
// annotated. Each boss keeps the leader's original paint drawing
// (public/raid-guides/drawings/<slug>.png); the annotated view only draws on top of it.
//
// Inline markup used in every text string (rendered by RaidGuidesPage):
//   {s:key}          spell chip: icon + name + tooltip, from raidGuideSpells.json
//   {s:key|Label}    same spell, shown with a different label
//   {m:color}        a map-marker chip in that drawing colour ("RED")
//   {m:color|Label}  …with a custom label ("vomit green")
//   {r:role}         role badge: tank | healer | melee | ranged | dps
//   {c:Class}        class name in its class colour
//   **bold**
//
// Marker positions (x, y) are percentages of the 1795×868 drawings, measured from the
// colour blobs in the images, so overlays sit exactly on the leader's dots.

import SPELLS from './raidGuideSpells.json'

export { SPELLS }

const BASE = `${import.meta.env.BASE_URL}raid-guides/`
export const drawingUrl = (slug) => `${BASE}drawings/${slug}.png`
export const mapUrl = (slug) => `${BASE}maps/${slug}.jpg`
export const portraitUrl = (slug) => `${BASE}bosses/${slug}.png`
export const spellIconUrl = (icon) =>
  `https://legion-static.tauri.hu/images/icons/large/${encodeURIComponent(icon)}.png`
export const wowheadSpellUrl = (id) => `https://www.wowhead.com/spell=${id}`

// The leader's drawing colours. `label` is what the notes call the colour.
export const MARKER_COLORS = {
  red: { hex: '#ff1d1d', label: 'Red' },
  pink: { hex: '#ff16ff', label: 'Pink' },
  green: { hex: '#19ff19', label: 'Green' },
  lightgreen: { hex: '#80ff80', label: 'Light green' },
  blue: { hex: '#2b2bff', label: 'Blue' },
  cyan: { hex: '#1effff', label: 'Light blue' },
  lavender: { hex: '#9393ff', label: 'Purple' },
  purple: { hex: '#9a2a9a', label: 'Purple' },
  orange: { hex: '#ff8f1e', label: 'Orange' },
  olive: { hex: '#8a8a10', label: 'Vomit green' },
  brown: { hex: '#8e561e', label: 'Brown' },
  maroon: { hex: '#8c1b1b', label: 'Brown' },
  yellow: { hex: '#ffff99', label: 'Yellow' },
  salmon: { hex: '#ff9d9d', label: 'Salmon' },
  black: { hex: '#111111', label: 'Black' },
  white: { hex: '#ffffff', label: 'Uncoloured' },
}

export const ROLE_INFO = {
  tank: { label: 'Tank', color: '#4aa3ff' },
  healer: { label: 'Healer', color: '#3ddc84' },
  melee: { label: 'Melee', color: '#ff7a59' },
  ranged: { label: 'Ranged', color: '#c58cff' },
  dps: { label: 'DPS', color: '#ff5d73' },
}

// Directions for boss facing arrows, in degrees (0 = right, 90 = down).
const RIGHT = 0
const DOWN = 90
const LEFT = 180
const UP = 270

export const GUIDES = [
  // ───────────────────────────── Nythendra ─────────────────────────────
  {
    slug: 'nythendra',
    name: 'Nythendra',
    lust: 'On pull',
    glance: [
      { label: 'Shockwave', text: 'One assigned {c:Warrior} stuns the mind-control stack with {s:shockwave}' },
      { label: 'Range check', text: 'Type **/range 8** in /s so you always see who your {s:rot} would hit' },
      { label: 'MC breaks at', text: '50% HP. Bring them down gently, no big burst' },
    ],
    mapNote: 'Clutch of Corruption: the pink rock arena. You come in through the passage at the top right.',
    specifics: [
      { text: '{c:Warrior}s: take {s:shockwave}. One Shockwave plus help from 2 or so DPS solves the mind control by itself, if everyone follows the plan.' },
      { text: 'Always {s:bloodlust} on pull.' },
      {
        text: 'Got {s:rot}? You don\'t have to move out immediately. With /range 8 you know if anyone is near you. If you\'re safe, look around and plan a safe route to a good spot for the puddle. A {c:Warrior} can stay and DPS until the last ~3 seconds, then {s:heroicLeap} to the spot you picked. Just don\'t make others suffer for your greed 🙂',
      },
      {
        roles: ['dps'],
        text: 'Don\'t murder your teammates: a mind-controlled player only needs to go down to **50%**. No {c:Warlock} Havoc + Chaos Bolt, no {c:Hunter} Aimed Shots, no {c:Warrior} Colossus Smash + Mortal Strike, etc.',
      },
      {
        text: 'About to be mind-controlled ({s:infestedMind})? Take off any passive armor/resistance you reasonably can: leave Bear or Moonkin form, turn Defensive Stance off, no Molten Shield as Fire {c:Mage}, and so on.',
      },
      { text: 'Survival is priority #1 in the sleep phase ({s:heartOfSwarm}). Use your defensives there; you don\'t need them for anything else.' },
      {
        roles: ['tank'],
        text: 'Nothing on this boss is likely to kill you. Use a cooldown for each {s:volatileRot} you have to place (e.g. {s:barkskin}, {s:ams}, {s:shieldWall}).',
      },
    ],
    strategy: [
      {
        roles: ['tank'],
        text: '{m:red} is the boss; the arrow shows which way the tanks face her. {m:orange} is the tank position, {m:blue|Dark blue} is where tanks drop their {s:volatileRot} puddles.',
      },
      {
        text: 'Spread all around the room along the {m:green|green curve}. Type /range 8 in /s chat so you always know who is close enough to take damage from your {s:rot}.',
      },
      {
        text: 'Don\'t go closer to the tanks or the {m:blue|dark blue} marker than the green curve allows. {s:infestedBreath} aims at a random non-tank player, and a breath through the tank area makes solving the mind control harder. There is enough space: stay in the top part.',
      },
      { text: 'If you have {s:rot}, go to the edge of the room so its {s:infestedGround} doesn\'t land somewhere inconvenient.' },
      {
        text: 'Stack puddles like the {m:lavender|purple} ones, **not** like the {m:maroon|brown} ones in the drawing. That leaves more room to dodge puddles in the sleep phase. Remember: **any** damage from **any** of the boss\'s spells (not her melee) gives you {s:infested} stacks.',
      },
      {
        text: 'About 2–3 sec after her breath (2 breaths before each sleep), everyone at **10+** stacks gets mind-controlled ({s:infestedMind}). We stack on {m:orange} (or wherever the tanks are, if orange is covered in rot), and one assigned {c:Warrior} {s:shockwave}s the group. A 3 sec stun is all we need.',
      },
      {
        text: 'A few people **will** get {s:rot} at that moment. They are the exception and do **not** stack with us. Orange is very close to the entrance, so put those puddles around the {m:blue|dark blue} marker: out of the way, but close enough that the mind-controlled players don\'t chase you to the ends of the earth 🙂',
      },
    ],
    markers: [
      { type: 'boss', x: 47.4, y: 42.7, color: 'red', dir: DOWN, label: 'Nythendra (faces down)', side: 'r' },
      { type: 'pin', x: 47.5, y: 55.0, color: 'orange', label: 'Tanks · MC stack', side: 'r' },
      { type: 'pin', x: 47.9, y: 85.8, color: 'blue', label: 'Rot puddles', side: 't' },
      { type: 'pin', x: 34.5, y: 40, color: 'green', label: 'Spread line', side: 'l' },
      { type: 'pin', x: 58.9, y: 18, color: 'lavender', label: 'Good stacking', side: 'l' },
      { type: 'pin', x: 69, y: 50.2, color: 'maroon', label: 'Bad stacking', side: 'r' },
    ],
    legend: [
      { color: 'red', name: 'Boss', text: 'Nythendra. The arrow is the direction the tanks face her.' },
      { color: 'orange', name: 'Tank spot', text: 'Tanks stand here. Also where the raid stacks for the Shockwave after a breath.' },
      { color: 'blue', name: 'Puddle zone', text: 'Tanks drop {s:volatileRot} here; rot that lands during the mind control goes here too.' },
      { color: 'green', name: 'Spread line', text: 'Spread along it. Never come closer to the tanks than this line.' },
      { color: 'lavender', name: 'Good puddles', text: 'Rot puddles overlapping each other at the edge.' },
      { color: 'maroon', name: 'Bad puddles', text: 'Puddles spread along the wall eat up the room.' },
    ],
  },

  // ───────────────────────────── Ursoc ─────────────────────────────
  {
    slug: 'ursoc',
    name: 'Ursoc',
    lust: 'On pull',
    glance: [
      { label: 'Rotation', text: 'Boss moves **clockwise** after every roar' },
      { label: 'Tank CDs', text: 'Save them for **30%** ({s:bloodFrenzy})' },
      { label: 'Battle res', text: 'Tanks only (healers only if asked)' },
    ],
    mapNote: 'Grizzly Hills: the round arena, reached over the stone bridge. The bear totem is at the bottom.',
    specifics: [
      { text: '{s:bloodlust} on pull.' },
      { roles: ['tank'], text: 'Probably the hardest-hitting boss to tank, so be smart about swaps and cooldowns.' },
      {
        roles: ['tank'],
        text: '{s:rendFlesh} + {s:overwhelm} + the boss hitting you is a death sentence. Watch your Overwhelm stacks: taunt too early and your stacks get refreshed and keep stacking, so you save the other tank but put yourself in more danger. **2 stacks of Overwhelm + Rend Flesh kills you outright**, so only swap once your stacks are gone. That is when to call for externals like {s:painSuppression} or use a big CD like {s:survivalInstincts} / {s:shieldWall}.',
      },
      { roles: ['tank'], text: 'Save your cooldowns for 30% and below if you can: {s:bloodFrenzy} gives the boss +20% attack speed and +30% damage.' },
      {
        text: 'Battle res ({s:rebirth}): **never on a DPS**. It\'s never needed, unless the boss is ~5% and has to die ASAP. Use it on tanks if they die (not unlikely), on healers only **if asked**. Dead tank = we\'re dead too.',
      },
      {
        roles: ['melee'],
        text: 'The boss hitbox when soaking the charge is messy. Don\'t stand right inside the boss: move ~10 yards out so he\'s guaranteed to hit you. Too close and he can go through you without hitting you.',
      },
      {
        text: 'Charge damage comes in 2 parts. The target takes less from {s:tramplingSlam} the farther they are from the boss, so don\'t be lazy about moving out. The rest of the raid takes less {s:barrelingImpact} the more people soak the charge ({s:momentum}).',
      },
      { text: 'Both parts are physical damage, so low-armor classes should use something: {s:feint} on {c:Rogue}, {s:blur} on {c:Demon Hunter}, etc.' },
      { text: 'Kill the boss, it\'s a loot piñata.' },
    ],
    strategy: [
      {
        roles: ['tank'],
        text: 'Pull the boss to {m:red} (behind his starting position) and face him the way its arrow points: **clockwise** around the arena ({m:green|green arrow}).',
      },
      {
        roles: ['tank'],
        text: 'Every time he uses {s:roaringCacophony}, move him just outside the puddle left behind: the Nightmare Image ({s:nightmarishCacophony}) and its {s:miasma}.',
      },
      { text: 'When the clone (Nightmare Image) spawns, focus it while cleaving damage onto the boss.' },
      {
        text: 'Targeted by {s:focusedGaze}? Move to {m:blue}, as far from the boss as you can, with at least half the raid between you and the boss.',
      },
      { text: 'Repeat until the boss dies.' },
    ],
    markers: [
      { type: 'boss', x: 49.8, y: 8.5, color: 'red', dir: RIGHT, label: 'Pull here · faces clockwise', side: 'l' },
      { type: 'pin', x: 49.8, y: 42.9, color: 'blue', label: 'Focused Gaze target', side: 'r' },
      { type: 'pin', x: 68, y: 52, color: 'green', label: 'Rotate clockwise', side: 'r' },
    ],
    legend: [
      { color: 'red', name: 'Boss', text: 'Ursoc\'s pull spot (behind where he starts), facing clockwise.' },
      { color: 'blue', name: 'Gaze spot', text: 'Where the {s:focusedGaze} target runs, with the raid between them and the boss.' },
      { color: 'green', name: 'Rotation', text: 'After each roar the boss moves on clockwise, just past the puddle.' },
    ],
  },

  // ───────────────────────────── Dragons of Nightmare ─────────────────────────────
  {
    slug: 'dragons',
    name: 'Dragons of Nightmare',
    lust: 'On pull, with Ysondre + Emeriss stacked',
    glance: [
      { label: 'Swap', text: 'Tanks swap at **6+** Mark stacks' },
      { label: 'Portals', text: '{m:green} 90% · {m:pink} 60% · {m:orange} 30%' },
      { label: 'Priority', text: 'After 40%: {s:siphonSpirit} spirits first, always' },
    ],
    mapNote:
      'The corrupted Emerald Dreamway. The blue swirls are the rifts into Ashenvale, Duskwood, Feralas and the Hinterlands, where the portal adds are.',
    specifics: [
      { text: '{s:bloodlust} on pull.' },
      {
        roles: ['ranged', 'healer'],
        text: 'Soaking {s:nightmareBloom} is a big priority, and if you\'re **ranged DPS it\'s your job, not the healers\'**. Healers: don\'t play the hero unless you have to because others are busy or dead.',
      },
      {
        roles: ['ranged'],
        text: 'Besides hitting bosses and adds and dodging AoEs, make a deliberate habit of watching the blooms. If someone steps off one, sprint/blink on top of it immediately and stay there, even if there\'s {s:seepingFog} or {s:gloom} on it. Scared you\'ll die? Use a defensive (you don\'t need them for much else here) or ask on voice: "focus heal <name> pls". You\'ll be fine.',
      },
      {
        roles: ['ranged'],
        text: 'The only exceptions: a {s:defiledSpirit|Defiled Spirit} root circle on top of the bloom, or **both** fog and gloom on it at the same time. Then wait it out, and we\'ll deal with the adds.',
      },
      {
        text: '{c:Hunter}s: take {s:barrage}, even if it\'s a DPS loss or feels unnecessary. A smooth ride beats a wipe. **#1:** Barrage makes {s:misdirection} far more effective: if adds start to overwhelm us, Misdirect + Barrage onto a tank solves it. **#2:** spirits die much faster, and if they go down quickly the final phase (<40%) is a cakewalk.',
      },
      {
        roles: ['tank'],
        text: 'After 40%, move down from **position 1 to position 2**, away from the lake. That gives you more room if something goes wrong with spirits while you swap.',
      },
      {
        roles: ['tank'],
        text: 'To swap, take the boss along the {m:blue|blue arrow}, taunt the bosses off each other, and come back along the {m:purple|purple arrow}. Done quickly, you dodge the spirits completely and swap safely.',
      },
      { text: 'Never stand behind a boss if you can avoid it ({s:tailLash}).' },
      {
        roles: ['tank'],
        text: 'Easier first swap: keep the bosses stacked until 2–3 stacks. One tank then takes both bosses to one side, while the other stays out of range (**65 yds**) until their stacks clear and then picks up Ysondre. The tank holding both dragons uses whatever they have to stay alive.',
      },
      {
        roles: ['tank'],
        text: 'Turning a boss slowly makes swaps slow and painful. Just **run through the boss**: it turns around immediately with no danger. If DPS get hit by the tail or breath that way, that\'s on them for being out of position.',
      },
      {
        text: '{c:Paladin}s: {s:blessingOfFreedom|Hand of Freedom} (or other root immunities) works on the {s:defiledVines} root instead of a dispel. Ret too: free yourself, don\'t wait for a healer.',
      },
    ],
    strategy: [
      {
        text: '{m:cyan|Light blue} is the lake. {m:green}, {m:pink} and {m:orange} are portals; ignore the uncoloured bottom-right portal. {m:brown} and {m:red} are the boss positions for most of the fight (position 1 is near the lake at the top).',
      },
      {
        text: 'Stack Emeriss and Ysondre in the middle (Ysondre\'s starting position). Bloodlust, use every cooldown and do as much damage as possible until the bosses split.',
      },
      {
        roles: ['tank'],
        text: 'Then split the bosses to {m:brown} and {m:red}, facing where the arrows point. Swap at **6+** stacks of their Mark ({s:markYsondre}, {s:markEmeriss}, {s:markLethon}, {s:markTaerar}).',
      },
      { text: 'Taerar swaps in for Emeriss at **70%**, Lethon for Taerar at **40%**.' },
      {
        text: 'Portal adds spawn in {m:green} at **90%**, {m:pink} at **60%** and {m:orange} at **30%**. If you\'re assigned, go in 2–3% early so you\'re there when they spawn and don\'t waste time. Interrupt what you can and follow your interrupt order; one cast going through is no big deal. Just make sure the add dies before it reaches 100% energy and finishes its raid-wipe cast.',
      },
      { text: 'While outside, soak the {s:nightmareBloom}s so they don\'t spawn adds (Dread Horrors).' },
      { text: 'Dodge {s:gloom}: the purple circle on the ground that explodes after a few seconds.' },
      {
        roles: ['healer'],
        text: 'Dispel players rooted by the other purple circle ({s:defiledVines}, from {s:defiledSpirit|Defiled Spirit}). Use {s:massDispel} if several people are hit.',
      },
      {
        roles: ['melee'],
        text: 'If Emeriss puts {s:volatileInfection} on you before 70% (2 min debuff, you keep blowing up every few seconds), stand on the opposite side of the boss from everyone else, so you can keep DPSing without hitting your friends.',
      },
      { text: 'Avoid damage at all costs where you can. Be kind to your healers.' },
      { text: 'After 40%, Lethon\'s {s:siphonSpirit} spirits are kill priority **#1, always**.' },
      {
        text: '8–10 sec before Siphon Spirit, the raid lead calls a **stack near the boss** (Ysondre\'s side). The spirits then spawn on top of us, close together, so {s:ravager}s, {s:barrage}s and other big stacked AoE kill them fast. They have ~11M HP each; killing them one by one loses a lot of boss damage.',
      },
    ],
    markers: [
      { type: 'pin', x: 52.2, y: 9.4, color: 'cyan', label: 'Lake', side: 'b' },
      { type: 'pin', x: 25.3, y: 3.2, color: 'orange', label: 'Portal 30%', side: 'r' },
      { type: 'pin', x: 79.4, y: 27.6, color: 'green', label: 'Portal 90%', side: 'r' },
      { type: 'pin', x: 27.0, y: 70.9, color: 'pink', label: 'Portal 60%', side: 'r' },
      { type: 'pin', x: 79, y: 72, color: 'white', label: 'Ignore', side: 'r' },
      { type: 'pin', x: 52, y: 41, color: 'white', label: 'Pull: Ysondre + Emeriss stacked', side: 'b' },
      { type: 'boss', x: 31.9, y: 29.5, color: 'brown', dir: LEFT, size: 4.6, label: 'Pos 1', side: 'r' },
      { type: 'boss', x: 24.7, y: 50.2, color: 'brown', dir: LEFT, size: 4.6, label: 'Pos 2 (<40%)', side: 'b' },
      { type: 'boss', x: 72.1, y: 21.6, color: 'red', dir: RIGHT, size: 4.6, label: 'Pos 1', side: 'l' },
      { type: 'boss', x: 79.4, y: 44.8, color: 'red', dir: RIGHT, size: 4.6, label: 'Pos 2 (<40%)', side: 'b' },
    ],
    legend: [
      { color: 'cyan', name: 'Lake', text: 'Top of the arena. Position 1 is near it.' },
      { color: 'brown', name: 'Left boss', text: 'Positions 1 and 2, facing left (arrows). Move to 2 after 40%.' },
      { color: 'red', name: 'Right boss', text: 'Positions 1 and 2, facing right (arrows). Move to 2 after 40%.' },
      { color: 'blue', name: 'Swap route out', text: 'Tanks take the boss this way to swap…' },
      { color: 'purple', name: 'Swap route back', text: '…and bring their new boss back this way.' },
      { color: 'green', name: 'Portal 90%', text: 'First portal add.' },
      { color: 'pink', name: 'Portal 60%', text: 'Second portal add.' },
      { color: 'orange', name: 'Portal 30%', text: 'Third portal add.' },
      { color: 'white', name: 'Bottom-right portal', text: 'Ignore it.' },
    ],
  },

  // ───────────────────────────── Elerethe Renferal ─────────────────────────────
  {
    slug: 'elerethe',
    name: 'Elerethe Renferal',
    lust: 'Not given in the notes',
    glance: [
      { label: 'Feathers', text: '{s:shimmeringFeather}: tanks always, plus 2–3 healers' },
      { label: 'Raid CDs', text: '~2 at the {m:red} wall stack' },
      { label: 'Positions', text: 'Links on the {m:pink} side, raid on the {m:red} side' },
    ],
    mapNote:
      'Mulgore: the three platforms joined by webs. The drawing matches this map: platform 1 is bottom-left, platform 2 bottom-right (reached through the web knot), and the top one is the third platform we never want to see.',
    specifics: [
      { roles: ['tank', 'healer'], text: 'Tanks always take a {s:shimmeringFeather}, plus at least 2–3 healers.' },
      {
        text: 'Start **every** pull by checking you\'re in the right spot: tanks between the marker/boss and the cliff edge, the 2 linked players on the {m:pink} side, everyone else on the {m:red}/wall side.',
      },
      { text: 'Never let venom pools touch the bridge (see Platform 1).' },
    ],
    strategy: [
      { heading: 'Platform 1 (left)' },
      { text: 'Left platform first, right platform second. We don\'t talk about the third: if we ever get there, we messed up.' },
      {
        text: 'Pull the boss on {m:green}. We only get **one** set of {s:necroticVenom} here, because the boss does {s:vileAmbush} (big AoE). Don\'t place them anywhere: stay still with us until the Ambush circle appears, and only then start running and pull the boss to {m:blue} at the top.',
      },
      {
        text: 'The {s:webOfPain} links between the 2 tanks and between 2 random players do damage and knock you back if you touch them ({s:painLash}). So: tanks always between the marker/boss and the edge of the cliff, the 2 linked players on the {m:pink} side of the platform, everyone else on the {m:red}/walled side. No exceptions.',
      },
      {
        text: 'While running to the other side, the non-tank links run along the **edge** of the platform ({m:pink} side, away from the others), tanks on the opposite ({m:red}/wall) side, everyone else in the middle. **Don\'t be lazy about this, follow it strictly.**',
      },
      {
        text: 'People with venom on the run to blue: leave your {s:venomousPool}s in a straight line from {m:green} to {m:blue}, not all over the place, so we have a clear path back to green.',
      },
      {
        text: 'Deal with the spiders **quickly** while a tank holds them away from the boss. At {m:blue}, put the first set of venoms on the {m:cyan|light blue/teal} hill next to the marker (or close to it), but **never on the bridge**, and make sure no pool touches the bridge in any way. It seems to make the bird AoE before she flies to the 2nd platform ({s:darkStorm}) spawn green circles that can easily wipe us.',
      },
      {
        text: '2nd set of venoms: same as the very first on green. Don\'t go anywhere, stay stacked with us for the Ambush, and run as soon as it appears.',
      },
      { text: 'Deal with the spiders the same way. Leave venom anywhere **except** the {m:pink} marker or next to {m:red}.' },
      {
        text: 'Stack the boss next to the {m:red} wall, use ~2 raid cooldowns, and stay between the wall and the boss. If you get the tornado ({s:twistingShadows}) here, put it on {m:green}. If there are pools on top of us at red, or on/near green, clear them with the tornado first, then run back to us once it\'s placed.',
      },
      { heading: 'Platform 2 (right)' },
      {
        text: 'The boss always lands on the same top-left marker ({m:salmon}). Spiders that follow us are killed with the feather stomp ({s:shimmeringFeather}) on the {m:olive|vomit green} marker near the edge of the platform, **not while on the bridge**, away from the {m:blue|blue}/black wall at the bottom right.',
      },
      { text: 'Tornadoes ({s:twistingShadows}) always go on {m:yellow}, as far up and as close to the wall there as possible.' },
      { text: 'The group stays close-ish (10–15 yds) to the wall at {m:blue}.' },
      {
        text: 'Platform 2 is as robotic as the first: {s:violentWinds} (frontal soak; you\'ll be assigned when to stand in front of the boss), {s:rakingTalons} twice in a row (tanks swap between the two), {s:razorWing} (the other frontal, which you dodge), repeat, back to spider form.',
      },
      {
        text: 'We stand on the {m:blue} side next to the wall because the boss jumps to a random player before Violent Winds. This way we stand between the boss and the wall comfortably and don\'t get knocked 2 timezones away.',
      },
      { text: '{s:razorWing}\'s direction is locked once she starts casting, so everyone, tank included, can dodge its big damage and knockback.' },
      {
        text: 'If we ever get a spider phase here (preferably not): stay at {m:blue} until she does the Ambush, go to the opposite side of the room (above {m:olive|vomit green}), and come back to blue on the 2nd Ambush. A quick back and forth, just like on platform 1.',
      },
    ],
    markers: [
      { type: 'boss', x: 23.0, y: 79.9, color: 'green', label: 'Pull here', side: 'r', size: 4.4 },
      { type: 'pin', x: 25.4, y: 14.9, color: 'blue', label: 'Run to (top)', side: 'r' },
      { type: 'pin', x: 18.6, y: 18, color: 'cyan', label: 'Venom hill', side: 'l' },
      { type: 'pin', x: 34, y: 7, color: 'white', label: 'Bridge: no pools!', side: 'r' },
      { type: 'pin', x: 31.5, y: 59.6, color: 'pink', label: 'Links (cliff edge)', side: 'l' },
      { type: 'pin', x: 16.0, y: 65.0, color: 'red', label: 'Raid (wall side)', side: 'r' },
      { type: 'pin', x: 40.5, y: 64, color: 'white', label: 'Bridges 1 + 2', side: 't' },
      { type: 'boss', x: 67.6, y: 29.0, color: 'salmon', label: 'P2 landing', side: 'l', size: 4.4 },
      { type: 'pin', x: 62.5, y: 52, color: 'olive', label: 'Spider stomp', side: 'l' },
      { type: 'pin', x: 90, y: 28.6, color: 'yellow', label: 'Tornadoes', side: 'b' },
      { type: 'pin', x: 81, y: 64.8, color: 'blue', label: 'Raid near wall', side: 't' },
    ],
    legend: [
      { color: 'green', name: 'Pull spot', text: 'Platform 1: pull and the first Ambush here. Also where tornadoes go during the red-wall stack.' },
      { color: 'blue', name: 'Top marker', text: 'Platform 1: run the boss here after the first Ambush.' },
      { color: 'cyan', name: 'Venom hill', text: 'First set of venoms at the blue marker goes here. Keep it off the bridge.' },
      { color: 'pink', name: 'Cliff edge', text: 'The two linked (non-tank) players stay on this side.' },
      { color: 'red', name: 'Wall side', text: 'Everyone else. The boss is stacked against this wall before she flies.' },
      { color: 'black', name: 'Wall', text: 'The walls on both platforms.' },
      { color: 'white', name: 'Lines 1 + 2', text: 'The web bridges between platform 1 and 2.' },
      { color: 'salmon', name: 'P2 landing', text: 'Elerethe always lands on this top-left marker.' },
      { color: 'olive', name: 'Spider kill spot', text: 'Platform 2: stomp spiders here with feathers, near the edge.' },
      { color: 'yellow', name: 'Tornado drop', text: 'Platform 2: tornadoes as high up and close to the wall as possible.' },
      { color: 'blue', name: 'P2 wall (blue/black)', text: 'Platform 2: the raid stays 10–15 yds from this wall.' },
      { color: 'lightgreen', name: 'Squiggle (platform 1)', text: 'Not explained in the notes. Ask the raid lead.' },
    ],
  },

  // ───────────────────────────── Il'gynoth ─────────────────────────────
  {
    slug: 'ilgynoth',
    name: "Il'gynoth, Heart of Corruption",
    lust: 'The first time we go in to DPS the heart',
    glance: [
      { label: 'Ichors', text: 'Kill all 8 **at the same time**, stacked on {m:pink} with CDs' },
      { label: 'Priority', text: 'Corruptors → Deathglares' },
      { label: 'Eye down', text: 'After **22** ichors' },
    ],
    mapNote: "Un'Goro Crater: the corrupted tree. The eye sits at the tree with the tentacles around it.",
    specifics: [
      { text: '{s:bloodlust} the first time we go in to DPS the heart.' },
      { text: '{c:Hunter}s: {s:barrage} and {s:volley} are both good. Barrage gives consistent ichor kill times; Volley does more to the Nightmare Horror and the heart.' },
      {
        text: 'Always check your debuff bar. When we stack for CDs after blowing up the 8 ichors, don\'t leave the {s:spiritLink} or the {s:pwBarrier|Barrier} before your debuff expires, or you\'ll just die.',
      },
      { text: 'Listen to the instructions you\'re given and always follow them. This isn\'t much of a DPS race; it\'s a coordination fight.' },
      {
        text: 'Don\'t be too anxious about soaking the ~15 {s:deathBlossom}s: we have 15 seconds to get on top of them. No rush, but don\'t get lazy either.',
      },
    ],
    strategy: [
      { heading: 'Outside: first time' },
      {
        text: 'The 2 Dominator Tentacles get killed. All 8 Nightmare Ichor that spawn get killed **at the same time** with {s:ravager}s and whatever big AoE you have, with cooldowns on us while we\'re stacked on {m:pink} ({s:spiritLink} + {s:healingTide} + {s:pwBarrier} is probably enough). Their {s:nightmareExplosion} is what damages the eye ({s:stuffOfNightmares}).',
      },
      {
        text: 'How: everyone stacks under the eye. When bursting them is called on voice, a {c:Priest} {s:massDispel}s the debuff off the ichors, and we move to {m:pink} for cooldowns.',
      },
      { text: 'Corruptor Tentacles ({s:spewCorruption}) are always priority #1, Deathglares ({s:deathglareMindFlay}) after.' },
      {
        roles: ['tank'],
        text: 'The big Nightmare Horror is tanked on top of the tentacles, facing the wall, so its frontal ({s:eyeOfFate}) doesn\'t hit the raid.',
      },
      { text: 'In this phase the tentacles always spawn at the 2 ends of the {m:blue} marker.' },
      { text: 'Got the Corruptor debuff ({s:spewCorruption})? Take it **outside** the {m:orange} circle.' },
      { text: 'Inside the {m:orange} circle is where the {s:deathBlossom}s spawn. Always soak them.' },
      { heading: 'Inside: the heart' },
      {
        text: 'After **22** ichors the eye goes down. Go in, pop Bloodlust, DPS the heart, and stay out of the brown corruption ({s:violentBloodburst}). It spawns much like the drawing; where the 2 clear paths are varies.',
      },
      {
        text: 'When you get the circle explosion debuff ({s:cursedBlood}), move out. The corruption disappears, then comes back after you blow up.',
      },
      {
        text: 'The **2nd** time we get the debuff, we use {s:stampedingRoar} and {s:sprint} out, because the eye closes and kills us ({s:darkReconstitution}) if we\'re still inside when we blow up.',
      },
      { heading: 'Outside: second time' },
      { text: 'A repeat of the first, but the Dominators spawn on {m:red}.' },
      {
        text: 'Soon after we blow up the 8 ichors from the Dominators, a few Deathglares spawn on the {m:cyan|light blue/teal} right side (2 {c:Hunter}s and a {c:Warrior} are enough for them). Then the Nightmare Horror, then tentacles on the {m:lightgreen|green} left side.',
      },
      { text: 'Deal with all adds the same way as the first time.' },
      { text: 'Follow the instructions from the raid lead and the assigned people. Don\'t do your own thing, just listen, and the boss goes smooth as butter.' },
      { text: 'Another 22 ichors later we go in again and kill the boss. Inside works exactly like the first time.' },
    ],
    markers: [
      { type: 'boss', x: 48.7, y: 26.6, color: 'olive', label: 'Heart (inside the eye)', side: 'r', size: 4.8 },
      { type: 'pin', x: 37.5, y: 9, color: 'maroon', label: 'Corruption', side: 'l' },
      { type: 'pin', x: 56, y: 51.4, color: 'blue', label: 'Tentacles at both ends', side: 'r' },
      { type: 'pin', x: 49.4, y: 62.0, color: 'pink', label: 'Stack for CDs', side: 'r' },
      { type: 'pin', x: 57, y: 80.5, color: 'red', label: 'Dominators (2nd)', side: 'r' },
      { type: 'pin', x: 59.5, y: 90, color: 'orange', label: 'Death Blossoms', side: 'r' },
      { type: 'pin', x: 15.7, y: 40, color: 'lightgreen', label: 'Tentacles (2nd)', side: 'b' },
      { type: 'pin', x: 86.5, y: 44, color: 'cyan', label: 'Deathglares (2nd)', side: 'b' },
    ],
    legend: [
      { color: 'maroon', name: 'Eye / heart room', text: 'The circle is the eye. Inside it, the brown is corruption and the white lines are the 2 clear paths (their position varies).' },
      { color: 'olive', name: 'Heart', text: "Il'gynoth's heart, DPSed with Bloodlust the first time we go in." },
      { color: 'blue', name: 'Tentacles', text: 'First time outside: tentacles spawn at both ends of this marker.' },
      { color: 'pink', name: 'CD stack', text: 'Where we stack with raid cooldowns to blow up the 8 ichors.' },
      { color: 'orange', name: 'Blossom zone', text: 'Death Blossoms spawn inside this circle: soak them. Take Corruptor debuffs outside it.' },
      { color: 'red', name: 'Dominators', text: 'Second time outside: Dominator Tentacles spawn here.' },
      { color: 'lightgreen', name: 'Left side', text: 'Second time outside: tentacles spawn here.' },
      { color: 'cyan', name: 'Right side', text: 'Second time outside: the Deathglares spawn here.' },
    ],
  },

  // ───────────────────────────── Cenarius ─────────────────────────────
  {
    slug: 'cenarius',
    name: 'Cenarius',
    lust: 'On pull',
    glance: [
      { label: 'Cleanse', text: 'Always the {m:red} tree (wisps)' },
      { label: 'Thorns', text: '{s:dreadThorns|Thorns} reflects **50%**: easy on the big hits' },
      { label: 'Reset', text: 'Wrong tree or a 3rd set of trees → reset' },
    ],
    mapNote: 'Moonglade: the dark arena at the top, with the corrupted vortex on its right.',
    specifics: [
      {
        roles: ['dps'],
        text: 'Be very careful with {s:dreadThorns|thorns}: it reflects **50%** of all damage you do to the boss and to anything in its aura. {c:Warlock} Havoc + Chaos Bolt, {c:Hunter} Aimed Shots under Trueshot and the like may be a bad idea. Feel out what kills you at what HP.',
      },
      { text: 'The Ancient has to die before its {s:desiccatingStomp}s, so hard focus it.' },
      { roles: ['tank'], text: 'The boss can be reset at any time by the tank leaving the platform with him.' },
      {
        text: 'Don\'t be afraid to use {s:healthstone}s and defensives for thorns. On this fight defensives are almost offensive: you take less damage, so you can DPS harder.',
      },
      {
        text: 'We have to be spread outside thorns range for the wisps: wisps exploding as they die, darting around doing AoE ({s:destructiveNightmares}), plus the thorns reflect just kills us. Single-targeting them like this is safe and reliable, and they always die before the sister even appears.',
      },
      {
        text: 'Clearing thorns is a must and should be done regularly when asked. {c:Rogue}s with {s:cloakOfShadows} and {c:Hunter}s with {s:aspectOfTheTurtle} are amazing at this, {c:Paladin}s with {s:divineShield} of course, and {s:blessingOfFreedom|Hand of Freedom} works too (careful: you still take the thorns damage).',
      },
      { text: 'If we ever cleanse the wrong tree or spawn a 3rd set of trees, **reset the boss immediately**.' },
      {
        text: 'Cleansing yourself away from the tree? Leave 1–2 puddles ({s:cleansedGround}) near the {m:blue} dragon tank so they can cleanse when they need to, otherwise they might get overwhelmed.',
      },
      { text: 'Use your 2nd potion after the 1st or 2nd thorns expires on the boss, depending on your cooldowns.' },
    ],
    strategy: [
      { heading: 'Phase 1' },
      {
        text: 'Bloodlust on pull. Keep the boss on {m:pink}, turned away. For the first set of trees ({s:forcesOfNightmare}), use {s:pwBarrier} and then {s:spiritLink} right after each other.',
      },
      {
        text: 'Make sure the {m:red} tree is the one that gets cleansed (wisps). As soon as the Nightmare Ancient spawns, Barrier immediately, chain Spirit Link the moment it expires, and kill it before {s:desiccatingStomp}. Focus the Ancient while cleaving onto the boss; cleanse on the red tree after the Ancient is dead.',
      },
      {
        roles: ['ranged', 'healer'],
        text: 'Stay close enough that everyone is in the Spirit Link, but not on top of the melee, so you don\'t get hit by their {s:nightmareBrambles}.',
      },
      { text: 'Keep kiting brambles when we don\'t have to stack. They change target every few seconds, so be ready to move.' },
      {
        roles: ['healer'],
        text: 'Caught in brambles: a dispel works and {s:massDispel} is a miracle, so keep using it whenever you can. Ask for {s:innervate} if you run into mana trouble because of it.',
      },
      { roles: ['tank'], text: 'Keep the boss on {m:pink} until his {s:dreadThorns|thorns} is over, then immediately move him to {m:red}.' },
      {
        roles: ['tank'],
        text: 'Off-tank both dragons that spawn during the fight ({s:rottenBreath}) on {m:blue}. The semicircles around the markers show the thorns and dragon-breath ranges (not exact, but they get the message across).',
      },
      { heading: 'Phase 2: wisps and sister' },
      {
        text: 'As soon as the 2nd set of trees spawns and the {m:red} tree is cleansed, **immediately** go to the {m:olive|vomit green} area and spread out so the wisps don\'t wipe the floor with us. {s:devotionAura} + {s:tranquility}, and single-target the wisps.',
      },
      {
        text: 'As the wisps die, the sister spawns on {m:orange}. **Don\'t go back to the boss yet**: stay in the vomit green area, kill the sister, and stay spread for her AoE debuff ({s:scornedTouch}).',
      },
      {
        roles: ['healer'],
        text: 'While we deal with wisps and sister, one healer stays close-ish to {m:red} to reach the boss tank, and another close-ish to {m:blue} for the dragon tank.',
      },
      {
        text: 'Everyone actively looks for chances to cleanse during sister/wisps, or at least right after: use the {m:red} tree to cleanse your {s:creepingNightmares} (you should be at ~30–40 stacks).',
      },
      { text: 'Once she\'s dead, go back to the boss and get him to **35%** before the 3rd set of trees.' },
      { heading: 'Phase 3 (35%)' },
      {
        roles: ['tank'],
        text: 'Start from {m:red}, move to {m:green} (top right), then down to {m:orange}, moving only when {s:spearOfNightmares} hits the tank.',
      },
      { roles: ['dps'], text: 'Kill the roots on Malfurion ({s:entanglingNightmares}) so he doesn\'t die and keeps giving us {s:cleansingGround}.' },
      { roles: ['ranged'], text: 'Stay away from the melee so brambles don\'t spawn on you.' },
      { text: 'Don\'t get hit by the wall of adds walking down the room ({s:beastsOfNightmare}): they delete you fast.' },
      { text: 'Kill the boss.' },
    ],
    markers: [
      { type: 'boss', x: 46.2, y: 13.1, color: 'pink', label: 'Pull · face away', side: 'b', size: 4.8 },
      { type: 'pin', x: 23.3, y: 15.8, color: 'red', label: 'Red tree · boss after thorns', side: 'r' },
      { type: 'pin', x: 68.2, y: 13.9, color: 'green', label: 'P3 move 1', side: 'l' },
      { type: 'pin', x: 68.1, y: 83.1, color: 'orange', label: 'Sister · P3 end', side: 'l' },
      { type: 'pin', x: 22.1, y: 82.5, color: 'blue', label: 'Dragon tank', side: 'r' },
      { type: 'pin', x: 58.2, y: 49.1, color: 'olive', label: 'Spread: wisps + sister', side: 'b' },
      { type: 'pin', x: 37, y: 31, color: 'white', label: 'Thorns range', side: 'r' },
      { type: 'pin', x: 42, y: 66, color: 'white', label: 'Breath range', side: 'r' },
    ],
    legend: [
      { color: 'pink', name: 'Pull spot', text: 'Boss starts here, turned away, until the first thorns ends.' },
      { color: 'red', name: 'Red tree', text: 'The tree we cleanse (wisps). The boss moves here after thorns; phase 3 starts here.' },
      { color: 'green', name: 'P3 stop', text: 'Phase 3: second boss position.' },
      { color: 'orange', name: 'Sister / P3 end', text: 'The sister spawns here. Last boss position in phase 3.' },
      { color: 'blue', name: 'Dragon tank', text: 'Both dragons are off-tanked here.' },
      { color: 'olive', name: 'Spread area', text: 'Spread here to single-target the wisps, then kill the sister.' },
      { color: 'white', name: 'Semicircles', text: 'Rough thorns range around red, dragon-breath range around blue.' },
    ],
  },

  // ───────────────────────────── Xavius ─────────────────────────────
  {
    slug: 'xavius',
    name: 'Xavius',
    lust: 'Saved for phase 3',
    glance: [
      { label: 'Dream soaks', text: '95% · 80% · 60% · 45%, 5 each, **assigned**' },
      { label: 'Lurking Terror', text: 'Only a **dreaming** DPS soaks it' },
      { label: 'Tanks', text: 'Swap at **6** stacks' },
    ],
    mapNote: 'Rift of Aln has no drawn in-game map (the map is blank), so only the drawing is shown.',
    specifics: [
      { text: 'Easy compared to some others: it\'s basically heroic Xavius with more damage, plus we get to choose who goes into the dream.' },
      {
        text: 'As long as everyone follows the instructions on the ranged add that has to be soaked ({s:lurkingEruption|Lurking Terror}), and whoever is supposed to dream doesn\'t slack and goes in, the boss dies in a couple of pulls.',
      },
      {
        text: '{s:nightmareBlades} do **1M physical damage** but ignore armor. Immunities ({c:Paladin} bubble, {s:blessingOfProtection|Hand of Protection}, {c:Mage} {s:iceBlock}) work; your base armor doesn\'t.',
      },
      { text: 'One last time: don\'t get lazy with adds, don\'t get lazy with blades, and only dispel/soak when you\'re dreaming. Do your due diligence.' },
    ],
    strategy: [
      { heading: 'Phase 1' },
      {
        text: '4 sets of green circles appear at **95%, 80%, 60% and 45%** boss HP (if the Fatboss guide is to be trusted), 5 each time, 20 in total. They\'re how you enter the dream ({s:dreamSimulacrum}), not random.',
      },
      { text: 'If one isn\'t soaked, a big add spawns, which essentially means a wipe.' },
      { text: 'After soaking one, get away from the spot: your sleeping body stays on the ground and does damage if you stay on it.' },
      {
        text: 'They spawn in a pentagon around the room at the 5 {m:red} markers; one fixed point is the boss\'s starting spot (**S**). Everyone is assigned a specific soak, so follow it.',
      },
      { roles: ['tank'], text: 'After the first set, move the boss off the dreamer\'s body, to about {m:green}.' },
      {
        roles: ['tank'],
        text: 'When the big add ({s:manifestCorruption|Corruption Horror}) spawns later, it\'s tanked on top of the boss, but boss and add by **different tanks**: the add by the dreaming tank, facing away from each other. Its frontal ({s:tormentingSwipe}) gives corruption to anyone in front of it, so only the dreaming tank should take it.',
      },
      {
        text: 'Everyone focuses this add like the Ancient on Cenarius: hard focus, cleave onto the boss. Defensive cooldowns are assigned for its periodic big explosion ({s:corruptingNova}). On its own it may not one-shot the raid, but combined with the blades some people die otherwise.',
      },
      {
        text: 'Blades ({s:nightmareBlades}) are placed so they go across the {m:purple} and {m:blue|dark blue} markers and hit only the 2 marked players.',
      },
      {
        roles: ['ranged', 'healer'],
        text: 'Ranged and healers stand in the middle ({m:cyan}; drawn big on purpose), loosely spread so the Lurking Terror ({s:lurkingEruption}) that spawns under a random player doesn\'t hit everyone. It fixates ({s:tormentingFixation}) on a random player, and if it touches **anyone** it blows up in 6 yds and gives **30 (!!!)** corruption ({s:tormentingDetonation}).',
      },
      {
        roles: ['ranged', 'healer'],
        text: 'It has to be soaked by whoever is dreaming, **not a healer** (they get plenty of corruption dispelling tanks). The add spawns, everyone moves away from it, and one dreaming player walks into it when nobody else is close.',
      },
      { roles: ['tank'], text: 'Get comfortable tanking the boss to at least **6 stacks**.' },
      { heading: 'Phase 2' },
      {
        text: 'The boss is in the middle. Everyone soaks {s:corruptionMeteor}s; if you can, position so the meteor hits everyone except the tanks.',
      },
      {
        text: 'When adds spawn at the edges of the room ({s:callOfNightmares}), hard focus them before they reach the boss. If you\'re dreaming, soak the puddle they leave behind, and the same for the puddle left by a dispelled tank.',
      },
      {
        roles: ['tank'],
        text: 'From this phase on, being dispelled ({s:blackeningSoul}) gives you a ~30 sec debuff with **+150% physical damage taken** from Xavius, hence tanking to 6 stacks each time.',
      },
      { text: 'The 2 players linked by {s:bondsOfTerror} run into each other immediately to remove it.' },
      { heading: 'Phase 3' },
      {
        text: 'Essentially the same as heroic: kill the boss, ignore the tentacles ({s:writhingDeep}), use cooldowns when needed. **Bloodlust is saved for this phase.**',
      },
      { text: 'Mind the blade markers: phase 3 brings {s:nightmareBlades} back, and not moving out wipes us easily.' },
    ],
    markers: [
      { type: 'boss', x: 50.2, y: 8.5, color: 'red', label: 'S: boss start · soak', side: 'r', size: 4.6 },
      { type: 'pin', x: 30.4, y: 32.4, color: 'red', label: 'Soak', side: 'l' },
      { type: 'pin', x: 68.2, y: 35.0, color: 'red', label: 'Soak', side: 'r' },
      { type: 'pin', x: 58.5, y: 83.4, color: 'red', label: 'Soak', side: 'r' },
      { type: 'pin', x: 37.8, y: 83.9, color: 'red', label: 'Soak', side: 'l' },
      { type: 'boss', x: 39.8, y: 16.4, color: 'green', dir: LEFT, label: 'Boss after soak 1', side: 'b', size: 3.6 },
      { type: 'icon', spell: 'manifestCorruption', x: 42.6, y: 15.0, color: 'brown', dir: UP, label: 'Corruption Horror', side: 'r', size: 3.4 },
      { type: 'pin', x: 44.7, y: 29.1, color: 'purple', label: 'Blades', side: 'b' },
      { type: 'pin', x: 55.6, y: 28.4, color: 'blue', label: 'Blades', side: 'b' },
      { type: 'pin', x: 50, y: 55, color: 'cyan', label: 'Ranged + healers', side: 'b' },
    ],
    legend: [
      { color: 'red', name: 'Soaks', text: 'The 5 dream-circle spots (pentagon). S is the boss\'s starting spot, also a fixed soak.' },
      { color: 'green', name: 'Boss', text: 'Where the boss goes after the first soak (arrow = facing).' },
      {
        color: 'brown',
        name: 'Corruption Horror',
        text: 'The big add, tanked next to the boss by the dreaming tank, facing away from it. The notes put the boss on green; the drawn arrow from S points at brown, so check with the raid lead which is which.',
      },
      { color: 'purple', name: 'Blade marker', text: 'Blades are dropped across purple and dark blue.' },
      { color: 'blue', name: 'Blade marker', text: 'The other end of the blades line.' },
      { color: 'cyan', name: 'Ranged + healers', text: 'Loosely spread in this big area for the Lurking Terror.' },
    ],
  },
]

export const hasMap = (guide) => !/no drawn in-game map/.test(guide.mapNote)
export const guideBySlug = (slug) => GUIDES.find((g) => g.slug === slug) || null

// Spell keys a guide mentions, in first-seen order: used for its "Abilities" list.
export function guideSpells(guide) {
  const seen = []
  const scan = (s) => {
    for (const m of String(s || '').matchAll(/\{s:([a-zA-Z]+)/g)) if (!seen.includes(m[1])) seen.push(m[1])
  }
  for (const g of guide.glance || []) scan(g.text)
  for (const l of guide.specifics || []) scan(l.text)
  for (const l of guide.strategy || []) scan(l.text)
  for (const l of guide.legend || []) scan(l.text)
  return seen.filter((k) => SPELLS[k])
}
