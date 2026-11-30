<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MiniMap from "./MiniMap.vue";
import MotherboardDecor, { type ObstacleBox } from "./MotherboardDecor.vue";
import { Admin } from "../AdminPrograms";
import { Item, Box, Genie, Gift, Pinata, Pandora, Voucher, Jar, Update2, Update3, Floppy, Life, Cake, Wand, Hourglass, Dupe } from "../Items";
import { allBosses } from "../Bosses";
import { reapplyTutorialTooltips, showTutorialTip } from "../tutorial";
import { Player } from "../Player";
import type { WorldMap, WorldNode } from "../worldBuilder";
import type { Company, Level, PieceBlueprint, SkipReward } from "../types";
import { allPieces } from "../Pieces";
import { allAdmins } from "../AdminPrograms";
import { companies, shopCompany, bossCompany, playerCompany } from "../companies";
import { sector0Levels } from "../campaignLevels/sector0Lvls.ts";
import { sector1Levels } from "../campaignLevels/sector1Lvls.ts";
import { sector2Levels } from "../campaignLevels/sector2Lvls.ts";
import { sector3Levels } from "../campaignLevels/sector3Lvls.ts";
import { sector4Levels } from "../campaignLevels/sector4Lvls.ts";
import { sector5Levels } from "../campaignLevels/sector5Lvls.ts";
import { sector6Levels } from "../campaignLevels/sector6Lvls.ts";

import { makeBlueprint, pickWeightedRandom, pickWeightedRandomItem, getSpriteStyle } from "../helperFunctions";
import BlueprintView from "./BlueprintView.vue";
import ItemView from "./ItemView.vue";
import BlueprintController from "./BlueprintController.vue";
import { StorageManager } from "../StorageManager";
import { Random } from "../Random";
import FormattedDescription from "./FormattedDescription.vue";
import type { Coordinate } from "../types";

const props = defineProps<{
    player: Player;
    cssclass: 'visible' | 'collapsed';
    staticWorld: WorldMap; 
    clearedNodes: string[]; 
}>();

const emit = defineEmits<{
    (e: "selectLevel", level: Level, company: Company, difficultyMod: number, reward: number, playerSpawns?: Coordinate[], nodeId?: string): void;
    (e: "previewLevel", level: Level, company: Company): void;
    (e: "openShop", node: WorldNode): void;
    (e: "openDisabledShop"): void;
    (e: "openAltar"): void;
    (e: "openDuplicator"): void;
    (e: "openWorkbench"): void;
    (e: "openCompiler"): void;
    (e: "addBoss", admin: Admin): void;
    (e: "incrementProgress"): void;
    (e: "clearNode", nodeId: string): void;
    (e: "mapEvent", eventStr: string): void;
}>();

const worldNodes = computed(() => Object.values(props.staticWorld.nodes));
const clearedSet = computed(() => {
    const set = new Set(props.clearedNodes);
    if (props.staticWorld.startNode) {
        set.add(props.staticWorld.startNode);
    }
    return set;
});

const selectedPreviewNode = ref<WorldNode | null>(null);
const lastInteractedMapEvent = ref<string | null>(null);

watch(lastInteractedMapEvent, (val) => {
    if (val) emit('mapEvent', val);
});

function isNodeCleared(nodeId: string): boolean {
    return clearedSet.value.has(nodeId);
}

const reachableNodes = computed(() => {
    const reachable = new Set<string>();
    for (const clearedId of clearedSet.value) {
        reachable.add(clearedId);
        const node = props.staticWorld.nodes[clearedId];
        if (node) {
            for (const nextId of node.next) {
                reachable.add(nextId);
            }
        }
    }
    return reachable;
});

function canClick(node: WorldNode): boolean {
    if (!reachableNodes.value.has(node.id)) return false;
    
    if (isNodeCleared(node.id)) {
        if (node.type === 'shop') return true;
        return false;
    }
    
    return true;
}

function trySelect(node: WorldNode) {
    if (node.type === 'shop') {
        if (!canClick(node)) {
            if (props.player.hasAdmin('Crystal Ball')) {
                selectedPreviewNode.value = node;
                return;
            } else {
                return;
            }
        }
    } else if (node.type === 'level' || node.type === 'boss') {
        if (!canClick(node) && !props.player.hasAdmin('World Map') && !props.player.hasAdmin('Crystal Ball')) return;
    } else {
        if (!canClick(node) && !props.player.hasAdmin('World Map')) return;
    }

    selectedPreviewNode.value = node;
    lastInteractedMapEvent.value = `preview:${node.id}`;
    if (props.player.hasAdmin('Clippy')) {
        reapplyTutorialTooltips(200);
    }
}

function canSkip(node: WorldNode) {
    if (node.type === 'shop') return false;
    if (props.player.hasAdmin('Leg Up') && (node.type !== 'boss')) {
        return true;
    }
    if (props.player.hasAdmin('Golden Ticket') && !(node.type === 'boss')) {
        if (props.player.effectiveMoney >= 5) {
            return true;
        } else return false;
    } else return false;
}

function skipNode(node: WorldNode) {
    selectedPreviewNode.value = null;
    lastInteractedMapEvent.value = `skip:${node.id}`;
    emit('clearNode', node.id);
    if (!props.player.hasAdmin('Leg Up')) {
        props.player.spend(5)
    }
    emit('incrementProgress');
}

