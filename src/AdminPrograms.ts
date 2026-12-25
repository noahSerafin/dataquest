import { pickWeightedRandomItem } from "./helperFunctions";
import { Box, Gift, Item, Pinata, upgradeItems } from "./Items";
import { Piece, allPieces } from "./Pieces";
import { Player } from "./Player";
import type { Coordinate, PieceBlueprint, StatKey, StatModifier, StatusKey } from "./types";
import { addVersion, getStatVersionDelta } from "./version";

export type AdminTrigger =
  | 'onPlacement'
  | 'onTurnEnd'
  | 'onTurnStart'
  | 'onEnemyTurnEnd'
  | 'onRoundStart'
  | 'onRoundEnd'
  | 'onDealDamage' //piece id of receiver?
  | 'onReceiveDamage'
  | 'onPieceDestruction'
  | 'onRoundLoss'
  | 'other';

export abstract class Admin<
  TTarget = any,
  TTrigger extends AdminTrigger = AdminTrigger
> extends Item<TTarget> {
  triggerType: TTrigger;
  disabled: boolean = false;

  constructor(
    name: string,
    description: string,
    unicode: string,
    color: string,
    cost: number,
    rarity: number,
    targetType: "blueprint" | "piece" | "shopItem" | "player" | "gameState" | 'playerAndGame' | 'piecesAndBoard' | 'all',
    triggerType: TTrigger
  ) {
    super(name, description, unicode, color, cost, rarity, targetType);
    this.triggerType = triggerType;
  }

  async apply(_target: any): Promise<void> {
    //do not destroy the admin
  }
  remove(_target: any): void | Promise<void> {

  }
  getModifier(): StatModifier {//remove this???
    return {}
  }

  onRoundEnd?(params?: { player?: Player; bosses?: Admin[] }): void | Promise<void>;

  upgradeBlueprint(bp: PieceBlueprint, stats: Partial<Record<StatKey, number>>): void {
    for (const [key, val] of Object.entries(stats) as [StatKey, number][]) {
      if (val !== undefined && key in bp) {
        bp[key] += val;
      }
    }
    if (this.affectsVersion) {
      bp.version = addVersion(bp.version, getStatVersionDelta(stats));
    }
  }
}

class Meteor extends Admin {
  static iconID = 372;
  static name = "Meteor";
  static description = "Deals 3 damage to every piece at the start of a round";//3?
  static unicode = "U+2604";//"U+1F71A"
  static color = "#000000ff";
  static rarity = 5;
  constructor() {
    super(Meteor.name, Meteor.description, Meteor.unicode, Meteor.color, 10, Meteor.rarity, 'gameState', 'onRoundStart')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const p of activePieces) {
      if (p.team === 'enemy') {
        await p.takeDamage(3);//3
      }
    }
  }
}

export class Miner extends Admin {
  static iconID = 238;
  static name = "Miner";
  static description = "Collect $2 at the end of every round";
  static unicode = "U+26CF";
  static color = "#ffa600d3";
  static rarity = 1;
  constructor() {
    super(Miner.name, Miner.description, Miner.unicode, Miner.color, 5, Miner.rarity, 'player', 'onRoundEnd')
  }

  //noRoundend
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.addRoundReward(Miner.name, 2, 'reward');
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  //
}

export class Bubble extends Admin {
  static iconID = 261;
  static name = "Bubble";
  static description = "Gain +$1 bonus interest every round, 10% chance to pop and reset, also reducing money to 0";
  static unicode = "U+1FAE7";
  static color = "#0400daff";
  static rarity = 2;
  constructor() {
    super(Bubble.name, Bubble.description, Bubble.unicode, Bubble.color, 5, Bubble.rarity, 'player', 'onRoundEnd')
  }
  private count = 1;
  //at end of round
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    //calc 10% chance for pop
    const pop = Math.random() < 0.1;
    if (pop) {
      player.money = 0
      player.bonusInterest = 0
      this.count = 1;
      player.roundSummaryEvents.push({
        id: crypto.randomUUID(),
        label: `${Bubble.name} (Popped!)`,
        amount: 0,
        kind: 'interest',
        isLoss: true
      });
      //remove self?
    } else {
      const gained = this.count;
      player.bonusInterest += gained;
      this.count++;
      player.roundSummaryEvents.push({
        id: crypto.randomUUID(),
        label: Bubble.name,
        amount: gained,
        kind: 'interest'
      });
    }
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

export class Crystal extends Admin {
  static iconID = 231;
  static name = "Crystal Ball";
  static description = "See the contents of upcoming nodes and future shops in advance";
  static unicode = "U+1F52E";
  static color = "#4b003bff";
  static rarity = 2;
  constructor() {
    super(Crystal.name, Crystal.description, Crystal.unicode, Crystal.color, 3, Crystal.rarity, 'gameState', 'other')
  }
  //modify app for this one
}

class Clover extends Admin {
  static iconID = 271;
  static name = "Lucky Clover";
  static description = "+25% chance of rarer items appearing";
  static unicode = "U+1F340";
  static color = "#00ff0dff";
  static rarity = 2;
  constructor() {
    super(Clover.name, Clover.description, Clover.unicode, Clover.color, 5, Clover.rarity, 'player', 'other')//shop state, on round end? on OpenShop?
  }
  async apply({ player }: { player: Player }) {
    player.cloverCount += 1;
  }
  remove({ player }: { player: Player }) {
    player.cloverCount -= 1;
  }
}

class Onion extends Admin {
  static iconID = 374;
  static name = "Onion";
  static description = "Saves you from one lost round but is destroyed in the process";
  static unicode = "U+1F9C5";
  static color = "#00af17ad";
  static rarity = 5;
  constructor() {
    super(Onion.name, Onion.description, Onion.unicode, Onion.color, 10, Onion.rarity, 'gameState', 'other')
  }
  //
  //async apply({ player }: { player: Player }) {
  //player.lives += 1
  //}//add a if for player death to remove this
}
//name desc utf || maxsize moves range atk def
class Blood extends Admin {
  static iconID = 327;
  static name = "Blood Tax";
  static description = "Each time your attacks deal damage to a program for the first time, earn $1";//can still farm off
  static unicode = "U+1FA78";
  static color = "#790000ff";
  static rarity = 4;
  constructor() {
    super(Blood.name, Blood.description, Blood.unicode, Blood.color, 10, Blood.rarity, 'playerAndGame', 'onDealDamage')//player?
  }

  //on damage
  private ids: string[] = []//track already stolen pieces?
  async apply({ id: _id, activePieces: _activePieces, player, piece }: { id: string, activePieces: Piece[], player: Player, piece?: Piece }) {
    if (!piece) return;
    if (!this.ids.includes(piece.id)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.money += 1 //enemy pieces only?
      this.ids.push(piece.id)
    }
  }
  onRoundEnd() {
    this.ids = [];
  }
}

class Razor extends Admin {
  static iconID = 310;
  static name = "Razor";
  static description = "+1 attack to all your loaded programs";
  static unicode = "U+1FA92";
  static color = "#ff4040ff";
  static rarity = 3;
  constructor() {
    super(Razor.name, Razor.description, Razor.unicode, Razor.color, 6, Razor.rarity, 'gameState', 'onPlacement')
  }

  //on placement/after hydration
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ attack: 1 })//enemy pieces only?  
  }
}

class BionicArm extends Admin {
  static iconID = 324;
  static name = "Bionic Arms";
  static description = "Raises all your program's attack by 2";//and immune to disarmed?
  static unicode = "U+1F9BE";
  static color = "#ff4040ff";
  static rarity = 4;
  constructor() {
    super(BionicArm.name, BionicArm.description, BionicArm.unicode, BionicArm.color, 7, BionicArm.rarity, 'gameState', 'onPlacement')
  }

  //on placement/after hydration
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ attack: 2 })//enemy pieces only?  
  }
}

class BionicLeg extends Admin {
  static iconID = 325;
  static name = "Bionic Legs";
  static description = "Raises all your program's moves by 2";
  static unicode = "U+1F9BF";
  static color = "rgb(119, 232, 255)";
  static rarity = 4;
  constructor() {
    super(BionicLeg.name, BionicLeg.description, BionicLeg.unicode, BionicLeg.color, 7, BionicLeg.rarity, 'gameState', 'onPlacement')
  }

  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ moves: 2 })
    activePieces[idx].movesRemaining += 2;
  }
}

export class Convenience extends Admin {
  static iconID = 266;
  static name = "Convenience Store";
  static description = "Open the shop any time (still only reloads for free at shop nodes)";
  static unicode = "U+1F3EA";
  static color = "#55ff71ff";
  static rarity = 2;
  constructor() {
    super(Convenience.name, Convenience.description, Convenience.unicode, Convenience.color, 4, Convenience.rarity, 'gameState', 'other')//shop
  }
  //modify shop/player
}

class Department extends Admin {
  static iconID = 298;
  static name = "Department Store";
  static description = "+3 shop slots, 1 Program, 1 Item, and 1 Admin";
  static unicode = "U+1F3EC";
  static color = "#bebebeff";
  static rarity = 3;
  constructor() {
    super(Department.name, Department.description, Department.unicode, Department.color, 5, Department.rarity, 'gameState', 'other')//shop
  }
  //modify shop/player bool for this
}

export class LLM extends Admin {
  static iconID = 470;
  static name = "LLM";
  static description = "Copies the ability of the admin to it's left";
  static unicode = "U+1F5B2";
  static color = "rgb(31, 31, 31)";
  static rarity = 5;
  count = 0;
  ids: string[] = [];
  candidates: Record<string, number> = {};
  firstId: string = '';
  copiedSourceId: string | null = null;
  constructor() {
    super(LLM.name, LLM.description, LLM.unicode, LLM.color, 10, LLM.rarity, 'player', 'other')//handle on purchase, and when the player drags it
  }

  async copyAdmin(
    a: Admin | undefined,
    context?: { player: Player; increaseDifficulty?: () => Promise<void>; decreaseDifficulty?: () => void }
  ) {
    this.count = 0;
    this.ids = [];
    this.candidates = {};
    this.firstId = '';
    const effectiveSourceId = !a ? null : a instanceof LLM ? a.copiedSourceId : a.id;

    if (this.copiedSourceId === effectiveSourceId) return;

    // If we previously copied a one-shot player admin, undo its effect first
    if (context && this.copiedSourceId !== null && this.triggerType === 'other' && this.targetType === 'player') {
      await this.remove(context);
    }

    if (!a || effectiveSourceId === null) {
      // Nothing to the left (index 0) or unconfigured LLM to the left: reset to idle
      this.copiedSourceId = null;
      this.triggerType = 'other';
      this.targetType = 'player';
      this.apply = async () => { };
      this.remove = async () => { };
      this.onRoundEnd = undefined;
      return;
    }

    this.copiedSourceId = effectiveSourceId;
    this.triggerType = a.triggerType;
    this.targetType = a.targetType;
    this.apply = a.apply;
    this.onRoundEnd = a.onRoundEnd;
    this.remove = a.remove;
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);

    // If the newly copied admin is a one-shot player admin, apply its effect immediately
    if (context && this.triggerType === 'other' && this.targetType === 'player') {
      await this.apply(context);
    }
  }

  async apply(context: { player: Player; increaseDifficulty?: () => Promise<void>; decreaseDifficulty?: () => void }) {
    const idx = context.player.admins.indexOf(this);
    await this.copyAdmin(idx > 0 ? context.player.admins[idx - 1] : undefined, context);
  }
}

class Bouquet extends Admin {
  static iconID = 291;
  static name = "Bouquet";
  static description = "Held admin programs can reappear in the shop";
  static unicode = "U+1F490";
  static color = "#e758e7ff";
  static rarity = 2;
  constructor() {
    super(Bouquet.name, Bouquet.description, Bouquet.unicode, Bouquet.color, 3, Bouquet.rarity, 'gameState', 'other')//shop
  }
  //shop, disable for now
}

class Heartbreaker extends Admin {
  static iconID = 235;
  static name = "Heartbreaker";
  static description = "Makes your programs immune to being charmed on placement";
  static unicode = "U+1F494";//charmed symbol? "U+1F498";
  static color = "#7e054fff";
  static rarity = 1;//2.
  constructor() {
    super(Heartbreaker.name, Heartbreaker.description, Heartbreaker.unicode, Heartbreaker.color, 5, Heartbreaker.rarity, 'gameState', 'onPlacement')
  }

  //on placement
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].immunities.charmed = true;
    activePieces[idx].version += 0.1;
  }
}

class Hamsa extends Admin {
  static iconID = 363;
  static name = "Hamsa";
  static description = "Your program's get +3 defence on placement";
  static unicode = "U+1FAAC";
  static color = "rgb(41, 51, 192)";
  static rarity = 5;
  constructor() {
    super(Hamsa.name, Hamsa.description, Hamsa.unicode, Hamsa.color, 8, Hamsa.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ defence: 3 });
    activePieces[idx].resetDefence();
  }
}

