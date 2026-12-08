<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import MiniMap from "./MiniMap.vue";
import MotherboardDecor, { type ObstacleBox } from "./MotherboardDecor.vue";
import { Admin } from "../AdminPrograms";
import { allBosses } from "../Bosses";
import { Item, Box, Genie, Gift, Pinata, Pandora, Voucher, Jar, Update2, Update3, Floppy, Life, Cake, Wand, Hourglass, Dupe, Pin, Bed } from "../Items";
import { rollBoss } from "../helperFunctions";
import { watch } from "vue";
import { reapplyTutorialTooltips } from "../tutorial";
import { Player } from "../Player";
import type { WorldMap, WorldNode } from "../worldBuilder";
import { generateWorld, getNodeRow, processSpawnPoints, adjustImportedLevelSpawns } from "../worldBuilder";
import { generateNode } from "../nodeBuilder";
import { companies, shopCompany, playerCompany } from "../companies";
import type { Company, Level, PieceBlueprint, SkipReward } from "../types";
import { level1Levels } from "../level1Levels";
import { level2Levels } from "../level2Levels";
import { level3Levels } from "../level3Levels";
import { level4Levels } from "../level4Levels";
import { level5Levels } from "../level5Levels";
import { allPieces } from "../Pieces";
import { allAdmins } from "../AdminPrograms";
import { makeBlueprint, pickWeightedRandom, pickWeightedRandomItem, getSpriteStyle } from "../helperFunctions";
import BlueprintView from "./BlueprintView.vue";
import ItemView from "./ItemView.vue";
import BlueprintController from "./BlueprintController.vue";
import { level6Levels } from "../level6Levels";
import { StorageManager } from "../StorageManager";
import { Random } from "../Random";
import FormattedDescription from "./FormattedDescription.vue";
import type { Coordinate } from "../types";

const props = defineProps<{
    player: Player;
    allLevels: Level[];
    seed: string | number;
    cssclass: 'visible' | 'collapsed';
    bosses: Admin[];
    staticWorld?: WorldMap;
}>();

const emit = defineEmits<{
    (e: "selectLevel", level: Level, company: Company, difficultyMod: number, reward: number, playerSpawns?: Coordinate[]): void;
    (e: "previewLevel", level: Level, company: Company): void;
    (e: "openShop", node: WorldNode): void;
    (e: "openDisabledShop"): void;
    (e: "openAltar"): void;
    (e: "openDuplicator"): void;
    (e: "openWorkbench"): void;
    (e: "openCompiler"): void;
    (e: "addBoss", admin: Admin): void;
    (e: "replaceBosses", admins: Admin[]): void;
    (e: "increaseDifficulty"): void;
    (e: "incrementProgress", row?: number): void;
    (e: "mapEvent", eventStr: string): void;
}>();

const levelTiers = [
    level1Levels,
    level2Levels,
    level3Levels,
    level4Levels,//add some alarm pieces
    level5Levels,
    level6Levels
]

const levelPool = computed(() => {
    if (props.player.difficulty > 6) {
        return [...level1Levels, ...level2Levels, ...level3Levels, ...level4Levels, ...level5Levels, ...level6Levels]
    }
    const tierIndex = Math.max(0, Math.min(
        props.player.difficulty - 1,
        levelTiers.length - 1
    ));
    return levelTiers[tierIndex];
});
const skipsThisLevel = ref<number>(0);

// Explicitly seed the PRNG before any map generation starts to ensure reproducibility
Random.setSeed(props.seed);

const world = ref<WorldMap>(
    props.staticWorld 
    ? props.staticWorld 
    : generateWorld(levelPool.value, props.player.difficulty, props.player.stake)
);
assignSkipRewards(world.value);

const currentNodeId = ref(world.value.startNode);
const previousNodeId = ref<string | null>(null);
const selectedPreviewNode = ref<WorldNode | null>(null);
const boss = ref<Admin>(returnNewBoss());