function previewNode(node: WorldNode) {
    selectedPreviewNode.value = null;
    if (node.type === 'shop') {
        emit('openDisabledShop');
    } else if (node.level) {
        const comp = getNodeCompany(node) || (node.type === 'boss' ? bossCompany : playerCompany);
        emit('previewLevel', node.level, comp);
    }
}

function enterNode(node: WorldNode) {
    const isReachable = canClick(node);
    if (!isReachable) return;
    selectedPreviewNode.value = null;
    lastInteractedMapEvent.value = `enter:${node.id}`;
    
    if (node.type === 'shop') {
        emit('clearNode', node.id);
        emit('openShop', node);
    } else if (node.type === 'sacrificial altar') {
        emit('openAltar');
        emit('clearNode', node.id);
    } else if (node.type === 'duplicator') {
        emit('openDuplicator');
        emit('clearNode', node.id);
    } else if (node.type === 'workbench') {
        emit('openWorkbench');
        emit('clearNode', node.id);
    } else if (node.type === 'hybrid compiler') {
        emit('openCompiler');
        emit('clearNode', node.id);
    } else if (node.type === 'boss') {
        const BossClass = allBosses.find(b => b.name === node.bossName);
        if (BossClass) {
            emit("addBoss", new BossClass());
        }
        if (node.level) {
            const comp = getNodeCompany(node) || bossCompany;
            emit("selectLevel", node.level, comp, node.difficultyMod, (node.reward + props.player.bonusReward), undefined, node.id);
        }
    } else if (node.level) {
        showTutorialTip('board');
        const comp = getNodeCompany(node) || playerCompany;
        emit("selectLevel", node.level, comp, node.difficultyMod, (node.reward + props.player.bonusReward), undefined, node.id);
    }
}

// Hydrate the static map and generate skip rewards synchronously before initial render
const allCompanyOptions = [shopCompany, bossCompany, playerCompany, ...companies];
const allGameLevels = [...sector0Levels, ...sector1Levels, ...sector2Levels, ...sector3Levels, ...sector4Levels, ...sector5Levels, ...sector6Levels];

function parseSkipReward(contents: string): SkipReward | undefined {
    const piece = allPieces.find(p => p.name === contents);
    if (piece) {
        return { kind: 'blueprint', value: makeBlueprint(piece) };
    }
    const adminClass = allAdmins.find(a => a.name === contents);
    if (adminClass) {
        return { kind: 'admin', value: new adminClass() };
    }
    const allItems = [Voucher, Box, Gift, Jar, Pinata, Cake, Wand, Dupe, Genie, Pandora, Floppy, Update2, Update3, Hourglass, Life];
    const ItemClass = allItems.find(i => new i().name === contents);
    if (ItemClass) {
        return { kind: 'item', value: new ItemClass() };
    }
    return undefined;
}

function generateSkipReward(): SkipReward {
    const roll = Random.next();
    if (roll < 0.4) {
        const random = pickWeightedRandom(allPieces, props.player)
        return {
            kind: 'blueprint',
            value: makeBlueprint(random.class, random.variant ?? undefined)
        }
    }
    if (roll < 0.7) {
        return {
            kind: "admin",
            value: pickWeightedRandomItem(allAdmins, props.player),
        };
    }
    return {
        kind: "item",
        value: pickWeightedRandomItem([Voucher, Box, Gift, Jar, Pinata, Cake, Wand, Dupe, Genie, Pandora, Floppy, Update2, Update3, Hourglass, Life], props.player),
    };
}

function hydrateWorld(worldMap?: WorldMap) {
    if (!worldMap || !worldMap.nodes) return;
    for (const node of Object.values(worldMap.nodes)) {
        const rawNode = node as any;
        if (rawNode.company && typeof rawNode.company === 'string') {
            node.company = allCompanyOptions.find(c => c.name === rawNode.company) || node.company;
        }
        if (rawNode.levelName) {
            const found = allGameLevels.find(l => l.name === rawNode.levelName);
            node.level = found ? JSON.parse(JSON.stringify(found)) : undefined;
        }

        if (node.type === 'skip' && !node.skipReward) {
            if (rawNode.skipContents) {
                node.skipReward = parseSkipReward(rawNode.skipContents) || generateSkipReward();
            } else {
                node.skipReward = generateSkipReward();
            }
        }
    }
}

watch(() => props.staticWorld, (newWorld) => {
    if (newWorld) {
        hydrateWorld(newWorld);
    }
}, { immediate: true, flush: 'sync' });

function getNodeCompany(node?: WorldNode | null): Company | undefined {
    if (!node || !node.company) return undefined;
    if (typeof node.company === 'object') return node.company;
    return allCompanyOptions.find(c => c.name === (node.company as unknown as string));
}

const canReroll = ref<boolean>(true);
function rerollSkipReward(node: WorldNode) {
    node.skipReward = generateSkipReward();
    canReroll.value = false;
}