class Relay extends Admin {
  static iconID = 276;
  static name = "Relay";
  static description = "Programs gain a temporary +1 attack for each friendly program in range at the start of your turn";
  static unicode = "U+1F4E1";
  static color = "rgb(226, 94, 42)";
  static rarity = 2;
  constructor() {
    super(Relay.name, Relay.description, Relay.unicode, Relay.color, 5, Relay.rarity, 'gameState', 'onTurnStart')
  }

  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    const allies = activePieces.filter(p => p.team === 'player' && p.name !== 'Spawn');
    for (const p of allies) {
      const head = p.headPosition;
      const range = p.getStat('range');
      const noOfAlliesInRange = allies.filter(other =>
        other !== p &&
        other.tiles.some(t => Math.abs(t.x - head.x) + Math.abs(t.y - head.y) <= range)
      ).length;
      if (noOfAlliesInRange > 0) {
        p.addTempModifier({ attack: noOfAlliesInRange });
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

class Parachute extends Admin {
  static iconID = 242;


  static name = "Parachute";
  static description = "Saves a program from destruction once, then is deleted";
  static unicode = "U+1FA82";//RING BUOY, U+1F6DF
  static color = "#55ffe8ff";
  static rarity = 1;
  constructor() {
    super(Parachute.name, Parachute.description, Parachute.unicode, Parachute.color, 5, Parachute.rarity, 'gameState', 'other')
  }
}

export class Notepad extends Admin {
  static iconID = 240;
  static name = "Notepad";
  static description = "Increases memory by 1";
  static unicode = "U+1F4DD";//"U+1F4C4";//"U+1F5C7";
  static color = "#4b4b4bff";
  static rarity = 1;
  constructor() {
    super(Notepad.name, Notepad.description, Notepad.unicode, Notepad.color, 2, Notepad.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.memory += 1
  }
  remove({ player }: { player: Player }) {
    player.memory -= 1
  }
}

// GLOBE WITH MERIDIANS, U+1F310
export class AdminMap extends Admin {
  static iconID = 287;
  static name = "World Map";
  static description = "See previews of node structures in advance";
  static unicode = "U+1F5FA";//"U+1F30D";
  static color = "#001cbbff";
  static rarity = 1;
  constructor() {
    super(AdminMap.name, AdminMap.description, AdminMap.unicode, AdminMap.color, 3, AdminMap.rarity, 'gameState', 'other')
  }
  //player bool
}

export class PetriDish extends Admin {
  static iconID = 343;
  static name = "Petri Dish";
  static description = "Harmful status effects spread to adjacent enemy programs at the end of your turn";//effect all programs??
  static unicode = "U+1F9EB";
  static color = "#14532dff";
  static rarity = 4;
  constructor() {
    super(PetriDish.name, PetriDish.description, PetriDish.unicode, PetriDish.color, 7, PetriDish.rarity, 'gameState', 'onTurnEnd')
  }
  //on turn end
  async apply({ id: _id, activePieces }: { id: string; activePieces: Piece[] }) {
    const enemies = activePieces.filter(p => p.team === 'enemy');
    const toApply: Array<{ piece: Piece; status: StatusKey }> = [];

    for (const piece of activePieces) {
      for (const enemy of enemies) {
        const isAdjacent = piece.tiles.some(st =>
          enemy.tiles.some(tt =>
            Math.abs(st.x - tt.x) + Math.abs(st.y - tt.y) === 1
          )
        );

        if (!isAdjacent) continue;
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);

        for (const statusKey of Object.keys(piece.statuses) as StatusKey[]) {
          if (piece === enemy) continue;
          if (statusKey === 'negative') continue;
          if (statusKey === 'hidden') continue;
          if (!piece.statuses[statusKey]) continue;
          if (enemy.immunities?.[statusKey]) continue;

          toApply.push({ piece: enemy, status: statusKey });
        }
      }
    }
    for (const { piece, status } of toApply) {
      piece.statuses[status] = true;
    }
  }
}

export class Volatile extends Admin {
  static iconID = 350;
  static name = "Volatile";
  static description = "Status effects are doubled (+1 status mult)";
  static unicode = "U+1F9EA";
  static color = "#00ff22c7";
  static rarity = 4;
  constructor() {
    super(Volatile.name, Volatile.description, Volatile.unicode, Volatile.color, 6, Volatile.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.statusMult += 1;
  }
  remove({ player }: { player: Player }) {
    player.statusMult -= 1;
  }
}

class Inheritance extends Admin {
  static iconID = 367;
  static name = "Inheritance";
  static description = "Earn double your interest after winning a round, does not stack";
  static unicode = "U+1F911";
  static color = "#ffc955ff";
  static rarity = 5;
  constructor() {
    super(Inheritance.name, Inheritance.description, Inheritance.unicode, Inheritance.color, 10, Inheritance.rarity, 'player', 'onRoundEnd')//onroundend, but we handle outside
  }
  async apply({ player: _player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
  }
}

export class CreditCard extends Admin {
  static iconID = 230;
  static name = "Credit Card";
  static description = "Go up to $20 in debt";
  static unicode = "U+1F4B3";
  static color = "#ff5555";
  static rarity = 1;
  constructor() {
    super(CreditCard.name, CreditCard.description, CreditCard.unicode, CreditCard.color, 1, CreditCard.rarity, 'gameState', 'other')//shop
  }
  //shop lower limit change
}

export class Needle extends Admin {
  static iconID = 387;
  static name = "Needle";
  static description = "Winning a round with one program loaded boosts all it's stats by one permanently";
  static unicode = "U+1FAA1";
  static color = "rgb(248, 222, 255)";
  static rarity = 6;
  constructor() {
    super(Needle.name, Needle.description, Needle.unicode, Needle.color, 10, Needle.rarity, 'player', 'onRoundEnd')//6 and player?
  }

  async apply({ player }: { player: Player }) {
    const playerPieces: PieceBlueprint[] = [];
    for (const bp of player.programs) {
      if (bp.name !== 'Spawn' && bp.isPlaced) {
        playerPieces.push(bp)
      }
    }
    if (playerPieces.length === 1) {
      const bpID = playerPieces[0].id
      const idx = player.programs.findIndex(p => p.id === bpID) !== -1 ? player.programs.findIndex(p => p.id === bpID) : player.programs.findIndex(p => p.id === bpID.slice(0, -5));
      if (idx !== -1) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        this.upgradeBlueprint(player.programs[idx], { maxSize: 1, moves: 1, attack: 1, range: 1, defence: 1 });
      }
    }
  }
  /*
  async apply({ id: _id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    for (const p of activePieces) {
      const playerPieces = [];
      if (p.team === 'player' && p.name !== 'Spawn') {
        playerPieces.push(p)
        //p.addModifier({lives: 1})
      }
      if (playerPieces.length === 1) {//we find by activepieces, not by no. of placed bps
        //needs to interact with the blueprint
        const bpID = playerPieces[0].id
        const idx = player.programs.findIndex(p => p.id === bpID) !== -1 ? player.programs.findIndex(p => p.id === bpID) : player.programs.findIndex(p => p.id === bpID.slice(0, -5));
        if (idx !== -1) {
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
          this.upgradeBlueprint(player.programs[idx], { maxSize: 1, moves: 1, attack: 1, range: 1, defence: 1 });
        }
      }
    }
  }*/
}

export class Rune extends Admin {//exclude from charmed?
  static iconID = 277;
  static name = "Rune";//
  static description = "Your programs with a range of 1 on attacking get +1 damage multiplyer";//all programs?
  static unicode = "U+16B1";
  static color = "#640909ff";
  static rarity = 2;
  constructor() {
    super(Rune.name, Rune.description, Rune.unicode, Rune.color, 5, Rune.rarity, 'gameState', 'onDealDamage')
  }
  //onDamage
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    if (activePieces[idx].getStat('range') === 1) {
      activePieces[idx].damageMult += 1;
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
    }
  }
}

class Joker extends Admin {//exclude from charmed?
  static iconID = 270;
  static name = "Joker";
  static description = "+0.5 damage multiplyer on attacking";
  static unicode = "U+1F0CF";
  static color = "#ff5555";
  static rarity = 2;
  constructor() {
    super(Joker.name, Joker.description, Joker.unicode, Joker.color, 7, Joker.rarity, 'gameState', 'onDealDamage')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].damageMult += 0.5;
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
  }
}

export class Chemistry extends Admin {
  static iconID = 356;
  static name = "Chemistry"; //bon appetite U+1F37D
  static description = "Items that affect stats effects are doubled (+1 item effect mult)";
  static unicode = "U+232C";//"U+2697";//BENZENE RING, U+232C  
  static color = "#4eb95cff";
  static rarity = 5;
  constructor() {
    super(Chemistry.name, Chemistry.description, Chemistry.unicode, Chemistry.color, 6, Chemistry.rarity, 'player', 'other')//on Item use
  }
  async apply({ player }: { player: Player }) {
    player.itemMult += 1;
  }
  remove({ player }: { player: Player }) {
    player.itemMult -= 1;
  }
}

class Aesculapius extends Admin {
  static iconID = 256;
  static name = "Aesculapius";//CADUCEUS, U+2624
  static description = "All your programs are immune to poison and disease on load";
  static unicode = "U+2695";
  static color = "#084610ff";
  static rarity = 2;
  constructor() {
    super(Aesculapius.name, Aesculapius.description, Aesculapius.unicode, Aesculapius.color, 4, Aesculapius.rarity, 'gameState', 'onPlacement')//or gamestate?
  }

  //on placement
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].immunities.poisoned = true
    activePieces[idx].immunities.diseased = true
    activePieces[idx].version += 0.2;
  }
}

class Heart extends Admin {
  static iconID = 268;
  static name = "Heart";
  static description = "+1 max size and +1 moves on placement";
  static unicode = "U+1FAC0";
  static color = "#750731";
  static rarity = 2;
  constructor() {
    super(Heart.name, Heart.description, Heart.unicode, Heart.color, 5, Heart.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ maxSize: 1 })
    activePieces[idx].addModifier({ moves: 1 })
  }
}

class Bone extends Admin {
  static iconID = 259;
  static name = "Big Boned";
  static description = "Programs all gain +2 max size, -1 moves on placement";
  static unicode = "U+1F9B4";
  static color = "rgb(61, 17, 0)";
  static rarity = 2;
  constructor() {
    super(Bone.name, Bone.description, Bone.unicode, Bone.color, 5, Bone.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ maxSize: 3 })
    activePieces[idx].addModifier({ moves: -1 })
  }
}

class RollerBlades extends Admin {
  static iconID = 378;
  static name = "Rollers";
  static description = "Programs all gain +3 moves on load";
  static unicode = "U+1F6FC";
  static color = "#0e409eff";
  static rarity = 5;
  constructor() {
    super(RollerBlades.name, RollerBlades.description, RollerBlades.unicode, RollerBlades.color, 8, RollerBlades.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ moves: 3 })
    activePieces[idx].movesRemaining += 3;
  }
}

class Lungs extends Admin {
  static iconID = 355;
  static name = "Cardio";
  static description = "Player programs all gain a temporary +3 moves on the start of each turn";//+3 temp moves? would negate slowed
  static unicode = "U+1FAC1";
  static color = "rgb(146, 14, 158)";
  static rarity = 5;
  constructor() {
    super(Lungs.name, Lungs.description, Lungs.unicode, Lungs.color, 10, Lungs.rarity, 'gameState', 'onTurnStart');//'onPlacement');
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const piece of activePieces) {
      if (piece.team === 'player') {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        //piece.addTempModifier({moves: 3})
        piece.movesRemaining += 3;
      }
    }
    //const idx = activePieces.findIndex(p => p.id === id);
    //activePieces[idx].addModifier({moves: 4})
    //activePieces[idx].movesRemaining += 4;
  }
}

export class Brain extends Admin {
  static iconID = 370;
  static name = "Machine Learning";
  static description = "Every space of free memory in your inventory gives +1 attack to your programs on load";
  static unicode = "U+1F9E0";
  static color = "#570606";
  static rarity = 5;
  constructor() {
    super(Brain.name, Brain.description, Brain.unicode, Brain.color, 9, Brain.rarity, 'playerAndGame', 'onPlacement')
  }
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ attack: Math.round(player.freeMemory) })
  }
}
/*
class GoldenTicket extends Admin {
  static iconID = 233;
  static name = "Golden Ticket";
  static description = "Skip one non boss level for $5 (no reward or interest earned)";
  static unicode = "U+1F3AB";
  static color = "#dfba42ff";
  static rarity = 1;
  constructor() {
    super(GoldenTicket.name, GoldenTicket.description, GoldenTicket.unicode, GoldenTicket.color, 5, GoldenTicket.rarity, 'gameState', 'other');
  }
}*/

class Keygen extends Admin {
  static iconID = 188;
  static name = "Keygen";
  static description = "Lowers the defence of all enemy programs in a node by 1";
  static unicode = "U+1F511";
  static color = "#89315aff";
  static rarity = 3;
  constructor() {
    super(Keygen.name, Keygen.description, Keygen.unicode, Keygen.color, 3, Keygen.rarity, 'gameState', 'onRoundStart');
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const p of activePieces) {
      if (p.team === 'enemy') {
        p.addModifier({ defence: -1 })
        p.defenceRemaining -= 1;
      }
    }
  }
}

export class Dove extends Admin {
  static iconID = 330;
  static name = "Dove";
  static description = "You may move and action after placing at the start of every round";
  static unicode = "U+1F54A";//🕊️ ////CHURCH, sanctuary U+26EA
  static color = "rgb(77, 156, 170)";
  static rarity = 4;
  constructor() {
    super(Dove.name, Dove.description, Dove.unicode, Dove.color, 7, Dove.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id: _id, activePieces: _activePieces, player: _player }: { id: string, activePieces: Piece[], player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
  }
}

class Stonks extends Admin {
  static iconID = 316;
  static name = "Stonks";
  static description = "+1 bonus interest for every $5 you have under the current interest cap (default $5)";
  static unicode = "U+1F4C8";
  static color = "#55ff6cff";
  static rarity = 3;
  constructor() {
    super(Stonks.name, Stonks.description, Stonks.unicode, Stonks.color, 5, Stonks.rarity, 'player', 'onRoundEnd')
  }

  //on end of round
  async apply({ player }: { player: Player }) {
    const noOfFives = Math.floor(player.money / 5) //round down
    if (noOfFives > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const gained = Math.min(player.interestCap, noOfFives);
      player.bonusInterest += gained;//reset after round
      player.roundSummaryEvents.push({
        id: crypto.randomUUID(),
        label: Stonks.name,
        amount: gained,
        kind: 'interest'
      });
      await new Promise(resolve => setTimeout(resolve, 350));
    }
  }

}

export class Schoolbag extends Admin {
  static iconID = 248;
  static name = "Schoolbag";//"Schoolbag";
  static description = "Items only use 0.5 memory each";
  static unicode = "U+1F392";// "U+1F6D2";
  static color = "#55fff1ff";
  static rarity = 1;
  constructor() {
    super(Schoolbag.name, Schoolbag.description, Schoolbag.unicode, Schoolbag.color, 3, Schoolbag.rarity, 'player', 'other')//'player')??
  }
}

export class Toolbox extends Admin {
  static iconID = 319;
  static name = "Toolbox";
  static description = "Programs only use 0.5 memory each";
  static unicode = "U+1F9F0";
  static color = "#ff55c6ff";
  static rarity = 3;
  constructor() {
    super(Toolbox.name, Toolbox.description, Toolbox.unicode, Toolbox.color, 5, Toolbox.rarity, 'player', 'other')//'player')??
  }
}

export class Backdoor extends Admin {
  static iconID = 322;
  static name = "Backdoor";
  static description = "Load Progams anywhere";
  static unicode = "U+1F6AA";
  static color = "#0a0a0aff";
  static rarity = 5;
  constructor() {
    super(Backdoor.name, Backdoor.description, Backdoor.unicode, Backdoor.color, 8, Backdoor.rarity, 'gameState', 'other')
  }
  //bool for placement function
}

class Communism extends Admin {
  static iconID = 297;
  static name = "Communism";
  static description = "+1 all stats to all your programs on load while money is under 5";
  static unicode = "U+262D";
  static color = "#ff0000ff";
  static rarity = 3;
  constructor() {
    super(Communism.name, Communism.description, Communism.unicode, Communism.color, 5, Communism.rarity, 'playerAndGame', 'onPlacement')
  }

  //on placement
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    if (player.money <= 4) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const idx = activePieces.findIndex(p => p.id === id);
      activePieces[idx].addModifier({
        attack: 1,
        defence: 1,
        maxSize: 1,
        moves: 1,
        range: 1
      });
    }
  }
}

export class Palette extends Admin {
  static iconID = 341;


  static name = "Palette";
  static description = "Load extra programs at the start of a round";
  static unicode = "U+1F3A8";
  static color = "rgb(255, 241, 214)";
  static rarity = 4;
  constructor() {
    super(Palette.name, Palette.description, Palette.unicode, Palette.color, 6, Palette.rarity, 'gameState', 'other')
  }
  //round logic edit
}

class Osiris extends Admin {
  static iconID = 389;
  static name = "Osiris";
  static description = "+1 attack to all your loaded programs each time a program is destroyed";//your own programs?
  static unicode = "U+13080";//horus: "U+1314A";
  static color = "#33073bff";
  static rarity = 6;
  constructor() {
    super(Osiris.name, Osiris.description, Osiris.unicode, Osiris.color, 8, Osiris.rarity, 'gameState', 'onPieceDestruction')
  }
  //on receive damage //on piece destrcution
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {//piece is passed too
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const p of activePieces) {
      if (p.team === 'player' && p.name !== 'Spawn') {
        p.addModifier({ attack: 1 })
      }
    }
  }
}

class Slots extends Admin {
  static iconID = 250;


  static name = "Slots";
  static description = "Rerolls in the next shop cost $2 less";//can fix by moving reroll calculation into player
  static unicode = "U+1F3B0";
  static color = "#ff5555";
  static rarity = 1;
  constructor() {
    super(Slots.name, Slots.description, Slots.unicode, Slots.color, 3, Slots.rarity, 'gameState', 'other')//shop
  }
  //shop edit
}

class Newspaper extends Admin {
  static iconID = 273;
  static name = "Millwall Brick";
  static description = "+1 damage for programs with a range of 1 on load";
  static unicode = " U+1F5DE";//U+1F4F0";
  static color = "#eb1919ff";
  static rarity = 1;
  constructor() {
    super(Newspaper.name, Newspaper.description, Newspaper.unicode, Newspaper.color, 1, Newspaper.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    if (activePieces[idx].team === 'player' && activePieces[idx].getStat('range') === 1) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      activePieces[idx].addModifier({ attack: 1 })
    }
  }
}

class Crown extends Admin {
  static iconID = 348;
  static name = "Tithe";
  static description = "Gain $5 every round";// U+1FA8E
  static unicode = " U+1F451";
  static color = "rgb(119, 32, 122)";
  static rarity = 4;
  constructor() {
    super(Crown.name, Crown.description, Crown.unicode, Crown.color, 9, Crown.rarity, 'player', 'onRoundEnd')//maybe player
  }
  //on round end
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.addRoundReward(Crown.name, 5, 'reward');
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

class Cactus extends Admin {
  static iconID = 262;
  static name = "Cactus";
  static description = "Programs retaliate with half your current security level of damage (rounded up) when they are attacked";//current security
  static unicode = "U+1F335";
  static color = "#dfb372ff";
  static rarity = 2;
  constructor() {
    super(Cactus.name, Cactus.description, Cactus.unicode, Cactus.color, 4, Cactus.rarity, 'playerAndGame', 'onReceiveDamage')//pieces?
  }
  //on receive damage
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    //async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    if (idx !== -1) {
      await activePieces[idx].takeDamage(Math.round(player.difficulty / 2));
    }
  }
}

export class Compass extends Admin {
  static iconID = 229;
  static name = "Compass";
  static description = "Shows nodes that are normally secret until reaching them";//make the path red/white? keep the hidden nodes hidden
  static unicode = "U+1F9ED";
  static color = "#ff5555";
  static rarity = 1;
  constructor() {
    super(Compass.name, Compass.description, Compass.unicode, Compass.color, 2, Compass.rarity, 'gameState', 'other')
  }
  //map edit
}

export class OffRoader extends Admin {
  static iconID = 241;
  static name = "Off Roader";
  static description = "Travel to nodes on different paths to your own";
  static unicode = "U+1F699";
  static color = "#00791eff";
  static rarity = 1;
  constructor() {
    super(OffRoader.name, OffRoader.description, OffRoader.unicode, OffRoader.color, 2, OffRoader.rarity, 'gameState', 'other')
  }
  //map edit
}