function returnNewBoss() {
    skipsThisLevel.value = 0;
    const bossNode = world.value?.nodes?.boss;
    if (bossNode?.bossName) {
        const BossClass = allBosses.find(b => b.name === bossNode.bossName);
        if (BossClass) return new BossClass();
    }
    return rollBoss(props.player.difficulty, props.bosses);
}
function newBoss() {
    boss.value = returnNewBoss();
}
const rerollBossCost = ref<number>(props.player.hasAdmin('Wheel of Dharma') ? 0 : 5);
function rerollBosses() {
    const newBosses = []
    for (let index = 0; index < props.bosses.length; index++) {
        newBosses.push(returnNewBoss());
    }
    if (props.player.stake <= 1 && props.player.difficulty > 6) {
        emit('replaceBosses', newBosses);
    } else {
        for (const boss of newBosses) {
            emit('addBoss', boss);
        }
    }
    props.player.spend(rerollBossCost.value);
    rerollBossCost.value = rerollBossCost.value * 2;
}

function resetMap() {
    console.log('rebuilding deterministic map');
    Random.setSeed(props.seed);

    world.value = generateWorld(levelPool.value, props.player.difficulty, props.player.stake);
    assignSkipRewards(world.value);
    currentNodeId.value = world.value.startNode;
    previousNodeId.value = null;
    selectedPreviewNode.value = null;
    skipsThisLevel.value = 0;
    newBoss();
}

defineExpose({
    world,
    currentNodeId,
    previousNodeId,
    boss,
    skipsThisLevel,
    rollbackNode,
    resetMap,
    rerollConnectedNodes
});

const worldNodes = computed(() =>
    Object.values(world.value.nodes)
);

function canClick(node: WorldNode): boolean {
    if (node.id === currentNodeId.value) return false;
    if (props.player.hasAdmin('Off Roader') && !node.visited) { //need to disable nodes after they are visited
        const current = world.value.nodes[currentNodeId.value];
        const sameRow = node.position.y === current.position.y;
        if (sameRow && node.type !== 'boss' && node.type !== 'start') {
            return true;
        }
    }

    const next = world.value.nodes[currentNodeId.value].next;
    return next.includes(node.id);
}