function takeSkipReward(node: WorldNode) {
    if (!node.skipReward) return;
    switch (node.skipReward.kind) {
        case "blueprint":
            props.player.addProgram(node.skipReward.value);
            StorageManager.unlockPiece(node.skipReward.value.name);
            StorageManager.recordUsage('programs', node.skipReward.value.name);
            break;
        case "admin":
            props.player.addAdmin(node.skipReward.value);
            StorageManager.unlockAdmin(node.skipReward.value.name);
            StorageManager.recordUsage('admins', node.skipReward.value.name);
            if (node.skipReward.value.triggerType === 'other' && node.skipReward.value.targetType === 'player') {
                node.skipReward.value.apply({ player: props.player });
            }
            break;
        case "item":
            props.player.addItem(node.skipReward.value);
            StorageManager.unlockItem(node.skipReward.value.name);
            StorageManager.recordUsage('items', node.skipReward.value.name);
            break;
    }
    
    // Clear reward to prevent retaking
    node.skipReward = undefined;
    emit('clearNode', node.id);
    selectedPreviewNode.value = null;
    canReroll.value = true;
    emit('incrementProgress');
    if (props.player.hasAdmin('Clippy')) {
        reapplyTutorialTooltips(200);
    }
}

const skipTarget = ref<PieceBlueprint | Item | null>(null);
function checkTargetMatch(target: SkipReward) {
    return target.value === skipTarget.value;
}
function select(target: SkipReward) {
    skipTarget.value = target.value;
}
function deselect() {
    skipTarget.value = null;
}

function displayIcon(node: WorldNode) {
    if (node.type === 'skip' && node.skipReward && !isNodeCleared(node.id)) {
        return String.fromCodePoint(
            parseInt(node.skipReward.value.unicode.replace('U+', ''), 16), 0xFE0F
        );
    }
    switch (node.type) {
        case "start": return String.fromCodePoint(parseInt(props.player.osunicode.replace('U+', ''), 16), 0xFE0F);
        case "shop": return "🛒";
        case "sacrificial altar": return String.fromCodePoint(parseInt("U+1FAA6".replace('U+', ''), 16), 0xFE0F);
        case "duplicator": return String.fromCodePoint(parseInt("U+1F46F".replace('U+', ''), 16), 0xFE0F);
        case "workbench": return String.fromCodePoint(parseInt("U+2699".replace('U+', ''), 16), 0xFE0F);
        case "hybrid compiler": return String.fromCodePoint(parseInt("U+1F9EC".replace('U+', ''), 16), 0xFE0F);
        case "level": {
            const comp = getNodeCompany(node);
            return comp?.unicode ? String.fromCodePoint(parseInt(comp.unicode.replace('U+', ''), 16), 0xFE0F) : "";
        }
        case "boss": {
             const BossClass = allBosses.find(b => b.name === node.bossName);
             if (BossClass) {
                 const bossInstance = new BossClass();
                 return String.fromCodePoint(parseInt(bossInstance.unicode.replace('U+', ''), 16), 0xFE0F);
             }
             return "?";
        }
        case "skip": return "";
    }
}

function getIconStyle(node: WorldNode, size: number = 24): Record<string, any> {
    let iconID: number | undefined;

    if (node.type === 'skip' && node.skipReward && !isNodeCleared(node.id)) {
        iconID = node.skipReward.value.iconID;
    } else if (node.type === 'level') {
        const comp = getNodeCompany(node);
        if (comp) {
            iconID = comp.iconID;
        }
    } else if (node.type === 'boss') {
        const BossClass = allBosses.find(b => b.name === node.bossName);
        if (BossClass) {
            const bossInstance = new BossClass();
            iconID = bossInstance.iconID;
        }
    } else if (node.type === 'shop'){
        iconID = 474;
    } else if(node.type === "sacrificial altar"){
        iconID = 475;
    } else if(node.type === 'duplicator'){
        iconID = 476;
    } else if(node.type === 'workbench'){
        iconID = 477;
    } else if(node.type === 'hybrid compiler'){
        iconID = 478;
    } else if (node.type === 'start') {
        iconID = props.player.iconID;
    }

    if (iconID !== undefined && iconID >= 0) {
        return {
            ...getSpriteStyle(iconID),
            width: `${size}px`,
            height: `${size}px`,
            display: 'inline-block',
            color: 'transparent'
        };
    }
    return {};
}

const mapOffsetX = computed(() => {
  let minX = Infinity;
  const nodes = props.staticWorld.nodes;
  
  Object.values(nodes).forEach(node => {
      minX = Math.min(minX, node.position.x);
  });
  
  Object.values(nodes).forEach(node => {
    node.next.forEach(nextId => {
      const target = nodes[nextId];
      if (target) {
        const c1x = node.position.x + (node.type === 'level' ? 20 : 18);
        const c1y = node.position.y + (node.type === 'level' ? 35 : 18);
        const c2x = target.position.x + (target.type === 'level' ? 20 : 18);
        const c2y = target.position.y + (target.type === 'level' ? 35 : 18);
        
        const x1 = c1x;
        const x2 = c2x;
        
        const settings = (node as any).pathOffsets && (node as any).pathOffsets[nextId] !== undefined ? (node as any).pathOffsets[nextId] : {};
        const isObj = typeof settings === 'object';
        const type = isObj ? (settings.type || 'HDVDH') : 'HDVDH';
        
        const dxRaw = x2 - x1;
        const dyRaw = c2y - c1y;
        const dsDefault = Math.min(Math.abs(dxRaw), Math.abs(dyRaw)) * 0.1;
        
        let ds1 = isObj && settings.ds1 !== undefined ? settings.ds1 : dsDefault;
        let ds2 = isObj && settings.ds2 !== undefined ? settings.ds2 : dsDefault;
        
        if (type === 'HDVDH') {
          const offsetX = isObj ? (settings.x || 0) : (typeof settings === 'number' ? settings : 0);
          const xb = x1 + dxRaw / 2 + offsetX;
          const sx1 = Math.sign(xb - x1) || 1;
          const sx2 = Math.sign(x2 - xb) || 1;
          const xa = xb - sx1 * ds1;
          const xc = xb + sx2 * ds2;
          minX = Math.min(minX, x1, xa, xb, xc, x2);
        } else {
          const offsetX1 = isObj ? (settings.x1 || 0) : 0;
          const offsetX2 = isObj ? (settings.x2 || 0) : 0;
          const x1Adj = x1 + offsetX1;
          const x2Adj = x2 + offsetX2;
          const dxTotal = x2Adj - x1Adj;
          const sx = Math.sign(dxTotal) || 1;
          const xb = x1Adj + sx * ds1;
          const xc = x2Adj - sx * ds2;
          minX = Math.min(minX, x1Adj, xb, xc, x2Adj);
        }
      }
    });
  });
  
  return minX === Infinity ? 0 : 50 - minX;
});