export class Seed extends Admin {
  static iconID = 249;
  static name = "Seed";
  static description = "Raises maximum interest by $5";
  static unicode = "U+1F331";
  static color = "#824224";
  static rarity = 1;
  constructor() {
    super(Seed.name, Seed.description, Seed.unicode, Seed.color, 10, Seed.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.interestCap += 5;
  }
  remove({ player }: { player: Player }) {
    player.interestCap -= 5;
  }
}

class Puzzle extends Admin {
  static iconID = 309;
  static name = "Puzzle Piece";
  static description = "Programs temporarily gain +1 defence for each ally adjacent to their head until the start of your next turn";//for each piece adjacent?
  static unicode = "U+1F9E9";
  static color = "#55b0ff";
  static rarity = 3;
  constructor() {
    super(Puzzle.name, Puzzle.description, Puzzle.unicode, Puzzle.color, 6, Puzzle.rarity, 'gameState', 'onTurnEnd')
  }
  //on turn end
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    const allies = activePieces.filter(p => p.team === 'player' && p.name !== 'Spawn');
    for (const p of allies) {
      const head = p.headPosition;
      //count each ally piece once if ANY of its tiles is adjacent to this head
      const noOfAdjacentAllies = allies.filter(other =>
        other !== p &&
        other.tiles.some(t => Math.abs(t.x - head.x) + Math.abs(t.y - head.y) === 1)
      ).length;
      if (noOfAdjacentAllies > 0) {
        p.addTempModifier({ defence: noOfAdjacentAllies })
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

class Chivalry extends Admin {
  static iconID = 357;
  static name = "Chivalry";
  static description = "Programs gain a temporary +1 attack for each ally adjacent to their head at the start of your turn";
  static unicode = "U+1F3F0";
  static color = "#33bcfcff";
  static rarity = 4;
  constructor() {
    super(Chivalry.name, Chivalry.description, Chivalry.unicode, Chivalry.color, 7, Chivalry.rarity, 'gameState', 'onTurnStart')
  }
  //on turn end
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    const allies = activePieces.filter(p => p.team === 'player' && p.name !== 'Spawn');
    for (const p of allies) {
      const head = p.headPosition;
      //count each ally piece once if ANY of its tiles is adjacent to this head
      const noOfAdjacentAllies = allies.filter(other =>
        other !== p &&
        other.tiles.some(t => Math.abs(t.x - head.x) + Math.abs(t.y - head.y) === 1)
      ).length;
      if (noOfAdjacentAllies > 0) {
        p.addTempModifier({ attack: noOfAdjacentAllies })
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

class Roger extends Admin {
  static iconID = 304;
  static name = "Jolly Roger";
  static description = "Gain $1 per destroyed program";
  static unicode = "U+1F571";//"U+2620";
  static color = "#000000ff";
  static rarity = 3;
  constructor() {
    super(Roger.name, Roger.description, Roger.unicode, Roger.color, 6, Roger.rarity, 'player', 'onPieceDestruction')
  }
  //on piece destruction
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.money += 1;
  }
}

class Bucket extends Admin {
  static iconID = 223;
  static name = "Bucket";
  static description = "+2 memory";
  static unicode = "U+1FAA3";
  static color = "#ff5555";
  static rarity = 1;
  constructor() {
    super(Bucket.name, Bucket.description, Bucket.unicode, Bucket.color, 3, Bucket.rarity, 'player', 'other')
  }
  //
  async apply({ player }: { player: Player }) {
    player.memory += 2;
  }
  remove({ player }: { player: Player }) {
    player.memory -= 2;
  }
}

class Diamond extends Admin {
  static iconID = 361;
  static name = "Diamond";//payroll
  static description = "Every $20 you have increases your programs' defence by 1 on load";
  static unicode = "U+1F48E";
  static color = "#627681";
  static rarity = 5;
  constructor() {
    super(Diamond.name, Diamond.description, Diamond.unicode, Diamond.color, 8, Diamond.rarity, 'playerAndGame', 'onPlacement')
  }
  async apply({ id: _id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    for (const p of activePieces) {
      if (p.team === 'player') {
        //from the headposition, look for adjacent player tiles
        const noOfTwentys = Math.max(0, Math.floor(player.money / 20)); //rounded down
        if (noOfTwentys > 0) {
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
          p.addModifier({ defence: noOfTwentys })
        }
        //else no buff
      }
    }
  }
}

export class Sneakers extends Admin {
  static iconID = 253;
  static name = "Trainers";
  static description = "+1 moves for all programs on load";
  static unicode = "U+1F45F";
  static color = "#36c723ff";
  static rarity = 1;
  constructor() {
    super(Sneakers.name, Sneakers.description, Sneakers.unicode, Sneakers.color, 4, Sneakers.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ moves: 1 });
    activePieces[idx].movesRemaining += 1;
  }
}

//candle U+1F56F
class Candle extends Admin {
  static iconID = 224;
  static name = "Candle";
  static description = "+1 range, -1 moves for all your programs on load";
  static unicode = "U+1F56F";
  static color = "rgb(255, 168, 55)";
  static rarity = 1;
  constructor() {
    super(Candle.name, Candle.description, Candle.unicode, Candle.color, 3, Candle.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ range: 1 })
    activePieces[idx].addModifier({ moves: -1 })
  }
}

class Lightbulb extends Admin {
  static iconID = 339;
  static name = "Lightbulb";
  static description = "+2 range for all your programs on load";
  static unicode = "U+1F4A1";
  static color = "#f06b13ff";
  static rarity = 4;
  constructor() {
    super(Lightbulb.name, Lightbulb.description, Lightbulb.unicode, Lightbulb.color, 6, Lightbulb.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ range: 2 })
  }
}
////ELECTRIC LIGHT BULB, U+1F4A1 +2 range?

class Feather extends Admin {
  static iconID = 335;
  static name = "Feather";
  static description = "+3 moves, -1 maxSize for all your programs on load";
  static unicode = "U+1FAB6";
  static color = "#5590ff";
  static rarity = 4;
  constructor() {
    super(Feather.name, Feather.description, Feather.unicode, Feather.color, 8, Feather.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ moves: 1 })
    activePieces[idx].movesRemaining += 1;
    if (activePieces[idx].getStat("maxSize") < 1) {
      activePieces[idx].addModifier({ maxSize: -1 })
    }
  }
}

export class Copier extends Admin {
  static iconID = 359;
  static name = "Copier";
  static description = "Places a copy of your first loaded program 1 space to the right if it is unnocupied";
  static unicode = "U+1F4E0";//"U+1F5A8";
  static color = "#a1a1a1";
  static rarity = 5;
  constructor() {
    super(Copier.name, Copier.description, Copier.unicode, Copier.color, 9, Copier.rarity, 'piecesAndBoard', 'onPlacement')
  }
  //on placement, handle in App
  async apply({ activePieces, board }: { activePieces: Piece[], board: Coordinate[] }) {
    const playerPieces: Piece[] = [];
    for (const p of activePieces) {
      if (p.team === 'player' && p.name !== 'Spawn') {
        playerPieces.push(p)
      }
    }
    if (playerPieces.length !== 1) return//&& player.isfirstTurn){
    const PieceClass = allPieces.find(p => p.name === playerPieces[0].name)
    if (!PieceClass) return
    const newHead: Coordinate = { x: playerPieces[0].headPosition.x + 1, y: playerPieces[0].headPosition.y }
    const tile = board.some(t => t.x === newHead.x && t.y === newHead.y);
    if (tile) {
      const isOccupied = activePieces.some(p =>
        p.tiles.some(t => t.x === newHead.x && t.y === newHead.y) && p.name !== 'Spawn'//and name is not spawn
      );
      if (!isOccupied) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        const copy = new PieceClass(newHead, 'player', playerPieces[0].removeCallback, crypto.randomUUID());
        copy.maxSize = playerPieces[0].getStat('maxSize');
        copy.moves = playerPieces[0].getStat('moves');
        copy.range = playerPieces[0].getStat('range');
        copy.attack = playerPieces[0].getStat('attack');
        copy.defence = playerPieces[0].getStat('defence');
        copy.actions = playerPieces[0].actions;
        copy.movesRemaining = playerPieces[0].movesRemaining;
        copy.defenceRemaining = playerPieces[0].defenceRemaining;
        if (playerPieces[0].hybridName) {
          copy.hybridName = playerPieces[0].hybridName;
          copy.description = playerPieces[0].description;
          copy.extraUnicode = playerPieces[0].extraUnicode;
          copy.hybridIconID = playerPieces[0].hybridIconID;
        }
        if (playerPieces[0].variantName) {
          copy.variantName = playerPieces[0].variantName;
        }
        //clear the Spawn if it is there
        activePieces.push(copy);
        // Remove the player spawn piece at the new coordinate
        // We use filter instead of findIndex/splice to match the logic in App.vue
        // and ensure we catch any duplicate raw/instantiated spawns.
        const filteredPieces = activePieces.filter(p =>
          !(p.team === 'player' && p.name === 'Spawn' && p.headPosition.x === newHead.x && p.headPosition.y === newHead.y)
        );
        // Mutate the original array (since we are passed a reference)
        activePieces.length = 0;
        activePieces.push(...filteredPieces);

      }
    }
  }
}

class Telescope extends Admin {
  static iconID = 318;
  static name = "Telescope";//tower
  static description = "+3 range, -2 moves for all your programs on load";
  static unicode = "U+1F52D";
  static color = "#000000";
  static rarity = 3;
  constructor() {
    super(Telescope.name, Telescope.description, Telescope.unicode, Telescope.color, 5, Telescope.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ range: 3 })
    activePieces[idx].addModifier({ moves: -2 })
  }
}

class Microscope extends Admin {
  static iconID = 272;
  static name = "Microbiology";
  static description = "Your programs with a size of 1 temporarily get +1 defence at the end of your turn";//+2 temp defence on end of turn? 
  static unicode = "U+1F52C";
  static color = "#c6fcf3";
  static rarity = 2;
  constructor() {
    super(Microscope.name, Microscope.description, Microscope.unicode, Microscope.color, 5, Microscope.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.tiles.length === 1 && p.team === 'player') {
        p.addTempModifier({ defence: 1 })
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

class Lotus extends Admin {//exclude from charmed?
  static iconID = 369;
  static name = "Lotus";
  static description = "Each rare admin gives + 0.5 damage mult on attacking";
  static unicode = "U+1FAB7";
  static color = "#fff0f0";
  static rarity = 5;
  constructor() {
    super(Lotus.name, Lotus.description, Lotus.unicode, Lotus.color, 10, Lotus.rarity, 'playerAndGame', 'onDealDamage')
  }
  //on damage
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    const idx = activePieces.findIndex(p => p.id === id);
    for (const a of player.admins) {
      if (a.rarity === 3 && !a.disabled) {
        activePieces[idx].damageMult += 0.5
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

class Broom extends Admin {
  static iconID = 292;
  static name = "Broom";
  static description = "Clears all enemies with 1 size and 0 defence on the end of your turn";
  static unicode = "U+1F9F9";
  static color = "#c7b07eff";
  static rarity = 3;
  constructor() {
    super(Broom.name, Broom.description, Broom.unicode, Broom.color, 8, Broom.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (let index = 0; index < activePieces.length; index++) {
      const p = activePieces[index];
      if (p.team === 'enemy' && p.tiles.length === 1 && p.defenceRemaining === 0) {
        activePieces[index].removeCallback?.(activePieces[index])
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

class Pickup extends Admin {
  static iconID = 274;
  static name = "Pickup";
  static description = "+3 Memory";
  static unicode = "U+1F6FB";
  static color = "#c9804fff";
  static rarity = 2;
  constructor() {
    super(Pickup.name, Pickup.description, Pickup.unicode, Pickup.color, 4, Pickup.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.memory += 3
  }
  remove({ player }: { player: Player }) {
    player.memory -= 3
  }
}

class Artic extends Admin {
  static iconID = 352;
  static name = "Artic";
  static description = "Inreases Memory by 5";
  static unicode = "U+1F69B";
  static color = "#ff5555";
  static rarity = 5;
  constructor() {
    super(Artic.name, Artic.description, Artic.unicode, Artic.color, 10, Artic.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.memory += 5
  }
  remove({ player }: { player: Player }) {
    player.memory -= 5
  }
}

class Sprinkler extends Admin {
  static iconID = 251;
  static name = "Sprinkler";
  static description = "Removes burning from all programs at the end of your turn";
  static unicode = "U+1F6BF";
  static color = "rgb(241, 253, 255)";
  static rarity = 1;
  constructor() {
    super(Sprinkler.name, Sprinkler.description, Sprinkler.unicode, Sprinkler.color, 2, Sprinkler.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      p.statuses.burning = false
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
    }
  }
}

class FireEngine extends Admin {
  static iconID = 267;
  static name = "Fire Engine";
  static description = "Your programs become immune to burning on placement";
  static unicode = "U+1F692";
  static color = "#cc1515ff";
  static rarity = 2;
  constructor() {
    super(FireEngine.name, FireEngine.description, FireEngine.unicode, FireEngine.color, 4, FireEngine.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].immunities.burning = true
    activePieces[idx].version += 0.1;
  }
}

class Prayer extends Admin {
  static iconID = 344;
  static name = "Prayer Beads";
  static description = "Programs get +2 defence on load";
  static unicode = "U+1F4FF";
  static color = "#9c7800ff";
  static rarity = 4;
  constructor() {
    super(Prayer.name, Prayer.description, Prayer.unicode, Prayer.color, 7, Prayer.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ defence: 2 });
    activePieces[idx].resetDefence();
  }

}
class Vitamins extends Admin {
  static iconID = 285;
  static name = "Vitamin C";
  static description = "Programs get +1 defence on load";
  static unicode = "U+1F34A";
  static color = "#df9d22ff";
  static rarity = 2;
  constructor() {
    super(Vitamins.name, Vitamins.description, Vitamins.unicode, Vitamins.color, 4, Vitamins.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ defence: 1 })
    activePieces[idx].resetDefence();
  }
}

class Protein extends Admin {
  static iconID = 245;
  static name = "Protein";
  static description = "Programs get +1 max size on load";
  static unicode = "U+1F357";//steak "U+1F52C";
  static color = "#b0ff55ff";
  static rarity = 1;
  constructor() {
    super(Protein.name, Protein.description, Protein.unicode, Protein.color, 2, Protein.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ maxSize: 1 })
  }
}

class Fountain extends Admin {
  static iconID = 334;
  static name = "Fountain of Youth";
  static description = "Programs get +3 max size on load";
  static unicode = "U+26F2";
  static color = "rgb(15, 180, 0)";
  static rarity = 4;
  constructor() {
    super(Fountain.name, Fountain.description, Fountain.unicode, Fountain.color, 6, Fountain.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ maxSize: 3 })
  }
}

class Spoon extends Admin {
  static iconID = 313;
  static name = "Silver Spoon";
  static description = "Gain $4 at the start of every round";
  static unicode = "U+1F944";
  static color = "rgb(255, 250, 226)";
  static rarity = 3;
  constructor() {
    super(Spoon.name, Spoon.description, Spoon.unicode, Spoon.color, 10, Spoon.rarity, 'player', 'onRoundStart')
  }
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.money += 4
  }
}

export class Hermes extends Admin {
  static iconID = 365;
  static name = "Hermes";// Wings";
  static description = "All your programs gain +1 moves remaining and are immune to being slowed at the start of each turn";
  static unicode = "U+269A";//"U+1FABD";
  static color = "#083546ff";
  static rarity = 5;//6?
  constructor() {
    super(Hermes.name, Hermes.description, Hermes.unicode, Hermes.color, 4, Hermes.rarity, 'gameState', 'onTurnStart')//or gamestate?
  }

  //on placement
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    //const idx = activePieces.findIndex(p => p.id === id);
    //activePieces[idx].immunities.slowed = true;
    for (const p of activePieces) {
      if (p.team === 'player' && p.name !== 'Spawn') {
        p.addModifier({ moves: 1 })
        p.movesRemaining += 1;
        if (!p.immunities.slowed) {
          p.immunities.slowed = true;
          p.version += 0.1;
        }
      }
    }
  }
}

class Scarf extends Admin {
  static iconID = 278;
  static name = "Scarf";
  static description = "All your programs are immune to being frozen on load";
  static unicode = "U+1F9E3";
  static color = "rgb(216, 248, 244)";
  static rarity = 2;
  constructor() {
    super(Scarf.name, Scarf.description, Scarf.unicode, Scarf.color, 4, Scarf.rarity, 'gameState', 'onPlacement')//or gamestate?
  }

  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].immunities.frozen = true;
    activePieces[idx].version += 0.1;
  }
}

export class Ambulance extends Admin {////U+1F6DF RING BUOY
  static iconID = 321;
  static name = "Ambulance";
  static description = "Recovers all your destroyed programs to your inventory, letting you reload them";
  static unicode = "U+1F691";
  static color = "#a2cbc7";
  static rarity = 4;
  constructor() {
    super(Ambulance.name, Ambulance.description, Ambulance.unicode, Ambulance.color, 7, Ambulance.rarity, 'playerAndGame', 'onPieceDestruction')
  }
  async apply({ activePieces, player, piece }: { activePieces: Piece[], player: Player, piece?: Piece }) {
    if (!piece) return;
    const bpIdx = player.programs.findIndex(bp => bp.id === piece.id)
    if (piece.team === 'player' && piece.name !== 'Spawn') {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      if (piece.name === 'Pawn') {
        const promoted = activePieces.findIndex(p => p.id === piece.id + '1');
        if (promoted !== -1) {
          console.log('promoted piece found')
          return;
        }
      }
      if (bpIdx !== -1) player.programs[bpIdx].isPlaced = false;
    }
  }
}

class FakeID extends Admin {
  static iconID = 300;
  static name = "Fake I.D.";
  static description = "Your programs are immune to being exposed";
  static unicode = "U+1FAAA";// DISGUISED FACE, U+1F978
  static color = "#5b22dfff";
  static rarity = 3;
  constructor() {
    super(FakeID.name, FakeID.description, FakeID.unicode, FakeID.color, 5, FakeID.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].immunities.exposed = true;
    activePieces[idx].version += 0.1;
  }
}

class Shades extends Admin {
  static iconID = 312;
  static name = "Shades";//GOGGLES, U+1F97D
  static description = "Your programs are immune to being blinded";
  static unicode = "U+1F60E";// U+1F576, GOGGLES, U+1F97D
  static color = "rgb(255, 244, 234)";
  static rarity = 3;
  constructor() {
    super(Shades.name, Shades.description, Shades.unicode, Shades.color, 5, Shades.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].immunities.blinded = true;
    activePieces[idx].version += 0.1;
  }
}

class Barber extends Admin {
  static iconID = 288;
  static name = '"A little off the top"';
  static description = "Deals 1 damage to every piece at the start of a round";
  static unicode = "U+1F488";
  static color = "#4a4a4aff";
  static rarity = 3;
  constructor() {
    super(Barber.name, Barber.description, Barber.unicode, Barber.color, 7, Barber.rarity, 'gameState', 'onRoundStart')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const p of activePieces) {
      if (p.team === 'enemy') {
        await p.takeDamage(1); //enemy pieces only?
      }
    }
  }
}

class Umbrella extends Admin {
  static iconID = 394;
  static name = "Umbrella";
  static description = "Disables boss admin effects";
  static unicode = "U+2614";
  static color = "#0e107eff";
  static rarity = 6;
  constructor() {
    super(Umbrella.name, Umbrella.description, Umbrella.unicode, Umbrella.color, 10, Umbrella.rarity, 'gameState', 'other')
  }
  //disables all bosses in app
}

export class Bank extends Admin {
  static iconID = 222;
  static name = "Bank";
  static description = "Increases sell value of held items and admins by $2 every round";
  static unicode = "U+1F3E6";
  static color = "#ffa600d3";
  static rarity = 1;
  constructor() {
    super(Bank.name, Bank.description, Bank.unicode, Bank.color, 10, Bank.rarity, 'player', 'onRoundEnd')
  }

  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const item of player.items) {
      item.cost += 2;
    };
    for (const admin of player.admins) {
      admin.cost += 2;
    };
    //progams too?
  }
}

class Ballet extends Admin {
  static iconID = 383;
  static name = "Twinkle Toes";
  static description = "All your programs are hidden for the first 3 turns of a round. And then unhidden, unless they are traps.";
  static unicode = "U+1FA70";
  static color = "#ebc0ffff";
  static rarity = 5;
  constructor() {
    super(Ballet.name, Ballet.description, Ballet.unicode, Ballet.color, 5, Ballet.rarity, 'gameState', 'onTurnEnd')
  }
  private count = 0;//use candidates instead to save them on first turn?
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.count += 1;
    for (const piece of activePieces) {
      if (piece.team === 'player') {
        if (this.count <= 3 && !piece.statuses.exposed) {
          piece.statuses.hidden = true
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
        } else if (piece.statuses.hidden && piece.targetType !== "trapPiece") {
          piece.statuses.hidden = false;
        }
      }
    };
  }
  onRoundEnd() {
    this.count = 0;
  }
}

class Pants extends Admin {
  static iconID = 314;
  static name = "Spare Pair";
  static description = "Your first destroyed program each round is moved back into your inventory";
  static unicode = "U+1FA72";
  static color = "#f8f8f8ff";
  static rarity = 3;
  constructor() {
    super(Pants.name, Pants.description, Pants.unicode, Pants.color, 5, Pants.rarity, 'playerAndGame', 'onPieceDestruction')
  }
  private count = 0;
  async apply({ player, piece }: { activePieces?: Piece[], player: Player, piece?: Piece }) {
    if (!piece) return;
    if (this.count === 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const bpIdx = player.programs.findIndex(bp => bp.id === piece.id)
      if (piece.team === 'player' && piece.name !== 'Spawn') {
        if (bpIdx !== -1) player.programs[bpIdx].isPlaced = false;
      }
      this.count += 1;//must be reset at end of round;
    }
  }
  onRoundEnd() {
    this.count = 0;
  }
}

class Ace extends Admin {
  static iconID = 289;
  static name = "Ace in the hole";
  static description = "Your last loaded program in your inventory gets +1 to all stats";
  static unicode = "U+2660";//"U+1F0A1";
  static color = "rgb(255, 255, 255)";
  static rarity = 3;
  constructor() {
    super(Ace.name, Ace.description, Ace.unicode, Ace.color, 7, Ace.rarity, 'playerAndGame', 'onPlacement')
  }

  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    let isLastBp = true;
    for (const bp of player.programs) {
      if (!bp.isPlaced) isLastBp = false;
    };
    if (isLastBp) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const idx = activePieces.findIndex(p => p.id === id);
      //const bpIdx = player.programs.findIndex(bp => bp.id === activePieces[idx].id )
      if (activePieces[idx].team === 'player') {
        activePieces[idx].addModifier({ maxSize: 1, moves: 1, range: 1, attack: 1, defence: 1 })
        //player.programs[bpIdx].isPlaced = false;
        //activePieces.filter(p => p.id !== activePieces[idx].id);//we could splice, but this might be safer?
      }
    }

  }
}