function trySelect(node: WorldNode) {
    const isHidden = node.hiddenUntilVisited && !node.visible && !props.player.hasAdmin('Compass');

    if (node.type === 'shop') {
        if (!canClick(node)) {
            if (props.player.hasAdmin('Crystal Ball') && !isHidden) {
                selectedPreviewNode.value = node;
                return;
            } else {
                return;
            }
        }
    //} else if (node.type === 'level' || node.type === 'boss') {
    //    if (isHidden && !canClick(node)) return;
    //    if (!props.player.hasAdmin('World Map') && !props.player.hasAdmin('Crystal Ball') && !canClick(node)) return;
    } else {
        if (isHidden && !canClick(node)) return;
        if (!props.player.hasAdmin('World Map') && !canClick(node)) return;
    }

    selectedPreviewNode.value = node;
    emit('mapEvent', `preview:${node.id}`);
    if (props.player.hasAdmin('Clippy') && props.player.difficulty !== 0) {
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
    world.value.nodes[currentNodeId.value].visited = true;
    if (!props.player.hasAdmin('Leg Up') || skipsThisLevel.value !== 0) {
        props.player.spend(5)
    } else {
        skipsThisLevel.value += 1;
    }
    //node.visible = true;
    previousNodeId.value = currentNodeId.value;
    currentNodeId.value = node.id;
    emit('mapEvent', `skip:${node.id}`);
    emit('incrementProgress', getNodeRow(node));
}

function previewNode(node: WorldNode) {
    selectedPreviewNode.value = null;
    if (node.type === 'shop') {
        emit('openDisabledShop');
    } else if (node.level) {
        emit('previewLevel', node.level, node.company);
    }
}

function enterNode(node: WorldNode) {
    const current = world.value.nodes[currentNodeId.value];
    const isReachable = canClick(node);
    if (!isReachable) return;
    selectedPreviewNode.value = null;
    previousNodeId.value = currentNodeId.value;
    current.visited = true;
    currentNodeId.value = node.id;
    node.visible = true;
    emit('mapEvent', `enter:${node.id}`);
    if (node.type === 'shop') {
        emit('openShop', node)
    }
    if (node.type === 'sacrificial altar') {
        emit('openAltar')
    }
    if (node.type === 'duplicator') {
        emit('openDuplicator')
    }
    if (node.type === 'workbench') {
        emit('openWorkbench')
    }
    if (node.type === 'hybrid compiler') {
        emit('openCompiler')
    }
    if (node.type === 'boss') {
        emit("addBoss", boss.value);
    }
    if (node.level) {
        props.player.mapProgress = Math.max(0, getNodeRow(node) - 1);
        //just pass the compamy for extra visual styling?
        emit("selectLevel", node.level, node.company, node.difficultyMod, (node.reward + props.player.bonusReward));
    }
}

const revealedNodeIds = computed(() => {
    const revealed = new Set<string>();
    const currentNode = world.value.nodes[currentNodeId.value];

    for (const node of Object.values(world.value.nodes)) {
        if (!node.hiddenUntilVisited || node.visible || props.player.hasAdmin('Compass')) {
            revealed.add(node.id);
        }
        // Reveal if it's a "next" node for the current position
        if (node.hiddenUntilVisited && currentNode?.next.includes(node.id)) {
            node.visible = true;
            revealed.add(node.id);
        }
    }
    return revealed;
});

const nodeDisplayPositions = computed(() => {
    const positions: Record<string, { x: number; y: number }> = {};
    for (const node of worldNodes.value) {
        let x = node.position.x;
        let y = node.position.y;
        // Offset x if it's an intermediate/hidden node to ensure circuitboard connections
        if (node.hiddenUntilVisited) {
            // Use a deterministic offset based on the node ID
            const offset = node.id.includes('_0_') ? 40 : (node.id.includes('_2_') ? -40 : 25);
            x += offset;
        }
        positions[node.id] = { x, y };
    }
    return positions;
});

function displayIcon(node: WorldNode) {
    if (!revealedNodeIds.value.has(node.id)) {
        return "\u2754"; // ❔ White Question Mark Ornament
    }
    if (node.id === currentNodeId.value) {
        return String.fromCodePoint(parseInt(props.player.osunicode.replace('U+', ''), 16), 0xFE0F);
    }
    if (node.type === 'skip' && node.skipReward) {
        return String.fromCodePoint(
            parseInt(node.skipReward.value.unicode.replace('U+', ''), 16), 0xFE0F
        );
    }
    switch (node.type) {
        case "start": return "⬤";
        case "shop": return "🛒";
        case "sacrificial altar": return String.fromCodePoint(parseInt("U+1FAA6".replace('U+', ''), 16), 0xFE0F);
        case "duplicator": return String.fromCodePoint(parseInt("U+1F46F".replace('U+', ''), 16), 0xFE0F);
        case "workbench": return String.fromCodePoint(parseInt("U+2699".replace('U+', ''), 16), 0xFE0F);
        case "hybrid compiler": return String.fromCodePoint(parseInt("U+1F9EC".replace('U+', ''), 16), 0xFE0F);
        case "level": return String.fromCodePoint(parseInt(node.company.unicode.replace('U+', ''), 16), 0xFE0F);
        case "boss": return String.fromCodePoint(parseInt(boss.value.unicode.replace('U+', ''), 16), 0xFE0F);
        case "skip": return "";
    }
}

function getIconStyle(node: WorldNode, size: number = 24): Record<string, any> {
    let iconID: number | undefined;

    if (!revealedNodeIds.value.has(node.id)) {
        return {};
    }

    if (node.id === currentNodeId.value) {
        iconID = props.player.iconID;
    } else if (node.type === 'skip' && node.skipReward) {
        iconID = node.skipReward.value.iconID;
    } else if (node.type === 'level') {
        iconID = node.company.iconID;
    } else if (node.type === 'boss') {
        iconID = boss.value.iconID;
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

const connections = computed(() => {
    const paths: { d: string, isActive: boolean, length: number }[] = [];
    const nodes = world.value.nodes;
    const positions = nodeDisplayPositions.value;

    for (const node of Object.values(nodes)) {
        for (const nextId of node.next) {
            const nextNode = nodes[nextId];
            if (!nextNode) continue;

            const p1 = positions[node.id];
            const p2 = positions[nextId];
            if (!p1 || !p2) continue;

            // Center the line on the node "dot"
            const x1 = p1.x + 12;
            const y1 = p1.y + 12;
            const x2 = p2.x + 12;
            const y2 = p2.y + 12;

            const dxTotal = x2 - x1;
            const dyTotal = y2 - y1;
            const absDx = Math.abs(dxTotal);
            const absDy = Math.abs(dyTotal);
            const sx = Math.sign(dxTotal);
            const sy = Math.sign(dyTotal);

            let points = "";

            // Detect split paths (connections between different path indices)
            const isSplitPath = node.id.startsWith('path_') && nextId.startsWith('path_') &&
                node.id.split('_')[1] !== nextId.split('_')[1];

            // 1. V-D-V Strategy for unrevealed/offset nodes and final shop-to-boss connection
            // But NOT for split paths (those should use H-D-V-D-H)
            if (!isSplitPath && (node.hiddenUntilVisited || nextNode.hiddenUntilVisited || (node.id === 'shop' && nextId === 'boss'))) {
                const diagSize = absDx;
                const verticalPadding = (absDy - diagSize) / 2;
                const ya = y1 + sy * verticalPadding;
                const yb = ya + sy * diagSize;
                points = `${x1},${y1} ${x1},${ya} ${x2},${yb} ${x2},${y2}`;
            }
            // 2. V-D-H Strategy for final shop (enters from sides)
            else if (nextNode.id === 'shop') {
                const diagSize = Math.min(absDx, absDy) * 0.7;
                const ya = y2 - sy * diagSize;
                const xb = x1 + sx * diagSize;
                points = `${x1},${y1} ${x1},${ya} ${xb},${y2} ${x2},${y2}`;
            }
            // 3. H-D-V-D-H Strategy for split paths (enters from sides, preserves 45 deg)
            else if (isSplitPath) {
                const ds = Math.min(absDx, absDy) * 0.1;
                // Vertical segment is at xb. It must not be within 25px of any other node's center.
                // When starting from a hidden middle node, keep the starting horizontal shorter than
                // the upper one so it doesn't cross over another hidden middle node on the same row.
                let xb = x1 + dxTotal * (node.hiddenUntilVisited ? 0.4 : 0.5);

                const otherNodes = Object.keys(positions).filter(id => id !== node.id && id !== nextId);
                const minY = Math.min(y1, y2);
                const maxY = Math.max(y1, y2);

                // We only care about nodes that are vertically "in the way" of the vertical line
                // (including sibling hidden nodes on the same row as the start/end)
                const nodesInWay = otherNodes.filter(id => {
                    const pos = positions[id];
                    const nodeY = pos.y + 20; // center y 
                    return nodeY >= minY - 10 && nodeY <= maxY + 10;
                });

                // Function to check if xb is safe
                const isSafe = (x: number) => {
                    for (const id of nodesInWay) {
                        const nodeX = positions[id].x + 20; // center x
                        if (Math.abs(x - nodeX) < 42) return false;
                    }
                    return true;
                };

                if (!isSafe(xb)) {
                    // Try shifting xb. We must keep xb at least ds away from x1 and x2.
                    const minXLimit = Math.min(x1, x2) + ds;
                    const maxXLimit = Math.max(x1, x2) - ds;

                    // Try shifting in increments of 5px
                    for (let offset = 5; offset < absDx; offset += 5) {
                        if (xb + offset <= maxXLimit && isSafe(xb + offset)) {
                            xb += offset;
                            break;
                        }
                        if (xb - offset >= minXLimit && isSafe(xb - offset)) {
                            xb -= offset;
                            break;
                        }
                    }
                }

                const xa = xb - sx * ds;
                const xc = xb + sx * ds;
                const yc = y1 + sy * ds;
                const yd = y2 - sy * ds;
                points = `${x1},${y1} ${xa},${y1} ${xb},${yc} ${xb},${yd} ${xc},${y2} ${x2},${y2}`;
            }
            // 4. H-D-V Strategy for default levels (enters from bottom)
            else {
                const diagSize = Math.min(absDx, absDy) * 0.3;
                const xa = x1 + (dxTotal - sx * diagSize);
                const yb = y1 + sy * diagSize;
                points = `${x1},${y1} ${xa},${y1} ${x2},${yb} ${x2},${y2}`;
            }

            const pts = points.split(' ').map(p => {
                const [px, py] = p.split(',').map(Number);
                return {x: px, y: py};
            });
            let length = 0;
            for (let j = 0; j < pts.length - 1; j++) {
                length += Math.hypot(pts[j+1].x - pts[j].x, pts[j+1].y - pts[j].y);
            }

            const d = "M " + points.replace(/ /g, " L ");
            const isActive = node.id === currentNodeId.value;

            paths.push({
                d,
                isActive,
                length
            });
        }
    }
    return paths;
});

const decorObstacles = computed<ObstacleBox[]>(() => {
    const boxes: ObstacleBox[] = [];
    const positions = nodeDisplayPositions.value;
    for (const node of worldNodes.value) {
        const pos = positions[node.id];
        if (!pos) continue;
        const x = pos.x - 8;
        const y = pos.y;
        let w = 42;
        let h = 32;
        if (node.type === 'boss') {
            w = 72;
            h = 72;
            // Also reserve space for the boss-info callout box to the right without stretching board bounds
            boxes.push({ x: x + 65, y: y - 40, w: 165, h: 110, excludeFromBounds: true });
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
        value: pickWeightedRandomItem([Voucher, Box, Gift, Jar, Pinata, Cake, Wand, Dupe, Genie, Pandora, Floppy, Update2, Update3, Hourglass, Life, Pin, Bed], props.player),
    };
}

function assignSkipRewards(world: WorldMap) {
    for (const node of Object.values(world.nodes)) {
        if (node.type === 'skip' && !node.skipReward) {
            node.skipReward = generateSkipReward();
            //node.skipReward.value.cost = 0;
        }
    }
}

const canReroll = ref<boolean>(true);
function rerollSkipReward(node: WorldNode) {
    node.skipReward = generateSkipReward();
    canReroll.value = false;
}

function takeSkipReward(node: WorldNode) {//ask about this next
    //app has buy blueprint/item functions, could use those???
    if (!node.skipReward) return;
    switch (node.skipReward.kind) {
        case "blueprint":
            props.player.addProgram(node.skipReward.value); //player functions return false if there is not enough inventory space, could use these to prevent proceeding?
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
    world.value.nodes[currentNodeId.value].visited = true;
    previousNodeId.value = currentNodeId.value;
    currentNodeId.value = node.id
    selectedPreviewNode.value = null;
    canReroll.value = true;
    node.visible = true;
    emit('mapEvent', `clear:${node.id}`);
    emit('incrementProgress', getNodeRow(node));
    if (props.player.hasAdmin('Clippy') && props.player.difficulty !== 0) {
        reapplyTutorialTooltips(200);
    }
}

function rollbackNode() {
    if (previousNodeId.value) {
        // The node we are moving BACK to was marked visited when we entered the current one
        world.value.nodes[previousNodeId.value].visited = false;
        currentNodeId.value = previousNodeId.value;
        props.player.mapProgress = getNodeRow(world.value.nodes[previousNodeId.value]);
        // previousNodeId.value = null; // optional: clear it so we can't rollback twice? 
        // the user said "returning could take the player back to their last visited node", 
        // so maybe we only allow one rollback.
    }
}

const hiddenNodeTypes: WorldNode['type'][] = [
    'shop',
    'sacrificial altar',
    'duplicator',
    'workbench',
    'hybrid compiler'
];

function rerollConnectedNodes(): { rerolledUnvisitedShop: boolean } {
    let rerolledUnvisitedShop = false;
    const connectedNodes = worldNodes.value.filter(node => canClick(node));

    for (const node of connectedNodes) {
        if (node.type === 'level' || node.type === 'boss') {
            const nodeDifficulty = Math.max(1, props.player.difficulty + node.difficultyMod);
            const newCompany = Random.pick(companies);
            node.company = newCompany;

            const isImported = Random.bool(0.5);
            let newLevel: Level;
            if (isImported) {
                const pool = nodeDifficulty > 6
                    ? [...level1Levels, ...level2Levels, ...level3Levels, ...level4Levels, ...level5Levels, ...level6Levels]
                    : levelTiers[Math.max(0, Math.min(nodeDifficulty - 1, levelTiers.length - 1))];
                newLevel = JSON.parse(JSON.stringify(Random.pick(pool)));
                newLevel = adjustImportedLevelSpawns(newLevel, props.player.stake);
            } else {
                newLevel = JSON.parse(JSON.stringify(generateNode(nodeDifficulty, props.player.stake)));
            }

            const { processedPieces } = processSpawnPoints(
                newLevel.pieces as any,
                (newCompany.pieceList && newCompany.pieceList.length > 0) ? newCompany.pieceList : allPieces,
                props.player.difficulty,
                node.difficultyMod
            );
            newLevel.pieces = processedPieces;
            node.level = newLevel;

            if (node.type === 'boss') {
                boss.value = rollBoss(props.player.difficulty, props.bosses);
            }
        } else if (node.type === 'skip') {
            node.skipReward = generateSkipReward();
        } else if (node.hiddenUntilVisited && hiddenNodeTypes.includes(node.type)) {
            const otherTypes = hiddenNodeTypes.filter(t => t !== node.type);
            const nextType = Random.pick(otherTypes);
            node.type = nextType;
            node.company = nextType === 'shop' ? shopCompany : playerCompany;
        } else if (node.type === 'shop') {
            rerolledUnvisitedShop = true;
        }
    }

    return { rerolledUnvisitedShop };
}

const skipTarget = ref<PieceBlueprint | Item | null>(null);
function checkTargetMatch(target: SkipReward) {
    if (target.value === skipTarget.value) {
        return true;
    }
    return false;
}
function select(target: SkipReward) {
    skipTarget.value = target.value;
}
function deselect() {
    skipTarget.value = null;
}

watch(
    () => props.seed,
    () => {
        resetMap();
    }
);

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

function scrollToCurrentNode() {
  if (!mapContainer.value) return;
  const currentNode = world.value.nodes[currentNodeId.value];
  if (!currentNode) return;
  
  const pos = nodeDisplayPositions.value[currentNode.id];
  if (!pos) return;
  
  const containerWidth = mapContainer.value.clientWidth;
  const containerHeight = mapContainer.value.clientHeight;
  
  mapContainer.value.scrollLeft = pos.x - containerWidth / 2;
  mapContainer.value.scrollTop = pos.y - containerHeight / 2;
}

onMounted(() => {
  setTimeout(scrollToCurrentNode, 100);
});

watch(currentNodeId, () => {
  setTimeout(scrollToCurrentNode, 50);
});
</script>

<template>
    <div id="world-map" class="container world-map" :class="props.cssclass" ref="mapContainer"
        @mousedown="handleMapMouseDown"
        @mousemove="handleMapMouseMove"
        @mouseup="handleMapMouseUpOrLeave"
        @mouseleave="handleMapMouseUpOrLeave">
        <div class="node-map">
            <MotherboardDecor
                :obstacles="decorObstacles"
                :paths="connections"
                :seed="props.seed"
                :minWidth="460"
                :minHeight="580"
            />
            <!-- Nodes -->
            <div v-for="node in worldNodes" :key="node.id" :id="node.id" class="node " :class="{
                clickable: canClick(node),
                current: node.id === currentNodeId,
                unrevealed: !revealedNodeIds.has(node.id),
                visible: true,
                bossNode: node.type === 'boss',
                startNode: node.type === 'start',
                shopNode: node.type === 'shop',
                skipNode: node.type === 'skip',
                levelNode: node.type === 'level',
                visited: node.visited
            }" :style="{
                left: nodeDisplayPositions[node.id].x - 8 + 'px',
                top: nodeDisplayPositions[node.id].y + 'px'
            }" @click="trySelect(node)">
                <div class="pins">
                    <div class="pins-top"></div>
                    <div class="pins-bottom"></div>
                    <div class="pins-left"></div>
                    <div class="pins-right"></div>
                </div>
                <div class="node-inner">
                    <div class="node-inner-content" v-if="!(node.type === 'start' && node.visited)"
                        :style="node.type === 'boss' ? { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', width: '100%', height: '100%' } : {}">
                        <template v-if="node.type !== 'boss'">
                            <div v-if="!node.visited && (node.type == 'level' && node.id !== currentNodeId)"
                                class='text-gold'>
                                ${{ node.reward }}
                            </div>
                            <div class="icon" :style="getIconStyle(node, 24)">
                                <template v-if="!getIconStyle(node).backgroundImage">
                                    {{ displayIcon(node) }}
                                </template>
                            </div>
                            <div v-if="!node.visited && (node.type == 'level' && node.id !== currentNodeId)">
                                {{ String.fromCodePoint(parseInt("U+1F512".replace('U+', ''), 16), 0xFE0F) }}{{
                                    node.difficultyMod + player.difficulty }}
                            </div>
                        </template>
                        <template v-else>
                            <div class="boss-left" style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 50%;">
                                <div class='text-gold' style="font-size: 14px;">
                                    ${{ node.reward }}
                                </div>
                                <div class="icon" :style="{...getSpriteStyle(node.company?.iconID ?? 0), width: '24px', height: '24px', display: 'inline-block', color: 'transparent'}">
                                    <template v-if="!(getSpriteStyle(node.company?.iconID ?? 0).backgroundImage)">
                                        {{ (node.company && node.company.unicode) ? String.fromCodePoint(parseInt(node.company.unicode.replace('U+', ''), 16), 0xFE0F) : '' }}
                                    </template>
                                </div>
                            </div>
                            <div class="boss-right" style="display: flex; flex-direction:column; align-items: center; justify-content: center; width: 50%; position: relative;">
                                <div class="icon" :style="getIconStyle(node, 24)">
                                    <template v-if="!getIconStyle(node).backgroundImage">
                                        {{ displayIcon(node) }}
                                    </template>
                                </div>
                                <div style="font-size: 14px;">
                                    {{ String.fromCodePoint(parseInt("U+1F512".replace('U+', ''), 16), 0xFE0F) }}{{
                                        node.difficultyMod + player.difficulty }}
                                </div>
                                <div class="boss-info">
                                    <strong>
                                        {{ boss.name }}:
                                    </strong>
                                    <span>
                                        <FormattedDescription :description="boss.description" />
                                    </span>
                                </div>
                            </div>
                        </template>
                    </div>
                </div>
            </div>
            <svg class="map-lines"
                style="position: absolute; inset: 0; width: 100vw; height: 100vh; pointer-events: none;">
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
        <div v-if="selectedPreviewNode" :id="'preview-modal-' + selectedPreviewNode.id" :class="`preview-modal ${selectedPreviewNode.company.abbr}`"
            :style="selectedPreviewNode.type === 'boss' || selectedPreviewNode.type === 'level' ? { backgroundColor: `${selectedPreviewNode.company.tileColor}`, border: `2px solid ${selectedPreviewNode.company.edgeColor}` } : {}">
            <h3>{{ selectedPreviewNode.type.toUpperCase() }}</h3>
            <h6 v-if="selectedPreviewNode.type === 'boss'"></h6>
            <button :disabled="player.effectiveMoney >= rerollBossCost"
                v-if="selectedPreviewNode?.type === 'skip' && player.hasAdmin('Roulette Wheel')"
                @click="rerollBosses()">
                Reroll
            </button>
            <h6 v-if="selectedPreviewNode.type === 'workbench'">Tinker with up to 5 of a program's stats</h6>
            <h6 v-if="selectedPreviewNode.type === 'sacrificial altar'">Sacrifice a program for x3 it's sell value</h6>
            <h6 v-if="selectedPreviewNode.type === 'duplicator'">Copy one of your programs (must have room)</h6>
            <h6 v-if="selectedPreviewNode.type === 'hybrid compiler'">Combine two programs stats into one. Keep the
                primary's special move.</h6>
            <h6 v-if="selectedPreviewNode.type === 'skip'">(Must have room)</h6>
            <h4 v-if="selectedPreviewNode.type === 'boss' || selectedPreviewNode.type === 'level'">{{
                selectedPreviewNode.company.name }}</h4>
            <div v-if="selectedPreviewNode.type !== 'boss' && selectedPreviewNode.type === 'level'" :style="getIconStyle(selectedPreviewNode, 32)">
                <template v-if="!getIconStyle(selectedPreviewNode).backgroundImage">
                    {{ String.fromCodePoint(parseInt(selectedPreviewNode.company.unicode.replace('U+', ''), 16), 0xFE0F) }}
                </template>
            </div>
            <h5 v-if="selectedPreviewNode.type === 'boss' || selectedPreviewNode.type === 'level'">Security Level 🔒: {{
                player.difficulty + selectedPreviewNode.difficultyMod }}</h5>
            <h5 v-if="selectedPreviewNode.type === 'boss' || selectedPreviewNode.type === 'level'" class="text-gold">
                Reward: ${{ selectedPreviewNode.reward }}</h5>
            <MiniMap v-if="selectedPreviewNode && selectedPreviewNode.level" :level="selectedPreviewNode.level"
                :company="selectedPreviewNode.company" />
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
                <button
                    v-if="selectedPreviewNode?.type === 'skip' && (selectedPreviewNode.skipReward?.kind === 'blueprint' || selectedPreviewNode.skipReward?.kind === 'item')"
                    :disabled="!player.hasMemorySpace || selectedPreviewNode.visited" @click="takeSkipReward(selectedPreviewNode)">
                    Accept Reward
                </button>
                <button
                    v-if="selectedPreviewNode?.type === 'skip' && (selectedPreviewNode.skipReward?.kind === 'admin')"
                    :disabled="!player.hasAdminSpace" @click="takeSkipReward(selectedPreviewNode)">
                    Accept Reward
                </button>
                <button v-if="selectedPreviewNode?.type === 'skip' && player.hasAdmin('High Roller')"
                    :disabled="!canReroll" @click="rerollSkipReward(selectedPreviewNode)">
                    Reroll
                </button>
                <button id="enterNodeButton" v-if="selectedPreviewNode && selectedPreviewNode?.type !== 'skip'"
                    :disabled="!canClick(selectedPreviewNode)"
                    @click="enterNode(selectedPreviewNode)">Enter</button>
                <button v-if="selectedPreviewNode && player.hasAdmin('Crystal Ball') && (selectedPreviewNode.type === 'shop' || ((selectedPreviewNode.type === 'level' || selectedPreviewNode.type === 'boss') && !selectedPreviewNode.visited))"
                    @click="previewNode(selectedPreviewNode)">Preview</button>
                <!--
                <button 
                v-if="selectedPreviewNode && selectedPreviewNode?.type !== 'skip' && player.hasAdmin('Ferris Wheel')"
                @click="rerollNode(selectedPreviewNode)"
                >Reroll</button>
            -->
                <button v-if="selectedPreviewNode" @click="selectedPreviewNode = null">Close</button>
                <button v-if="canSkip(selectedPreviewNode)" @click="skipNode(selectedPreviewNode)">Skip <span
                        v-if="!props.player.hasAdmin('Leg Up') || (props.player.hasAdmin('Leg Up') && skipsThisLevel > 0)">$5</span></button>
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
    width: 60%;
    height: 80%;
    left: -26px;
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
.node:not(.levelNode):not(.bossNode) .node-inner-content {
    display: flex;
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

/*
    .shopNode{
        border: 3px inset white;
        outline: 3px dashed white;
    }
    */
.node.clickable {
    opacity: 1;
    cursor: pointer;
    border-color: yellow;
}

.node.clickable::before {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 6px;
    background: rgba(47, 197, 235, 0.25);
    box-shadow:
        0 0 10px 3px rgba(47, 197, 235, 0.8),
        0 0 22px 8px rgba(30, 144, 255, 0.55);
    z-index: -1;
    pointer-events: none;
    animation: visitableNodePulse 2s ease-in-out infinite;
}

@keyframes visitableNodePulse {
    0%, 100% {
        opacity: 0.35;
        transform: scale(0.93);
    }
    50% {
        opacity: 1;
        transform: scale(0.95);
    }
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