const mapOffsetY = computed(() => {
  let minY = Infinity;
  const nodes = props.staticWorld.nodes;
  
  Object.values(nodes).forEach(node => {
      minY = Math.min(minY, node.position.y);
  });
  
  Object.values(nodes).forEach(node => {
    node.next.forEach(nextId => {
      const target = nodes[nextId];
      if (target) {
        const c1x = node.position.x + (node.type === 'level' ? 20 : 18);
        const c1y = node.position.y + (node.type === 'level' ? 35 : 18);
        const c2x = target.position.x + (target.type === 'level' ? 20 : 18);
        const c2y = target.position.y + (target.type === 'level' ? 35 : 18);
        
        const y1 = c1y;
        const y2 = c2y;
        
        const settings = (node as any).pathOffsets && (node as any).pathOffsets[nextId] !== undefined ? (node as any).pathOffsets[nextId] : {};
        const isObj = typeof settings === 'object';
        const type = isObj ? (settings.type || 'HDVDH') : 'HDVDH';
        
        const dxRaw = c2x - c1x;
        const dyRaw = y2 - y1;
        const dsDefault = Math.min(Math.abs(dxRaw), Math.abs(dyRaw)) * 0.1;
        
        let ds1 = isObj && settings.ds1 !== undefined ? settings.ds1 : dsDefault;
        let ds2 = isObj && settings.ds2 !== undefined ? settings.ds2 : dsDefault;
        
        if (type === 'HDVDH') {
          const offsetY1 = isObj ? (settings.y1 || 0) : 0;
          const offsetY2 = isObj ? (settings.y2 || 0) : 0;
          const y1Adj = y1 + offsetY1;
          const y2Adj = y2 + offsetY2;
          const dyTotal = y2Adj - y1Adj;
          const sy = Math.sign(dyTotal) || 1;
          const yc = y1Adj + sy * ds1;
          const yd = y2Adj - sy * ds2;
          minY = Math.min(minY, y1, y1Adj, yc, yd, y2Adj, y2);
        } else {
          const offsetY = isObj ? (settings.y || 0) : (typeof settings === 'number' ? settings : 0);
          const yb = y1 + dyRaw / 2 + offsetY;
          const sy1 = Math.sign(yb - y1) || 1;
          const sy2 = Math.sign(y2 - yb) || 1;
          const ya = yb - sy1 * ds1;
          const yd = yb + sy2 * ds2;
          minY = Math.min(minY, y1, ya, yb, yd, y2);
        }
      }
    });
  });
  
  return minY === Infinity ? 0 : 20 - minY;
});

function getCenter(node: WorldNode) {
    if (node.type === 'level') return { x: node.position.x + 20 + mapOffsetX.value, y: node.position.y + 35 + mapOffsetY.value };
    return { x: node.position.x + 18 + mapOffsetX.value, y: node.position.y + 18 + mapOffsetY.value };
}