class Pi extends Admin {//exclude from charmed?
  static iconID = 388;
  static name = "Pi";//
  static description = "Programs get +3.14 damage multiplyer on attacking";
  static unicode = "U+3C0";
  static color = "#640909ff";
  static rarity = 6;
  constructor() {
    super(Pi.name, Pi.description, Pi.unicode, Pi.color, 9, Pi.rarity, 'gameState', 'onDealDamage')
  }
  //onDamage
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].damageMult += 3.14;
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
  }
}

class Pazzaz extends Admin {
  static iconID = 342;
  static name = "Pazzaz";
  static description = "Every $10 increases your program's movement by 1 on load";
  static unicode = "U+1F57A";
  static color = "#f943ff";
  static rarity = 4;
  constructor() {
    super(Pazzaz.name, Pazzaz.description, Pazzaz.unicode, Pazzaz.color, 7, Pazzaz.rarity, 'playerAndGame', 'onPlacement')
  }
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    const idx = activePieces.findIndex(p => p.id === id);
    const noOfTens = Math.max(0, Math.floor(player.money / 10));
    if (noOfTens > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      activePieces[idx].addModifier({ moves: noOfTens })
    }
  }
}

class Toilet extends Admin {
  static iconID = 358;
  static name = "Circling The Drain";
  static description = "Common admins each provide +1 to all stats on placement";
  static unicode = "U+1F6BD";
  static color = "#557affff";
  static rarity = 5;
  constructor() {
    super(Toilet.name, Toilet.description, Toilet.unicode, Toilet.color, 5, Toilet.rarity, 'playerAndGame', 'onPlacement')
  }
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    let noOfCommons = 0;
    for (const admin of player.admins) {
      if (admin.rarity === 1 && !admin.disabled) {
        noOfCommons += 1;
      }
    };
    if (noOfCommons > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const idx = activePieces.findIndex(p => p.id === id);
      activePieces[idx].addModifier({
        attack: noOfCommons,
        defence: noOfCommons,
        maxSize: noOfCommons,
        moves: noOfCommons,
        range: noOfCommons
      });
    }
  }
}

class Harvest extends Admin {
  static iconID = 234;
  static name = "Harvest";
  static description = "Every 4 turns, +1 max size to all your loaded programs";
  static unicode = "U+1F33E";
  static color = "#006941";
  static rarity = 1;
  constructor() {
    super(Harvest.name, Harvest.description, Harvest.unicode, Harvest.color, 3, Harvest.rarity, 'gameState', 'onTurnEnd')//playerandgame, we can +1 blueprints as well
  }
  private count = 0;
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.count += 1;
    if (this.count === 4) {
      for (const p of activePieces) {
        if (p.team === 'player') {
          p.addModifier({ maxSize: 1 })
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
        }
      };
      this.count = 0;
    }
  }
  onRoundEnd() {
    this.count = 0;
  }
}

class Bipolar extends Admin {
  static iconID = 283;
  static name = "Ups and Downs";
  static description = "Gain $1 on destroying an enemy, lose $5 on destruction of your own programs";
  static unicode = "U+1F3AD";
  static color = "rgb(174, 87, 196)";
  static rarity = 2;
  constructor() {
    super(Bipolar.name, Bipolar.description, Bipolar.unicode, Bipolar.color, 5, Bipolar.rarity, 'playerAndGame', 'onPieceDestruction')
  }
  async apply({ player, piece }: { activePieces?: Piece[], player: Player, piece?: Piece }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    if (!piece) return;
    if (piece.team === 'enemy') {
      player.money += 1
    }
    if (piece.team === 'player' && piece.name !== 'Spawn') {
      player.money -= 5
    }
  }
}

export class Taoism extends Admin {
  static iconID = 381;
  static name = "Taoism";
  static description = "Each round after the first turn, when the number of enemy programs equals the number of your programs, all your programs gain the zen status";
  static unicode = "U+262F";
  static color = "rgba(92, 92, 92, 1)ff";
  static rarity = 4;
  constructor() {
    super(Taoism.name, Taoism.description, Taoism.unicode, Taoism.color, 8, Taoism.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    const playerPieces: Piece[] = [];//are these reset every apply?
    const enemyPieces = [];
    for (const p of activePieces) {
      if (p.team === 'player' && p.name !== 'Spawn') {
        playerPieces.push(p);
      }
      if (p.team === 'enemy') {
        enemyPieces.push(p);
      }
    };
    if (enemyPieces.length === playerPieces.length) {
      for (const p of activePieces) {
        if (p.team === 'player' && p.name !== 'Spawn') {//add zen status? might be an appropriate nerf
          /*p.addModifier({
            attack: 1,
            defence: 1,
            maxSize: 1,
            moves: 1,
            range: 1
          });*/
          p.statuses.zen = true;
        }/*else {
          p.statuses.zen=false;
        }*/
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      };
    }
  }
}

class Loot extends Admin {
  static iconID = 307;
  static name = "Loot";
  static description = "Earn an extra $4 at the end of a round";
  static unicode = "U+1F4B0";
  static color = "#ffe555ff";
  static rarity = 3;
  constructor() {
    super(Loot.name, Loot.description, Loot.unicode, Loot.color, 7, Loot.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.addRoundReward(Loot.name, 4, 'reward');
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

class HedgeFund extends Admin {
  static iconID = 302;
  static name = "Hedge Fund";
  static description = "Raises interest cap by $10";
  static unicode = "U+1F4B8";
  static color = "#b0e2a0";
  static rarity = 3;
  constructor() {
    super(HedgeFund.name, HedgeFund.description, HedgeFund.unicode, HedgeFund.color, 10, HedgeFund.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.interestCap += 10;
  }
  remove({ player }: { player: Player }) {
    //if player does not have seed
    player.interestCap -= 10;
  }
}

class PeaPod extends Admin {
  static iconID = 375;


  static name = "Pea Pod";
  static description = "Inreases Admin slots by 2";
  static unicode = "U+1FADB";
  static color = "#55ff7aff";
  static rarity = 5;
  constructor() {
    super(PeaPod.name, PeaPod.description, PeaPod.unicode, PeaPod.color, 7, PeaPod.rarity, 'player', 'other')
  }
  async apply({ player }: { player: Player }) {
    player.adminSlots += 2;
  }
  remove({ player }: { player: Player }) {
    player.adminSlots -= 2;
  }
}

class Liberty extends Admin {
  static iconID = 338;
  static name = "Liberty";
  static description = "Programs gain +1 range and +1 movement on load"
  static unicode = "U+1F5FD";
  static color = "rgb(103, 145, 194)";
  static rarity = 4;
  constructor() {
    super(Liberty.name, Liberty.description, Liberty.unicode, Liberty.color, 6, Liberty.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ range: 1, moves: 1 })
  }
}

class Punching extends Admin {
  static iconID = 246;
  static name = "Punching";
  static description = "+1 security level, +$5 reward from nodes";
  static unicode = "U+1F94A";
  static color = "#420e0eff";
  static rarity = 1;
  constructor() {
    super(Punching.name, Punching.description, Punching.unicode, Punching.color, 5, Punching.rarity, 'player', 'other')
  }
  async apply({ player, increaseDifficulty }: { player: Player, increaseDifficulty?: () => Promise<void> }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    if (increaseDifficulty) {
      await increaseDifficulty();
    } else {
      player.difficulty += 1;
    }
  }
  async remove({ player, decreaseDifficulty }: { player: Player, decreaseDifficulty?: () => Promise<void> }) {
    if (decreaseDifficulty) {
      await decreaseDifficulty();
    } else {
      player.difficulty -= 1;
    }
  }
}

class Teddy extends Admin {
  static iconID = 376;
  static name = "Playtime";
  static description = "-1 security level";
  static unicode = "U+1F9F8";
  static color = "#7c5a33ff";
  static rarity = 5;
  constructor() {
    super(Teddy.name, Teddy.description, Teddy.unicode, Teddy.color, 7, Teddy.rarity, 'player', 'other')
  }
  async apply({ player, decreaseDifficulty }: { player: Player, decreaseDifficulty?: () => Promise<void> }) {
    if (decreaseDifficulty) {
      await decreaseDifficulty();
    } else {
      player.difficulty -= 1;
    }
  }
  async remove({ player, increaseDifficulty }: { player: Player, increaseDifficulty?: () => Promise<void> }) {
    if (increaseDifficulty) {
      await increaseDifficulty();
    } else {
      player.difficulty += 1;
    }
  }
}

export class Abacus extends Admin {
  static iconID = 255;
  static name = "Abacus";
  static description = "gain 6/your current security level in $ at the end of a round (rounded down)";
  static unicode = "U+1F9EE";
  static color = "#a39755ff";
  static rarity = 2;
  constructor() {
    super(Abacus.name, Abacus.description, Abacus.unicode, Abacus.color, 5, Abacus.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    const amount = Math.floor(6 / player.difficulty)
    if (amount > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.addRoundReward(Abacus.name, amount, 'reward');
      await new Promise(resolve => setTimeout(resolve, 350));
    }
  }
}

/*class DNA extends Admin {
  static name = "Gene Splicing";
  static description = "Open the hybrid compiler at any time"; //??Hybrids take cumulative rather than average stats
  static unicode = "U+1F9EC";
  static color = "#ff55b5ff";
  constructor() {
    super(DNA.name, DNA.description, DNA.unicode, DNA.color, 5, 3, 'gameState', 'other')
  }
}*/

export class Cheese extends Admin {
  static iconID = 226;
  static name = "Chedda";
  static description = "+$1 at the end of a round";
  static unicode = "U+1F9C0";
  static color = "#d39e58ff";
  static rarity = 1;
  constructor() {
    super(Cheese.name, Cheese.description, Cheese.unicode, Cheese.color, 3, Cheese.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.addRoundReward(Cheese.name, 1, 'reward');
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

class AirSupport extends Admin {
  static iconID = 290;
  static name = "Air Support";
  static description = "1 damage to all enemy programs on the board every time you place a new program";//non-hidden?
  static unicode = "U+1F6E6";
  static color = "#190247ff";
  static rarity = 3;
  constructor() {
    super(AirSupport.name, AirSupport.description, AirSupport.unicode, AirSupport.color, 10, AirSupport.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const piece of activePieces) {
      if (piece.team === 'enemy') {
        await piece.takeDamage(1);
      }
    };
  }
}

export class DartBoard extends Admin {//exclude from charmed?
  static iconID = 328;
  static name = "Bullseye";//
  static description = "Programs get +1 damage multiplyer on attacking";
  static unicode = "U+1F3AF";
  static color = "#d52020ff";
  static rarity = 4;
  constructor() {
    super(DartBoard.name, DartBoard.description, DartBoard.unicode, DartBoard.color, 8, DartBoard.rarity, 'gameState', 'onDealDamage')
  }
  //onDamage
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].damageMult += 1;
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
  }
}

class Dice extends Admin {
  static iconID = 269;
  static name = "High Roller";
  static description = "Reroll skip rewards";
  static unicode = "U+1F3B2";
  static color = "#369a1aff";
  static rarity = 2;
  constructor() {
    super(Dice.name, Dice.description, Dice.unicode, Dice.color, 5, Dice.rarity, 'gameState', 'other')
  }
}

class Ladder extends Admin {
  static iconID = 306;
  static name = "Leg Up";
  static description = "Skip one non boss node for free each security level";
  static unicode = "U+1FA9C";
  static color = "#cacacaff";
  static rarity = 3;
  constructor() {
    super(Ladder.name, Ladder.description, Ladder.unicode, Ladder.color, 5, Ladder.rarity, 'gameState', 'other')
  }
}
/*
class Ribbon extends Admin {//change
  static name = "Ribbon";
  static description = "Hybrids take cumulative rather than average stats";
  static unicode = "U+1F380";
  static color = "#8f098dff";
  constructor() {
    super(Ribbon.name, Ribbon.description, Ribbon.unicode, Ribbon.color, 8, 6, 'gameState', 'other')
  }
}
*/
class Ring extends Admin {
  static iconID = 391;
  static name = "Ring";
  static description = "Stats changed inside a node persist across rounds";
  static unicode = "U+1F48D";
  static color = "rgb(129, 40, 247)";
  static rarity = 6;
  constructor() {
    super(Ring.name, Ring.description, Ring.unicode, Ring.color, 15, Ring.rarity, 'playerAndGame', 'onRoundEnd')
  }
  async apply({ id: _id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const piece of activePieces) {
      if (piece.team === 'player' && piece.name !== 'Spawn') {
        const id = piece.id;
        for (const blueprint of player.programs) {
          if (blueprint.id === id && blueprint.isPlaced) {//not applying
            blueprint.maxSize = (piece.getStat('maxSize'));
            blueprint.moves = (piece.getStat('moves'));
            blueprint.range = (piece.getStat('range'));
            blueprint.attack = (piece.getStat('attack'));
            blueprint.defence = (piece.getStat('defence'));
            blueprint.version = piece.version;
          };
        };
      };
    };
  };
};

class Minerva extends Admin {
  static iconID = 386;
  static name = "Minerva";
  static description = "+1 range for all your loaded programs each time one of your programs is destroyed";//player programs only?
  static unicode = "U+1F989";//horus: "U+1314A";
  static color = "rgb(211, 127, 31)";
  static rarity = 6;
  constructor() {
    super(Minerva.name, Minerva.description, Minerva.unicode, Minerva.color, 9, Minerva.rarity, 'gameState', 'onPieceDestruction')
  }
  //on receive damage //on piece destrcution
  async apply({ id: _id, activePieces, piece }: { id: string, activePieces: Piece[], piece: Piece }) {
    if (piece.team === 'player') {
      setTimeout(() => this.isTriggering = false, 500);
      this.isTriggering = true;
      for (const p of activePieces) {
        if (p.team === 'player' && p.name !== 'Spawn') {
          p.addModifier({ range: 1 })
        }
      }
    }
  }
}

class Hermit extends Admin {
  static iconID = 236;
  static name = "Hermit Shell";
  static description = "Programs get +2 defence and -1 moves on load";
  static unicode = "U+1F41A";
  static color = "#22b3dfff";
  static rarity = 1;
  constructor() {
    super(Hermit.name, Hermit.description, Hermit.unicode, Hermit.color, 3, Hermit.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ defence: 2 });
    activePieces[idx].addModifier({ moves: -1 });
  }
}

class Tracker extends Admin {
  static iconID = 320;
  static name = "Tracker";
  static description = "Unhides and exposes all enemies at the start of a round";
  static unicode = "U+1F43E";
  static color = "#00720fff";
  static rarity = 3;
  constructor() {
    super(Tracker.name, Tracker.description, Tracker.unicode, Tracker.color, 4, Tracker.rarity, 'gameState', 'onRoundStart')
  }

  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.team === 'enemy' && !p.immunities.exposed) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        p.statuses.hidden = false;
        p.statuses.exposed = true;
      }
    }
  }
}

class Pong extends Admin {
  static iconID = 377;
  static name = "Pong";
  static description = "Damage received from enemies is returned back to them";
  static unicode = "U+1F3D3";
  static color = "#9ecae4ff";
  static rarity = 4;
  constructor() {
    super(Pong.name, Pong.description, Pong.unicode, Pong.color, 7, Pong.rarity, 'gameState', 'onReceiveDamage')//pieces?
  }
  //on receive damage
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    if (idx !== -1 && activePieces[idx].team === 'enemy') {
      await activePieces[idx].takeDamage(activePieces[idx].getStat('attack'));
    }
  }
}

class Knot extends Admin {
  static iconID = 237;
  static name = "Knot";
  static description = "Your programs can move through themselves";
  static unicode = "U+1FAA2";
  static color = "#618eeeff";
  static rarity = 1;//2?
  constructor() {
    super(Knot.name, Knot.description, Knot.unicode, Knot.color, 4, Knot.rarity, 'gameState', 'other')
  }
}

export class Rainbow extends Admin {
  static iconID = 244;
  static name = "Pot of Gold";
  static description = "+$10 After beating a boss";//nerf to 5? 7?
  static unicode = "U+1F308";
  static color = "#77e9f1ff";
  static rarity = 1;
  constructor() {
    super(Rainbow.name, Rainbow.description, Rainbow.unicode, Rainbow.color, 3, Rainbow.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    if (player.mapProgress >= 2) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.addRoundReward(Rainbow.name, 10, 'reward');
      await new Promise(resolve => setTimeout(resolve, 350));
    }
  }
}

class Jammer extends Admin {
  static iconID = 303;
  static name = "Jammer";
  static description = "-1 range to all enemy programs with a range > 1";
  static unicode = "U+1F5FC";//no phones "U+1F4F5";
  static color = "rgb(170, 170, 170)";
  static rarity = 3;
  constructor() {
    super(Jammer.name, Jammer.description, Jammer.unicode, Jammer.color, 6, Jammer.rarity, 'gameState', 'onRoundStart')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.team === 'enemy' && p.getStat('range') > 1) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        p.addModifier({ range: -1 });
      }
    }
  }
}

class Balloon extends Admin {
  static iconID = 258;
  static name = "Balloon";
  static description = "+1 max size to all your held programs after each round";
  static unicode = "U+1F388";
  static color = "#12b8b8ff";
  static rarity = 2;
  constructor() {
    super(Balloon.name, Balloon.description, Balloon.unicode, Balloon.color, 2, Balloon.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const p of player.programs) {
      this.upgradeBlueprint(p, { maxSize: 1 });
    }
  }
}

class Wheel extends Admin {
  static iconID = 345;
  static name = "Roulette Wheel";
  static description = "Spend $5 to reroll Bosses, doubles next reroll's cost";
  static unicode = "U+1F6DE";
  static color = "#277a2bff";
  static rarity = 4;
  constructor() {
    super(Wheel.name, Wheel.description, Wheel.unicode, Wheel.color, 6, Wheel.rarity, 'player', 'other')
  }
  //handle in worldmap/app
}

class Bath extends Admin {
  static iconID = 384;
  static name = "Decontamination";
  static description = "Removes all harmful statuses from all your programs at the end of each turn";
  static unicode = "U+1F6C1";
  static color = "rgb(168, 255, 245)";
  static rarity = 6;//5,4?
  constructor() {
    super(Bath.name, Bath.description, Bath.unicode, Bath.color, 12, Bath.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.team === 'enemy') continue;
      for (const status in p.statuses) {
        if (status === 'hidden' || status === 'negative' || status === 'zen' || status === 'juiced' || status === 'enraged') continue;
        p.statuses[status] = false;
      }
    };
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
  }
}

class Purse extends Admin {
  static iconID = 264;
  static name = "Coinpurse";
  static description = "Save $1 every time you spend money";
  static unicode = "U+1F45B";
  static color = "rgb(230, 61, 230)";
  static rarity = 2;
  constructor() {
    super(Purse.name, Purse.description, Purse.unicode, Purse.color, 2, Purse.rarity, 'player', 'other')
  }
  //handle in player
}

export class Discount extends Admin {
  static iconID = 333;
  static name = "Five Finger Discount";
  static description = "Steal once from every shop";
  static unicode = "U+1FAF3";
  static color = "rgb(105, 46, 114)";
  static rarity = 4;
  constructor() {
    super(Discount.name, Discount.description, Discount.unicode, Discount.color, 5, Discount.rarity, 'player', 'other')
    //private count for shop reference?
  }
  //handle in shop
}

class Variety extends Admin {
  static iconID = 349;
  static name = "Variety Box";
  static description = "Variants are +25% more likely to appear in the shop";
  static unicode = "U+1F371"; //variety box chocolates  HEART WITH RIBBON, U+1F49D , CHOCOLATE BAR, U+1F36B
  static color = "rgb(114, 89, 46)";
  static rarity = 4;
  constructor() {
    super(Variety.name, Variety.description, Variety.unicode, Variety.color, 5, Variety.rarity, 'player', 'other')
    //private count for shop reference?
  }
  //handle in shop
}

class Appraisal extends Admin {
  static iconID = 257;


  static name = "Appraisal";
  static description = "Sell your possesions for double their value. And all prices in the next shop are reduced by $2";
  static unicode = "U+1F50D";
  static color = "rgb(239, 222, 112)";
  static rarity = 2;
  constructor() {
    super(Appraisal.name, Appraisal.description, Appraisal.unicode, Appraisal.color, 2, Appraisal.rarity, 'player', 'other')
  }
  //handle in shop
}

class Camp extends Admin {//track no moves across 2 turns??
  static iconID = 293;
  static name = "Camper";
  static description = "Your non-hidden programs that don't move gain +1 range every 2 turns, ones that do revert their range to their base range";// to all stats on the end of your turn";
  static unicode = "U+26FA";//🏕️
  static color = "rgb(26, 2, 65)";
  static rarity = 3;//5 for all stats
  constructor() {
    super(Camp.name, Camp.description, Camp.unicode, Camp.color, 6, Camp.rarity, 'gameState', 'onTurnEnd')
    //private count for shop reference?
  }
  private count = 0;
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.count++;
    for (const piece of activePieces) {
      if (piece.team === 'player' && piece.name !== 'Spawn' && !piece.statuses.hidden) {
        if (!piece.hasMoved) {//(piece.movesRemaining === piece.getStat('moves') || piece.statuses.frozen) 
          if (this.count === 2) {
            piece.addModifier({ range: 1 });//encourages camping, seemingly only temporary. If so change to attack
            //piece.addTempModifier({defence : 1})
            this.isTriggering = true;
            setTimeout(() => this.isTriggering = false, 500);
          }
        } else {
          piece.addModifier({ range: -(piece.getModifier('range')) });//encourages camping
        }
      }
    };
    if (this.count === 2) {
      this.count = 0;
    }
  }
  onRoundEnd() {
    this.count = 0;
  }
}

class Piggy extends Admin {
  static iconID = 243;
  static name = "Piggy Bank";
  static description = "Gain $2 after each shop purchase";
  static unicode = "U+1F416"
  static color = "rgb(203, 25, 215)";
  static rarity = 1;
  constructor() {
    super(Piggy.name, Piggy.description, Piggy.unicode, Piggy.color, 5, Piggy.rarity, 'player', 'other')
  }
  //handle in player
}

class Bowling extends Admin {
  static iconID = 281;
  static name = "Strike";
  static description = "Destroyed programs deal 1 damage to each enemy tile adjacent to it's head position";//destroy programs next to it?
  static unicode = "U+1F3B3"; // damage adjacent tiles
  static color = "rgb(247, 222, 162)";
  static rarity = 2;//3?
  constructor() {
    super(Bowling.name, Bowling.description, Bowling.unicode, Bowling.color, 4, Bowling.rarity, 'gameState', 'onPieceDestruction')
  }
  async apply({ activePieces, piece }: { activePieces: Piece[], piece?: Piece }) {
    if (!piece) return;
    const targetTile = piece.headPosition
    const adjacent: Coordinate[] = [
      { x: targetTile.x + 1, y: targetTile.y },
      { x: targetTile.x - 1, y: targetTile.y },
      { x: targetTile.x, y: targetTile.y + 1 },
      { x: targetTile.x, y: targetTile.y - 1 }
    ];
    for (const piece of activePieces) {
      const isAdjacent = piece.tiles.some(t =>
        adjacent.some(c => c.x === t.x && c.y === t.y)
      );
      if (isAdjacent && piece.team === 'enemy') {//only attacks enemies
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        await piece.takeDamage(1);
      }
    };
  }
}

class Stiletto extends Admin {
  static iconID = 279;
  static name = "Stiletto";
  static description = "Programs all gain +1 attack, -1 moves on placement";
  static unicode = "U+1F460";
  static color = "rgb(182, 21, 126)";
  static rarity = 2;
  constructor() {
    super(Stiletto.name, Stiletto.description, Stiletto.unicode, Stiletto.color, 4, Stiletto.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ attack: 1 })
    activePieces[idx].addModifier({ moves: -1 })
    //activePieces[idx].movesRemaining -= 1;
  }
}

class Disco extends Admin {
  static iconID = 362;
  static name = "Disco Ball";
  static description = "Damage received from enemies also applies to enemies adjacent to the attacker";
  static unicode = "U+1FAA9";
  static color = "rgb(59, 8, 92)";
  static rarity = 5;
  constructor() {
    super(Disco.name, Disco.description, Disco.unicode, Disco.color, 7, Disco.rarity, 'gameState', 'onReceiveDamage')//pieces?
  }
  //on receive damage
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    //activePieces[idx].takeDamage(activePieces[idx].getStat('attack'));
    if (idx === -1) return;
    for (const piece of activePieces) {
      if (piece.id === id || piece.team === 'player') return;//skip the attacker?, and only reflect damage to enemies
      const isAdjacent = piece.tiles.some(st =>
        activePieces[idx].tiles.some(tt =>
          Math.abs(st.x - tt.x) + Math.abs(st.y - tt.y) === 1)
      );
      if (isAdjacent) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        await piece.takeDamage(activePieces[idx].getStat('attack'));
      }
    };
  }
}

class Nest extends Admin {
  static iconID = 239;
  static name = "Nest Egg";
  static description = "Gains $3 sell value each round";
  static unicode = "U+1FABA"
  static color = "rgb(20, 212, 255)";
  static rarity = 1;
  constructor() {
    super(Nest.name, Nest.description, Nest.unicode, Nest.color, 2, Nest.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player: _player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    this.cost += 6;
  }
}

class Sled extends Admin {
  static iconID = 311;
  static name = "Rosebud";
  static description = "Your last loaded program in your inventory starts hidden";//last spawn used?
  static unicode = "U+1F6F7";
  static color = "rgb(185, 185, 185)";
  static rarity = 3;
  constructor() {
    super(Sled.name, Sled.description, Sled.unicode, Sled.color, 7, Sled.rarity, 'playerAndGame', 'onPlacement')
  }

  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    let isLastBp = true;
    for (const bp of player.programs) {
      if (!bp.isPlaced) isLastBp = false;
    };
    if (isLastBp) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const idx = activePieces.findIndex(p => p.id === id);
      if (activePieces[idx].team === 'player') {
        if (!activePieces[idx].statuses.exposed) {
          activePieces[idx].statuses.hidden = true;
        }
      }
    }
  }
}

class Crash extends Admin {
  static iconID = 326;
  static name = "Blue Screen";
  static description = "Freezes all programs after every turn";
  static unicode = "";
  static color = "rgb(0, 13, 255)";
  static rarity = 4;
  constructor() {
    super(Crash.name, Crash.description, Crash.unicode, Crash.color, 7, Crash.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const piece of activePieces) {
      if (!piece.immunities.frozen) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        piece.statuses.frozen = true;
        piece.movesRemaining = 0;
      }
    };
  }
}

export class Skyscraper extends Admin {
  static iconID = 364;
  static name = "Highrise";
  static description = "Each loaded program gains +1 temporary defence for every 2 tiles currently occupied at the end of your turn";//every 3? can make larger to nerf
  static unicode = "U+1F3E2";
  static color = "rgba(140, 209, 218, 1)";
  static rarity = 5;
  constructor() {
    super(Skyscraper.name, Skyscraper.description, Skyscraper.unicode, Skyscraper.color, 7, Skyscraper.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    //const idx = activePieces.findIndex(p => p.id === id);
    for (const piece of activePieces) {
      if (piece.team === 'player' && piece.name !== 'Spawn') {
        const noOfTwos = Math.floor(piece.tiles.length / 2);
        piece.addTempModifier({ defence: noOfTwos });
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    };
  }
}

class School extends Admin {//nerf to add +1 version instead? OR +1 to max size, then moves etc. Too boring as is
  static iconID = 393;
  static name = "Staying in School";
  //static description = "Each unplaced program in your inventory gains +1 to a stat each round in this order: 1.Max Size 2.Moves 3.Range 4.Attack 5.Defence "
  static description = "Each unplaced program in your inventory gains +1 to all stats at the end of a round, up to a max of +7"
  static unicode = "U+1F393";//school building "U+1F3EB";
  static color = "rgb(180, 210, 243)";
  static rarity = 6;
  constructor() {
    super(School.name, School.description, School.unicode, School.color, 12, School.rarity, 'player', 'onRoundEnd')
  }
  private count = 1;
  async apply({ player }: { player: Player }) {
    if (this.count < 7) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      for (const bp of player.programs) {
        if (!bp.isPlaced) {
          this.upgradeBlueprint(bp, { maxSize: 1, moves: 1, attack: 1, range: 1, defence: 1 });
        }
      };
      this.count++
    } else {
      this.disabled = true;
    }
  }
  /*async apply({ player }: { player: Player }) {
    if (this.count > 6) {
      this.count = 1
    }
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const bp of player.programs) {
      if (!bp.isPlaced) {
        switch(this.count) {
          case 1:
            this.upgradeBlueprint(bp, { maxSize: 1});
            return;
          case 2:   
            this.upgradeBlueprint(bp, { moves: 1});
            return;
          case 3:   
            this.upgradeBlueprint(bp, { range: 1});
            return;
          case 4:   
            this.upgradeBlueprint(bp, { attack: 1});
            return;
          case 5:   
            this.upgradeBlueprint(bp, { defence: 1});
            return;
          case 6:
            //add a random immunity
            break;
          default:
            break;
        }        this.upgradeBlueprint(bp, { maxSize: 1, moves: 1, attack: 1, range: 1, defence: 1 });
      }
      };
    this.count++
  }*/
  onRoundEnd() {
    if (this.count >= 6) {
      this.disabled = true;
    }
  }
}

class Dharma extends Admin {
  static iconID = 395;
  static name = "Wheel of Dharma";
  static description = "Every kind of reroll is free"//reroll up to 10? //make piece and bp immune to a status on receiving it?
  static unicode = "U+2638"; //every kind of reroll is free (shop, bosses(roulette) ---- nodes(ferris), skips(dice-already free), )
  static color = "rgb(146, 100, 0)";
  static rarity = 6;
  constructor() {
    super(Dharma.name, Dharma.description, Dharma.unicode, Dharma.color, 10, Dharma.rarity, 'player', 'other')
  }
}

class Putter extends Admin {
  static iconID = 275;
  static name = "Putter";
  static description = "The last remaining enemy program loses -1 to all stats";//0 defence?
  static unicode = "U+26F3";
  static color = "rgb(25, 215, 107)";
  static rarity = 2;//1?
  constructor() {
    super(Putter.name, Putter.description, Putter.unicode, Putter.color, 2, Putter.rarity, 'gameState', 'onPieceDestruction')
  }
  async apply({ activePieces, piece }: { activePieces: Piece[], piece?: Piece }) {
    if (piece?.team !== 'enemy') return;
    const enemiesLeft = activePieces.filter(p => p.team === 'enemy');
    if (enemiesLeft.length === 1) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const idx = activePieces.findIndex(p => p.id === enemiesLeft[0].id);
      if (idx !== -1) activePieces[idx].addModifier({ maxSize: -1, moves: -1, range: -1, attack: -1, defence: -1 })
    }
  }
}