// Drawing paths exactly as in WorldEditor
const connections = computed(() => {
  const paths: { d: string, isActive: boolean, length: number }[] = [];
  const nodes = props.staticWorld.nodes;

  Object.values(nodes).forEach(node => {
    node.next.forEach(nextId => {
      const target = nodes[nextId];
      if (target) {
        const c1 = getCenter(node);
        const c2 = getCenter(target);
        const x1 = c1.x;
        const y1 = c1.y;
        const x2 = c2.x;
        const y2 = c2.y;
        
        const settings = (node as any).pathOffsets && (node as any).pathOffsets[nextId] !== undefined ? (node as any).pathOffsets[nextId] : {};
        const isObj = typeof settings === 'object';
        const type = isObj ? (settings.type || 'HDVDH') : 'HDVDH';
        
        const dxRaw = x2 - x1;
        const dyRaw = y2 - y1;
        const dsDefault = Math.min(Math.abs(dxRaw), Math.abs(dyRaw)) * 0.1;
        
        let ds1 = isObj && settings.ds1 !== undefined ? settings.ds1 : dsDefault;
        let ds2 = isObj && settings.ds2 !== undefined ? settings.ds2 : dsDefault;
        
        let d = "";
        
        if (type === 'HDVDH') {
          const offsetX = isObj ? (settings.x || 0) : (typeof settings === 'number' ? settings : 0);
          const offsetY1 = isObj ? (settings.y1 || 0) : 0;
          const offsetY2 = isObj ? (settings.y2 || 0) : 0;
          
          const y1Adj = y1 + offsetY1;
          const y2Adj = y2 + offsetY2;
          
          const dxTotal = x2 - x1;
          const dyTotal = y2Adj - y1Adj;
          const sy = Math.sign(dyTotal) || 1;
          
          const xb = x1 + dxTotal / 2 + offsetX;
          const sx1 = Math.sign(xb - x1) || 1;
          const sx2 = Math.sign(x2 - xb) || 1;
          
          const xa = xb - sx1 * ds1;
          const xc = xb + sx2 * ds2;
          const yc = y1Adj + sy * ds1;
          const yd = y2Adj - sy * ds2;
          
          const points = `${x1},${y1Adj} ${xa},${y1Adj} ${xb},${yc} ${xb},${yd} ${xc},${y2Adj} ${x2},${y2Adj}`;
          d = "M " + points.replace(/ /g, " L ");
        } else {
          const offsetY = isObj ? (settings.y || 0) : 0;
          const offsetX1 = isObj ? (settings.x1 || 0) : 0;
          const offsetX2 = isObj ? (settings.x2 || 0) : 0;
          
          const x1Adj = x1 + offsetX1;
          const x2Adj = x2 + offsetX2;
          
          const dxTotal = x2Adj - x1Adj;
          const sx = Math.sign(dxTotal) || 1;
          
          const yb = y1 + (y2 - y1) / 2 + offsetY;
          const sy1 = Math.sign(yb - y1) || 1;
          const sy2 = Math.sign(y2 - yb) || 1;
          
          const ya = yb - sy1 * ds1;
          const yd = yb + sy2 * ds2;
          const xb = x1Adj + sx * ds1;
          const xc = x2Adj - sx * ds2;
          
          const points = `${x1Adj},${y1} ${x1Adj},${ya} ${xb},${yb} ${xc},${yb} ${x2Adj},${yd} ${x2Adj},${y2}`;
          d = "M " + points.replace(/ /g, " L ");
        }
        
        // Active if source is cleared and target is reachable or cleared
        const isActive = isNodeCleared(node.id) && (reachableNodes.value.has(nextId));
        
        // calculate approximate length for animation
        const pts = d.substring(2).split(" L ").map(p => {
             const [px, py] = p.split(',').map(Number);
             return {x: px, y: py};
        });
        let length = 0;
        for(let i=0; i<pts.length-1; i++){
             length += Math.hypot(pts[i+1].x - pts[i].x, pts[i+1].y - pts[i].y);
        }
        
        paths.push({
            d,
            isActive,
            length
        });
      }
    });
  });
  return paths;
});

const decorObstacles = computed<ObstacleBox[]>(() => {
  const boxes: ObstacleBox[] = [];
  const ox = mapOffsetX.value;
  const oy = mapOffsetY.value;
  for (const node of worldNodes.value) {
    const x = node.position.x + ox;
    const y = node.position.y + oy;
    let w = 42;
    let h = 32;
    if (node.type === 'boss') {
      w = 72;
      h = 72;
    } else if (node.type === 'level') {
      w = 40;
      h = 70;
    } else if (node.type === 'start') {
      w = 36;
      h = 36;
    }
    boxes.push({ x, y, w, h });
  }
  return boxes;
});

const decorSeed = computed(() => {
  return Object.keys(props.staticWorld?.nodes || {}).join('_') || 'campaign-pcb';
});

const expandedBossInfo = ref<Record<string, boolean>>({});
function toggleBossInfo(e: Event, nodeId: string) {
    e.stopPropagation();
    expandedBossInfo.value[nodeId] = !expandedBossInfo.value[nodeId];
}
function getBossInstance(bossName?: string) {
    if (!bossName) return null;
    const BossClass = allBosses.find(b => b.name === bossName);
    return BossClass ? new BossClass() : null;
}

const mapContainer = ref<HTMLDivElement | null>(null);
let isDraggingMap = false;
let startXMap = 0;
let startYMap = 0;

function handleMapMouseDown(e: MouseEvent) {
  if (e.button !== 0) return;
  if ((e.target as HTMLElement).closest('.node') || (e.target as HTMLElement).closest('.btns') || (e.target as HTMLElement).closest('button')) {
    return;
  }
  isDraggingMap = true;
  startXMap = e.pageX + (mapContainer.value?.scrollLeft ?? 0);
  startYMap = e.pageY + (mapContainer.value?.scrollTop ?? 0);
}

function handleMapMouseMove(e: MouseEvent) {
  if (!isDraggingMap || !mapContainer.value) return;
  e.preventDefault();
  const x = startXMap - e.pageX;
  const y = startYMap - e.pageY;
  mapContainer.value.scrollLeft = x;
  mapContainer.value.scrollTop = y;
}

function handleMapMouseUpOrLeave() {
  isDraggingMap = false;
}

</script>