class Smoker extends Admin {
  static iconID = 228;


  static name = "Cigarette";//GOGGLES, U+1F97D
  static description = "Your programs have -1 max size, but are immune to being confused";
  static unicode = "U+1F6AC";
  static color = "rgb(255, 255, 255)";
  static rarity = 1;
  constructor() {
    super(Smoker.name, Smoker.description, Smoker.unicode, Smoker.color, 5, Smoker.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ maxSize: -1 });
    activePieces[idx].immunities.confused = true;
    activePieces[idx].version += 0.1;
  }
}

class Wine extends Admin {
  static iconID = 301;


  static name = "Full Bodied";//Field Wine";
  static description = "+1 max size, +1 defence, -1 moves";
  static unicode = "U+1F377"; //"U+1FA7A";// Wine, + max Size/defence?
  static color = "rgb(226, 186, 99)";
  static rarity = 3;
  constructor() {
    super(Wine.name, Wine.description, Wine.unicode, Wine.color, 5, Wine.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ maxSize: +1 });
    activePieces[idx].addModifier({ defence: +1 });
    activePieces[idx].addModifier({ moves: -1 });
  }
}

/*class Pie extends Admin {
    static name = "Pie";
    static description = "+2 max size, -1 moves";
    static unicode = "U+1F967";
    static color = "#1c33ffff";
    constructor(){
        super(Pie.name, Pie.description, Pie.unicode, Pie.color, 5, 3, 'blueprint')      
    }
    //Increases a program's maxSize by 1
    apply(target: PieceBlueprint, itemMult: number) {
        target.maxSize += (2* itemMult);
    }
}*/

//to be finished:
export class Ferris extends Admin {
  static name = "Ferris Wheel";
  static description = "Reroll node layouts once each for $5";//will need a hasBeenRerolled flag in each WorldNode
  static unicode = "U+1F3A1"
  static color = "rgb(20, 212, 255)";
  static rarity = 2;
  constructor() {
    super(Ferris.name, Ferris.description, Ferris.unicode, Ferris.color, 2, Ferris.rarity, 'player', 'other')
  }
  //handle in worldmap
}

//anchor
//- sludge slow down enemies

// EVERGREEN TREE, U+1F332, cannot be frozen, scarf already does this
class Evergreen extends Admin {
  static iconID = 331;


  static name = "Evergreen";
  static description = "+1 max size to all your loaded programs at the every 2 turns";
  static unicode = "U+1F332";
  static color = "#042703";
  static rarity = 4;
  constructor() {
    super(Evergreen.name, Evergreen.description, Evergreen.unicode, Evergreen.color, 7, Evergreen.rarity, 'gameState', 'onTurnEnd')//playerandgame, we can +1 blueprints as well
  }
  private count = 0;
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.count += 1;
    if (this.count === 2) {
      for (const p of activePieces) {
        if (p.team === 'player' && p.name !== 'Spawn') {
          p.addModifier({ maxSize: 1 })
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
        }
      };
      this.count = 0;
    }
  }
  onRoundEnd() {
    this.count = 0;
  }
}

//admin to add held item variants to all pieces
//face down card, close to chest etc.
class Cards extends Admin {
  static iconID = 366;
  static name = "Hidden Hand";
  static description = "Held upgrade item's effects apply to all your programs on load";
  static unicode = "U+1FAAD"; //FOLDING HAND FAN, 
  static color = "rgb(143, 26, 131)";
  static rarity = 5;
  constructor() {
    super(Cards.name, Cards.description, Cards.unicode, Cards.color, 7, Cards.rarity, 'playerAndGame', 'onPlacement')
  }
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    const idx = activePieces.findIndex(p => p.id === id);
    const maxSizeMod = player.items.filter(i => i.name === 'Formula').length + player.items.filter(i => i.name === 'Blueberry').length + (2 * player.items.filter(i => i.name === 'Melon').length) + (3 * player.items.filter(i => i.name === 'Pie').length);
    const movesMod = player.items.filter(i => i.name === 'Zing').length + player.items.filter(i => i.name === 'Roids').length + player.items.filter(i => i.name === 'Juice').length + (2 * player.items.filter(i => i.name === 'Teapot').length) + (2 * player.items.filter(i => i.name === 'Coffee').length);
    const rangeMod = player.items.filter(i => i.name === 'Zing').length + player.items.filter(i => i.name === 'Pepper').length + (2 * player.items.filter(i => i.name === 'Carrot').length);
    const attackMod = player.items.filter(i => i.name === 'Zing').length + player.items.filter(i => i.name === 'Roids').length + player.items.filter(i => i.name === 'Mushroom').length + (2 * player.items.filter(i => i.name === 'Meat').length);
    const defenceMod = player.items.filter(i => i.name === 'Formula').length + player.items.filter(i => i.name === 'Iron').length + (2 * player.items.filter(i => i.name === 'Garlic').length) + (3 * player.items.filter(i => i.name === 'Ginger').length);
    const blessingBonus = player.items.filter(i => i.name === 'Blessing').length + player.items.filter(i => i.name === 'Supplements').length;
    const burnImmunity = player.items.some(i => i.name === 'Extinguisher');
    const freezeImmunity = player.items.some(i => i.name === 'Gloves');
    const slowImmunity = player.items.some(i => i.name === 'Plunger');
    const diseaseImmunity = player.items.some(i => i.name === 'Lab Coat');
    const poisonImmunity = player.items.some(i => i.name === 'Frogman');
    const blindImmunity = player.items.some(i => i.name === 'Goggles');
    const charmImmunity = player.items.some(i => i.name === 'Blackheart');
    const confuseImmunity = player.items.some(i => i.name === 'Locked In');
    const exposeImmunity = player.items.some(i => i.name === 'Disguise');
    const allImmunity = player.items.some(i => i.name === 'Shooting Star');

    if (maxSizeMod > 0 || movesMod > 0 || rangeMod > 0 || attackMod > 0 || defenceMod > 0 || blessingBonus > 0 || burnImmunity || freezeImmunity || slowImmunity || diseaseImmunity || poisonImmunity || blindImmunity || charmImmunity || confuseImmunity || exposeImmunity || allImmunity) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);

      //[Mushroom, Meat, Iron, Garlic, Ginger, Blueberry, Melon, Pie, Pepper, Carrot, Juice, Teapot, Coffee, Blessing, Roids, Formula]
      activePieces[idx].addModifier({
        maxSize: maxSizeMod + blessingBonus,
        moves: movesMod + blessingBonus,
        range: rangeMod + blessingBonus,
        attack: attackMod + blessingBonus,
        defence: defenceMod + blessingBonus
      });

      if (allImmunity) {
        activePieces[idx].immunities.burning = true;
        activePieces[idx].immunities.frozen = true;
        activePieces[idx].immunities.slowed = true;
        activePieces[idx].immunities.diseased = true;
        activePieces[idx].immunities.poisoned = true;
        activePieces[idx].immunities.blinded = true;
        activePieces[idx].immunities.charmed = true;
        activePieces[idx].immunities.confused = true;
        activePieces[idx].immunities.exposed = true;
        activePieces[idx].immunities.disarmed = true;
        activePieces[idx].version += 1.0;
      } else {
        if (burnImmunity) {
          activePieces[idx].immunities.burning = true;
          activePieces[idx].version += 0.1;
        }
        if (freezeImmunity) {
          activePieces[idx].immunities.frozen = true;
          activePieces[idx].version += 0.1;
        }
        if (slowImmunity) {
          activePieces[idx].immunities.slowed = true;
          activePieces[idx].version += 0.1;
        }
        if (diseaseImmunity) {
          activePieces[idx].immunities.diseased = true;
          activePieces[idx].version += 0.1;
        }
        if (poisonImmunity) {
          activePieces[idx].immunities.poisoned = true;
          activePieces[idx].version += 0.1;
        }
        if (blindImmunity) {
          activePieces[idx].immunities.blinded = true;
          activePieces[idx].version += 0.1;
        }
        if (charmImmunity) {
          activePieces[idx].immunities.charmed = true;
          activePieces[idx].version += 0.1;
        }
        if (confuseImmunity) {
          activePieces[idx].immunities.confused = true;
          activePieces[idx].version += 0.1;
        }
        if (exposeImmunity) {
          activePieces[idx].immunities.exposed = true;
          activePieces[idx].version += 0.1;
        }
      }
    }
  }
}

class Ollie extends Admin {
  static iconID = 340;


  static name = "Ollie";
  static description = "Moves can cover 2 spaces and jump tile gaps";
  static unicode = "U+1F6F9";
  static color = "rgb(147, 182, 190)";
  static rarity = 4;
  constructor() {
    super(Ollie.name, Ollie.description, Ollie.unicode, Ollie.color, 7, Ollie.rarity, 'player', 'other')
  }
  //handle in board
}

class Triangle extends Admin {
  static iconID = 299;


  static name = "Edge Case";
  static description = "Your programs can move diagonally";
  static unicode = "U+1F4D0";//TRIANGULAR RULER, U+1F4D0 , move diagonally? change range calculation?
  static color = "rgb(18, 122, 219)";
  static rarity = 3;
  constructor() {
    super(Triangle.name, Triangle.description, Triangle.unicode, Triangle.color, 6, Triangle.rarity, 'player', 'other')
  }
  //handle in board
}

class Juggler extends Admin {
  static iconID = 305;
  static name = "Juggler";
  static description = "If your first loaded program is different to the previous round's first, +1 to all its stats";//store multiple ids?
  static unicode = "U+1F939";
  static color = "#000000ff";
  static rarity = 3;
  constructor() {
    super(Juggler.name, Juggler.description, Juggler.unicode, Juggler.color, 7, Juggler.rarity, 'playerAndGame', 'onPlacement')
  }
  private firstId: string = '';
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    let placedBps = [];
    for (const bp of player.programs) {
      if (bp.isPlaced) placedBps.push(bp.id)
    };
    if (placedBps.length <= 1 && this.firstId !== id) {
      const idx = activePieces.findIndex(p => p.id === id);
      activePieces[idx].addModifier({ maxSize: 1, moves: 1, range: 1, attack: 1, defence: 1 })
      activePieces[idx].movesRemaining += 1;
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      this.firstId = id;
    }
  }
}

class Ice extends Admin {
  static iconID = 382;
  static name = "Thaw";
  static description = "Freezes all programs on the first turn of a round, then unfreezes them every turn after";
  static unicode = "U+1F9CA";
  static color = "rgb(186, 255, 246)";
  static rarity = 5;
  constructor() {
    super(Ice.name, Ice.description, Ice.unicode, Ice.color, 10, Ice.rarity, 'gameState', 'onTurnEnd')
  }
  private count = 0;
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.count += 1;
    for (const piece of activePieces) {
      if (piece.name !== 'Spawn') {
        if (this.count <= 1 && !piece.immunities.frozen) {
          piece.statuses.frozen = true
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
        } else {
          piece.statuses.frozen = false;
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
        }
      }
    };
  }
  onRoundEnd() {
    this.count = 0;
  }
}

// CRICKET BAT AND BALL, U+1F3CF, Howzat! take a piece off with 1 tile left? broom does this already
class Howzat extends Admin {
  static iconID = 337;


  static name = "Howzat!";
  static description = "Clears all enemies with <= 2 size and 0 defence on the end of your turn";
  static unicode = "U+1F3CF";
  static color = "rgb(95, 158, 70)";
  static rarity = 4;
  constructor() {
    super(Howzat.name, Howzat.description, Howzat.unicode, Howzat.color, 11, Howzat.rarity, 'gameState', 'onTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (let index = 0; index < activePieces.length; index++) {
      const p = activePieces[index];
      if (p.team === 'enemy' && p.tiles.length <= 2 && p.defenceRemaining === 0) {
        activePieces[index].removeCallback?.(activePieces[index])
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }
  }
}

export class Cherries extends Admin {
  static iconID = 368;
  static name = "Jackpot";
  static description = "Unplaced programs of the same base type in your inventory add their stats and immunities to the loaded program";
  static unicode = "U+1F352";
  static color = "rgb(0, 0, 0)";
  static rarity = 5;
  constructor() {
    super(Cherries.name, Cherries.description, Cherries.unicode, Cherries.color, 10, Cherries.rarity, 'playerAndGame', 'onPlacement')
  }
  async apply({ id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    const idx = activePieces.findIndex(p => p.id === id);
    const matchingBps: PieceBlueprint[] = [];
    for (const bp of player.programs) {
      if ((bp.name === activePieces[idx].name) && !bp.isPlaced) matchingBps.push(bp)
    };
    for (const bp of matchingBps) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      activePieces[idx].addModifier({ maxSize: bp.maxSize, moves: bp.moves, range: bp.range, attack: bp.attack, defence: bp.defence });
      activePieces[idx].immunities = { ...activePieces[idx], ...bp.immunities };
    };
  }
}

class Coin extends Admin {//exclude from charmed?
  static iconID = 263;
  static name = "Coin Toss";
  static description = "50% chance for +1 damage multiplyer on attacking";
  static unicode = "U+1FA99";
  static color = "#eb0909";
  static rarity = 2;
  constructor() {
    super(Coin.name, Coin.description, Coin.unicode, Coin.color, 5, Coin.rarity, 'gameState', 'onDealDamage')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    if (Math.random() < 0.5) {
      const idx = activePieces.findIndex(p => p.id === id);
      activePieces[idx].damageMult += 1;
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
    }
  }
}

class Monarch extends Admin {
  static iconID = 373;
  static name = "Monarch";
  static description = "Charm a random enemy at the start of a round";
  static unicode = "U+1F98B";
  static color = "rgb(0, 0, 0)";
  static rarity = 5;
  constructor() {
    super(Monarch.name, Monarch.description, Monarch.unicode, Monarch.color, 9, Monarch.rarity, 'gameState', 'onRoundStart')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    const enemyPieces = activePieces.filter(p => (p.team === 'enemy'));
    const randomEnemy = enemyPieces[Math.floor(Math.random() * enemyPieces.length)];
    if (randomEnemy && !randomEnemy.immunities.charmed) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      randomEnemy.statuses.charmed = true;
    }
  }
}

class Tempura extends Admin {
  static iconID = 252;


  static name = "Tempura";
  static description = "-1 max size, +1 defence";
  static unicode = "U+1F364";
  static color = "rgb(224, 41, 215)";
  static rarity = 1;
  constructor() {
    super(Tempura.name, Tempura.description, Tempura.unicode, Tempura.color, 3, Tempura.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ defence: 1 })
    activePieces[idx].addModifier({ maxSize: -1 })
  }
}

class BlackBelt extends Admin {
  static iconID = 353;


  static name = "Black Belt";
  static description = "Your programs with an action remaining when attacked will retaliate with their own attack, and disarm the attacker";
  static unicode = "U+1F94B";
  static color = "rgb(0, 0, 0)";
  static rarity = 5;
  constructor() {
    super(BlackBelt.name, BlackBelt.description, BlackBelt.unicode, BlackBelt.color, 9, BlackBelt.rarity, 'gameState', 'onReceiveDamage')
  }
  /*async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (let index = 0; index < activePieces.length; index++) {
      const p = activePieces[index];
      if (p.team === 'player' && p.name !== 'Spawn' && p.actions >= 1) {
        p.willRetaliate = true;
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    }*/
  async apply({ id, activePieces, piece }: { id: string, activePieces: Piece[], piece?: Piece }) {
    if (!piece || piece.actions === 0) return;
    const attackerIdx = activePieces.findIndex(p => p.id === id);
    if (attackerIdx === -1) return;
    const attacker = activePieces[attackerIdx];
    attacker.takeDamage(piece.getStat('attack'));
    if (!attacker.immunities.disarmed) {
      attacker.statuses.disarmed = true;
    }
  }
}

class Bell extends Admin {
  static iconID = 379;
  static name = "Saved by the Bell";
  static description = "Freezes any programs attacking yours when there is only 1 player program in a node";
  static unicode = "U+1F514";
  static color = "rgb(5, 6, 53)";
  static rarity = 4;
  constructor() {
    super(Bell.name, Bell.description, Bell.unicode, Bell.color, 8, Bell.rarity, 'gameState', 'onReceiveDamage')
  }

  async apply({ id: id, activePieces }: { id: string, activePieces: Piece[] }) {
    const dealer = activePieces.find(p => p.id === id);
    // Guard clause: if dealer doesn't exist or is already frozen, exit early
    if (!dealer || dealer.statuses.frozen || dealer.immunities.frozen) return;
    // Only filter if we actually need to check the win/trigger condition
    const playerPieces = activePieces.filter(p => p.team === 'player');
    if (playerPieces.length === 1) {// && dealer.team !== 'player' || dealer.statuses.charmed...
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      dealer.statuses.frozen = true;
      dealer.movesRemaining = 0;
    }
  }
}

//onPieceDestruction gain money
class Violin extends Admin {
  static iconID = 284;
  static name = "Violin";
  static description = "Gain $3 on destruction of your programs if they match one in your inventory (summons do not count)";//0 defence?
  static unicode = "U+1F3BB";
  static color = "rgb(68, 0, 77)";
  static rarity = 2;
  constructor() {
    super(Violin.name, Violin.description, Violin.unicode, Violin.color, 3, Violin.rarity, 'playerAndGame', 'onPieceDestruction')
  }
  async apply({ player, piece }: { activePieces?: Piece[], player: Player, piece?: Piece }) {
    if (!piece) return;
    const idbp = player.programs.findIndex(bp => bp.id === piece.id);
    if (idbp !== -1 && piece.team === 'player' && piece.name !== 'Spawn') {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.money += 3;
    }
  }
}