<template>
    <div class="container world-map" :class="props.cssclass" ref="mapContainer"
        @mousedown="handleMapMouseDown"
        @mousemove="handleMapMouseMove"
        @mouseup="handleMapMouseUpOrLeave"
        @mouseleave="handleMapMouseUpOrLeave">
        <div id='campaign-node-map' class="node-map">
            <MotherboardDecor
                :obstacles="decorObstacles"
                :paths="connections"
                :seed="decorSeed"
                :minWidth="680"
                :minHeight="680"
            />
            <!-- Nodes -->
            <div v-for="node in worldNodes" :key="node.id" :id="node.id" class="node " :class="{
                clickable: canClick(node),
                current: isNodeCleared(node.id) && node.type !== 'start',
                visible: true,
                bossNode: node.type === 'boss',
                startNode: node.type === 'start',
                shopNode: node.type === 'shop',
                skipNode: node.type === 'skip',
                levelNode: node.type === 'level',
                visited: isNodeCleared(node.id) && node.type !== 'start' && node.type !== 'shop'
            }" :style="{
                left: (node.position.x + mapOffsetX) + 'px',
                top: (node.position.y + mapOffsetY) + 'px',
                backgroundColor: node.type === 'level' && getNodeCompany(node) ? getNodeCompany(node)!.tileColor : undefined,
                borderColor: node.type === 'level' && getNodeCompany(node) ? getNodeCompany(node)!.edgeColor : undefined
            }" @click="trySelect(node)">
                <div class="pins">
                    <div class="pins-top"></div>
                    <div class="pins-bottom"></div>
                    <div class="pins-left"></div>
                    <div class="pins-right"></div>
                </div>
                <div class="node-inner">
                    <div class="node-inner-content" :style="node.type === 'boss' ? { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', width: '100%', height: '100%' } : {}">
                        <template v-if="node.type !== 'boss'">
                            <div v-if="!isNodeCleared(node.id) && node.type == 'level'" class='text-gold'>
                                ${{ node.reward }}
                            </div>
                            <div class="icon" :style="getIconStyle(node, 24)">
                                <template v-if="!getIconStyle(node).backgroundImage">
                                    {{ displayIcon(node) }}
                                </template>
                            </div>
                            <div v-if="!isNodeCleared(node.id) && node.type == 'level'">
                                {{ String.fromCodePoint(parseInt("U+1F512".replace('U+', ''), 16), 0xFE0F) }}{{
                                    node.difficultyMod + player.difficulty }}
                            </div>
                        </template>
                        <template v-else>
                            <div class="boss-left" style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 50%;">
                                <div class='text-gold' style="font-size: 14px;">
                                    ${{ node.reward }}
                                </div>
                                <div class="icon" :style="{...getSpriteStyle(getNodeCompany(node)?.iconID ?? 0), width: '24px', height: '24px', display: 'inline-block', color: 'transparent'}">
                                    <template v-if="!(getSpriteStyle(getNodeCompany(node)?.iconID ?? 0).backgroundImage)">
                                        {{ getNodeCompany(node)?.unicode ? String.fromCodePoint(parseInt(getNodeCompany(node)!.unicode.replace('U+', ''), 16), 0xFE0F) : '' }}
                                    </template>
                                </div>
                                <div style="font-size: 14px;">
                                    {{ String.fromCodePoint(parseInt("U+1F512".replace('U+', ''), 16), 0xFE0F) }}{{
                                        node.difficultyMod + player.difficulty }}
                                </div>
                            </div>
                            <div class="boss-right" style="display: flex; align-items: center; justify-content: center; width: 50%; position: relative; height: 90%;">
                                <div class="icon" :style="getIconStyle(node, 24)">
                                    <template v-if="!getIconStyle(node).backgroundImage">
                                        {{ displayIcon(node) }}
                                    </template>
                                </div>

                                <div class="boss-info-toggle" @click="toggleBossInfo($event, node.id)"
                                     style="position: absolute; bottom: 0; width: 16px; height: 16px; border-radius: 50%; background: #444; border: 1px solid white; color: white; display: flex; align-items: center; justify-content: center; font-size: 12px; cursor: pointer; z-index: 10;">
                                     ?
                                </div>

                                <div v-if="expandedBossInfo[node.id]" class="boss-info">
                                    <strong>{{ node.bossName }}:</strong>
                                    <span>
                                        <FormattedDescription :description="getBossInstance(node.bossName)?.description || ''" />
                                    </span>
                                </div>
                            </div>
                        </template>
                    </div>
                </div>
            </div>
            
            <svg class="map-lines" style="position: absolute; inset: 0; width: max(100vw, 3000px); height: max(100vh, 3000px); pointer-events: none;">
                <g v-for="(path, i) in connections" :key="i">
                    <path :d="path.d" fill="none" :stroke="path.isActive ? '#34ffff' : '#9CC954'"
                        stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                    <path v-if="path.isActive" :d="path.d" fill="none" stroke="white"
                        stroke-width="3" stroke-linecap="round" stroke-linejoin="round"
                        :stroke-dasharray="`20 ${path.length + 20}`"
                        :style="{
                            '--dash-offset-to': `-${path.length + 20}px`,
                            animationDuration: `${(path.length + 20) / 170}s`
                        }"
                        class="active-band" />
                </g>
            </svg>
        </div>

        <!-- Preview modal -->
        <div v-if="selectedPreviewNode" :id="'preview-modal-' + selectedPreviewNode.id" :class="`preview-modal ${getNodeCompany(selectedPreviewNode)?.abbr || ''}`"
            :style="selectedPreviewNode.type !== 'boss' && selectedPreviewNode.type === 'level' && getNodeCompany(selectedPreviewNode) ? { backgroundColor: `${getNodeCompany(selectedPreviewNode)!.tileColor}`, border: `2px solid ${getNodeCompany(selectedPreviewNode)!.edgeColor}` } : {}">
            <h3>{{ selectedPreviewNode.type === 'skip' ? 'REWARD' : selectedPreviewNode.type.toUpperCase() }}</h3>
            
            <h6 v-if="selectedPreviewNode.type === 'workbench'">Tinker with up to 5 of a program's stats</h6>
            <h6 v-if="selectedPreviewNode.type === 'sacrificial altar'">Sacrifice a program for x3 it's sell value</h6>
            <h6 v-if="selectedPreviewNode.type === 'duplicator'">Copy one of your programs (must have room)</h6>
            <h6 v-if="selectedPreviewNode.type === 'hybrid compiler'">Combine two programs stats into one. Keep the primary's special move.</h6>
            <h6 v-if="selectedPreviewNode.type === 'skip'">(Must have room)</h6>
            
            <h4 v-if="selectedPreviewNode.type !== 'boss' && selectedPreviewNode.type === 'level' && getNodeCompany(selectedPreviewNode)">{{ getNodeCompany(selectedPreviewNode)!.name }}</h4>
            <div v-if="selectedPreviewNode.type !== 'boss' && selectedPreviewNode.type === 'level'" :style="getIconStyle(selectedPreviewNode, 32)">
                <template v-if="!getIconStyle(selectedPreviewNode).backgroundImage && getNodeCompany(selectedPreviewNode)?.unicode">
                    {{ String.fromCodePoint(parseInt(getNodeCompany(selectedPreviewNode)!.unicode.replace('U+', ''), 16), 0xFE0F) }}
                </template>
            </div>
            
            <h5 v-if="selectedPreviewNode.type === 'boss' || selectedPreviewNode.type === 'level'">Security Level 🔒: {{ player.difficulty + selectedPreviewNode.difficultyMod }}</h5>
            <h5 v-if="selectedPreviewNode.type === 'boss' || selectedPreviewNode.type === 'level'" class="text-gold">Reward: ${{ selectedPreviewNode.reward }}</h5>
            
            <MiniMap v-if="selectedPreviewNode && selectedPreviewNode.level && getNodeCompany(selectedPreviewNode)" :level="selectedPreviewNode.level" :company="getNodeCompany(selectedPreviewNode)!" />
            
            <template v-if="selectedPreviewNode?.type === 'skip'">
                <BlueprintView v-if="selectedPreviewNode.skipReward?.kind === 'blueprint'"
                    :blueprint="selectedPreviewNode.skipReward.value" :tileSize="70" cssclass="skipReward"
                    @select="select(selectedPreviewNode.skipReward)" @deselect="deselect" />
                <BlueprintController v-if="selectedPreviewNode.skipReward?.kind === 'blueprint'"
                    :piece="selectedPreviewNode.skipReward.value" mode="skipReward" :canBuy="false"
                    :defaultPosition="{ x: 0, y: 0 }" @select="select(selectedPreviewNode.skipReward)"
                    @close="deselect" />

                <ItemView v-if="selectedPreviewNode.skipReward?.kind === 'admin'" type="admin"
                    :item="selectedPreviewNode.skipReward.value" :tileSize="70" :canBuy="false" cssclass="shop"
                    :showController="checkTargetMatch(selectedPreviewNode.skipReward)"
                    @select="select(selectedPreviewNode.skipReward)" @deselect="deselect" />

                <ItemView v-if="selectedPreviewNode.skipReward?.kind === 'item'" type="consumable"
                    :item="selectedPreviewNode.skipReward.value" :tileSize="70" :canBuy="false" cssclass="shop"
                    :showController="checkTargetMatch(selectedPreviewNode.skipReward)"
                    @select="select(selectedPreviewNode.skipReward)" @deselect="deselect" />
            </template>
            
            <div class="btns">
                <button id="accept-blueprint-button"
                    v-if="selectedPreviewNode?.type === 'skip' && (selectedPreviewNode.skipReward?.kind === 'blueprint' || selectedPreviewNode.skipReward?.kind === 'item')"
                    :disabled="!player.hasMemorySpace" @click="takeSkipReward(selectedPreviewNode)">
                    Accept Reward
                </button>
                <button
                    v-if="selectedPreviewNode?.type === 'skip' && (selectedPreviewNode.skipReward?.kind === 'admin')"
                    :disabled="!player.hasAdminSpace" @click="takeSkipReward(selectedPreviewNode)">
                    Accept Reward
                </button>
                <button v-if="selectedPreviewNode?.type === 'skip' && player.hasAdmin('High Roller') && !selectedPreviewNode.skipReward"
                    :disabled="!canReroll" @click="rerollSkipReward(selectedPreviewNode)">
                    Reroll
                </button>
                
                <button id="enterNodeButton"
                    v-if="selectedPreviewNode && selectedPreviewNode?.type !== 'skip'"
                    :disabled="!canClick(selectedPreviewNode)"
                    @click="enterNode(selectedPreviewNode)">Enter</button>
                <button v-if="selectedPreviewNode && player.hasAdmin('Crystal Ball') && ((selectedPreviewNode.type === 'shop' && !canClick(selectedPreviewNode)) || ((selectedPreviewNode.type === 'level' || selectedPreviewNode.type === 'boss') && !isNodeCleared(selectedPreviewNode.id)))"
                    @click="previewNode(selectedPreviewNode)">Preview</button>
                
                <button v-if="selectedPreviewNode" @click="selectedPreviewNode = null">Close</button>
                <button v-if="canSkip(selectedPreviewNode)" @click="skipNode(selectedPreviewNode)">Skip <span
                        v-if="!props.player.hasAdmin('Leg Up')">$5</span></button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.world-map {
    font-family: 'Courier New', Courier, monospace;
    background-color: transparent;
    box-shadow: none;
    z-index: 3;
    display: flex;
    justify-content: center;
    align-items: center;
}

.node-map {
    position: relative;
    width: 100%;
    height: 100%;
}

@keyframes moveBand {
    from {
        stroke-dashoffset: 0;
    }
    to {
        stroke-dashoffset: var(--dash-offset-to);
    }
}

.active-band {
    animation: moveBand linear infinite;
}

.map-lines {
    z-index: -2;
}

.node {
    position: absolute;
    width: 42px;
    height: 32px;
    opacity: 0.4;
}

.levelNode {
    width: 40px;
    height: 70px;
    font-size: 14px;
}

.bossNode {
    width: 72px;
    height: 72px;
}

.startNode {
    width: 36px;
    height: 36px;
}

.node-inner {
    text-align: center;
    height: 100%;
    background: #141414;
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    user-select: none;
}

.bossNode,
.shopNode {
    border-left: none;
    border-right: none;
}

.bossNode.node-inner {
    width: 100%;
    height: 100%;
}

.pins {
    position: absolute;
    z-index: -1;
    width: 80%;
    height: 80%;
}

.pins-left,
.pins-right,
.pins-bottom,
.pins-top {
    position: absolute;
    width: 100%;
    height: 100%;
}

.pins-top {
    left: 10%;
    top: -10%;
    border-top: 3px dashed white;
}

.pins-left {
    top: 10%;
    left: -10%;
}