// LUGGAGE, U+1F9F3 Carry on
class Luggage extends Admin {
  static iconID = 295;


  static name = "Carry On";
  static description = "+1 memory each time a boss is cleared";
  static unicode = "U+1F9F3";
  static color = "#b6d9f9";
  static rarity = 3;
  constructor() {
    super(Luggage.name, Luggage.description, Luggage.unicode, Luggage.color, 5, Luggage.rarity, 'player', 'onRoundEnd')
  }

  //noRoundend
  async apply({ player }: { player: Player }) {
    if (player.mapProgress >= 2) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.memory += 1;
    }
  }
  /*
  remove({ player }: { player: Player }) {//might not work without other type
    player.memory -= player.difficulty;
  }
  */
}

class Reinforcement extends Admin {
  static iconID = 247;


  static name = "Reinforcement";
  static description = "+1 max size, +1 defence, -1 moves";
  static unicode = "U+1F529";
  static color = "rgb(41, 126, 224)";
  static rarity = 1;
  constructor() {
    super(Reinforcement.name, Reinforcement.description, Reinforcement.unicode, Reinforcement.color, 4, Reinforcement.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ defence: 1 })
    activePieces[idx].addModifier({ maxSize: +1 })
    activePieces[idx].addModifier({ moves: -1 })
  }
}

class Chime extends Admin {
  static iconID = 254;


  static name = "Wind Chime";
  static description = "Enemies that have moved lose -1 defence for 1 turn";
  static unicode = "U+1F390";
  static color = "rgb(19, 45, 161)";
  static rarity = 1;
  constructor() {
    super(Chime.name, Chime.description, Chime.unicode, Chime.color, 3, Chime.rarity, 'gameState', 'onEnemyTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.hasMoved) {//(p.team === 'enemy' && p.movesRemaining < p.getStat('moves')) {
        p.addTempModifier({ defence: -1 });
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
      }
    };
  }
}

class Fuel extends Admin {
  static iconID = 336;


  static name = "Gassed";
  static description = "Player programs get an extra 1 moves remaining on the start of every turn.";
  static unicode = "U+26FD";
  static color = "rgb(185, 250, 255)";
  static rarity = 4;
  constructor() {
    super(Fuel.name, Fuel.description, Fuel.unicode, Fuel.color, 6, Fuel.rarity, 'gameState', 'onTurnStart')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.team === 'player' && p.name !== 'Spawn') {
        p.movesRemaining += 1;
      }
    };
  }
}

class Briefcase extends Admin {
  static iconID = 260;
  static name = "Bribe";
  static description = "If possible, spends $5 to lower the defences of all enemy progams by 1 at the start of a round";
  static unicode = "U+1F4BC";
  static color = "rgb(131, 131, 131)";
  static rarity = 2;
  constructor() {
    super(Briefcase.name, Briefcase.description, Briefcase.unicode, Briefcase.color, 5, Briefcase.rarity, 'playerAndGame', 'onRoundStart')
  }

  async apply({ id: _id, activePieces, player }: { id: string, activePieces: Piece[], player: Player }) {
    if (player.effectiveMoney >= 5) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      for (const p of activePieces) {
        if (p.team === 'enemy') {
          p.addModifier({ defence: -1 })//enemy pieces only?
        }
      }
      player.spend(5);
    }
  }
}
//150
class Mail extends Admin {
  static iconID = 280;


  static name = "Subscription";
  static description = "If you have room, spends $2 to receive a mystery box after every round won";
  static unicode = "U+1F4EB";
  static color = "rgb(106, 218, 132)";
  static rarity = 2;
  constructor() {
    super(Mail.name, Mail.description, Mail.unicode, Mail.color, 2, Mail.rarity, 'player', 'onRoundEnd')
  }

  async apply({ player }: { player: Player }) {
    if (player.effectiveMoney >= 2 && (player.freeMemory >= 1 || player.hasAdmin('Schoolbag') && player.freeMemory >= 0.5)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.spend(2);
      const gift = new Box;
      player.items.push(gift);
    }
  }
}
class Christmas extends Admin {
  static iconID = 317;


  static name = "St. Nick";
  static description = "Gives you a gift box containing a random program after every boss defeated";
  static unicode = "U+1F385";
  static color = "rgb(26, 95, 0)";
  static rarity = 3;
  constructor() {
    super(Christmas.name, Christmas.description, Christmas.unicode, Christmas.color, 5, Christmas.rarity, 'player', 'onRoundEnd')
  }

  async apply({ player }: { player: Player }) {
    if (player.mapProgress >= 2 && (player.freeMemory >= 1 || player.hasAdmin('Schoolbag') && player.freeMemory >= 0.5)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const gift = new Gift;
      player.addItem(gift);
    }
  }
}
class Butler extends Admin {
  static iconID = 329;


  static name = "Butler";
  static description = "Brings you food after every boss defeated";//boss defeated?
  static unicode = "U+1F935";
  static color = "rgb(27, 27, 27)";
  static rarity = 4;
  constructor() {
    super(Butler.name, Butler.description, Butler.unicode, Butler.color, 8, Butler.rarity, 'player', 'onRoundEnd')
  }

  async apply({ player }: { player: Player }) {
    if (player.mapProgress >= 2 && (player.freeMemory >= 1 || player.hasAdmin('Schoolbag') && player.freeMemory >= 0.5)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const gift = pickWeightedRandomItem(upgradeItems, player);
      player.addItem(gift);
    }
  }
}
//CHAIN reaction onPieceDestruction deal damage around head like bowling but deal +1 damage each time? //revised: onDealDamage, deal 1 damage to each adjacent enemy, any destroyed permanently add +1 damage to the next ";// Destroying a program deals 1 damage to each enemy adjacent to it's head, +1 damage each time this is triggered."// Resets to 1 each round.";//or enemy's attack???
export class Chain extends Admin {
  static iconID = 296;
  static name = "Chain Reaction";
  static description = "On attacking, deal an extra 1 damage to each adjacent enemy, any destroyed permanently add +1 damage to the next trigger.";// Destroying a program deals 1 damage to each enemy adjacent to it's head, +1 damage each time this is triggered."// Resets to 1 each round.";//or enemy's attack???
  static unicode = "U+26D3";//U+1F517
  static color = "rgb(247, 222, 162)";
  static rarity = 3;
  constructor() {
    super(Chain.name, Chain.description, Chain.unicode, Chain.color, 4, Chain.rarity, 'gameState', 'onDealDamage');//'onPieceDestruction')
  }
  private count = 0;
  /*async apply({ id: _id, activePieces, piece }: { id: string; activePieces: Piece[], piece?: Piece }) {
    if (!piece) return;
    const enemies = activePieces.filter(p => p.team === 'enemy');

    for (const enemy of enemies) {
      const isAdjacent = piece.tiles.some(st =>
        enemy.tiles.some(tt =>
          Math.abs(st.x - tt.x) + Math.abs(st.y - tt.y) === 1)
      );
      if (!isAdjacent) continue;
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 250);
      await enemy.takeDamage(1 + this.count);
    }
    this.count++
  }*/
  async apply({ id: _id, activePieces, piece }: { id: string; activePieces: Piece[], piece?: Piece }) {
    if (!piece) return;
    //const idx = activePieces.findIndex(p => p.id === id);
    //const dealer = activePieces[idx];
    const enemies = activePieces.filter(p => p.team === 'enemy');

    let increaseAmt = 0;
    //for (const piece of activePieces) {
    for (const enemy of enemies) {
      const isAdjacent = piece.tiles.some(st =>
        enemy.tiles.some(tt =>
          Math.abs(st.x - tt.x) + Math.abs(st.y - tt.y) === 1)
      );
      if (!isAdjacent || enemy.id === piece.id) continue;
      if (enemy.tiles.length + enemy.defenceRemaining <= this.count) {
        increaseAmt += 1;
      }
      enemy.takeDamage(this.count);
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 250);
    }
    this.count += increaseAmt;
  }
}
class Nose extends Admin {
  static iconID = 282;
  static name = "Traffic Sniffer";
  static description = "Hidden enemies that move are unhidden";
  static unicode = "U+1F443";
  static color = "rgb(94, 117, 100)";
  static rarity = 2;
  constructor() {
    super(Nose.name, Nose.description, Nose.unicode, Nose.color, 2, Nose.rarity, 'gameState', 'onEnemyTurnEnd')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.team === 'enemy' && p.hasMoved) { //p.movesRemaining < p.getStat('moves')) {
        //if (!p.immunities.exposed) {
        p.statuses.hidden = false;
        //p.statuses.exposed = true;
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        //}
      }
    };
  }
}
//"U+269A" wings immune to traps
class Wings extends Admin {
  static iconID = 286;
  static name = "Wings";
  static description = "Your programs are immune to traps";//and move over gaps?
  static unicode = "U+1FABD";
  static color = "rgb(136, 227, 255)";
  static rarity = 2;
  constructor() {
    super(Wings.name, Wings.description, Wings.unicode, Wings.color, 3, Wings.rarity, 'player', 'other')
  }
  async apply({ player: _player }: { player: Player }) {
  }
}

class Glasses extends Admin {
  static iconID = 232;
  static name = "Glasses";
  static description = "Your programs get +1 range, and -1 attack on load";
  static unicode = "U+1F453";
  static color = "rgb(231, 181, 88)";
  static rarity = 1;
  constructor() {
    super(Glasses.name, Glasses.description, Glasses.unicode, Glasses.color, 2, Glasses.rarity, 'gameState', 'onPlacement')
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ range: 1 })
    activePieces[idx].addModifier({ attack: -1 })
  }
}
class Salt extends Admin {
  static iconID = 346;


  static name = "Salty";
  static description = "All your programs get +1 to all stats when you lose a round";
  static unicode = "U+1F9C2";
  static color = "rgb(143, 36, 4)";
  static rarity = 4;
  constructor() {
    super(Salt.name, Salt.description, Salt.unicode, Salt.color, 2, Salt.rarity, 'player', 'onRoundLoss')
  }
  async apply({ player }: { player: Player }) {
    for (const bp of player.programs) {
      this.upgradeBlueprint(bp, { maxSize: 1, moves: 1, range: 1, attack: 1, defence: 1 });
    }
  }
}

class Baseball extends Admin {
  static iconID = 380;
  static name = "Strike Out";
  static description = "Enemies that fail to damage your programs 3 times are removed";
  static unicode = "U+26BE";
  static color = "rgb(36, 255, 138)";
  static rarity = 5;
  constructor() {
    super(Baseball.name, Baseball.description, Baseball.unicode, Baseball.color, 7, Baseball.rarity, 'gameState', 'onReceiveDamage')//pieces?
  }
  //on receive damage
  private candidates: Record<string, number> = {};
  async apply({ id, activePieces, piece }: { id: string, activePieces: Piece[], piece?: Piece }) {
    if (!piece) return;
    // 1. Find the attacker piece
    const attackerIdx = activePieces.findIndex(p => p.id === id);
    if (attackerIdx === -1) return;

    const attacker = activePieces[attackerIdx];

    // 2. Only track if an ENEMY fails to damage a PLAYER program
    if (attacker.team !== 'enemy' || piece.team !== 'player') return;

    // 3. Logic for "Failing to damage": 
    // This usually means the receiver's HP/Size didn't decrease (blocked by defence)
    // Adjust this condition based on your specific 'takeDamage' implementation
    const wasDamageBlocked = piece.defenceRemaining >= 0;

    if (wasDamageBlocked) {
      // Increment strikes
      this.candidates[id] = (this.candidates[id] || 0) + 1;

      // 4. Check for Strike Out (3 strikes)
      if (this.candidates[id] >= 3) {
        this.isTriggering = true;
        setTimeout(() => this.isTriggering = false, 500);
        // Remove the enemy
        activePieces[attackerIdx].removeCallback?.(activePieces[attackerIdx])
        // Clean up tracking for this specific ID
        delete this.candidates[id];
      }
    }
  }

  // Reset strikes at the end of the round if that is your intended balance
  onRoundEnd() {
    this.candidates = {};
  }
}
//SELFIE, U+1F933 use action on self for a temp defence?
class Selfie extends Admin {
  static iconID = 347;
  static name = "Selfie";
  static description = "Programs that attack themselves gain +1 attack";
  static unicode = "U+1F933";
  static color = "rgb(36, 255, 138)";
  static rarity = 4;//lower
  constructor() {
    super(Selfie.name, Selfie.description, Selfie.unicode, Selfie.color, 7, Selfie.rarity, 'gameState', 'onReceiveDamage')//pieces?
  }
  async apply({ id, activePieces: _activePieces, piece }: { id: string, activePieces: Piece[], piece?: Piece }) {
    if (piece && id === piece.id) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      piece.addModifier({ attack: 1 })
    }
  }
}
////fleur de lis U+269C scout, lay traps?


//2 all require damage receiver

class Daisy extends Admin {
  static iconID = 360;
  static name = "Daisy Chain";
  static description = "Attacks also damage enemy programs next to the damage receiver";//effect all programs??
  static unicode = "U+1F33C";
  static color = "rgb(27, 230, 245)";
  static rarity = 5;
  constructor() {
    super(Daisy.name, Daisy.description, Daisy.unicode, Daisy.color, 7, Daisy.rarity, 'gameState', 'onDealDamage')
  }
  //on turn end
  async apply({ id: id, activePieces, piece }: { id: string; activePieces: Piece[], piece?: Piece }) {
    if (!piece) return;
    const idx = activePieces.findIndex(p => p.id === id);
    const dealer = activePieces[idx];
    const enemies = activePieces.filter(p => p.team === 'enemy');

    //for (const piece of activePieces) {
    for (const enemy of enemies) {
      const isAdjacent = piece.tiles.some(st =>
        enemy.tiles.some(tt =>
          Math.abs(st.x - tt.x) + Math.abs(st.y - tt.y) === 1)
      );
      if (!isAdjacent || enemy.id === piece.id) continue;
      enemy.takeDamage(dealer.getStat('attack'));
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 250);
    }
  }
}

class Meditation extends Admin {
  static iconID = 371;
  static name = "Meditation";
  static description = "Your non-hidden programs that don't move temoprarily gain the zen status";// to all stats on the end of your turn";
  static unicode = "U+1F9D8";
  static color = "rgb(145, 247, 254)";
  static rarity = 5;
  constructor() {
    super(Meditation.name, Meditation.description, Meditation.unicode, Meditation.color, 6, Meditation.rarity, 'gameState', 'onTurnEnd')
    //private count for shop reference?
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const piece of activePieces) {
      if (piece.team === 'player' && piece.name !== 'Spawn' && !piece.statuses.hidden) {
        if (!piece.hasMoved) {//(piece.movesRemaining === piece.getStat('moves')) {
          piece.statuses.zen = true;
          this.isTriggering = true;
          setTimeout(() => this.isTriggering = false, 500);
        }/* else {
          piece.statuses.zen = false;
        }*/
      }
    };
  }
}

class Drunk extends Admin {
  static iconID = 308;
  static name = "Mean Drunk";
  static description = "Your pieces gain +1 attack, and +0.5 damage mult on load. But are also confused.";
  static unicode = "U+1F943";
  static color = "rgb(166, 9, 9)";
  static rarity = 3;
  constructor() {
    super(Drunk.name, Drunk.description, Drunk.unicode, Drunk.color, 6, Drunk.rarity, 'gameState', 'onPlacement')
  }

  //on placement/after hydration
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ attack: 1 });
    activePieces[idx].damageMult += 0.5;//enemy pieces only?  
    if (!activePieces[idx].immunities.confused) {
      activePieces[idx].statuses.confused = true;
    }
  }
}

export class StoneAge extends Admin {
  static iconID = 315;
  static name = "Stone Age";
  static description = "Fixes all programs' range to 1 on the start of every turn after the first";
  static unicode = "U+1FAA8";
  static color = "rgb(103, 124, 131)";
  static rarity = 3;
  constructor() {
    super(StoneAge.name, StoneAge.description, StoneAge.unicode, StoneAge.color, 6, StoneAge.rarity, 'gameState', 'onTurnStart')
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const piece of activePieces) {
      const effectiveRangeMinusOne = piece.getStat('range') - 1;
      piece.addModifier({ range: -effectiveRangeMinusOne })
    };
  }
}

class Huzzah extends Admin {
  static iconID = 294;
  static name = "Huzzah";
  static description = "Gain a pinata with a random admin inside after beating a boss";
  static unicode = "U+1F37E";
  static color = "rgb(77, 1, 74)";
  static rarity = 3;
  constructor() {
    super(Huzzah.name, Huzzah.description, Huzzah.unicode, Huzzah.color, 3, Huzzah.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    if (player.mapProgress >= 2 && (player.freeMemory >= 1 || player.hasAdmin('Schoolbag') && player.freeMemory >= 0.5)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const pinata = new Pinata;
      player.items.push(pinata);
    }
  }
}

class Lefty extends Admin {
  static iconID = 385;
  static name = "Left Hand Path";
  static description = "Your programs gain +1 attack every non boss node your enter that equals your current security level";// too easy, make right hand instead
  static unicode = "U+1FAF2";//"U+1FAF8";
  static color = "rgb(150, 30, 0)";
  static rarity = 6;
  constructor() {
    super(Lefty.name, Lefty.description, Lefty.unicode, Lefty.color, 10, Lefty.rarity, 'player', 'onRoundStart')
  }
  async apply({ player }: { player: Player }) {
    if (player.mapProgress < 2 && (player.extraDifficulty === 0)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      for (const bp of player.programs) {
        this.upgradeBlueprint(bp, { attack: 1 });
      }
    }
  }
}

class Righty extends Admin {
  static iconID = 390;
  static name = "Right Hand Path";
  static description = "Your programs gain +1 defence for every node your enter that has a higher security level than your own";// too easy, make right hand instead
  static unicode = "U+1FAF1";//"U+1FAF7";//"U+1F91A";
  static color = "rgb(11, 0, 71)";
  static rarity = 6;
  constructor() {
    super(Righty.name, Righty.description, Righty.unicode, Righty.color, 9, Righty.rarity, 'player', 'onRoundStart')
  }
  async apply({ player }: { player: Player }) {
    if (player.mapProgress < 2 && (player.extraDifficulty !== 0)) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      for (const bp of player.programs) {
        this.upgradeBlueprint(bp, { defence: 1 });
      }
    }
  }
}

//New Admins:

export class Booty extends Admin {
  static iconID = 354;
  static name = "Booty";
  static description = "Earn an extra $6 at the end of a round";
  static unicode = "U+1FA8E";
  static color = "rgb(85, 193, 255)";
  static rarity = 5;
  constructor() {
    super(Booty.name, Booty.description, Booty.unicode, Booty.color, 7, Booty.rarity, 'player', 'onRoundEnd')
  }
  async apply({ player }: { player: Player }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    player.addRoundReward(Booty.name, 6, 'reward');
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

//PROBING CANE, U+1F9AF (rarity 2) //onTurnEnd Trigger traps within 1 range of all your pieces early on the end of your turn.
export class Cane extends Admin {
  static iconID = 225;
  static name = "Cane";
  static description = "Unhides enemies and triggers all enemy traps within 1 range of your programs' heads on the end of your turn";
  static unicode = "U+1F9AF";
  static color = "rgba(235, 235, 235, 1)";
  static rarity = 1;
  constructor() {
    super(Cane.name, Cane.description, Cane.unicode, Cane.color, 3, Cane.rarity, 'gameState', 'onTurnEnd');
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    const trapsToTrigger = new Set<Piece>();
    for (const p of activePieces) {
      if (p.team === 'player') {
        for (const enemy of activePieces) {
          if (enemy.team === 'enemy') {
            const isAdjacent = enemy.tiles.some(tt =>
              Math.abs(p.headPosition.x - tt.x) + Math.abs(p.headPosition.y - tt.y) <= 1
            )
            //p.tiles.some(st =>//change to headposition
            //);
            if (isAdjacent) {
              enemy.statuses.hidden = false;
              if (enemy.targetType === 'trapPiece') {
                trapsToTrigger.add(enemy);
              }
            }
          }
        }
      }
    }

    if (trapsToTrigger.size > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      for (const trap of trapsToTrigger) {
        await trap.triggerTrap();
      }
    }
  }
}

//Bassline, U+1F4FE (rarity 4) //other Your stats cannot go below 1. changes addmodifier fnc in pieces
export class Bassline extends Admin {
  static iconID = 323;
  static name = "Bassline";
  static description = "Sets all your programs stats that are 0 to 1 after the enemy's turn."
  static unicode = "U+1F4FE";
  static color = "rgba(54, 54, 54, 1)";
  static rarity = 4;
  constructor() {
    super(Bassline.name, Bassline.description, Bassline.unicode, Bassline.color, 3, Bassline.rarity, 'gameState', 'onEnemyTurnEnd');
  }
  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    this.isTriggering = true;
    setTimeout(() => this.isTriggering = false, 500);
    for (const p of activePieces) {
      if (p.team === 'player') {
        if (p.getStat('maxSize') === 0) p.addModifier({ maxSize: 1 });
        if (p.getStat('moves') === 0) p.addModifier({ moves: 1 });
        if (p.getStat('range') === 0) p.addModifier({ range: 1 });
        if (p.getStat('attack') === 0) p.addModifier({ attack: 1 });
        if (p.getStat('defence') === 0) p.addModifier({ defence: 1 });
      }
    }
  }
}

//Silly, U+1F921 (rarity 6) //onRoundEnd Makes a copy of items but compressed on the end of a round. Allow compressed on items, but when not admins they effect memory instead of adminslots
export class Silly extends Admin {
  static iconID = 392;
  static name = "Silly";
  static description = "Creates a compressed copy of a random item in your inventory at the end of a round";
  static unicode = "U+1F921";
  static color = "rgba(187, 43, 163, 1)";
  static rarity = 6;
  constructor() {
    super(Silly.name, Silly.description, Silly.unicode, Silly.color, 3, Silly.rarity, 'player', 'onRoundEnd');
  }
  async apply({ player }: { player: Player }) {
    if (player.items.length > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      const randomItem = player.items[Math.floor(Math.random() * player.items.length)];
      const ItemClass = Object.getPrototypeOf(randomItem).constructor;
      const newItem = new ItemClass();
      newItem.compressed = true;
      player.items.push(newItem);
    }
  }
}

//Collector
//Common programs and items can no longer appear in the shop or from items, and 
export class Collector extends Admin {
  static iconID = 265;
  static name = "Collector";
  static description = "Unloaded variant programs each give $1 at the end of a round (or $3 for Gold, and $5 for Holographic)";
  static unicode = "U+1F5BC";//painting
  static color = "rgba(245, 245, 245, 1)";
  static rarity = 2;//1?
  constructor() {
    super(Collector.name, Collector.description, Collector.unicode, Collector.color, 5, Collector.rarity, 'player', 'onRoundEnd');
  }
  async apply({ player }: { player: Player }) {
    let total = 0;
    for (const bp of player.programs) {
      if (!bp.isPlaced && bp.variantName) {
        if (bp.variantName === 'Gold') {
          total += 3;
        } else if (bp.variantName === 'Holographic') {
          total += 5;
        } else {
          total += 1;
        }
      }
    }
    if (total > 0) {
      this.isTriggering = true;
      setTimeout(() => this.isTriggering = false, 500);
      player.addRoundReward(Collector.name, total, 'reward');
      await new Promise(resolve => setTimeout(resolve, 350));
    }
  }
}

export class Djembe extends Admin {
  static iconID = 351;
  static name = "War Drum";
  static description = "All player programs gain +1 attack and +1 moves on load";
  static unicode = "U+1FA98";//djembe LONG DRUM,
  static color = "rgb(111, 32, 8)";
  static rarity = 4;
  constructor() {
    super(Djembe.name, Djembe.description, Djembe.unicode, Djembe.color, 3, Djembe.rarity, 'gameState', 'onPlacement');
  }
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    activePieces[idx].addModifier({ attack: 1 });
    activePieces[idx].addModifier({ moves: 1 });
  }
}
/*
//Surfer, U+1F3C4 (rarity 2) //onReceiveDamage Your pieces move into a space for free(no moves expended) after taking damage (even defensive)

export class Splash extends Admin {
  static name = "Splash Damage";
  static description = "Damage dealt by your programs also applies to tiles adjacent to the target";//change to coord adjacency, need coord instead of id
  static unicode = "U+1FADF"; //SPLASHING SWEAT SYMBOL, U+1F4A6
  static color = "rgb(31, 5, 125)";
  static rarity = 4;
  constructor() {
    super(Splash.name, Splash.description, Splash.unicode, Splash.color, 10, Splash.rarity, 'gameState', 'onDealDamage')
  }
  //to handle here, onDealDamage would need coord of target
  async apply({ id, activePieces }: { id: string, activePieces: Piece[] }) {
    const idx = activePieces.findIndex(p => p.id === id);
    //activePieces[idx].takeDamage(activePieces[idx].getStat('attack'));
    const targetTile = activePieces[idx].headPosition
    const adjacent : Coordinate[] = [
      {x: targetTile.x+1, y: targetTile.y },
      {x: targetTile.x-1, y: targetTile.y },
      {x: targetTile.x, y: targetTile.y+1 },
      {x: targetTile.x, y: targetTile.y-1 }
    ];
    for (const piece of activePieces) {
      //if(piece.id === id || piece.team === 'player') return;//skip the receiver?
      const isAdjacent = piece.tiles.some(t =>
        adjacent.some(c => c.x === t.x && c.y === t.y)
      );
      if (isAdjacent) {
        piece.takeDamage(activePieces[idx].getStat('attack'));
      }
    };
  }
}
  */

export class Clippy extends Admin {
  static iconID = 227;
  static name = "Clippy";
  static description = "Provides tutorial hints";
  static unicode = "U+1F4CE";
  static color = "rgb(154, 216, 231)";
  static rarity = 1;
  constructor() {
    super(Clippy.name, Clippy.description, Clippy.unicode, Clippy.color, 2, Clippy.rarity, 'player', 'other')
  }
  //handle in player
}

export const allAdmins = [Bank, Bucket, Candle, Cane, Cheese, Clippy, Smoker, Compass, CreditCard, Glasses, Harvest, Heartbreaker, Hermit, Knot, Newspaper, Miner, Nest, Notepad, OffRoader, Parachute, Piggy, Rainbow, Protein, Punching, Reinforcement, Schoolbag, Seed, Slots, Sprinkler, Tempura, Sneakers, Chime, AdminMap, Abacus, Aesculapius, Appraisal, Balloon, Bone, Bouquet, Briefcase, Bubble, Cactus, Coin, Purse, Collector, Convenience, Crystal, FireEngine, Heart, Dice, Joker, Clover, Microscope, Pickup, Putter, Relay, Rune, Scarf, Stiletto, Mail, Bowling, Nose, Bipolar, Violin, Vitamins, Wings, Barber, Ace, AirSupport, Broom, Camp, Huzzah, Luggage, Chain, Communism, Department, Triangle, FakeID, Wine, HedgeFund, Jammer, Keygen, Roger, Juggler, Ladder, Loot, Drunk, Puzzle, Razor, Sled, Shades, Spoon, Pants, StoneAge, Stonks, Christmas, Telescope, Toolbox, Tracker, Ambulance, Bassline, BionicArm, BionicLeg, Crash, Blood, DartBoard, Butler, Chivalry, Dove, Evergreen, Discount, Fountain, Feather, Fuel, Howzat, Liberty, Lightbulb, Ollie, Palette, Pazzaz, PetriDish, Pong, Prayer, Wheel, Salt, Bell, Selfie, Taoism, Crown, Variety, Volatile, Djembe, Artic, Backdoor, BlackBelt, Booty, Lungs, Chemistry, Toilet, Copier, Daisy, Diamond, Disco, Hamsa, Skyscraper, Hermes, Cards, Inheritance, Cherries, LLM, Lotus, Brain, Meditation, Meteor, Monarch, Onion, PeaPod, Teddy, RollerBlades, Baseball, Ice, Ballet, Bath, Lefty, Minerva, Needle, Pi, Osiris, Righty, Ring, Silly, School, Umbrella, Dharma];
console.log('admins length: ', allAdmins.length)
let adminLogs = {
  rarity1: 0,
  rarity2: 0,
  rarity3: 0,
  rarity4: 0,
  rarity5: 0,
  rarity6: 0
}
/*
 | 'onPlacement'
  | 'onTurnEnd'
  | 'onRoundStart'
  | 'onRoundEnd'
  | 'onDealDamage' we get dealer, add piece id of receiver?
  | 'onReceiveDamage' we get dealer, add piece id of receiver?
  | 'onPieceDestruction'
  | 'other';
*/
allAdmins.forEach(admin => {
  if (admin.rarity === 1) adminLogs.rarity1 += 1;
  if (admin.rarity === 2) adminLogs.rarity2 += 1;
  if (admin.rarity === 3) adminLogs.rarity3 += 1;
  if (admin.rarity === 4) adminLogs.rarity4 += 1;
  if (admin.rarity === 5) adminLogs.rarity5 += 1;
  if (admin.rarity === 6) adminLogs.rarity6 += 1;
});
console.log("Admins of rarity 1: ", adminLogs.rarity1)
console.log("Admins of rarity 2: ", adminLogs.rarity2)
console.log("Admins of rarity 3: ", adminLogs.rarity3)
console.log("Admins of rarity 4: ", adminLogs.rarity4)
console.log("Admins of rarity 5: ", adminLogs.rarity5)
console.log("Admins of rarity 6: ", adminLogs.rarity6)

//make some candidates to remove
//CRUTCH, U+1FA7C +1 moves for programs not at their max size, immune to being disarmed
//CLAPPER BOARD, U+1F3AC Disarms enemies when a round starts, making them take no actions on their first turn
// U+1F3C4 surfing Kali Yuga - like butter for friendlies
//Swish, U+1F3C0 - range of 3+ gets +3 attack
//Boots, U+1F462 +1 moves, +1 max size, +1 attack, -1 def
//JEANS, U+1F456 all hidden nodes are compilers - cost gets more expensive each time //gene hybrids appear in shop
// U+1F5D1 WASTEBASKET - Recycle bin

// MOUNT FUJI, U+1F5FB
//U+1F4FB RADIO
//TULIP, U+1F337 pair with bubble, some kind of effect based off money???

// challenge nodes?
//DESERT, U+1F3DC
//DERELICT HOUSE BUILDING, U+1F3DA

//EGYPTIAN HIEROGLYPH L004, U+131A7 Plague of locusts, remove all body tiles from enemies at start of round
//SNOWBOARDER, U+1F3C2
//TEACUP WITHOUT HANDLE, U+1F375 calm down, removes enraged from enemies

//SEE-NO-EVIL MONKEY, U+1F648 -1 range
/*class MonkeySee extends Admin {
  static name = "See No Evil";
  static description = "Lower's the range of all enemy progams by 1 at the start of a round";
  static unicode = "U+1F648";
  static color = "#020072ff";
  static rarity = 5;
  constructor() {
    super(MonkeySee.name, MonkeySee.description, MonkeySeeunicode, MonkeySee.color, 8, MonkeySee.rarity, 'gameState', 'onRoundStart')
  }

  async apply({ id: _id, activePieces }: { id: string, activePieces: Piece[] }) {
    for (const p of activePieces) {
      if (p.team === 'enemy') {
        p.addModifier({ defence: -1 })//enemy pieces only?
      }
    }
  }
}*/
//HEAR-NO-EVIL MONKEY, U+1F649 -1 moves
//SPEAK-NO-EVIL MONKEY, U+1F64A -1 attack/actions?

// ROUNDED SYMBOL FOR CAI, U+1F265 wealth + rand money admin?
// ROUNDED SYMBOL FOR FU, U+1F260 luck + clovers?
//ROUNDED SYMBOL FOR LU, U+1F261 prosperity +  mystery boxes/pandoras
//ROUNDED SYMBOL FOR SHOU, U+1F262 logevity + max size
//ROUNDED SYMBOL FOR XI, U+1F263 happiness + gifts

//MEDIUM WHITE CIRCLE, U+26AA Pearl
//TOOTH, U+1F9B7
//HINDU TEMPLE, U+1F6D5 polytheism
//KAABA, U+1F54B move in a circle
//CANDY, U+1F36C
//PINCHED FINGERS, U+1F90C
// FISH CAKE WITH SWIRL DESIGN, U+1F365

//Helm Symbol ⎈ U+2388
// ♱ U+2671
// benzene ring ⏣
//۩ U+06E9 Arabic Place of Sajdah. Prayer
// U+16B9 rune P
//rune bloodborne  U+16C9

//SOCKS, U+1F9E6
// BILLED CAP, U+1F9E2
//PEANUTS, U+1F95C
//⛱️
//🀄
//🤍

//GAMER  VIDEO GAME, U+1F3AE
//Arevakhach LEFT-FACING ARMENIAN ETERNITY SIGN, U+58E
//RIGHT-FACING ARMENIAN ETERNITY SIGN, U+58D
// SAXOPHONE, U+1F3B7 + moves
//PINE DECORATION, U+1F38D
//SEAT, U+1F4BA Recliner
//CHAIR, U+1FA91
//HAIR PICK, U+1FAAE
// COFFIN, U+26B0
//GOAL NET, U+1F945
// CELTIC CROSS, U+1F548

//complicated edits...
//ROUND PUSHPIN, U+1F4CD trap's heads are marked with pin, doesn't reveal them though

//AEGEAN NUMBER ONE THOUSAND, U+10122 hit markers
//MUSICAL SYMBOL GLISSANDO UP, U+1D1B1, stairs

//blood tax nerf to only attacking own pieces? overkills? or jolly roger?
// HOSPITAL, U+1F3E5
//MOUNTAIN BICYCLIST, U+1F6B5

//SYMBOL FOR SALT OF ANTIMONY, U+1F72D sceptre
//LINK SYMBOL, U+1F517
// PUSHPIN, U+1F4CC
//WAVING BLACK FLAG, U+1F3F4

//ANKH, U+2625

// AUTOMATED TELLER MACHINE, U+1F3E7

//stag
// LINEAR B IDEOGRAM B104 DEER, U+10082

//horse
//LINEAR B IDEOGRAM B105 EQUID, U+10083

//WHITE-FEATHERED RIGHTWARDS ARROW, U+27B3

//FUNERAL URN, U+26B1

// HIGH VOLTAGE SIGN, U+26A1

//HORSE RACING, U+1F3C7

// SPARKLES, U+2728

//crosshair
//POSITION INDICATOR, U+2316

//EGYPTIAN HIEROGLYPH D009, U+1307F //eye on stilts

//fly
// EGYPTIAN HIEROGLYPH L003, U+131A6

//TAKEOUT BOX, U+1F961
//U+1F913 NERD FACE
//frog //EGYPTIAN HIEROGLYPH I007, U+1318F
//U+1FAA7 PLACARD