.pins-bottom {
    left: 10%;
    top: 22%;
    border-bottom: 3px dashed white;
}

.pins-right {
    left: 26%;
    top: 10%;
}

.levelNode .pins-top {
    display: none;
}

.levelNode .pins-bottom {
    display: none;
}

.levelNode .pins-left {
    border-left: 3px dashed white;
}

.levelNode .pins-right {
    border-right: 3px dashed white;
}

.bossNode .pins-left,
.bossNode .pins-right,
.bossNode .pins-top,
.bossNode .pins-bottom,
.startNode .pins-left,
.startNode .pins-right,
.startNode .pins-top,
.startNode .pins-bottom {
    top: 4%;
    border-top: 2px dotted white;
    border-bottom: 2px dotted white;
    border-right: 2px dotted white;
    border-left: 2px dotted white;
}

.bossNode .pins-top{
    left: 10%;
    top: -3%;
}
.startNode .pins-top {
    left: 4%;
    top: -9%;
}

.bossNode .pins-bottom{
    top: 24%;
}
.startNode .pins-bottom {
    top: 20%;
}

.bossNode .pins-right{
    top: 10%;
    left: 24%;
}
.startNode .pins-right {
    left: 20%;
}
.bossNode .pins-left{
    top: 10%;
    left: -3%;
}

.node.clickable {
    opacity: 1;
    cursor: pointer;
    border-color: yellow;
}

.preview-modal.ZEN .text-gold {
    color: #864800;
}

.preview-modal {
    font-family: 'Courier New', Courier, monospace;
    position: absolute;
    left: 10%;
    top: 16%;
    width: 80%;
    height: auto;
    background: rgba(20, 20, 20, 0.95);
    padding: 16px;
    border: 2px solid #444;
    border-radius: 10px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.85);
    color: white;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    z-index: 999;
}

.preview-modal h3 {
    margin: 0 0 0.35rem 0;
    text-shadow: 0 0 8px rgba(47, 197, 235, 0.45);
}

h5 {
    margin: 0.2rem;
}

.preview-modal.WFG {
    color: rgb(52, 12, 51);
}

.preview-modal.ZEN {
    color: rgb(16, 16, 16);
}

.btns {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.5rem;
}

.btns button {
    font-family: 'Courier New', Courier, monospace;
    font-weight: bold;
    background-color: #222;
    border: 2px solid #444;
    color: white;
    padding: 0.45rem 1rem;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
}

.btns button:hover:not(:disabled) {
    background-color: #333;
    border-color: #2fc5eb;
    color: #2fc5eb;
    transform: scale(1.04);
}

.btns button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.boss-info,
.company-info {
    position: absolute;
    background-color: #111;
    font-size: 14px;
    opacity: 1;
    width: 100px;
    left: 120%;
    border: 1px solid white;
    border-radius: 5px;
    padding: 0.2rem;
}

.company-info {
    right: 100%;
    left: -65px;
    width: 50px;
    text-align: center;
    top: 0;
}

.boss-info,
.bossNode .company-info {
    top: -30px;
}

.boss-info {
    top: -40px;
    width: 150px;
}

.node.unrevealed {
    opacity: 0.6;
}

.node.visible {
    visibility: visible;
    opacity: 1;
}

h6 {
    margin: 0.5rem;
}

.node.visited::after {
    content: '';
    position: absolute;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.5);
    pointer-events: none;
    z-index: 5;
}

@media (max-width: 500px) {
  .world-map {
    display: block;
    overflow: auto !important;
    -webkit-overflow-scrolling: touch;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
  }

  .node-map {
    min-width: 300px;
    left: 0;
    margin: 0 auto;
  }
}
</style>
