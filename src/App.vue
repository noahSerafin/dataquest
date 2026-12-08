<script setup lang="ts">
import WelcomeScreen from './components/WelcomeScreen.vue'
import { ref, onMounted, computed, watch, nextTick } from "vue";
import BackgroundShader from "./components/BackgroundShader.vue";
import Board from './components/Board.vue';
import Leveleditor from './components/Leveleditor.vue';
import { castled, level1Levels } from './level1Levels';
import { Player } from "./Player";
import { Item, Voucher, allItems } from "./Items";
import type { ItemConstructor } from "./Items";
import { allAdmins } from "./AdminPrograms";
import { Admin, LLM } from "./AdminPrograms";
import { rollBoss } from "./helperFunctions.ts";
import type { AdminTrigger } from "./AdminPrograms";
import PlayerView from "./components/PlayerView.vue";
import MessagingSystem from "./components/MessagingSystem.vue";
import { Piece, Blackwall, Spawn, Tail, allPieces } from "./Pieces"
import type { Coordinate, PieceBlueprint, Level, OS, Company } from "./types";
import { runEnemyStateMachine } from "./Enemy";
import WorldMap from "./components/WorldMap.vue";
import { getNodeRow } from "./worldBuilder";
import { coordKey, findAnyPiecesInRange, getOccupiedTileSet, getTilesInRange, makeBlueprint, pickWeightedRandom, pickWeightedRandomItem, isSoundEnabled, playSoundFx, preloadSound, resumeAudioContext } from "./helperFunctions";
import dieSoundUrl from '../sfx/die.ogg';
import dieAltSoundUrl from '../sfx/dieAlt.ogg';
import selectSoundUrl from '../sfx/select.ogg';
import musicUrl from '../sfx/dataDriven_wip.mp3';
import musicUrl2 from '../sfx/dataDriveS4_wip.mp3';
import musicUrl3 from '../sfx/dataDrivenSparkle.mp3';
import ambienceUrl from '../sfx/ambience.mp3';

preloadSound(dieSoundUrl);
preloadSound(dieAltSoundUrl);
preloadSound(selectSoundUrl);

const playlist = [musicUrl, musicUrl2, musicUrl3];
let currentTrackIndex = 1;

const backgroundAudio = new Audio(playlist[currentTrackIndex]);
backgroundAudio.loop = false;
backgroundAudio.volume = 0;

const ambientAudio = new Audio(ambienceUrl);
ambientAudio.loop = true;
ambientAudio.volume = 0;

const isMusicEnabled = ref(true);

backgroundAudio.addEventListener('ended', () => {
  currentTrackIndex = (currentTrackIndex + 1) % playlist.length;
  backgroundAudio.src = playlist[currentTrackIndex];
  if (isMusicEnabled.value) {
    backgroundAudio.play().catch(e => console.warn("Playlist playback failed:", e));
  }
});

const activeFades = new Map<HTMLAudioElement, number>();

function fadeAudio(audio: HTMLAudioElement, targetVolume: number, duration: number = 4000) {
  const name = audio === ambientAudio ? "ambientAudio" : "backgroundAudio";
  console.log(`[AudioFade] fadeAudio called for ${name} from ${audio.volume} to ${targetVolume}`);
  if (activeFades.has(audio)) {
    cancelAnimationFrame(activeFades.get(audio)!);
    activeFades.delete(audio);
  }

  const startVolume = audio.volume;
  const volumeDiff = targetVolume - startVolume;
  if (Math.abs(volumeDiff) < 0.01) {
    audio.volume = targetVolume;
    console.log(`[AudioFade] ${name} already at/near target. Direct set to ${targetVolume}`);
    if (targetVolume === 0) {
      audio.pause();
    } else if (isMusicEnabled.value && audio.paused) {
      audio.play().catch(e => console.warn(`${name} playback failed:`, e));
    }
    return;
  }

  if (targetVolume > 0 && isMusicEnabled.value && audio.paused) {
    audio.play().catch(e => console.warn(`${name} playback failed:`, e));
  }

  const startTime = performance.now();

  function tick(now: number) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Non-linear easing for more natural perceived volume changes
    let easedProgress = progress;
    if (targetVolume < startVolume) {
      // Fade out: fast initial drop, long tail
      easedProgress = 1 - Math.pow(1 - progress, 2);
    } else {
      // Fade in: slow initial rise
      easedProgress = Math.pow(progress, 2);
    }
    
    const nextVolume = startVolume + volumeDiff * easedProgress;
    audio.volume = Math.max(0, Math.min(1, nextVolume));

    if (progress < 1) {
      const id = requestAnimationFrame(tick);
      activeFades.set(audio, id);
    } else {
      activeFades.delete(audio);
      console.log(`[AudioFade] ${name} fade complete. Final volume: ${audio.volume}`);
      if (targetVolume === 0) {
        audio.pause();
      }
    }
  }

  const id = requestAnimationFrame(tick);
  activeFades.set(audio, id);
}

onMounted(() => {
  if (isMusicEnabled.value) {
    const playBoth = () => {
      if (backgroundAudio.volume > 0) backgroundAudio.play().catch(e => console.warn("Playlist playback failed:", e));
      if (ambientAudio.volume > 0) ambientAudio.play().catch(e => console.warn("Ambient playback failed:", e));
    };
    backgroundAudio.play().then(() => {
      if (ambientAudio.volume > 0) ambientAudio.play().catch(e => console.warn("Ambient playback failed:", e));
      if (backgroundAudio.volume === 0) backgroundAudio.pause();
    }).catch(err => {
      console.log("Autoplay prevented. Waiting for interaction...");
      const onInteract = () => {
        if (isMusicEnabled.value) {
          playBoth();
        }
        document.removeEventListener('click', onInteract);
      };
      document.addEventListener('click', onInteract);
      console.log('audio error: ', err);
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'S' && e.ctrlKey && e.shiftKey) {
      showSpriteSheet.value = !showSpriteSheet.value;
    }
  });
});

function toggleMusic() {
  isMusicEnabled.value = !isMusicEnabled.value;
  if (isMusicEnabled.value) {
    if (backgroundAudio.volume > 0) {
      backgroundAudio.play().catch(e => console.warn("Playlist playback failed:", e));
    }
    if (ambientAudio.volume > 0) {
      ambientAudio.play().catch(e => console.warn("Ambient playback failed:", e));
    }
  } else {
    backgroundAudio.pause();
    ambientAudio.pause();
  }
}

function toggleSound() {
  isSoundEnabled.value = !isSoundEnabled.value;
  if (isSoundEnabled.value) {
    resumeAudioContext();
  }
}

import Shop from "./components/Shop.vue";
import EnemyView from "./components/EnemyView.vue";
import RoundSummary from "./components/RoundSummary.vue";
import MatchSummary from "./components/MatchSummary.vue";
import QuickMatchMenu from "./components/QuickMatchMenu.vue";
import type { QuickMatchConfig } from "./components/QuickMatchMenu.vue";
import BlueprintView from "./components/BlueprintView.vue";
import MainMenu from "./components/MainMenu.vue";
import RogueMenu from "./components/RogueMenu.vue";
import CampaignMenu from "./components/CampaignMenu.vue";
import WorldEditor from "./components/WorldEditor.vue";
import ControllerContainer from "./components/ControllerContainer.vue";
import HybridCompiler from "./components/HybridCompiler.vue";
import Collection from "./components/Collection.vue";
import SpriteSheet from "./components/SpriteSheet.vue";
import DebugMenu from "./components/DebugMenu.vue";
import LoadingScreen from "./components/LoadingScreen.vue";
import { applyTutorialTooltips, reapplyTutorialTooltips, clearTooltips, setTutorialTooltipsDisabled } from "./tutorial.ts";
import { allTips } from "./tutorialSteps.ts";
import { StorageManager } from "./StorageManager";
import Altar from "./components/Altar.vue";
import Duplicator from "./components/Duplicator.vue";
import Workbench from "./components/Workbench.vue";
import { Random } from "./Random";
import { allOSes } from "./Operators.ts";
import { serializeGameState, rehydrateGameState } from "./saveSystem";
import { generateNode } from "./nodeBuilder";
import { processSpawnPoints } from "./worldBuilder";
import { companies } from "./companies";
import CampaignShop from "./components/CampaignShop.vue";
import CampaignWorldMap from "./components/CampaignWorldMap.vue";
import { sector0 } from "./campaignMaps/sector0.ts";
import { sector1 } from "./campaignMaps/sector1.ts";
import { sector2 } from "./campaignMaps/sector2.ts";
import { sector3 } from "./campaignMaps/sector3.ts";
import { sector4 } from "./campaignMaps/sector4.ts";
import { sector5 } from "./campaignMaps/sector5.ts";
import { sector6 } from "./campaignMaps/sector6.ts";
import { tutorialDialogue as rogueTutorialDialogue } from "./dialogue/ROGUEtutorial.ts";


const testSword = {
  iconID: 4,
  id: "274ec329-8c17-4265-8c12-e9a28bcf0110",
  name: "Knife",
  description: "A basic attack piece",
  unicode: "U+1F52A",
  maxSize: 3,
  moves: 2,
  range: 1,
  attack: 2,
  defence: 0,
  rarity: 1,
  color: "#2fc5ebff",
  isPlaced: false,
  cost: 1,
  immunities: {}
}
const testShield = {
  iconID: 7,
  id: "274ec329-8c17-4265-8c12-e9a28bcf0111",
  name: "Shield",
  description: "A basic defensive program that can add empty spaces to it's own tileset",
  unicode: "U+1F6E1",
  maxSize: 3,
  moves: 2,
  range: 1,
  attack: 0,
  defence: 1,
  rarity: 1,
  color: "#2fc5ebff",
  isPlaced: false,
  cost: 1,
  immunities: {}
}

const testSling = {
  iconID: 8,
  id: "274ec329-8c17-4265-8c12-e9a28bcf0112",
  name: "Sling",
  description: "A basic ranged piece",
  unicode: "U+1F94F",
  maxSize: 2,
  moves: 2,
  range: 2,
  attack: 1,
  defence: 0,
  rarity: 1,
  color: "#019700",
  isPlaced: false,
  cost: 1,
  immunities: {}
}

const swapDisplay = () => {
  displayEditor.value = !displayEditor.value;//add map later, make shop an overlay?
}

const stake = ref(0);//player
const gameStarted = ref(false);
const yourTurnWarning = ref(false);

function createDefaultPlayer() {
  return new Player(
    'U+1F60A',
    0, // starting money
    5,  // memory limit
    4, //admin slots
    [new Voucher()], // no items yet
    [
      JSON.parse(JSON.stringify(testSword)),
      JSON.parse(JSON.stringify(testShield)),
      JSON.parse(JSON.stringify(testSling))
    ], // starting pieces
    [],//no admins yet
    0,//security level
    5,
    0,
    0,
    0,
    0,
    stake.value
  );
}

const player = ref(createDefaultPlayer());
const player1 = ref<Player>(player.value);
const player2 = ref<Player | null>(null);
const activeTurnPlayer = ref<1 | 2>(1);
const isPlayer2FirstTurn = ref<boolean>(false);
const shopsCompletedThisRound = ref<number>(0);
const firstTurnsCompleted = ref<number>(0);
const showTurnSwitcher = ref<boolean>(false);
const turnSwitcherTargetName = ref<string>("");
let turnSwitcherResolver: (() => void) | null = null;
const showInventory = ref(true);
const showPlayer2Inventory = ref(false);
const yourTurnWarningText = ref("YOUR TURN");
const quickMatchConfig = ref<QuickMatchConfig | null>(null);
const quickMatchRound = ref<number>(1);
const quickMatchShopSeed = ref<string>("");
const quickMatchWinnerLabel = ref<string>("YOU");
const showMatchSummary = ref<boolean>(false);

const currentAppMode = ref<'welcome' | 'mainMenu' | 'rogueMenu' | 'campaignMenu' | 'quickMatchMenu' | 'quickMatch' | 'campaign' | 'worldEditor' | 'levelEditor' | 'rogue'>('welcome');
const isQuickMatch = computed(() => currentAppMode.value === 'quickMatch');
const isQuickMatch1v1 = computed(() => isQuickMatch.value && quickMatchConfig.value?.vs === '1v1');
const roundStartingPlayer = computed<1 | 2>(() => (quickMatchRound.value % 2 === 1 ? 1 : 2));

function requestTurnSwitch(targetName: string): Promise<void> {
  showInventory.value = false;
  showPlayer2Inventory.value = false;
  selectedPiece.value = null;
  pieceToPlace.value = null;
  isPlacing.value = false;
  boardRef.value?.clearHighlights();
  turnSwitcherTargetName.value = targetName;
  showTurnSwitcher.value = true;
  return new Promise<void>((resolve) => {
    turnSwitcherResolver = resolve;
  });
}

function confirmTurnSwitch() {
  showTurnSwitcher.value = false;
  if (turnSwitcherResolver) {
    const resolve = turnSwitcherResolver;
    turnSwitcherResolver = null;
    resolve();
  }
}

function toggleInventory() {
  if (isQuickMatch1v1.value && (activeTurnPlayer.value !== 1 || showTurnSwitcher.value)) return;
  showInventory.value = !showInventory.value;
  if (showInventory.value) {
    showPlayer2Inventory.value = false;
  }
}

function togglePlayer2Inventory() {
  if (isQuickMatch1v1.value && (activeTurnPlayer.value !== 2 || showTurnSwitcher.value)) return;
  showPlayer2Inventory.value = !showPlayer2Inventory.value;
  if (showPlayer2Inventory.value) {
    showInventory.value = false;
  }
}
const isLastQuickMatchRound = computed(() => {
  if (!quickMatchConfig.value) return true;
  if (quickMatchRound.value >= quickMatchConfig.value.rounds) return true;
  if (player1.value.lives <= 0) return true;
  if (isQuickMatch1v1.value && player2.value && player2.value.lives <= 0) return true;
  return false;
});
const activeTurnLabel = computed(() => {
  if (isQuickMatch1v1.value && quickMatchConfig.value) {
    const name = activeTurnPlayer.value === 1 ? quickMatchConfig.value.player1Name : quickMatchConfig.value.player2Name;
    return `${name}'s turn`;
  }
  return (!hasFinishedTurn.value || isPlacing.value) ? "Your turn" : "Enemy turn";
});
const currentSeed = ref<string>("");
const bgProgress = ref(0);
const campaignWorldMap = ref<any>(null);
const campaignClearedNodes = ref<string[]>([]);
const campaignShopPurchases = ref<Record<string, string[]>>({});
const campaignPlayerIconID = ref<number>(499);
const campaignSlotIndex = ref<number>(-1);
const campaignSectorIndex = ref<number>(0);
const allCampaignSectors = [sector0, sector1, sector2, sector3, sector4, sector5, sector6];
const currentCampaignNodeId = ref<string | null>(null);
const appDialogueEvent = ref<string | null>(null);
const messagingSystemRef = ref<InstanceType<typeof MessagingSystem> | null>(null);

const isRogueTutorialActive = computed(() =>
  currentAppMode.value === 'rogue' &&
  player.value.difficulty === 0 &&
  player.value.osunicode === 'U+229E'
);

const activeDialogueTree = computed(() => {
  if (currentAppMode.value === 'campaign') {
    return campaignWorldMap.value?.dialogueTree || null;
  }
  if (isRogueTutorialActive.value) {
    return rogueTutorialDialogue as any;
  }
  return null;
});

onMounted(() => {
    document.addEventListener('click', (e) => {
        const targetWithId = (e.target as HTMLElement).closest('[id]');
        if (targetWithId && targetWithId.id) {
            appDialogueEvent.value = `click:${targetWithId.id}`;
        }
    }, { capture: true });
});

function handleMapEvent(e: string) {
    appDialogueEvent.value = e;
}

function startCampaign(slotIndex: number, iconID: number) {
  StorageManager.unlocksDisabled = false;
  Piece.currentTurnVisualTeam = null;
  const existingSave = StorageManager.loadCampaignSlot(slotIndex);
  if (existingSave) {
    loadCampaignGame(slotIndex, existingSave);
    return;
  }
  
  campaignSlotIndex.value = slotIndex;
  campaignSectorIndex.value = 0;
  campaignPlayerIconID.value = iconID;
  campaignWorldMap.value = {
    nodes: JSON.parse(JSON.stringify(allCampaignSectors[0].nodes)),
    startNode: allCampaignSectors[0].startNode,
    dialogueTree: (allCampaignSectors[0] as any).dialogueTree
  };
  campaignClearedNodes.value = [];
  campaignShopPurchases.value = {};
  currentCampaignNodeId.value = null;
  
  currentAppMode.value = 'campaign';
  showMap.value = true;
  gameStarted.value = true;
  showInventory.value = false;
  
  player.value = new Player(
    'U+1F60A',
    0, 5, 4, [new Voucher()], [testSword, testShield, testSling], [], 0, 5, 0, 0, 0, 0, stake.value, iconID
  );
  player.value.difficulty = 0; // campaign starts at difficulty 0
  
  currentCompany.value = { iconID: iconID, name: 'Player', abbr: '', unicode: player.value.osunicode, pieceList: [], tileColor: "rgb(17, 31, 15)", edgeColor: "rgb(156, 201, 84)" };
  
  appDialogueEvent.value = `load:${allCampaignSectors[0].startNode}`;

  nextTick(() => {
    messagingSystemRef.value?.startNewCampaign(campaignWorldMap.value?.dialogueTree);
    saveGameState();
  });
}

function loadCampaignGame(slotIndex: number, data: any) {
  campaignSlotIndex.value = slotIndex;
  const state = rehydrateGameState(data);

  player.value = state.player;
  currentSeed.value = state.seed || "";
  campaignSectorIndex.value = data.campaignSectorIndex || 0;
  campaignClearedNodes.value = data.campaignClearedNodes || [];
  campaignShopPurchases.value = data.campaignShopPurchases || {};
  campaignPlayerIconID.value = data.campaignPlayerIconID || data.metadata?.iconID || 499;
  player.value.iconID = campaignPlayerIconID.value;
  currentCampaignNodeId.value = data.currentCampaignNodeId || null;
  
  campaignWorldMap.value = state.world;
  
  currentAppMode.value = 'campaign';
  gameStarted.value = true;
  showInventory.value = false;
  appDialogueEvent.value = null;

  const ui = state.uiState || {};
  boardDisabled.value = false;
  showBoard.value = false;
  showMap.value = true;
  showShop.value = ui.showShop ?? false;
  showCompiler.value = ui.showCompiler ?? false;
  showAltar.value = ui.showAltar ?? false;
  showDuplicator.value = ui.showDuplicator ?? false;
  showWorkbench.value = ui.showWorkbench ?? false;
  showSummary.value = false;
  hasWonRound.value = ui.hasWonRound ?? true;
  roundHasStarted.value = false;
  isFirstTurn.value = true;
  if (ui.foggedTiles) foggedTiles.value = ui.foggedTiles;
  if (ui.currentCompany) currentCompany.value = ui.currentCompany;

  activePieces.value = [];
  originalPieces.value = [];
  lastTurnPieces.value = [];
  graveyard.value = [];
  bossAdmins.value = [];
  playerSpawns.value = [];
  originalSpawns.value = [];
  originalTiles.value = [];

  nextTick(() => {
    messagingSystemRef.value?.loadState(data.messagingState || {});
  });
}

function createNewPlayer(payload: { os: OS, seed: string, stake?: number }) {
  StorageManager.unlocksDisabled = false;
  Piece.currentTurnVisualTeam = null;
  bgProgress.value++;
  let { os, seed, stake: payloadStake } = payload;
  let rawSeed = seed;

  if (payloadStake !== undefined) {
    stake.value = payloadStake;
  }

  if (!rawSeed) {
    rawSeed = Math.random().toString(36).substring(2, 10).toUpperCase();
  } else {
    // Standardize: if the seed starts with any OS prefix, we strip it to get the raw PRNG part.
    // This handles cases where a full prefixed seed is pasted into the box but a regular OS button is clicked.
    const allPrefixes = allOSes.map(o => o.prefix).filter(p => !!p);
    if (allPrefixes.includes(rawSeed.charAt(0)) && rawSeed.length > 8) { // Seeds are usually 8 chars + 1 prefix
      rawSeed = rawSeed.substring(1);
      // New seeds also contain the stake as the next character (e.g. S0, S1)
      const possibleStake = parseInt(rawSeed.charAt(0), 10);
      if (!isNaN(possibleStake)) {
        stake.value = possibleStake;
        rawSeed = rawSeed.substring(1);
      }
    }
  }

  currentSeed.value = (os.prefix || "") + stake.value.toString() + rawSeed;
  worldSeed.value = 0;

  Random.setSeed(rawSeed);

  const startingItems = os.items.map(i => new (i.constructor as ItemConstructor)());
  const startingBlueprints = os.blueprints.map(bp => ({
    ...JSON.parse(JSON.stringify(bp)),
    id: crypto.randomUUID(),
    isPlaced: false
  }));
  const startingAdmins = os.admins.map(a => new (a.constructor as new () => Admin)());

  player.value = new Player(
    os.unicode,
    os.money,
    os.memory,
    os.adminSlots,
    startingItems,
    startingBlueprints,
    startingAdmins,
    os.lives,
    5,
    0,
    0,
    0,
    0,
    stake.value,
    os.iconID
  );
  player.value.difficulty = os.name === 'Classic95' ? 0 : 1; // Classic95 starts at difficulty 0 (tutorial), other operators at 1
  setTutorialTooltipsDisabled(player.value.difficulty === 0);

  // Reset game & UI states
  StorageManager.clearPinnedGame();
  pinnedState.value = null;
  bossAdmins.value = [];
  activePieces.value = [];
  originalPieces.value = [];
  lastTurnPieces.value = [];
  graveyard.value = [];
  playerSpawns.value = [];
  originalSpawns.value = [];
  originalTiles.value = [];
  foggedTiles.value = [];
  selectedPiece.value = null;
  pieceToPlace.value = null;
  isPlacing.value = false;
  isMoving.value = false;
  roundHasStarted.value = false;
  hasWonRound.value = false;
  isFirstTurn.value = true;
  showBoard.value = false;
  showSummary.value = false;
  showShop.value = false;
  showCompiler.value = false;
  showAltar.value = false;
  showDuplicator.value = false;
  showWorkbench.value = false;

  // Track this OS as played
  StorageManager.recordOS(os.unicode);
  StorageManager.setLastStakeForOS(os.unicode, stake.value);

  // Unlock starting inventory in the collection
  os.blueprints.forEach(bp => StorageManager.unlockPiece(bp.name));
  os.admins.forEach(admin => StorageManager.unlockAdmin(admin.name));
  os.items.forEach(item => StorageManager.unlockItem(item.name));

  currentAppMode.value = 'rogue';
  showMap.value = true;
  gameStarted.value = true;
  currentCompany.value = { iconID: os.iconID, name: 'Player', abbr: '', unicode: player.value.osunicode, pieceList: [], tileColor: "rgb(17, 31, 15)", edgeColor: "rgb(156, 201, 84)" };
  refreshShop(true);
  currentShop.value = {
    ...futureShop.value,
    shopBlueprints: [...futureShop.value.shopBlueprints],
    shopItems: [...futureShop.value.shopItems]
  };
  refreshShop(true);
  player.value.canPlace = false;

  if (isRogueTutorialActive.value) {
    appDialogueEvent.value = 'load:node0Start';
    nextTick(() => {
      messagingSystemRef.value?.startNewCampaign(rogueTutorialDialogue as any);
      saveGameState();
    });
  } else {
    appDialogueEvent.value = null;
  }
}
const showCollection = ref(false);
const showSpriteSheet = ref(false);

function handleCampaignNodeCleared(nodeId: string) {
  if (!campaignClearedNodes.value.includes(nodeId)) {
    campaignClearedNodes.value.push(nodeId);
  }
  appDialogueEvent.value = `clear:${nodeId}`;
  messagingSystemRef.value?.triggerNodeCleared(nodeId);
}

function incrementMapProgress(row?: number) {
  player.value.extraDifficulty = 0;
  if (typeof row === 'number') {
    player.value.mapProgress = row;
  } else {
    const currentNode = worldMapRef.value?.world?.nodes?.[worldMapRef.value?.currentNodeId];
    if (currentNode) {
      player.value.mapProgress = getNodeRow(currentNode);
    } else {
      player.value.mapProgress++;
    }
  }
  //console.log('progress increased:', mapProgress.value)
  if (player.value.hasAdmin('Clippy') && player.value.difficulty !== 0) {
    reapplyTutorialTooltips(200);
  }
}

function openMainMenu() {
  StorageManager.unlocksDisabled = false;
  Piece.currentTurnVisualTeam = null;
  showBoard.value = false;
  showSummary.value = false;
  showMatchSummary.value = false;
  showMap.value = false;
  showShop.value = false;
  showCompiler.value = false;
  showAltar.value = false;
  showDuplicator.value = false;
  showWorkbench.value = false;
  showPlayer2Inventory.value = false;
  showTurnSwitcher.value = false;
  turnSwitcherResolver = null;
  shopsCompletedThisRound.value = 0;
  firstTurnsCompleted.value = 0;
  roundHasStarted.value = false;
  hasWonRound.value = false;
  isFirstTurn.value = true;
  isPlayer2FirstTurn.value = false;
  activeTurnPlayer.value = 1;
  bossAdmins.value = [];
  activePieces.value = [];
  originalPieces.value = [];
  lastTurnPieces.value = [];
  graveyard.value = [];
  playerSpawns.value = [];
  originalSpawns.value = [];
  originalTiles.value = [];
  foggedTiles.value = [];
  selectedPiece.value = null;
  pieceToPlace.value = null;
  worldSeed.value = 0;
  player.value = createDefaultPlayer();
  player1.value = player.value;
  player2.value = null;
  currentAppMode.value = 'mainMenu';
  sessionStorage.clear();
}

function startQuickMatch(config: QuickMatchConfig) {
  StorageManager.unlocksDisabled = true;
  Piece.currentTurnVisualTeam = 'player';
  quickMatchConfig.value = config;
  quickMatchRound.value = 1;
  setTutorialTooltipsDisabled(true);
  clearTooltips();

  const p1 = new Player(
    'U+1F60A',
    config.money,
    config.memory,
    config.adminSlots,
    [],
    [],
    [],
    config.rounds,
    5,
    0,
    0,
    0,
    0,
    0,
    499
  );
  p1.difficulty = config.vs === 'cpu' ? config.difficulty : 1;
  player1.value = p1;

  if (config.vs === '1v1') {
    const p2 = new Player(
      'U+1F60A',
      config.money,
      config.memory,
      config.adminSlots,
      [],
      [],
      [],
      config.rounds,
      5,
      0,
      0,
      0,
      0,
      0,
      499
    );
    p2.difficulty = 1;
    player2.value = p2;
  } else {
    player2.value = null;
  }

  activeTurnPlayer.value = 1;
  player.value = player1.value;
  startQuickMatchShopPhase();
}

function startQuickMatchShopPhase() {
  const config = quickMatchConfig.value;
  if (!config) return;

  const rawSeed = Math.random().toString(36).substring(2, 10).toUpperCase();
  quickMatchShopSeed.value = rawSeed;
  currentSeed.value = rawSeed;
  Random.setSeed(rawSeed);

  showBoard.value = false;
  showMap.value = false;
  showSummary.value = false;
  showMatchSummary.value = false;
  showCompiler.value = false;
  showAltar.value = false;
  showDuplicator.value = false;
  showWorkbench.value = false;
  showTurnSwitcher.value = false;
  turnSwitcherResolver = null;
  shopsCompletedThisRound.value = 0;
  firstTurnsCompleted.value = 0;
  roundHasStarted.value = false;
  hasWonRound.value = false;
  isFirstTurn.value = true;
  isPlayer2FirstTurn.value = config.vs === '1v1';
  bossAdmins.value = [];
  activePieces.value = [];
  originalPieces.value = [];
  lastTurnPieces.value = [];
  graveyard.value = [];
  playerSpawns.value = [];
  selectedPiece.value = null;
  pieceToPlace.value = null;

  const starter: 1 | 2 = config.vs === '1v1' ? roundStartingPlayer.value : 1;
  activeTurnPlayer.value = starter;
  player.value = (starter === 2 && player2.value) ? player2.value : player1.value;
  Piece.currentTurnVisualTeam = starter === 2 ? 'enemy' : 'player';
  player.value.canPlace = false;

  currentAppMode.value = 'quickMatch';
  gameStarted.value = true;
  showInventory.value = starter === 1;
  showPlayer2Inventory.value = starter === 2;

  const { blueprints, items } = generateShopStock(false);
  const initialRerollCost = player.value.hasAdmin('Wheel of Dharma') ? 0 : (player.value.hasAdmin('Slots') ? 3 : 5);
  currentShop.value = {
    shopBlueprints: blueprints,
    shopItems: items,
    rerollCost: initialRerollCost,
    prevFib: 0,
    currentFib: 1,
    hasStolenFromThisShop: false
  };
  showShop.value = true;
  canProceedFromShop.value = true;
  shopDisabled.value = false;

  if (config.vs === '1v1') {
    const starterName = starter === 1 ? config.player1Name : config.player2Name;
    yourTurnWarningText.value = `${starterName.toUpperCase()}'S TURN`;
    yourTurnWarning.value = true;
    setTimeout(() => yourTurnWarning.value = false, 500);
  } else {
    yourTurnWarningText.value = "YOUR TURN";
  }
}

async function startQuickMatchBattle() {
  const config = quickMatchConfig.value;
  if (!config) return;

  Random.setSeed(`${quickMatchShopSeed.value}-R${quickMatchRound.value}`);
  const starter: 1 | 2 = config.vs === '1v1' ? roundStartingPlayer.value : 1;
  activeTurnPlayer.value = starter;
  player.value = (starter === 2 && player2.value) ? player2.value : player1.value;
  Piece.currentTurnVisualTeam = config.vs === '1v1' ? (starter === 2 ? 'enemy' : 'player') : null;
  firstTurnsCompleted.value = 0;

  for (const bp of player1.value.programs) bp.isPlaced = false;
  for (const admin of player1.value.admins) admin.disabled = false;
  if (player2.value) {
    for (const bp of player2.value.programs) bp.isPlaced = false;
    for (const admin of player2.value.admins) admin.disabled = false;
  }

  if (config.vs === 'cpu') {
    const chosenCompany = config.companyName === 'Random'
      ? Random.pick(companies)
      : (companies.find(c => c.name === config.companyName) ?? companies[0]);

    bossAdmins.value = [];
    for (let i = 0; i < config.bosses; i++) {
      const b = rollBoss(config.difficulty, bossAdmins.value);
      bossAdmins.value.push(b);
    }

    const rawLevel = generateNode(config.difficulty, 0);
    const { processedPieces } = processSpawnPoints(
      rawLevel.pieces as any,
      (chosenCompany.pieceList && chosenCompany.pieceList.length > 0) ? chosenCompany.pieceList : allPieces,
      config.difficulty,
      0
    );
    rawLevel.pieces = processedPieces;
    yourTurnWarningText.value = "YOUR TURN";
    showInventory.value = true;
    showPlayer2Inventory.value = false;
    await selectLevel(rawLevel, chosenCompany, 0, 0);
  } else {
    const chosenCompany = companies[0];
    bossAdmins.value = [];
    isPlayer2FirstTurn.value = true;

    const rawLevel = generateNode(1, 0, {
      spawns: config.spawns,
      mapSize: config.mapSize,
      is1v1: true
    });
    rawLevel.pieces = rawLevel.pieces.map((p: any) => {
      const sp = new Spawn(p.headPosition, p.team);
      sp.tiles = [p.headPosition];
      return sp;
    });

    showInventory.value = starter === 1;
    showPlayer2Inventory.value = starter === 2;
    await selectLevel(rawLevel, chosenCompany, 0, 0);

    const starterName = starter === 1 ? config.player1Name : config.player2Name;
    yourTurnWarningText.value = `${starterName.toUpperCase()}'S TURN`;
    yourTurnWarning.value = true;
    setTimeout(() => yourTurnWarning.value = false, 500);
  }
}

function handleQuickMatchNextRound() {
  const config = quickMatchConfig.value;
  if (!config) return;
  quickMatchRound.value++;
  showMatchSummary.value = false;

  for (const bp of player1.value.programs) bp.isPlaced = false;
  if (player2.value) {
    for (const bp of player2.value.programs) bp.isPlaced = false;
  }

  startQuickMatchShopPhase();
}

function handleQuickMatchReplay() {
  if (!quickMatchConfig.value) return;
  showMatchSummary.value = false;
  startQuickMatch(quickMatchConfig.value);
}

function retryCurrentSeed() {
  if (!currentSeed.value) return;
  const input = currentSeed.value.trim();
  const prefix = input.charAt(0);
  let rawSeed = input.substring(1);
  let parsedStake: number | undefined = player.value.stake;

  const possibleStake = parseInt(input.charAt(1), 10);
  if (!isNaN(possibleStake)) {
    parsedStake = possibleStake;
    rawSeed = input.substring(2);
  }

  const os = allOSes.find(o => o.prefix === prefix) || allOSes.find(o => o.unicode === player.value.osunicode) || allOSes[0];

  StorageManager.clearSaveGame();
  StorageManager.clearPinnedGame();
  pinnedState.value = null;
  createNewPlayer({ os, seed: rawSeed, stake: parsedStake });
  nextTick(() => {
    worldMapRef.value?.resetMap();
    saveGameState();
  });
}
const showFastControls = ref<boolean>(true);
function toggleFastControls() {
  showFastControls.value = !showFastControls.value
}
const showStats = ref<boolean>(true);
function toggleStats() {
  showStats.value = !showStats.value;
}

function sellBlueprint(pieceId: string) {
  // find the index
  const idx = player.value.programs.findIndex(p => p.id === pieceId);
  if (idx === -1) return; // piece not found

  const piece = player.value.programs[idx];

  // remove from programs
  player.value.programs.splice(idx, 1);
  pieceToPlace.value = null;
  if (selectedPiece.value && !(selectedPiece.value instanceof Piece) && selectedPiece.value.id === pieceId) {
    selectedPiece.value = null;
  }
  // refund money (e.g., half cost or some formula)
  const appraisalBonus = player.value.hasAdmin('Appraisal') ? 2 : 1;
  player.value.money += piece.rarity * appraisalBonus;
}

function sellItem(itemId: string) {
  const idx = player.value.items.findIndex(i => i.id === itemId);
  if (idx === -1) return;
  const item = player.value.items[idx];
  player.value.items.splice(idx, 1);
  const appraisalBonus = player.value.hasAdmin('Appraisal') ? 1 : 2;
  player.value.money += Math.round(item.cost / appraisalBonus);
}

async function syncLLMAdmins(adminsList = player.value.admins) {
  if (!adminsList.some(a => a.name === 'LLM')) return;
  for (let i = 0; i < adminsList.length; i++) {
    const current = adminsList[i];
    if (current instanceof LLM) {
      await current.copyAdmin(i > 0 ? adminsList[i - 1] : undefined, {
        player: player.value,
        increaseDifficulty,
        decreaseDifficulty
      });
    }
  }
}

async function handleReorderAdmins(newOrder: Admin[]) {
  player.value.admins = newOrder;
  await syncLLMAdmins(newOrder);
}

async function sellAdmin(itemId: string) {//TODO NEXT
  const idx = player.value.admins.findIndex(i => i.id === itemId);
  if (idx === -1) return;
  const admin = player.value.admins[idx];
  if (admin.triggerType === 'other' && admin.targetType === 'player') {
    await admin.remove({ player: player.value, increaseDifficulty, decreaseDifficulty });
  }
  player.value.admins.splice(idx, 1);
  await syncLLMAdmins();
  const appraisalBonus = player.value.hasAdmin('Appraisal') ? 1 : 2;
  player.value.money += Math.round(admin.cost / appraisalBonus);
}

function handleApplyItem(payload: { item: Item, id: string }) {
  const item = payload.item;
  if (boardDisabled.value && ['playerAndGame', 'piecesAndBoard', 'piece', 'gameState'].includes(item.targetType)) {
    return;
  }
  const itemMult = player.value.itemMult;
  console.log('itemMult:', itemMult);
  if (item.targetType === 'playerAndGame') {
    if (item.name === 'Jar') {
      if (selectedPiece.value instanceof Piece && selectedPiece.value.team === 'enemy' && selectedPiece.value.defenceRemaining <= 0 && selectedPiece.value.tiles.length <= 1) {
        item.apply({ id: selectedPiece.value.id, activePieces: activePieces.value, player: player.value }, itemMult);
        player.value.removeItem(item);
        deselectPiece();
      }
    } else {
      item.apply({ id: selectedPiece.value?.id || '', activePieces: activePieces.value, player: player.value }, itemMult);
    }
    return;
  }
  if (item.targetType === 'piecesAndBoard') {
    item.apply({ activePieces: activePieces.value, board: level.value.tiles }, itemMult);
    playerSpawns.value = newPlacementHighlights();
    console.log('playerSpawns after item use:', playerSpawns.value);
    player.value.removeItem(item);
  }
  //check it is to be applied to playerBlueprints
  if (item.targetType === "blueprint") {
    const id = payload.id || (!(selectedPiece.value instanceof Piece) ? selectedPiece.value?.id : '') || '';
    const blueprint = player.value.programs.find(bp => bp.id === id);
    if (!blueprint) return;
    player.value.applyItemToPieceBlueprint({ item, id }, itemMult);
    return;
  }
  if (item.targetType === "piece" && selectedPiece.value instanceof Piece) {
    const id = selectedPiece.value?.id;
    const piece = activePieces.value.find(p => p.id === id);
    if (!piece) return;
    item.apply(piece, itemMult);
    player.value.removeItem(item)
    return;
  }

  if (item.targetType === "player") {
    item.apply(player.value, itemMult);
    if (!['Gift Box', 'Genie', 'Mystery Box', 'Pinata', 'Pandora', 'Dupe'].includes(item.name)) {
      player.value.removeItem(item);
    }
  }

  if (item.targetType === "shopItem" && item.name === 'Voucher') {
    console.log('using voucher on ', shopTarget.value?.name)
    if(currentAppMode.value === 'campaign'){
      if (shopTarget.value?.id) {
      const id = shopTarget.value.id;
      const shopBP = campaignBlueprints.value.find(p => p.id === id);
      const shopItem = shopItems.value.find(i => i.id === id);
      const shopAdmin = campaignAdmins.value.find(a => a.id === id);
      if (shopBP) {
        item.apply(shopBP, 1)
        player.value.removeItem(item)
      }
      if (shopItem) {
        item.apply(shopItem, 1)
        player.value.removeItem(item)
      }
      if (shopAdmin) {
        item.apply(shopAdmin, 1)
        player.value.removeItem(item)
      }
    }
      
    }
    if (shopTarget.value?.id) {
      const id = shopTarget.value.id;
      const shopBp = shopBlueprints.value.find(p => p.id === id);
      const shopItem = shopItems.value.find(i => i.id === id);
      if (shopBp) {
        item.apply(shopBp, 1)
        player.value.removeItem(item)
        saveGameState();
      }
      if (shopItem) {
        item.apply(shopItem, 1)
        player.value.removeItem(item)
        saveGameState();
      }
    }
  }

  if (item.targetType === 'gameState') {
    if (item.name === 'Sleep on it') {
      if (worldMapRef.value && currentAppMode.value !== 'campaign') {
        const result = worldMapRef.value.rerollConnectedNodes();
        if (result?.rerolledUnvisitedShop) {
          refreshShop(true);
        }
        player.value.removeItem(item);
        saveGameState();
      }
      return;
    }
    if (item.name === 'Pin') {
      player.value.removeItem(item);
      const snapshot = getSerializedGameState();
      if (snapshot) {
        pinnedState.value = snapshot;
        StorageManager.savePinnedGame(snapshot);
      }
      saveGameState();
      return;
    }
    if (item.name === 'Hourglass') {
      reloadLevel();
      player.value.removeItem(item);
    }
    if (item.name === 'Magic Wand') {
      //if(player placed last turn, (there is an extra player piece in active not in lastturn) find the blueprint by piece name in player.programs and renew that blueprint if it exists)
      //then:
      const lastIds = new Set(lastTurnPieces.value.map(p => p.id));
      const newPiece = activePieces.value.find(p => !lastIds.has(p.id)) || null;
      if (newPiece) {
        const bp = player.value.programs.find(
          bp => bp.name === newPiece.name
        );
        if (bp) {
          bp.isPlaced = false; // or bp.reset(), if you have a helper
        }
      }
      activePieces.value = lastTurnPieces.value.map(p => p.clone());
      // pieces in lastTurn but NOT in activePieces
      const diedThisTurn = lastTurnPieces.value.filter(
        lp => !activePieces.value.some(ap => ap.id === lp.id)
      );

      diedThisTurn.forEach(dead => {
        const idx = graveyard.value.findIndex(g => g.id === dead.id);
        if (idx !== -1) {
          graveyard.value.splice(idx, 1); // remove from graveyard
        }
      });
      activePieces.value.forEach(piece => {
        piece.movesRemaining = piece.moves;
        piece.actions = 1
      })
      player.value.removeItem(item);
      player.value.canMove = true;
      player.value.canPlace = true;
      player.value.canAction = true;
    }
    item.apply(activePieces.value, itemMult);
    player.value.removeItem(item)// not working for keygen?
  }

  /*if(item.targetType === 'piecesAndBoard'){
    item.apply(activePieces, level.value.tiles);//{activePieces, board }: {activePieces: Piece[], board: Coordinate[] }
  }*/

  console.warn("Item has unknown target type:", item.targetType);
  //selectedPiece.value =
}
//or gameState
//or shop/shop items


//SHOP functions
const shopTarget = ref<PieceBlueprint | Item | null>(null);
function clearShopTarget() {
  shopTarget.value = null;
}
function selectShopTarget(target: Item | PieceBlueprint | null) {
  shopTarget.value = target;
}

interface ShopInventory {
  shopBlueprints: PieceBlueprint[];
  shopItems: Item[];
  rerollCost: number;
  prevFib: number;
  currentFib: number;
  hasStolenFromThisShop: boolean;
}

const currentShop = ref<ShopInventory>({
  shopBlueprints: [],
  shopItems: [],
  rerollCost: player.value.hasAdmin('Wheel of Dharma') ? 0 : 5,
  prevFib: 0,
  currentFib: 1,
  hasStolenFromThisShop: false
});

const futureShop = ref<ShopInventory>({
  shopBlueprints: [],
  shopItems: [],
  rerollCost: player.value.hasAdmin('Wheel of Dharma') ? 0 : 5,
  prevFib: 0,
  currentFib: 1,
  hasStolenFromThisShop: false
});

const activeShop = computed(() => shopDisabled.value ? futureShop.value : currentShop.value);

const shopBlueprints = computed({
  get: () => activeShop.value.shopBlueprints,
  set: (val) => { activeShop.value.shopBlueprints = val; }
});
const shopItems = computed({
  get: () => activeShop.value.shopItems,
  set: (val) => { activeShop.value.shopItems = val; }
});
const rerollCost = computed({
  get: () => activeShop.value.rerollCost,
  set: (val) => { activeShop.value.rerollCost = val; }
});
const hasStolenFromThisShop = computed({
  get: () => activeShop.value.hasStolenFromThisShop,
  set: (val) => { activeShop.value.hasStolenFromThisShop = val; }
});
const canProceedFromShop = ref<boolean>(false);

function buildShopStockFromContents(contents: string[]) {
  const appraisalDiscount = 2 * player.value.admins.filter(a => a.name === 'Appraisal').length;
  const allItemsAndAdmins: ItemConstructor[] = [...allItems, ...allAdmins];
  const blueprints: PieceBlueprint[] = [];
  const items: Item[] = [];

  for (const rawName of contents) {
    const pName = rawName.trim();
    const p = allPieces.find(x => x.name === pName || (pName === 'Banana' && x.name === 'Banana Peel'));
    if (p) {
      blueprints.push(makeBlueprint(p, undefined, appraisalDiscount));
    } else {
      const iClass = allItemsAndAdmins.find(x => x.name === pName);
      if (iClass) {
        const itemInst = new iClass();
        if (appraisalDiscount) {
          itemInst.cost = Math.max(0, itemInst.cost - appraisalDiscount);
        }
        items.push(itemInst);
      }
    }
  }
  return { blueprints, items };
}

function generateShopStock(allowFixed: boolean = true) {
  const appraisalDiscount = 2 * player.value.admins.filter(a => a.name === 'Appraisal').length;

  if (allowFixed) {
    const shopNode = worldMapRef.value?.world?.nodes?.shop;
    if (shopNode?.shopContents) {
      const list = typeof shopNode.shopContents === 'string'
        ? shopNode.shopContents.split(',').map((s: string) => s.trim())
        : shopNode.shopContents;
      return buildShopStockFromContents(list);
    }
    if (player.value.difficulty <= 0) {
      return buildShopStockFromContents(['Banana Peel', 'Sling', 'Lance', 'Mushroom', 'Iron', 'Chedda']);
    }
  }

  const ownedAdmins = new Set(player.value.admins.map(a => a.name));
  const availableAdmins = (player.value.hasAdmin('Bouquet')) ? allAdmins : allAdmins.filter(AdminClass => !ownedAdmins.has(AdminClass.name));
  const allItemsAndAdmins: ItemConstructor[] = [...allItems, ...availableAdmins];

  const classes = [
    pickWeightedRandom(allPieces, player.value),
    pickWeightedRandom(allPieces, player.value),
    pickWeightedRandom(allPieces, player.value),
  ];
  const blueprints = classes.map(c => makeBlueprint(c.class, c.variant ?? undefined, appraisalDiscount));

  const items = [
    pickWeightedRandomItem(allItemsAndAdmins, player.value, appraisalDiscount),
    pickWeightedRandomItem(allItemsAndAdmins, player.value, appraisalDiscount),
    pickWeightedRandomItem(allItemsAndAdmins, player.value, appraisalDiscount),
  ];
  if (player.value.hasAdmin('Department Store')) {
    const extraP = pickWeightedRandom(allPieces, player.value);
    blueprints.push(makeBlueprint(extraP.class, extraP.variant ?? undefined, appraisalDiscount));
    const extraI = pickWeightedRandomItem(allItems, player.value, appraisalDiscount);
    const extraA = pickWeightedRandomItem(availableAdmins, player.value, appraisalDiscount);
    items.push(extraI, extraA);
  }

  items.forEach(item => {
    item.compressed = Random.bool(0.02);
  });

  return { blueprints, items };
}

function refreshShop(isFree: boolean) {
  shopTarget.value = null;
  if (!isFree) {
    // Player is rerolling currentShop
    const shop = currentShop.value;
    if (!player.value.hasAdmin('Wheel of Dharma')) {
      player.value.spend(shop.rerollCost);
      const nextFib = shop.prevFib + shop.currentFib;
      shop.prevFib = shop.currentFib;
      shop.currentFib = nextFib;
      shop.rerollCost += shop.currentFib;
    } else {
      shop.rerollCost = 0;
    }
    const { blueprints, items } = generateShopStock(false);
    shop.shopBlueprints = blueprints;
    shop.shopItems = items;
    saveGameState();
  } else {
    // Standard refresh preps a new futureShop
    const { blueprints, items } = generateShopStock(true);
    const initialRerollCost = player.value.hasAdmin('Wheel of Dharma') ? 0 : (player.value.hasAdmin('Slots') ? 3 : 5);
    futureShop.value = {
      shopBlueprints: blueprints,
      shopItems: items,
      rerollCost: initialRerollCost,
      prevFib: 0,
      currentFib: 1,
      hasStolenFromThisShop: false
    };
  }
}

function addBlueprintToInventory(bp: PieceBlueprint){
  player.value.addProgram(bp);
  StorageManager.recordUsage('programs', bp.name);
  shopTarget.value = null;
  if (player.value.hasAdmin('Clippy') && player.value.difficulty !== 0) {
    reapplyTutorialTooltips(200);
  }
}
function buyBlueprint(bp: PieceBlueprint) {
  shopBlueprints.value = shopBlueprints.value.filter(b => b.id !== bp.id);
  player.value.spend(bp.cost);
  if (player.value.hasAdmin('Piggy')) {
    player.value.money += 2;
  }
  addBlueprintToInventory(bp);
  saveGameState();
}
function stealBlueprint(bp: PieceBlueprint) {
  shopBlueprints.value = shopBlueprints.value.filter(b => b.id !== bp.id);
  if (player.value.hasAdmin('Five Finger Discount') && !hasStolenFromThisShop.value) {
    hasStolenFromThisShop.value = true;
  }
  addBlueprintToInventory(bp);
  saveGameState();
}
async function addItemToinventory(item: Item) {
  // decide which inventory to place it in
  if (item instanceof Admin) {
    player.value.admins.push(item);
    StorageManager.unlockAdmin(item.name);
    StorageManager.recordUsage('admins', item.name);
    if (item.targetType === 'player' && item.triggerType == 'other') {
      await item.apply({ player: player.value, increaseDifficulty, decreaseDifficulty })
    }
  } else {
    player.value.items.push(item);
    StorageManager.unlockItem(item.name);
    StorageManager.recordUsage('items', item.name);
  }
  shopTarget.value = null;
  if (player.value.hasAdmin('Clippy') && player.value.difficulty !== 0) {
    reapplyTutorialTooltips(200);
  }
}
function trackCampaignShopPurchase(itemName: string) {
  if (currentAppMode.value === 'campaign' && currentShopNodeId.value) {
    if (!campaignShopPurchases.value[currentShopNodeId.value]) {
      campaignShopPurchases.value[currentShopNodeId.value] = [];
    }
    campaignShopPurchases.value[currentShopNodeId.value].push(itemName);
  }
}

async function buyItem(item: Item) {
  shopItems.value = shopItems.value.filter(i => i.id !== item.id);
  campaignItems.value = campaignItems.value.filter(i => i.id !== item.id);
    campaignAdmins.value = campaignAdmins.value.filter(i => i.id !== item.id);
    trackCampaignShopPurchase(item.name);
  player.value.spend(item.cost);
  if (player.value.hasAdmin('Piggy')) {
    player.value.money += 2;
  }
  await addItemToinventory(item);
  saveGameState();
}
async function stealItem(item: Item) {
  shopItems.value = shopItems.value.filter(i => i.id !== item.id);
  campaignItems.value = campaignItems.value.filter(i => i.id !== item.id);
  campaignAdmins.value = campaignAdmins.value.filter(i => i.id !== item.id);
  trackCampaignShopPurchase(item.name);
  if (player.value.hasAdmin('Five Finger Discount') && !hasStolenFromThisShop.value) {
    hasStolenFromThisShop.value = true;
  }
  await addItemToinventory(item);
  saveGameState();
}

const showShop = ref(false)
const showCompiler = ref(false)
const showAltar = ref(false)
const showDuplicator = ref(false)
const showWorkbench = ref(false)
const showMap = ref(false)
const showBoard = ref(false)

watch(showBoard, (isOpen) => {
  console.log(`[AudioFade] showBoard watcher triggered! isOpen = ${isOpen}`);
  if (isOpen) {
    fadeAudio(ambientAudio, 0);
    fadeAudio(backgroundAudio, 1);
  } else {
    fadeAudio(ambientAudio, 1);
    fadeAudio(backgroundAudio, 0);
  }
}, { immediate: true });
//--shop-----

//round logic
const roundHasStarted = ref(false);//player
//pieceMap to track occupied spaces
const activePieces = ref<InstanceType<typeof Piece>[]>([]);
const graveyard = ref<InstanceType<typeof Piece>[]>([]);
//Record: key ID, Modifier for piece with that ID
//stats should be applied to activePieces after select level
const bossAdmins = ref<Admin[]>([]);
function addBossAdmin(admin: Admin) {
  bossAdmins.value.push(admin)
  StorageManager.unlockBoss(admin.name);
}
function replaceBosses(admins: Admin[]) {
  bossAdmins.value = admins;
}

async function handleApplyAdmins(trigger: AdminTrigger, id: string, piece?: Piece, onAdminTriggered?: () => Promise<void>) {//admin and target
  const playerAdmins = player.value.admins;
  for (const admin of playerAdmins) {
    if (admin.disabled) continue;
    if (trigger === admin.triggerType) {
      if (admin.triggerType === 'onTurnStart' || admin.triggerType === 'onRoundLoss') {
        admin.isTriggering = true;
        setTimeout(() => admin.isTriggering = false, 500);
      }
      // sort through target types, decide what to pass
      console.log(admin.name, 'trigger', trigger)
      if (admin.targetType === 'gameState') {
        await admin.apply({ id: id, activePieces: activePieces.value, piece })
      }
      if (admin.targetType === 'playerAndGame') {
        await admin.apply({ id: id, activePieces: activePieces.value, player: player.value, piece })
      }
      if (admin.targetType === 'piecesAndBoard') {
        await admin.apply({ activePieces: activePieces.value, board: level.value.tiles, piece })
      }
      if (admin.targetType === 'player') {
        await admin.apply({ player: player.value, piece })
      }
      if (onAdminTriggered) await onAdminTriggered();
    }
  }
  //we do bosses second for onPlacement immunities to take effect
  if (!player.value.hasAdmin('Umbrella')) {
    for (const admin of bossAdmins.value) {
      admin.disabled = false;
      if (trigger === admin.triggerType) {//'onTurnStart' 'onRoundEnd' 'onReceiveDamage' 'onRoundLoss'  | 'other';
        if (admin.triggerType === 'onTurnStart' || admin.triggerType === 'onRoundLoss') {
          admin.isTriggering = true;
          setTimeout(() => admin.isTriggering = false, 500);
        }
        // sort through target types, decide what to pass
        if (admin.targetType === 'player') {
          await admin.apply({ player: player.value })
        }
        if (admin.targetType === 'gameState') {
          await admin.apply({ id: id, activePieces: activePieces.value, piece })
        }
        if (admin.targetType === 'playerAndGame') {
          await admin.apply({ id: id, activePieces: activePieces.value, player: player.value, piece })
        }
        if (admin.targetType === 'piecesAndBoard') {
          await admin.apply({ activePieces: activePieces.value, board: level.value.tiles, piece })
        }
        if (admin.targetType === 'all') {
          await admin.apply({ id, activePieces: activePieces.value, removeCallback: removePiece, board: level.value.tiles, player: player.value, playerSpawns: playerSpawns.value, bosses: bossAdmins.value });//, graveyard: graveyard.value})
        }
        if (onAdminTriggered) await onAdminTriggered();
      }
    }
  } else {
    for (const admin of bossAdmins.value) {
      admin.disabled = true;
    }
  }
}

const selectedPiece = ref<Piece | PieceBlueprint | null>(null)
const playerSpawns = ref<Coordinate[]>([]);
const isPlacing = ref(false);//player
const isMoving = ref(false);//player
const hasFinishedTurn = ref(false);//player
const isFirstTurn = ref(true);//player
const pieceToPlace = ref<PieceBlueprint | null>(null);
//world logic
const showSummary = ref(false);//player
const level = ref(castled);//tiles
const displayEditor = ref(false);
const foggedTiles = ref<Coordinate[]>([]);//player

function clearFog() {
  if (!player.value.fogged) return;
  const revealKeys = new Set<string>();
  playerSpawns.value.forEach(p => revealKeys.add(`${p.x},${p.y}`));

  const levelSet = new Set(level.value.tiles.map(t => `${t.x},${t.y}`));
  /*if (selectedPiece.value) {//for persistant clearance
    const piece = selectedPiece.value;  
    const rangeTiles = getTilesInRange(piece.headPosition, piece.range, levelSet);
    rangeTiles.forEach(t => revealKeys.add(`${t.x},${t.y}`));
  }*/

  //for non persistent clearance - we need to do all active pieces every time
  activePieces.value.forEach(pieceToCheck => {
    if (pieceToCheck.team === 'player') {
      const rangeTiles = getTilesInRange(pieceToCheck.headPosition, pieceToCheck.range, levelSet);
      rangeTiles.forEach(t => revealKeys.add(`${t.x},${t.y}`));
      pieceToCheck.tiles.forEach(t => revealKeys.add(`${t.x},${t.y}`));
    }
  });

  // 2. Filter the foggedTiles by checking if their key exists in the revealKeys Set
  // This removes both spawns and piece-range in one go without overwriting
  foggedTiles.value = foggedTiles.value.filter(tile =>
    !revealKeys.has(`${tile.x},${tile.y}`)
  );
}

//map
const toggleMap = () => {
  showMap.value = !showMap.value;
}
const activeSummaryNodeId = computed(() =>
  currentAppMode.value === 'campaign'
    ? currentCampaignNodeId.value
    : (worldMapRef.value?.currentNodeId || null)
);

const openSummary = (state: boolean) => {
  showSummary.value = state;
  if (state) {
    const nodeId = activeSummaryNodeId.value;
    if (nodeId) {
      appDialogueEvent.value = `${nodeId}-summary`;
      messagingSystemRef.value?.triggerRoundSummary(nodeId);
    }
  }
}

const renewBlueprints = async () => {
  for (const blueprint of player.value.programs) {
    blueprint.isPlaced = false;
  };
}

const lastTurnPieces = ref<InstanceType<typeof Piece>[]>([]);//player
const originalPieces = ref<InstanceType<typeof Piece>[]>([]);//player
const originalSpawns = ref<Coordinate[]>([]);//player
const originalTiles = ref<Coordinate[]>([]);
const originalPlayerPieceIds = ref<string[]>([]);
const currentCompany = ref<Company>({ iconID: 499, name: 'Player', abbr: '', unicode: player.value.osunicode || '', pieceList: [], tileColor: "rgb(17, 31, 15)", edgeColor: "rgb(156, 201, 84)" });

async function selectLevel(newLevel: Level, company: Company, difficultyMod: number, lReward: number, _pSpawns?: Coordinate[], nodeId?: string) {//load level, start 
  bgProgress.value++;
  if (currentAppMode.value === 'campaign') {
    currentCampaignNodeId.value = nodeId || null;
  }
  boardDisabled.value = false;
  pieceToPlace.value = null;
  currentCompany.value = { ...company };
  showBoard.value = true;
  showMap.value = false;
  hasWonRound.value = false;
  roundHasStarted.value = true;
  renewBlueprints()//shouldnt be needed in final;
  for (const admin of player.value.admins) {
    admin.disabled = false;
  }
  hasFinishedTurn.value = false;
  player.value.canPlace = true;
  player.value.canMove = true;
  player.value.canAction = true;
  isFirstTurn.value = true;
  activePieces.value = [];
  originalPlayerPieceIds.value = [];
  graveyard.value = [];
  const clonedLevel = JSON.parse(JSON.stringify(newLevel));
  level.value = clonedLevel;
  originalTiles.value = clonedLevel.tiles.map((t: Coordinate) => ({ ...t }));
  player.value.nextReward = lReward;
  const newPieces = rehydratePieces(clonedLevel.pieces);
  player.value.extraDifficulty = difficultyMod;
  activePieces.value = newPieces;

  // Assign player spawn points in a completely foolproof way
  /*let playerSpawnCoords = newPlacementHighlights();
  if (pSpawns && pSpawns.length > 0) {
    playerSpawnCoords = pSpawns;
  } else {
    // Fallback 1: Extract spawn coordinates from the player spawn pieces in newPieces (if any)
    const piecesWithSpawns = newPieces.filter(p => p.team === 'player' && p.name === 'Spawn');
    if (piecesWithSpawns.length > 0) {
      playerSpawnCoords = piecesWithSpawns.map(p => p.headPosition);
    }
  }
  
  // Fallback 2: Last resort if still empty, use the first tile of the level
  if (playerSpawnCoords.length === 0 && newLevel.tiles && newLevel.tiles.length > 0) {
    playerSpawnCoords = [newLevel.tiles[0]];
  }
  */

  playerSpawns.value = newPlacementHighlights();//playerSpawnCoords;
  originalSpawns.value = newLevel.pieces.map(s => ({ ...s }));
  console.log(playerSpawns.value);

  console.log('originalSpawns: ', originalSpawns.value);
  //originalSpawns.value = [...playerSpawns.value];
  originalPieces.value = activePieces.value.map(p => p.clone());
  //originalSpawns.value = playerSpawns.value.map(s => ({ ...s }));
  boardRef.value.clearHighlights();
  if (!isQuickMatch1v1.value) {
    await handleApplyAdmins('onRoundStart', '');
  }
  if (player.value.fogged) {
    foggedTiles.value = [...level.value.tiles];
    clearFog();
  }
}

async function handleProceed() {
  renewBlueprints();//after applyadmins for school, after roundend for collector
  bgProgress.value++;
  for (const admin of player.value.admins) {
    if (admin.onRoundEnd) admin.onRoundEnd();
  };
  const currentBossAdmins = [...bossAdmins.value];
  for (const admin of currentBossAdmins) {
    if (admin.onRoundEnd) admin.onRoundEnd({ player: player.value, bosses: bossAdmins.value });
  };
  openSummary(false);
  const clearedRogueNodeId = currentAppMode.value !== 'campaign' ? worldMapRef.value?.currentNodeId : null;
  if (currentAppMode.value !== 'campaign') {
    incrementMapProgress();
    if (player.value.mapProgress >= 3) {
      await increaseDifficulty();// make sure new world is generated before we save
      player.value.mapProgress = 0;
      if (player.value.bossesCleared > 6) {
        player.value.hasWonGame = false;
      }
    }
  }
  showBoard.value = false;
  showMap.value = true;
  currentCompany.value.abbr = '';
  currentCompany.value.unicode = player.value.osunicode;
  currentCompany.value.tileColor = 'rgb(17, 31, 15)';
  currentCompany.value.edgeColor = 'rgb(156, 201, 84)';
  if (currentAppMode.value === 'campaign') {
    currentCompany.value.iconID = campaignPlayerIconID.value;
    if (currentCampaignNodeId.value) {
      handleCampaignNodeCleared(currentCampaignNodeId.value);
      currentCampaignNodeId.value = null;
    }
  } else if (clearedRogueNodeId) {
    appDialogueEvent.value = `clear:${clearedRogueNodeId}`;
    messagingSystemRef.value?.triggerNodeCleared(clearedRogueNodeId);
  }
  hasWonRound.value = false;
  saveGameState();

  if (currentAppMode.value === 'campaign' && campaignClearedNodes.value.length > 0) {
    const lastNode = campaignClearedNodes.value[campaignClearedNodes.value.length - 1];
    appDialogueEvent.value = `clear:${lastNode}`;
  }
}

function loadNextSector() {
  if (campaignSectorIndex.value < allCampaignSectors.length - 1) {
    campaignSectorIndex.value++;
    player.value.difficulty ++
    const nextSector = allCampaignSectors[campaignSectorIndex.value];
    campaignWorldMap.value = {
      nodes: JSON.parse(JSON.stringify(nextSector.nodes)),
      startNode: nextSector.startNode,
      dialogueTree: (nextSector as any).dialogueTree
    };
    appDialogueEvent.value = `load:${nextSector.startNode}`;
    saveGameState();
  }
}

function loadPreviousSector() {
  if (campaignSectorIndex.value > 0) {
    campaignSectorIndex.value--;
    player.value.difficulty--;
    const previousSector = allCampaignSectors[campaignSectorIndex.value];
    campaignWorldMap.value = {
      nodes: JSON.parse(JSON.stringify(previousSector.nodes)),
      startNode: previousSector.startNode,
      dialogueTree: (previousSector as any).dialogueTree
    };
    appDialogueEvent.value = `load:${previousSector.startNode}`;
    saveGameState();
  }
}

async function reloadLevel() {
  bgProgress.value++;
  for (const admin of player.value.admins) {
    admin.disabled = false;
    if (admin.onRoundEnd) admin.onRoundEnd();
  };
  const currentBossAdmins = [...bossAdmins.value];
  for (const admin of currentBossAdmins) {
    if (admin.onRoundEnd) admin.onRoundEnd({ player: player.value, bosses: bossAdmins.value });
  };
  renewBlueprints();
  if (originalTiles.value.length > 0) {
    level.value.tiles = originalTiles.value.map(t => ({ ...t }));
  }
  activePieces.value = originalPieces.value.map(p => p.clone());
  originalPlayerPieceIds.value = [];
  //if piece has no tiles, use headposition
  graveyard.value = [];
  lastTurnPieces.value = originalPieces.value.map(p => p.clone());
  console.log('originalspawns on reload:', originalSpawns.value);
  playerSpawns.value = newPlacementHighlights();//originalSpawns.value.map(s => ({ ...s }));//not working?
  console.log('playerSpawns on reload:', playerSpawns.value);
  selectedPiece.value = null;
  isPlacing.value = true;//highlights should be highlighted be this
  openSummary(false);
  await handleApplyAdmins('onRoundStart', '');
  roundHasStarted.value = true;
  isFirstTurn.value = true;//playerSpawns should be fixed here
  if (player.value.fogged) {
    foggedTiles.value = [...level.value.tiles];
    clearFog();
  }
  player.value.canPlace = true;
  player.value.canMove = true;
  player.value.canAction = true;
  hasFinishedTurn.value = false;
  console.log('playerSpawns on reload 2:', playerSpawns.value);//still correct. Are they just not being displayed??
  //player.canPlace && (placementMode || isFirstTurn)
}

async function handleReturnToMap() {
  if (currentAppMode.value === 'campaign') {
    currentCampaignNodeId.value = null;
    showBoard.value = false;
    showSummary.value = false;
    showMap.value = true;
    roundHasStarted.value = false;
    currentCompany.value.abbr = '';
    currentCompany.value.unicode = player.value.osunicode;
    currentCompany.value.tileColor = 'rgb(17, 31, 15)';
    currentCompany.value.edgeColor = 'rgb(156, 201, 84)';
    currentCompany.value.iconID = campaignPlayerIconID.value;
    saveGameState();
    return;
  }
  
  if (!worldMapRef.value) return;
  worldMapRef.value.rollbackNode();
  showBoard.value = false;
  showSummary.value = false;
  showMap.value = true;
  roundHasStarted.value = false;
  saveGameState();
}



//game loop
const shopDisabled = ref<boolean>(false);
const boardDisabled = ref<boolean>(false);

function openDisabledBoard(newLevel: Level, company: Company) {
  boardDisabled.value = true;
  pieceToPlace.value = null;
  selectedPiece.value = null;
  isPlacing.value = false;
  isMoving.value = false;
  hasFinishedTurn.value = false;
  isFirstTurn.value = false;
  roundHasStarted.value = false;
  player.value.canPlace = false;
  player.value.canMove = false;
  player.value.canAction = false;
  playerSpawns.value = [];

  currentCompany.value = { ...company };
  const clonedLevel = JSON.parse(JSON.stringify(newLevel));
  level.value = clonedLevel;
  activePieces.value = rehydratePieces(clonedLevel.pieces);

  boardRef.value?.clearHighlights();
  showMap.value = false;
  showBoard.value = true;
}

function closeDisabledBoard() {
  boardDisabled.value = false;
  showBoard.value = false;
  showMap.value = true;
  selectedPiece.value = null;
  activePieces.value = [];
  boardRef.value?.clearHighlights();
  currentCompany.value.abbr = '';
  currentCompany.value.unicode = player.value.osunicode;
  currentCompany.value.tileColor = 'rgb(17, 31, 15)';
  currentCompany.value.edgeColor = 'rgb(156, 201, 84)';
  if (currentAppMode.value === 'campaign') {
    currentCompany.value.iconID = campaignPlayerIconID.value;
  }
}

const worldMapRef = ref();
const pinnedState = ref<any | null>(StorageManager.getPinnedGame());

function getSerializedGameState() {
  if (!worldMapRef.value && currentAppMode.value !== 'campaign') return null;
  
  const isCampaign = currentAppMode.value === 'campaign';

  const uiState = {
    showBoard: (isCampaign || boardDisabled.value) ? false : showBoard.value,
    showMap: (isCampaign || boardDisabled.value) ? true : showMap.value,

    showShop: showShop.value,
    canProceedFromShop: canProceedFromShop.value,
    shopDisabled: shopDisabled.value,
    showCompiler: showCompiler.value,
    showAltar: showAltar.value,
    showDuplicator: showDuplicator.value,
    showWorkbench: showWorkbench.value,
    roundHasStarted: isCampaign ? false : roundHasStarted.value,
    showSummary: isCampaign ? false : showSummary.value,
    hasWonRound: hasWonRound.value,
    isFirstTurn: isFirstTurn.value,
    foggedTiles: foggedTiles.value,
    currentCompany: currentCompany.value
  };

  const shopState = isCampaign ? null : {
    currentShop: currentShop.value,
    futureShop: futureShop.value
  };

  const boardState = isCampaign ? null : {
    activePieces: activePieces.value,
    originalPieces: originalPieces.value,
    lastTurnPieces: lastTurnPieces.value,
    graveyard: graveyard.value,
    bossAdmins: bossAdmins.value,
    playerSpawns: playerSpawns.value,
    originalSpawns: originalSpawns.value,
    originalTiles: originalTiles.value,
    level: level.value
  };

  let cleanWorld = worldMapRef.value?.world || campaignWorldMap.value;
  if (isCampaign && cleanWorld) {
    cleanWorld = JSON.parse(JSON.stringify(cleanWorld));
    if (cleanWorld.nodes) {
      Object.values(cleanWorld.nodes).forEach((n: any) => {
        delete n.level;
      });
    }
  }

  return serializeGameState(
    player.value,
    cleanWorld,
    worldMapRef.value?.currentNodeId || null,
    worldMapRef.value?.previousNodeId || null,
    worldMapRef.value?.skipsThisLevel || 0,
    worldMapRef.value?.boss || null,
    currentSeed.value,
    boardState,
    uiState,
    shopState,
    worldSeed.value,
    isRogueTutorialActive.value ? (messagingSystemRef.value?.getState() || null) : null
  );
}

function saveGameState() {
  if (currentAppMode.value !== 'rogue' && currentAppMode.value !== 'campaign') return;
  console.log('saving game');
  const serialized = getSerializedGameState();
  if (!serialized) return;
  
  const isCampaign = currentAppMode.value === 'campaign';
  
  if (isCampaign) {
    const campaignData = {
      ...serialized,
      boardState: null,
      campaignSectorIndex: campaignSectorIndex.value,
      campaignClearedNodes: campaignClearedNodes.value,
      campaignShopPurchases: campaignShopPurchases.value,
      campaignPlayerIconID: campaignPlayerIconID.value,
      currentCampaignNodeId: currentCampaignNodeId.value,
      messagingState: messagingSystemRef.value?.getState() || {},
      world: serialized.world
    };
    
    // Calculate total nodes vs cleared nodes for completion percentage
    let totalNodes = 0;
    allCampaignSectors.forEach(sector => {
       totalNodes += Object.keys(sector.nodes).length;
    });
    
    // Only unique clears count towards completion
    const uniqueClears = new Set(campaignClearedNodes.value);
    const completion = totalNodes > 0 ? Math.floor((uniqueClears.size / totalNodes) * 100) : 0;
    
    const metadata = {
      iconID: campaignPlayerIconID.value,
      sector: campaignSectorIndex.value,
      completion: completion
    };
    StorageManager.saveCampaignSlot(campaignSlotIndex.value, campaignData, metadata);
  } else {
    StorageManager.saveGame(serialized);
  }
}

function applySavedState(data: any) {
  if (!data) return;

  const state = rehydrateGameState(data);

  player.value = state.player;
  setTutorialTooltipsDisabled(player.value.difficulty === 0);
  currentSeed.value = state.seed;
  worldSeed.value = state.worldSeed ?? 0;

  currentAppMode.value = 'rogue';
  gameStarted.value = true;
  boardDisabled.value = false;
  selectedPiece.value = null;
  pieceToPlace.value = null;
  isPlacing.value = false;
  isMoving.value = false;
  hasFinishedTurn.value = false;

  const ui = state.uiState || {};
  showBoard.value = ui.showBoard ?? false;
  showMap.value = ui.showMap ?? true;
  showShop.value = ui.showShop ?? false;
  canProceedFromShop.value = ui.canProceedFromShop ?? false;
  shopDisabled.value = ui.shopDisabled ?? false;
  showCompiler.value = ui.showCompiler ?? false;
  showAltar.value = ui.showAltar ?? false;
  showDuplicator.value = ui.showDuplicator ?? false;
  showWorkbench.value = ui.showWorkbench ?? false;
  showSummary.value = ui.showSummary ?? false;
  hasWonRound.value = ui.hasWonRound ?? true;
  roundHasStarted.value = ui.roundHasStarted ?? false;
  isFirstTurn.value = ui.isFirstTurn ?? true;
  if (ui.foggedTiles) foggedTiles.value = ui.foggedTiles;
  if (ui.currentCompany) currentCompany.value = ui.currentCompany;

  if (state.boardState) {
    activePieces.value = state.boardState.activePieces || [];
    originalPieces.value = state.boardState.originalPieces || [];
    lastTurnPieces.value = state.boardState.lastTurnPieces || [];
    graveyard.value = state.boardState.graveyard || [];
    bossAdmins.value = state.boardState.bossAdmins || [];
    playerSpawns.value = state.boardState.playerSpawns || [];
    originalSpawns.value = state.boardState.originalSpawns || [];
    level.value = state.boardState.level || castled;
    originalTiles.value = state.boardState.originalTiles || level.value.tiles.map((t: Coordinate) => ({ ...t }));

    activePieces.value.forEach(p => p.removeCallback = removePiece);
    originalPieces.value.forEach(p => p.removeCallback = removePiece);
    lastTurnPieces.value.forEach(p => p.removeCallback = removePiece);
    graveyard.value.forEach(p => p.removeCallback = removePiece);
  } else {
    bossAdmins.value = []; // empty if saved in map
  }

  nextTick(() => {
    if (worldMapRef.value) {
      worldMapRef.value.world = state.world;
      worldMapRef.value.currentNodeId = state.currentNodeId;
      worldMapRef.value.previousNodeId = state.previousNodeId;
      worldMapRef.value.skipsThisLevel = state.skipsThisLevel;
      worldMapRef.value.boss = state.boss;
    }
    if (state.shopState) {
      if (state.shopState.currentShop) {
        currentShop.value = state.shopState.currentShop;
      }
      if (state.shopState.futureShop) {
        futureShop.value = state.shopState.futureShop;
      }
    } else {
      refreshShop(true);
      currentShop.value = {
        ...futureShop.value,
        shopBlueprints: [...futureShop.value.shopBlueprints],
        shopItems: [...futureShop.value.shopItems]
      };
      refreshShop(true);
    }
    if (isRogueTutorialActive.value) {
      if (state.messagingState) {
        messagingSystemRef.value?.loadState(state.messagingState);
      } else {
        messagingSystemRef.value?.startNewCampaign(rogueTutorialDialogue as any);
      }
    }
  });
}

function loadSavedGame() {
  StorageManager.unlocksDisabled = false;
  Piece.currentTurnVisualTeam = null;
  const data = StorageManager.getSavedGame();
  if (!data) return;
  pinnedState.value = StorageManager.getPinnedGame();
  applySavedState(data);
}

function loadPinnedState() {
  if (!pinnedState.value) return;
  const dataToLoad = pinnedState.value;
  pinnedState.value = null;
  StorageManager.clearPinnedGame();
  applySavedState(dataToLoad);
  nextTick(() => {
    saveGameState();
  });
}

const openDisabledShop = () => {
  console.log('shop disabled')
  shopDisabled.value = true;
  showShop.value = true;
  canProceedFromShop.value = false;
  saveGameState();
}
const toggleShop = () => {
  if (showShop.value) {
    closeShop();
    return;
  }
  showShop.value = true;
  shopDisabled.value = false;
  canProceedFromShop.value = false;
  saveGameState();
}
const activeShopContents = ref<string[] | null>(null);
const currentShopNodeId = ref<string | null>(null);

const campaignBlueprints = ref<PieceBlueprint[]>([]);
const campaignItems = ref<InstanceType<typeof Item>[]>([]);
const campaignAdmins = ref<InstanceType<typeof Admin>[]>([]);

function loadCampaignShop() {
  shopTarget.value = null;
  campaignBlueprints.value = [];
  campaignItems.value = [];
  campaignAdmins.value = [];
  
  const appraisalDiscount = 2 * player.value.admins.filter(a => a.name === 'Appraisal').length;
  const ownedAdmins = new Set(player.value.admins.map(a => a.name));
  const availableAdmins = (player.value.hasAdmin('Bouquet')) ? allAdmins : allAdmins.filter(AdminClass => !ownedAdmins.has(AdminClass.name));
  const allItemsAndAdmins: ItemConstructor[] = [...allItems, ...availableAdmins];

  if (activeShopContents.value && activeShopContents.value.length > 0) {
    const purchasedItems = (currentShopNodeId.value && campaignShopPurchases.value[currentShopNodeId.value]) || [];
    for (const name of activeShopContents.value) {
      const pName = name.trim();
      const p = allPieces.find(x => x.name === pName);
      if (p) {
        campaignBlueprints.value.push(makeBlueprint(p, undefined, appraisalDiscount));
      } else {
        if (purchasedItems.includes(pName)) continue;
        const iClass = allItemsAndAdmins.find(x => x.name === pName);
        if (iClass) {
          const itemInst = new iClass();
          if (itemInst instanceof Admin) {
            campaignAdmins.value.push(itemInst);
          } else {
            campaignItems.value.push(itemInst);
          }
        }
      }
    }
  }
}

const openShop = (node?: any) => {
  currentShopNodeId.value = node?.id || null;
  if (node && typeof node.shopContents === 'string') {
    activeShopContents.value = node.shopContents.split(',').map((s: string) => s.trim());
  } else if (node && Array.isArray(node.shopContents)) {
    activeShopContents.value = node.shopContents;
  } else {
    activeShopContents.value = null;
  }
  if (currentAppMode.value === 'campaign') {
    loadCampaignShop();
  } else if (activeShopContents.value && activeShopContents.value.length > 0) {
    const { blueprints, items } = buildShopStockFromContents(activeShopContents.value);
    const initialRerollCost = player.value.hasAdmin('Wheel of Dharma') ? 0 : (player.value.hasAdmin('Slots') ? 3 : 5);
    currentShop.value = {
      shopBlueprints: blueprints,
      shopItems: items,
      rerollCost: initialRerollCost,
      prevFib: 0,
      currentFib: 1,
      hasStolenFromThisShop: false
    };
  } else {
    currentShop.value = {
      ...futureShop.value,
      shopBlueprints: [...futureShop.value.shopBlueprints],
      shopItems: [...futureShop.value.shopItems]
    };
  }
  showShop.value = true;
  canProceedFromShop.value = true;
  shopDisabled.value = false;
  saveGameState();
}
const closeShop = async () => {
  if (isQuickMatch.value && !shopDisabled.value && canProceedFromShop.value) {
    if (isQuickMatch1v1.value && player2.value && quickMatchConfig.value) {
      if (shopsCompletedThisRound.value === 0) {
        shopsCompletedThisRound.value = 1;
        const nextShopper: 1 | 2 = activeTurnPlayer.value === 1 ? 2 : 1;
        const nextName = nextShopper === 1 ? quickMatchConfig.value.player1Name : quickMatchConfig.value.player2Name;
        showShop.value = false;
        shopTarget.value = null;

        await requestTurnSwitch(nextName);
        if (currentAppMode.value !== 'quickMatch') return;

        activeTurnPlayer.value = nextShopper;
        player.value = nextShopper === 1 ? player1.value : player2.value;
        Piece.currentTurnVisualTeam = nextShopper === 1 ? 'player' : 'enemy';
        player.value.canPlace = false;

        Random.setSeed(quickMatchShopSeed.value);
        const { blueprints, items } = generateShopStock(false);
        const initialRerollCost = player.value.hasAdmin('Wheel of Dharma') ? 0 : (player.value.hasAdmin('Slots') ? 3 : 5);
        currentShop.value = {
          shopBlueprints: blueprints,
          shopItems: items,
          rerollCost: initialRerollCost,
          prevFib: 0,
          currentFib: 1,
          hasStolenFromThisShop: false
        };
        showShop.value = true;
        canProceedFromShop.value = true;
        showInventory.value = nextShopper === 1;
        showPlayer2Inventory.value = nextShopper === 2;
        yourTurnWarningText.value = `${nextName.toUpperCase()}'S TURN`;
        yourTurnWarning.value = true;
        setTimeout(() => yourTurnWarning.value = false, 500);
        return;
      } else {
        showShop.value = false;
        canProceedFromShop.value = false;
        const starter = roundStartingPlayer.value;
        const starterName = starter === 1 ? quickMatchConfig.value.player1Name : quickMatchConfig.value.player2Name;
        await requestTurnSwitch(starterName);
        if (currentAppMode.value !== 'quickMatch') return;
        await startQuickMatchBattle();
        return;
      }
    }

    showShop.value = false;
    canProceedFromShop.value = false;
    await startQuickMatchBattle();
    return;
  }

  showShop.value = false;
  if (!shopDisabled.value && canProceedFromShop.value) {
    refreshShop(true);
    if (currentAppMode.value !== 'campaign') {
      const shopNodeId = currentShopNodeId.value || 'shop';
      appDialogueEvent.value = `clear:${shopNodeId}`;
      messagingSystemRef.value?.triggerNodeCleared(shopNodeId);
    }
  }
  canProceedFromShop.value = false;
  saveGameState();
}
const toggleCompiler = () => {
  showCompiler.value = !showCompiler.value;
  if(!showCompiler.value){
    player.value.canPlace = false;
  }
  saveGameState();
}
const openCompiler = () => {
  showCompiler.value = true;
  player.value.canPlace = true;
  saveGameState();
}
const toggleAltar = () => {
  showAltar.value = !showAltar.value;
  if(!showAltar.value){
    player.value.canPlace = false;
  }
  saveGameState();
}
const openAltar = () => {
  showAltar.value = true;
  player.value.canPlace = true;
  saveGameState();
}
const toggleDuplicator = () => {
  showDuplicator.value = !showDuplicator.value;
  if(!showDuplicator.value){
    player.value.canPlace = false;
  }
  saveGameState();
}
const openDuplicator = () => {
  showDuplicator.value = true;
  player.value.canPlace = true;
  saveGameState();
}
const toggleWorkbench = () => {
  showWorkbench.value = !showWorkbench.value;
  if(!showWorkbench.value){
    player.value.canPlace = false;
  }
  saveGameState();
}
const openWorkbench = () => {
  showWorkbench.value = true;
  player.value.canPlace = true;
  saveGameState();
}

const newPlacementHighlights = (): Coordinate[] => {//board should only show these if isPlacing
  const highlights: Coordinate[] = [];
  const tileSet = new Set(level.value.tiles.map(t => `${t.x},${t.y}`));

  if (!isFirstTurn.value || player.value.hasAdmin('Palette')) {
    activePieces.value.forEach(piece => {
      if (piece.team === 'player' && piece.name !== 'Spawn') {
        // For each tile of the piece, check the 4 orthogonal neighbors
        piece.tiles.forEach(tile => {
          const neighbors = [
            { x: tile.x + 1, y: tile.y },
            { x: tile.x - 1, y: tile.y },
            { x: tile.x, y: tile.y + 1 },
            { x: tile.x, y: tile.y - 1 },
          ];

          neighbors.forEach(n => {
            // Skip tiles not on the board
            if (!tileSet.has(`${n.x},${n.y}`)) return;
            // Skip if tile is already occupied by a non-Spawn piece
            const isOccupied = activePieces.value.some(p =>
              p.name !== 'Spawn' && p.tiles.some(t => t.x === n.x && t.y === n.y)
            );

            if (!isOccupied) highlights.push(n);
          });
        });
      }
    });
  }

  // Add the positions of any active player Spawn pieces currently on the board
  activePieces.value.forEach(piece => {
    if (piece.team === 'player' && piece.name === 'Spawn') {
      highlights.push(piece.headPosition);
    }
  });

  // Optional: remove duplicates
  const uniqueHighlights = Array.from(
    new Map(highlights.map(h => [`${h.x},${h.y}`, h])).values()
  );
  return uniqueHighlights;
};

// processSpawnPoints logic moved to worldBuilder.ts


function rehydratePieces(rawPieces: any[]): InstanceType<typeof Piece>[] {
  const pieceClasses = [...allPieces, Spawn, Tail, Blackwall];
  pieceClasses.unshift(Spawn);
  return rawPieces.map(p => {
    const PieceClass = pieceClasses.find(cls => cls.name === p.name);
    if (!PieceClass) return p;
    const instance = new PieceClass(p.headPosition, p.team, removePiece);
    Object.assign(instance, p);
    instance.tiles = (p.tiles && p.tiles.length > 0)
      ? p.tiles.map((t: Coordinate) => ({ ...t }))
      : (p.headPosition ? [{ ...p.headPosition }] : []);
    instance.removeCallback = removePiece;
    return instance;
  });
}

onMounted(() => {
  const initPieces = rehydratePieces(level.value.pieces);
  // Manual spawn point processing for initial level
  const playerSpawnCoords: Coordinate[] = [];
  const processedPieces: Piece[] = [];
  for (const piece of initPieces) {
    if (piece instanceof Spawn && piece.team === 'player') {
      playerSpawnCoords.push(piece.headPosition);
    }
    processedPieces.push(piece);
  }
  activePieces.value = processedPieces;
  playerSpawns.value = playerSpawnCoords;
  originalSpawns.value = playerSpawnCoords.map(s => ({ ...s }));
  originalTiles.value = level.value.tiles.map(t => ({ ...t }));
  refreshShop(true);//handle in round, or don't for crystal ball
  currentShop.value = {
    ...futureShop.value,
    shopBlueprints: [...futureShop.value.shopBlueprints],
    shopItems: [...futureShop.value.shopItems]
  };
  refreshShop(true);
});

//round state functions
function highlightPlacements(pieceBlueprint: PieceBlueprint) {
  if (!roundHasStarted.value) return
  boardRef.value.clearHighlights();
  if (player.value.hasAdmin('Backdoor')) {
    const unnocupiedSpaces: Coordinate[] = [];
    level.value.tiles.forEach(tile => {
      const isOccupied = activePieces.value.some(p =>
        p.name !== 'Spawn' && p.tiles.some(t => t.x === tile.x && t.y === tile.y)
      );
      if (!isOccupied) unnocupiedSpaces.push(tile);
    });
    playerSpawns.value = unnocupiedSpaces;
  }
  else if (!isFirstTurn.value) {
    playerSpawns.value = newPlacementHighlights();
    console.log('playerSpawns from highlightPlacements:', playerSpawns.value);
  }
  pieceToPlace.value = pieceBlueprint;
  isPlacing.value = true;
}

async function runOpponentAdminsIn1v1(trigger: AdminTrigger, id: string, piece?: Piece) {
  if (!isQuickMatch1v1.value || !player2.value) return;
  const prevPlayer = player.value;
  const opponent = activeTurnPlayer.value === 1 ? player2.value : player1.value;
  for (const p of activePieces.value) p.swapTurnPerspective();
  player.value = opponent;
  Piece.currentTurnVisualTeam = activeTurnPlayer.value === 1 ? 'enemy' : 'player';
  try {
    await handleApplyAdmins(trigger, id, piece);
  } finally {
    for (const p of activePieces.value) p.swapTurnPerspective();
    player.value = prevPlayer;
    Piece.currentTurnVisualTeam = activeTurnPlayer.value === 1 ? 'player' : 'enemy';
  }
}

async function removePiece(piece: Piece) {
  const opponentIn1v1 = isQuickMatch1v1.value
    ? (activeTurnPlayer.value === 1 ? player2.value : player1.value)
    : null;
  const pieceOwner = piece.team === 'player'
    ? player.value
    : (isQuickMatch1v1.value ? opponentIn1v1 : null);

  if (pieceOwner && pieceOwner.hasAdmin('Parachute')) {
    piece.tiles = [piece.headPosition];
    const index = pieceOwner.admins.findIndex(a => a.name === 'Parachute');
    if (index !== -1) pieceOwner.admins.splice(index, 1);
    await syncLLMAdmins(pieceOwner.admins);
  } else {
    const idx = activePieces.value.findIndex(p => p.id === piece.id);
    if (idx !== -1) {
      activePieces.value.splice(idx, 1);
    }
    if (piece.team === 'enemy') {
      playSoundFx(dieSoundUrl, 1.0);
    } else if (piece.team === 'player') {
      playSoundFx(dieAltSoundUrl, 1.0);
    }
    await handleApplyAdmins('onPieceDestruction', piece.id, piece);
    if (isQuickMatch1v1.value) {
      await runOpponentAdminsIn1v1('onPieceDestruction', piece.id, piece);
    }
    //graveyard?
    //await nextTick();
    //checkForRoundEnd();
  }
}

function instantiatePieceFromBlueprint(//this goes in app
  bp: PieceBlueprint,
  coord: Coordinate,
  team: string,
  removeCallback: (p: Piece) => void
): Piece {

  /*const primaryName =
  bp.hybridName ? bp.hybridName : bp.name*/

  // Step 1: always instantiate PRIMARY class
  const PieceClass = allPieces.find(p => p.name === bp.name);
  if (!PieceClass) {
    throw new Error(`Unknown piece: ${bp.name}`);
  }

  const piece = new PieceClass(coord, team, removeCallback, bp.id);

  piece.maxSize = bp.maxSize;
  piece.moves = bp.moves;
  piece.range = bp.range;
  piece.attack = bp.attack;
  piece.defence = bp.defence;
  piece.defenceRemaining = bp.defence;
  piece.immunities = { ...bp.immunities };

  piece.damageMult = bp.damageMult ? bp.damageMult : 1;

  // Step 3: hybrid-specific augmentation
  if (bp.hybridName) {
    piece.hybridName = bp.hybridName;
    piece.description = bp.description;
    piece.extraUnicode = bp.extraUnicode;
    piece.hybridIconID = bp.hybridIconID;
    //piece.unicode = bp.unicode //should already be the case
  }
  if (bp.variantName) {
    piece.variantName = bp.variantName;
  }
  piece.version = bp.version ?? 1;

  return piece;//modified piece with new stats
}

async function placePieceOnBoardAt(coord: Coordinate) {
  if (!pieceToPlace.value) return;
  appDialogueEvent.value = "place-" + coord.x + "-" + coord.y;

  const bp = pieceToPlace.value;
  pieceToPlace.value = null;
  if (selectedPiece.value && !(selectedPiece.value instanceof Piece)) {
    selectedPiece.value = null;
  }

  const PieceInstance = instantiatePieceFromBlueprint(bp, coord, 'player', removePiece);
  if (!PieceInstance) return;

  //we're definitely making a move, so store pieces
  lastTurnPieces.value = activePieces.value.map(p => p.clone());


  const hasPalette = player.value.hasAdmin('Palette');
  const hasCopier = player.value.hasAdmin('Copier');

  //first turn rules
  if (isFirstTurn.value) {
    // Dove admin: allow normal moves/actions on the first turn
    if (player.value.hasAdmin('Dove')) {
      PieceInstance.resetMoves();
      PieceInstance.resetActions();
    } else {
      PieceInstance.movesRemaining = 0;
      PieceInstance.actions = 0;
    }
  } else {
    // Not first turn
    PieceInstance.movesRemaining = 0;
    PieceInstance.actions = 0;
  }

  // Remove the player spawn piece at this coordinate
  activePieces.value = activePieces.value.filter(p => !(p.team === 'player' && p.name === 'Spawn' && p.headPosition.x === coord.x && p.headPosition.y === coord.y));

  activePieces.value.push(PieceInstance);

  originalPlayerPieceIds.value.push(PieceInstance.id);

  // Mark blueprint as placed so it greys in inventory
  bp.isPlaced = true;

  // Reset placement state
  await handleApplyAdmins('onPlacement', PieceInstance.id);
  clearFog();
  
  // Reassign spawn highlights based on isFirstTurn and Palette admin
  if (isFirstTurn.value) {
    if (hasPalette || hasCopier) {
      playerSpawns.value = newPlacementHighlights();
    } else {
      playerSpawns.value = activePieces.value
        .filter(p => p.team === 'player' && p.name === 'Spawn')
        .map(p => p.headPosition);
    }
  } else {
    playerSpawns.value = [];
  }

  // Do not force the turn to end unless there are no player spawns left in activePieces
  const spawnsLeft = activePieces.value.some(p => p.team === 'player' && p.name === 'Spawn');
  const unplacedLeft = player.value.programs.some(p => !p.isPlaced);
  if (!isFirstTurn.value || (((!spawnsLeft || !unplacedLeft) && !hasPalette) && !player.value.hasAdmin('Dove'))) {
    await endTurn();
  }

  console.log('playerSpawns after placement:', playerSpawns.value);
}

const isDraggingPlacement = ref(false)

function startPlacementDrag(bp: PieceBlueprint) {
  if (!player.value.canPlace) return;
  console.log('dragging');
  pieceToPlace.value = bp;
  isPlacing.value = true;
  isDraggingPlacement.value = true;
  //debug here
}

//mousemove func 'hoverPlacement'

function placeAt(coord: Coordinate) {
  const isOccupied = activePieces.value.some(p =>
    p.name !== 'Spawn' && p.tiles.some(t => t.x === coord.x && t.y === coord.y)
  );
  if (isOccupied) return;
  if (!playerSpawns.value.some(
    s => s.x === coord.x && s.y === coord.y
  )) {
    pieceToPlace.value = null;
    isPlacing.value = false;
    isDraggingPlacement.value = false;
    boardRef.value.clearHighlights();
    return;
  }

  placePieceOnBoardAt(coord);
  isDraggingPlacement.value = false;
}

function clearDrag() {//TODO reuse in board when we click normally
  pieceToPlace.value = null;
  isPlacing.value = false;
  isDraggingPlacement.value = false;
  if (selectedPiece.value && !(selectedPiece.value instanceof Piece)) {
    selectedPiece.value = null;
  }
  playerViewRef.value?.deselectPiece();
}
//previous board functions
//highlight functions
const boardRef = ref();
const playerViewRef = ref();

function handleBlueprintSelect(blueprint: PieceBlueprint) {
  if (selectedPiece.value?.id !== blueprint.id) {
    playSoundFx(selectSoundUrl, 1.0);
  }
  boardRef.value?.clearHighlights();
  selectedPiece.value = blueprint;
  if (player.value.hasAdmin('Clippy') && player.value.difficulty !== 0) {
    reapplyTutorialTooltips(200);
  }
}

//selectedPiece functions
function handlePieceSelect(piece: Piece) {
  if (selectedPiece.value?.id !== piece.id) {
    playSoundFx(selectSoundUrl, 1.0);
  }
  if (isPlacing.value) {
    isPlacing.value = false;
    pieceToPlace.value = null;
    if (player.value.hasAdmin('Backdoor')) {
      const occupied = getOccupiedTileSet(activePieces.value);
      playerSpawns.value = level.value.tiles?.filter(tile =>
        !occupied.has(coordKey(tile))
      );
    }
  }
  if (!(piece.statuses.hidden && piece.team === 'enemy')) {
    selectedPiece.value = piece
  }
  //highlight range
  if (piece.team === 'enemy' && !piece.statuses.charmed) {
    boardRef.value.highlightTargets(piece);
  } else if (player.value.canMove) {
    boardRef.value.highlightMoves(piece);
  }
  if (player.value.hasAdmin('Clippy') && player.value.difficulty !== 0) {
    reapplyTutorialTooltips(200);
  }
}

const deselectPiece = () => {
  selectedPiece.value = null;
  boardRef.value?.clearHighlights();
}

const movePiece = async (coord: Coordinate) => {
  if (!(selectedPiece.value instanceof Piece) || !player.value.canMove) return;
  const activePiece = selectedPiece.value;
  isPlacing.value = false;
  if (activePiece.team === 'player' && (!isFirstTurn.value)){//} || (isFirstTurn.value && !player.value.hasAdmin('Dove')))) {
    player.value.canPlace = false;
  }
  //we're definitely making a move, so store pieces
  lastTurnPieces.value = activePieces.value.map(p => p.clone());

  boardRef.value.clearHighlights();
  activePiece.moveTo(coord);
  //checkForTrap
  const trap = activePieces.value.find(p =>
    p.targetType == 'trapPiece' && p.tiles.some(t => t.x === coord.x && t.y === coord.y)
  );
  if (trap && trap.id !== activePiece.id) {
    if (player.value.hasAdmin('Wings')) {//still trigger and remove, but don't damage
      trap.isTriggering = true;
      trap.statuses.hidden = false;
      await new Promise(resolve => setTimeout(resolve, 350));
      await removePiece(trap)
    } else {
      await trap.triggerTrap(activePiece);
    }
    checkForRoundEnd();
    if (!roundHasStarted.value) return;
  }
  if (selectedPiece.value instanceof Piece && selectedPiece.value.targetType === 'trapPiece') {
    //check for others
    const trapTarget = activePieces.value.find(p =>
      (p.tiles.some(t => t.x === coord.x && t.y === coord.y) && p.id !== selectedPiece.value?.id)
    );
    if (trapTarget) {
      await selectedPiece.value.triggerTrap(trapTarget);
      checkForRoundEnd();
      if (!roundHasStarted.value) return;
    }
  }
  const isStillAlive = selectedPiece.value instanceof Piece && activePieces.value.some(p => p.id === selectedPiece.value?.id);
  if (isStillAlive && selectedPiece.value instanceof Piece && (selectedPiece.value.movesRemaining ?? 0) > 0) {
    boardRef.value.highlightMoves(selectedPiece.value);
  } else {
    boardRef.value.clearHighlights();
    if (!isStillAlive) selectedPiece.value = null;
  }
  playerSpawns.value = newPlacementHighlights();
  console.log('playerSpawns after movement:', playerSpawns.value);
  if (player.value.fogged) {
    foggedTiles.value = [...level.value.tiles];//non persistant clearance
    clearFog();
  }
}

function checkForRoundEnd() {
  //console.log('checking for round end: ', activePieces.value)
  const enemyPieces = activePieces.value.filter(p => p.team === 'enemy');
  const playerPiecesRemaining = activePieces.value.filter(p => p.team === 'player');
  if (enemyPieces.length === 0) {
    console.log('round won!')
    endRound(true);
    return;
  }

  let hiddenEnemies = []
  enemyPieces.forEach(enemy => {
    if (enemy.statuses.hidden)
      hiddenEnemies.push(enemy)
  });
  if (hiddenEnemies.length === enemyPieces.length) {
    activePieces.value.forEach(piece => {
      if (piece.team === 'enemy') piece.statuses.hidden = false
    });
  }

  // If no player pieces → round lost
  if (playerPiecesRemaining.length === 0) {
    console.log('round failed!')
    endRound(false);
  }
}

const damagePieceAt = async (coord: Coordinate) => {
  if (!(selectedPiece.value instanceof Piece)) return
  const attackerPiece = selectedPiece.value;
  if ((attackerPiece.team === 'enemy' && !attackerPiece.statuses.charmed)) return; //don't wan't control of enemies pieces
  if (attackerPiece.actions <= 0 || attackerPiece.statuses.disarmed) return
  if (attackerPiece.team === 'player' && (!isFirstTurn.value || (isFirstTurn.value && !player.value.hasAdmin('Dove')))) {
    player.value.canPlace = false;
  }
  //if (selectedPiece.value.team !== 'player') return //damaging your own pieces is actually useful sometimes
  const damageReceiver = activePieces.value.find(piece =>
    piece.tiles.some(t => t.x === coord.x && t.y === coord.y)
  );
  if (!damageReceiver) return;
  attackerPiece.actions--//prevent double clicking
  isAwaitingAction.value = true;
  //console.log('receiver: ', damageReceiver?.name)
  //if (!damageReceiver || (damageReceiver.team === selectedPiece.value.team && !selectedPiece.value.statuses.charmed)) return;
  //console.log("Damage call:", coord, damage)
  const baseDamage = attackerPiece.getStat('attack');
  const baseMult = attackerPiece.damageMult;
  const attackPopup = damageReceiver.addPopup({ text: `${baseDamage}${baseMult > 1 ? ` x${baseMult.toFixed(1)}` : ''}`, type: 'attack', isFixed: true });
  // Initial pause so the user can see the starting damage mult before admins or total damage apply
  if (baseMult > 1) {
    damageReceiver.popups = [...damageReceiver.popups];
    await new Promise(resolve => setTimeout(resolve, 350));
  }

  let lastSeenMult = baseMult;
  await handleApplyAdmins('onDealDamage', attackerPiece.id, damageReceiver, async () => {
    const attacker = activePieces.value.find(p => p.id === attackerPiece.id);
    if (attacker && attacker.damageMult !== lastSeenMult) {
      lastSeenMult = attacker.damageMult;
      console.log('adding mult, now: ', lastSeenMult)
      // Update text and force Vue to detect the change by re-assigning the array
      attackPopup.text = `${baseDamage} x${lastSeenMult.toFixed(1)}`;
      damageReceiver.popups = [...damageReceiver.popups];

      await new Promise(resolve => setTimeout(resolve, 350));
    }
  });
  const damage = Math.floor(baseDamage * (activePieces.value.find(p => p.id === attackerPiece.id)?.damageMult ?? 1));
  // Brief pause before showing the final damage total
  //await new Promise(resolve => setTimeout(resolve, 200));
  await damageReceiver.takeDamage(damage, attackPopup);
  if (damageReceiver.team === 'player') {
    await handleApplyAdmins('onReceiveDamage', attackerPiece.id, damageReceiver)
  } else if (isQuickMatch1v1.value && damageReceiver.team === 'enemy') {
    await runOpponentAdminsIn1v1('onReceiveDamage', attackerPiece.id, damageReceiver);
  }
  if (attackerPiece.statuses.hidden) {
    attackerPiece.statuses.hidden = false;
  }
  if (damageReceiver.willRetaliate || damageReceiver.name.includes('Hedgehog')) {
    await attackerPiece.takeDamage(damageReceiver.getStat('attack'));
    await handleApplyAdmins('onReceiveDamage', damageReceiver.id, attackerPiece)
    if (damageReceiver.name === 'Puffer' && !attackerPiece.immunities.poisoned) {
      attackerPiece.statuses.poisoned = true;
    }
  }
  if (damageReceiver.name.includes('Cryptid')) {
    if(!attackerPiece.immunities.confused){
      attackerPiece.statuses.confused = true;
    }
    if(!damageReceiver.statuses.exposed){
      damageReceiver.statuses.hidden = true;
    }
  }
  attackerPiece.willRetaliate = false;//pieces that have enacted defensive option
  //could trigger blood tax here using 'other'
  attackerPiece.damageMult = baseMult;
  //console.log(damageReceiver?.name, ' tiles afterdmg: ', damageReceiver.tiles)
  boardRef.value.clearHighlights();
  checkForRoundEnd();
  isAwaitingAction.value = false;
}

const handleSpecialActionAt = async (target: Coordinate) => {
  //the enemy should also be able to use special moves, handle in enemy?
  if (!(selectedPiece.value instanceof Piece) || selectedPiece.value.actions <= 0 || selectedPiece.value.statuses.disarmed) return;
  const actorPiece = selectedPiece.value;
  if ((actorPiece.team === 'enemy' && !actorPiece.statuses.charmed) || actorPiece.team === 'player' && actorPiece.statuses.charmed) return;
  boardRef.value.clearHighlights();
  isAwaitingAction.value = true;
  // find piece at targeted coordinate
  const piecesActions = actorPiece.actions;
  const targetPiece = activePieces.value.find(piece =>
    piece.tiles.some(t => t.x === target.x && t.y === target.y)
  );
  // --- piece target ---
  if (actorPiece.targetType === 'piece') {
    if (targetPiece) {
      await actorPiece.special(targetPiece);
    }
  }
  // --- piece + player payload ---
  if (actorPiece.targetType === 'pieceAndPlayer') {
    if (targetPiece) {
      await actorPiece.special({
        piece: targetPiece,
        player: player.value,
        originalPieceIds: [...originalPieces.value.map(p => p.id)]
      });
    }
  }
  if (actorPiece.targetType === 'pieceAndPlace') {
    if (targetPiece) {
      await actorPiece.special({
        piece: targetPiece,
        target: target
      });
    }
  }
  if (actorPiece.targetType === 'placeAndPieces') {
    if (targetPiece) {
      const tileSet = new Set(level.value.tiles.map(t => `${t.x},${t.y}`));
      await actorPiece.special({
        target: target,
        activePieces: activePieces.value,
        tileSet: tileSet
      });
    }
  }
  // --- space target --- target must be// --- space target
  if (actorPiece.targetType === 'space') {
    if (!targetPiece) {
      await actorPiece.special({
        target: target,
        activePieces: activePieces.value,
        player: player.value
      });
    }
  }
  // --- one target but effects all --- target can be a piece
  if (actorPiece.targetType === 'all') {
    await actorPiece.special({
      target: target,
      activePieces: activePieces.value
    });
  }
  // --- group target (AOE) ---
  if (actorPiece.targetType === 'group') {
    // get every piece inside selectedPiece.value.range
    const inRange = findAnyPiecesInRange(actorPiece, activePieces.value);
    await actorPiece.special(inRange);
  }
  if (actorPiece.targetType === 'line') {// going null?
    const actor = actorPiece;
    const ax = actor.headPosition.x;
    const ay = actor.headPosition.y;
    const tx = target.x;
    const ty = target.y;
    if (ax !== tx && ay !== ty) {
      // optional: warn player
      selectedPiece.value = null;
      isAwaitingAction.value = false;
      return;
    }
    const dx = Math.sign(tx - ax);
    const dy = Math.sign(ty - ay);
    const tilesInLine: Coordinate[] = [];
    // Step along the line *from actor towards target*
    let x = ax + dx;
    let y = ay + dy;
    while (x !== tx || y !== ty) {
      tilesInLine.push({ x, y })
      x += dx;
      y += dy;
    }
    tilesInLine.push(target);
    await actor.special({
      line: tilesInLine,
      activePieces: activePieces.value
    });
  }
  // --- self target ---
  if (actorPiece.targetType === 'self') {
    await actorPiece.special(target);
  };
  if (actorPiece.targetType === 'graveyard') {//test
    if (!targetPiece) {
      await actorPiece.special({
        target: target,
        activePieces: activePieces.value,
        graveyard: graveyard.value
      });
    }
  }
  if (piecesActions !== actorPiece.actions) {
    if (actorPiece.team === 'player' && (!isFirstTurn.value || (isFirstTurn.value && !player.value.hasAdmin('Dove')))) {
      player.value.canPlace = false;
    }
  }
  playerSpawns.value = newPlacementHighlights();
  console.log('playerSpawns after special:', playerSpawns.value);
  selectedPiece.value = null;
  clearFog();
  checkForRoundEnd();
  isAwaitingAction.value = false;
  return;
};

const hasWonRound = ref<boolean>(false);
const isAwaitingAction = ref<boolean>(false);

const hasPlacedPiece = computed(() => {
  return activePieces.value.some(p => p.team === 'player' && p.name !== 'Spawn');
});

const canEndTurn = computed(() => {
  return !isAwaitingAction.value && !hasFinishedTurn.value && ((!displayEditor.value && roundHasStarted.value && hasPlacedPiece.value) || debugMode.value);
});

const endRound = async (roundWon: boolean) => {
  //reset counts
  yourTurnWarning.value = false;
  roundHasStarted.value = false;//wait for this
  player.value.admins.forEach(admin => {
    if (admin.onRoundEnd) admin.onRoundEnd();
  });
  if (player2.value && player2.value !== player.value) {
    player2.value.admins.forEach(admin => {
      if (admin.onRoundEnd) admin.onRoundEnd();
    });
  }
  bossAdmins.value.forEach(admin => {
    if (admin.onRoundEnd) admin.onRoundEnd({ player: player.value, bosses: bossAdmins.value });
  });
  graveyard.value = [];
  lastTurnPieces.value = [];
  selectedPiece.value = null;

  if (isQuickMatch.value) {
    const config = quickMatchConfig.value;
    if (isQuickMatch1v1.value && player2.value && config) {
      const winnerNum = roundWon ? activeTurnPlayer.value : (activeTurnPlayer.value === 1 ? 2 : 1);
      const loserPlayer = winnerNum === 1 ? player2.value : player1.value;
      quickMatchWinnerLabel.value = winnerNum === 1 ? config.player1Name : config.player2Name;
      hasWonRound.value = winnerNum === 1;

      if (loserPlayer.hasAdmin('Onion')) {
        const index = loserPlayer.admins.findIndex(a => a.name === 'Onion');
        if (index !== -1) loserPlayer.admins.splice(index, 1);
        await syncLLMAdmins(loserPlayer.admins);
      } else {
        loserPlayer.lives = Math.max(0, loserPlayer.lives - 1);
      }

      await handleApplyAdmins('onRoundEnd', '');
      await runOpponentAdminsIn1v1('onRoundEnd', '');
    } else {
      if (roundWon) {
        hasWonRound.value = true;
        quickMatchWinnerLabel.value = 'YOU';
        await handleApplyAdmins('onRoundEnd', '');
      } else {
        hasWonRound.value = false;
        quickMatchWinnerLabel.value = 'CPU';
        if (player.value.hasAdmin('Onion')) {
          const index = player.value.admins.findIndex(a => a.name === 'Onion');
          if (index !== -1) player.value.admins.splice(index, 1);
          await syncLLMAdmins();
        } else {
          player.value.lives = Math.max(0, player.value.lives - 1);
          await handleApplyAdmins('onRoundLoss', '');
        }
      }
    }

    activePieces.value = [];
    originalPieces.value = [];
    player1.value.canPlace = false;
    if (player2.value) {
      player2.value.canPlace = false;
    }
    showMatchSummary.value = true;
    return;
  }

  if (roundWon) {
    hasWonRound.value = true;
    player.value.roundSummaryEvents = [];
    player.value.bonusReward = 0;
    player.value.bonusInterest = 0;
    player.value.nextInterest = 0;
    player.value.interestPrincipal = 0;
    player.value.isSummaryProcessing = true;

    if (player.value.mapProgress >= 2) {
      player.value.bossesCleared += 1;
      console.log('boss defeated, new player bosses cleared: ', player.value.bossesCleared)
      if (player.value.bossesCleared === 6) {
        player.value.hasWonGame = true;
        console.log('player has won game!!!')
        StorageManager.recordWin(player.value.osunicode, player.value.stake);
      }
    }

    openSummary(true);
    await nextTick();
    await new Promise(resolve => setTimeout(resolve, 450));

    // Add the base level reward first before any bonus reward admins
    if (player.value.nextReward > 0) {
      player.value.isBaseRewardTriggering = true;
      setTimeout(() => player.value.isBaseRewardTriggering = false, 500);
      player.value.money += player.value.nextReward;
      await new Promise(resolve => setTimeout(resolve, 450));
    }

    // Punching bag bonus reward triggers one after another just like onRoundEnd reward admins
    for (const admin of player.value.admins) {
      if (!admin.disabled && admin.name === 'Punching') {
        admin.isTriggering = true;
        setTimeout(() => admin.isTriggering = false, 500);
        player.value.addRoundReward('Punching', 5, 'reward');
        await new Promise(resolve => setTimeout(resolve, 450));
      }
    }

    await handleApplyAdmins('onRoundEnd', '');
    player.value.isSummaryProcessing = false;
    activePieces.value = [];//for needle
    originalPieces.value = [];
    console.log('player map progress: ', player.value.mapProgress)
    console.log('player previous bosses cleared: ', player.value.bossesCleared)
  } else {
    hasWonRound.value = false;
    activePieces.value = [];
    openSummary(true);
    //check admins for onion
    if (player.value.hasAdmin('Onion')) {
      const index = player.value.admins.findIndex(a => a.name === 'Onion');
      if (index !== -1) player.value.admins.splice(index, 1);
      await syncLLMAdmins();
    }
    else if (player.value.lives > 0 || currentAppMode.value === 'campaign') {
      if (currentAppMode.value !== 'campaign') {
        player.value.lives -= 1;
      }
      await handleApplyAdmins('onRoundLoss', '');
      if (player.value.lives <= 0 && currentAppMode.value !== 'campaign') {
        StorageManager.clearSaveGame();
        StorageManager.clearPinnedGame();
        pinnedState.value = null;
      }
    } else {
      alert('game over!');
    }
  }
  for (const admin of bossAdmins.value) {//only necessary if we keep boss admins
    admin.onRoundEnd?.({player: player.value, bosses: bossAdmins.value});
  }
  for (const admin of player.value.admins) {
    admin.onRoundEnd?.();
  }
  player.value.canPlace = false;
  if (currentAppMode.value !== 'campaign') {
    saveGameState();
  } else {
    bossAdmins.value = [];
  }
}

async function onReceiveDamage(id: string, receiver: Piece) {
  await handleApplyAdmins("onReceiveDamage", id, receiver);
}

//enemy moves
async function enemyTurn(currentActivePieces: Piece[]) {

  const tileSet = new Set(level.value.tiles.map(t => `${t.x},${t.y}`));
  console.log('enemy turn...')
  console.log(roundHasStarted.value, hasWonRound.value);
  //
  await runEnemyStateMachine(
    activePieces.value,
    //removePiece, // callback to remove dead pieces
    boardRef.value.highlightMoves,
    boardRef.value.highlightTargets,//highlightspecials?
    boardRef.value.clearHighlights,
    //handleSpecialActionAt,
    tileSet,
    onReceiveDamage,
    player.value,
    originalPlayerPieceIds.value,
    300,
    () => !roundHasStarted.value || hasWonRound.value
  );

  if (activePieces.value !== currentActivePieces || !roundHasStarted.value || hasWonRound.value) return;
  console.log('reclaculating spawns...');
  playerSpawns.value = newPlacementHighlights();//guard this
  console.log('playerSpawns after enemyTurn:', playerSpawns.value);//still getting here after
}

const endTurn = async () => {
  if (isPlacing.value) {
    // Reset all player pieces' actions and moves before doing anything else
    for (const piece of activePieces.value) {
      if (piece.team === 'player') {
        piece.resetMoves();
        piece.actions = 1;
      }
    }
    isPlacing.value = false;
  }

  const currentActivePieces = activePieces.value;
  checkForRoundEnd();
  if (!roundHasStarted.value) return;
  hasFinishedTurn.value = true;
  selectedPiece.value = null;
  pieceToPlace.value = null;
  //closeInventory();
  player.value.canPlace = false;
  player.value.canMove = false;
  player.value.canAction = false;

  // Clean up any remaining unused player spawn pieces just in case
  activePieces.value = activePieces.value.filter(p => !(p.team === 'player' && p.name === 'Spawn'));

  await handleApplyAdmins('onTurnEnd', '');//sprinkler
  const statusMult = player.value.statusMult;
  for (const piece of activePieces.value) {
    if (piece.team === 'player') {
      await piece.applyStatusEffects(statusMult);
      piece.resetDefence();
    }
    if (piece.team === 'enemy' && !isQuickMatch1v1.value) {
      await piece.resetTempModifiers();
      piece.actions = 1;
      await piece.applyStartingStatusEffects(statusMult);
      piece.resetMoves();
      piece.willRetaliate = false;
    }
  };

  if (isQuickMatch1v1.value && player2.value) {
    showInventory.value = false;
    showPlayer2Inventory.value = false;
    checkForRoundEnd();
    if (!roundHasStarted.value) return;

    firstTurnsCompleted.value++;
    const justFinishedBothFirstTurns = isFirstTurn.value && firstTurnsCompleted.value >= 2;
    if (justFinishedBothFirstTurns) {
      isFirstTurn.value = false;
      isPlayer2FirstTurn.value = false;
    }

    const nextTurnPlayer: 1 | 2 = activeTurnPlayer.value === 1 ? 2 : 1;
    const nextName = nextTurnPlayer === 1
      ? (quickMatchConfig.value?.player1Name || 'Player 1')
      : (quickMatchConfig.value?.player2Name || 'Player 2');

    await requestTurnSwitch(nextName);
    if (!roundHasStarted.value) return;

    // Swap piece teams ('player' <-> 'enemy') while preserving visualTeam
    for (const piece of activePieces.value) {
      piece.swapTurnPerspective();
    }

    activeTurnPlayer.value = nextTurnPlayer;
    player.value = nextTurnPlayer === 1 ? player1.value : player2.value;
    Piece.currentTurnVisualTeam = nextTurnPlayer === 1 ? 'player' : 'enemy';

    await handleApplyAdmins('onEnemyTurnEnd', '');

    if (justFinishedBothFirstTurns) {
      await handleApplyAdmins('onRoundStart', '');
      await runOpponentAdminsIn1v1('onRoundStart', '');
    }

    const incomingStatusMult = player.value.statusMult;
    for (const piece of activePieces.value) {
      if (piece.team === 'player' && piece.name !== 'Spawn') {
        await piece.resetTempModifiers();
        piece.actions = 1;
        await piece.applyStartingStatusEffects(incomingStatusMult);
        piece.resetMoves();
        piece.willRetaliate = false;
      }
    }

    playerSpawns.value = newPlacementHighlights();
    if (isFirstTurn.value) {
      isPlacing.value = true;
    }

    showInventory.value = nextTurnPlayer === 1;
    showPlayer2Inventory.value = nextTurnPlayer === 2;

    player.value.canPlace = true;
    player.value.canMove = true;
    player.value.canAction = true;
    await handleApplyAdmins('onTurnStart', '');
    if (player.value.fogged) {
      foggedTiles.value = [...level.value.tiles];
      clearFog();
    }
    checkForRoundEnd();
    if (!roundHasStarted.value) return;
    hasFinishedTurn.value = false;
    yourTurnWarningText.value = `${nextName.toUpperCase()}'S TURN`;
    yourTurnWarning.value = true;
    setTimeout(() => yourTurnWarning.value = false, 500);
    return;
  }

  await enemyTurn(currentActivePieces);
  if (!roundHasStarted.value) return;
  //player piece tempstats reset
  await handleApplyAdmins('onEnemyTurnEnd', '');
  for (const piece of activePieces.value) {
    if (piece.team === 'enemy') {
      await piece.applyStatusEffects(statusMult);
      piece.resetDefence();
    }
    if (piece.team === 'player') {
      await piece.resetTempModifiers();
      piece.actions = 1;
      await piece.applyStartingStatusEffects(statusMult);
      piece.resetMoves();
      piece.willRetaliate = false;
    }
  };
  if (isFirstTurn.value) {
    isFirstTurn.value = false;
    if (activeSummaryNodeId.value) {
      appDialogueEvent.value = `turn:2-${activeSummaryNodeId.value}`;
    }
  }
  player.value.canPlace = true;
  player.value.canMove = true;
  player.value.canAction = true;
  handleApplyAdmins('onTurnStart', '');
  checkForRoundEnd();
  if (!roundHasStarted.value) return;
  if (currentAppMode.value !== 'campaign') {
    saveGameState();
  }
  hasFinishedTurn.value = false;
  if (roundHasStarted.value) {
    yourTurnWarningText.value = "YOUR TURN";
    yourTurnWarning.value = true;
    setTimeout(() => yourTurnWarning.value = false, 500);
  }
}

// When editor exports a new level, shouldn't be needed in final
const handleExport = (levelData: any) => {
  level.value.tiles = levelData.tiles;
  level.value.pieces = levelData.pieces;
  originalTiles.value = levelData.tiles.map((t: Coordinate) => ({ ...t }));
  // Hydrate pieces once
  const initPieces = rehydratePieces(level.value.pieces);
  activePieces.value = initPieces; // processSpawnPoints removed, assume pre-processed or markers handled in rehydrate
  playerSpawns.value = initPieces.filter(p => p instanceof Spawn && p.team === 'player').map(p => p.headPosition);
  originalSpawns.value = playerSpawns.value.map(s => ({ ...s }));
  displayEditor.value = false; // swap to board view
  roundHasStarted.value = true;
};

//css
const shopClass = computed(() =>
  showShop.value ? 'visible' : 'collapsed'
)
const mapClass = computed(() =>
  showMap.value ? 'visible' : 'collapsed'
)

const worldSeed = ref(0);
const combinedMapSeed = computed(() => {
  // Extract raw seed (everything after the prefix and stake)
  const raw = currentSeed.value.length > 2 ? currentSeed.value.substring(2) : currentSeed.value;
  // Combine with the world reroll counter
  return raw + (worldSeed.value || '');
});
async function increaseDifficulty() {
  
  if (player.value.difficulty < 7 && player.value.stake < 2) {//cumulate bosses in endless mode or stake 1+
    bossAdmins.value = [];
  } else {
    // Mirror gets repetitive when carried over, so replace it with a boss rolled for the new difficulty
    const bosses = bossAdmins.value;
    for (let i = 0; i < bosses.length; i++) {
      if (bosses[i].name !== 'Mirror') continue;
      const others = bosses.filter((_, j) => j !== i);
      const replacement = rollBoss(player.value.difficulty, others, ['Mirror']);
      bosses[i] = replacement;
      StorageManager.unlockBoss(replacement.name);
    }
  }
  player.value.difficulty += 1;
  setTutorialTooltipsDisabled(player.value.difficulty === 0);
  StorageManager.recordDifficultyReached(player.value.difficulty);
  worldSeed.value += 1 + player.value.seedOffset;
  player.value.seedOffset = 0;
  refreshShop(true);
}
const decreaseDifficulty = () => {
  player.value.difficulty -= 1;
  setTutorialTooltipsDisabled(player.value.difficulty === 0);
  worldSeed.value--
  if (player.value.difficulty <= 0) {
    refreshShop(true);
    currentShop.value = {
      ...futureShop.value,
      shopBlueprints: [...futureShop.value.shopBlueprints],
      shopItems: [...futureShop.value.shopItems]
    };
  }
}
const increaseStake = () => {
  if (stake.value < 3) {
    stake.value += 1;
  }
}
const decreaseStake = () => {
  if (stake.value > 0) {
    stake.value -= 1;
  }
}

watch(
  () => [
    showBoard.value,
    showMap.value,
    roundHasStarted.value,
    activePieces.value.length,
    player.value.difficulty,
  ],
  () => {
    setTutorialTooltipsDisabled(player.value.difficulty === 0);
    if (player.value.difficulty === 0) {
      clearTooltips();
    } else if (player.value.hasAdmin("Clippy")) {
      requestAnimationFrame(() => {
        applyTutorialTooltips(allTips);
      });
    }
  },
  { immediate: true }
);

//HOTKEYS
onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});

function onKeydown(e: KeyboardEvent) {
  // ignore typing in inputs
  if (showTurnSwitcher.value || hasFinishedTurn.value || !roundHasStarted.value) return;
  const tag = (e.target as HTMLElement)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  e.preventDefault();
  switch (e.code) {
    case 'Space':
    case 'Enter':
      e.preventDefault(); // stop page scroll
      if (canEndTurn.value) {
        endTurn();
      }
      break;
    case 'Tab':
      //cycle thru activepieces
      break;
    case 'KeyI':
      if (isQuickMatch1v1.value) {
        if (activeTurnPlayer.value === 1) toggleInventory();
        else togglePlayer2Inventory();
      } else {
        toggleInventory();
      }
      break;
    //inside pieceview???
    case 'KeyA':
      if (selectedPiece.value instanceof Piece && selectedPiece.value.canAttack && !selectedPiece.value.statuses.disarmed) {
        boardRef.value.highlightTargets(selectedPiece.value);
      }
      break;

    case 'KeyS':
      if (selectedPiece.value instanceof Piece && selectedPiece.value.specialName && !selectedPiece.value.statuses.disarmed) {
        boardRef.value.highlightSpecials(selectedPiece.value);
      }
      break;

    case 'KeyD':
      if (selectedPiece.value) {
        selectedPiece.value = null;
        boardRef.value?.clearHighlights();
      }
      break;
  }
}

const debugMode = ref<boolean>(false);
const isLoading = ref<boolean>(true);
const welcomeShaderReady = ref<boolean>(false);
function toggleDebug() {
  debugMode.value = !debugMode.value;
}

const isMobileMenuOpen = ref(false);

const showConfirmModal = ref(false);
const confirmModalAction = ref<"forfeit" | "retry" | "loadPin" | "clearSaveData" | null>(null);

function requestForfeit() {
  confirmModalAction.value = "forfeit";
  showConfirmModal.value = true;
}

function requestRetry() {
  if (currentAppMode.value !== 'campaign' && player.value.lives <= 1) return;
  confirmModalAction.value = "retry";
  showConfirmModal.value = true;
}

function requestLoadPin() {
  if (!pinnedState.value) return;
  confirmModalAction.value = "loadPin";
  showConfirmModal.value = true;
}

function requestClearSaveData() {
  confirmModalAction.value = "clearSaveData";
  showConfirmModal.value = true;
}

async function handleConfirm() {
  if (confirmModalAction.value === "forfeit") {
    endRound(false);
  } else if (confirmModalAction.value === "retry") {
    if (currentAppMode.value !== 'campaign') {
      player.value.lives--;
    }
    await handleApplyAdmins('onRoundLoss', '');
    reloadLevel();
  } else if (confirmModalAction.value === "loadPin") {
    loadPinnedState();
  } else if (confirmModalAction.value === "clearSaveData") {
    StorageManager.clearAllData();
    localStorage.clear();
    pinnedState.value = null;
  }
  showConfirmModal.value = false;
  confirmModalAction.value = null;
}

function cancelConfirm() {
  showConfirmModal.value = false;
  confirmModalAction.value = null;
}
</script>

<template>
  <LoadingScreen v-if="isLoading" :welcomeShaderReady="welcomeShaderReady" @loaded="isLoading = false" />

  <DebugMenu
    v-if="!isLoading"
    :debugMode="debugMode"
    :displayEditor="displayEditor"
    :showStats="showStats"
    :showFastControls="showFastControls"
    :isSoundEnabled="isSoundEnabled"
    :isMusicEnabled="isMusicEnabled"
    :isMobileMenuOpen="isMobileMenuOpen"
    :hasConvenienceStore="player.hasAdmin('Convenience Store')"
    :hasGeneSplicing="player.hasAdmin('Gene Splicing')"
    :inGame="!['welcome', 'mainMenu', 'rogueMenu', 'campaignMenu', 'quickMatchMenu'].includes(currentAppMode)"
    @toggleCollection="showCollection = !showCollection"
    @swapDisplay="swapDisplay"
    @renewBlueprints="renewBlueprints"
    @toggleShop="toggleShop"
    @toggleCompiler="toggleCompiler"
    @toggleAltar="toggleAltar"
    @toggleDuplicator="toggleDuplicator"
    @toggleWorkbench="toggleWorkbench"
    @toggleMap="toggleMap"
    @showBoard="showBoard = true"
    @requestClearSaveData="requestClearSaveData"
    @decreaseDifficulty="decreaseDifficulty"
    @increaseDifficulty="increaseDifficulty"
    @toggleFastControls="toggleFastControls"
    @toggleStats="toggleStats"
    @toggleDebug="toggleDebug"
    @toggleSound="toggleSound"
    @toggleMusic="toggleMusic"
    @toggleMobileMenu="isMobileMenuOpen = !isMobileMenuOpen"
  />

  <WelcomeScreen
    v-if="['welcome', 'mainMenu', 'rogueMenu', 'campaignMenu', 'quickMatchMenu'].includes(currentAppMode)"
    @ready="welcomeShaderReady = true"
  >
    <div v-if="currentAppMode === 'welcome'" class="welcome-ui">
      <button class="play-btn" @click="currentAppMode = 'mainMenu'">PLAY</button>
    </div>

    <!-- Menus as Overlay -->
    <MainMenu v-if="currentAppMode === 'mainMenu'" @selectMode="currentAppMode = $event" class="stage-panel active" />
    
    <RogueMenu v-if="currentAppMode === 'rogueMenu'" @createNewPlayer="createNewPlayer" @resumeGame="loadSavedGame"
      class="stage-panel active" :debugMode="debugMode" :stake="stake"
      @increaseStake="increaseStake" @decreaseStake="decreaseStake" @setStake="stake = $event" />
      
    <CampaignMenu v-if="currentAppMode === 'campaignMenu'" @back="currentAppMode = 'mainMenu'" @startCampaign="startCampaign" class="stage-panel active" />

    <QuickMatchMenu v-if="currentAppMode === 'quickMatchMenu'" @back="currentAppMode = 'mainMenu'" @startMatch="startQuickMatch" class="stage-panel active" />
  </WelcomeScreen>
  
  <div class="app-root" v-else>
    <BackgroundShader
    :progress="bgProgress"
    :edgeColor="currentCompany?.edgeColor || 'rgb(156, 201, 84)'"
    :tileColor="currentCompany?.tileColor || 'rgb(17, 31, 15)'" />
    <div class="top-hud">
      <EnemyView
        :boardDisabled="boardDisabled"
        :gameStarted="gameStarted"
        :debugMode="debugMode"
        :currentCompany="currentCompany"
        :player="player"
        :bossAdmins="bossAdmins"
        :is1v1="isQuickMatch1v1"
        :player2="player2"
        :player2Name="quickMatchConfig?.player2Name"
        :showPlayer2Inventory="showPlayer2Inventory"
        :isPlayer2Active="isQuickMatch1v1 && activeTurnPlayer === 2 && !showTurnSwitcher"
        :selectedPiece="selectedPiece"
        @closeDisabledBoard="closeDisabledBoard"
        @togglePlayer2Inventory="togglePlayer2Inventory"
        @selectBlueprint="handleBlueprintSelect"
        @highlightPlacements="highlightPlacements"
        @startPlacementDrag="startPlacementDrag"
        @sellBlueprint="sellBlueprint"
        @sellItem="sellItem"
        @applyItem="handleApplyItem"
        @sellAdmin="sellAdmin"
        @reorderAdmins="handleReorderAdmins"
        @toggleShop="toggleShop"
      >
        <div v-if="!displayEditor && roundHasStarted" class="player-helper">
          <div class="player-helper-left">
            <div v-if="roundHasStarted" class="turn-info">{{ activeTurnLabel }}</div>
            <div v-if="isPlacing && pieceToPlace">
              <p style="margin: 0">Loading:</p>
            </div>
          </div>
          <div class="player-helper-right">
            <div v-if="isPlacing && pieceToPlace" class="info">
              <BlueprintView :blueprint="pieceToPlace" :tileSize="60" :cssclass="'placing'" />
            </div>
          </div>
          <button v-if="isPlacing && pieceToPlace" @click="pieceToPlace = null">Cancel</button>
        </div>
      </EnemyView>
    </div>
    <div class="stage" :class="{ 'turn-switching': showTurnSwitcher }">
      <h1 class="yourTurnWarning" v-if="yourTurnWarning">{{ yourTurnWarningText }}</h1>

      <div v-if="showTurnSwitcher" class="turn-switcher-overlay">
        <div class="turn-switcher-modal">
          <h2>Pass control to {{ turnSwitcherTargetName }}</h2>
          <button class="turn-switcher-ok-btn" @click="confirmTurnSwitch">OK</button>
        </div>
      </div>
      
      <WorldEditor v-if="currentAppMode === 'worldEditor'" class="stage-panel active" />

      <MatchSummary
        v-if="showMatchSummary"
        class="stage-panel active"
        :winnerLabel="quickMatchWinnerLabel"
        :currentRound="quickMatchRound"
        :totalRounds="quickMatchConfig?.rounds ?? 1"
        :isLastRound="isLastQuickMatchRound"
        @nextRound="handleQuickMatchNextRound"
        @replay="handleQuickMatchReplay"
        @mainMenu="openMainMenu"
      />

      <RoundSummary v-if="showSummary" class="stage-panel" :class="{ active: showSummary }" :hasWonRound="hasWonRound"
        :player="player" :bosses="bossAdmins" :roundHasStarted="roundHasStarted" :isCampaign="currentAppMode === 'campaign'" :currentSeed="currentSeed" :nodeId="activeSummaryNodeId" @proceedFromEndOfRound="handleProceed"
        @reloadLevel="reloadLevel" @mainMenu="openMainMenu" @returnToMap="handleReturnToMap" @retrySeed="retryCurrentSeed" />
      <WorldMap ref="worldMapRef" v-if="!displayEditor && currentAppMode === 'rogue'" class="stage-panel" :class="{ active: showMap }"
        :allLevels="level1Levels" :player="player" :seed="combinedMapSeed" :cssclass="mapClass" :bosses="bossAdmins"
        :staticWorld="campaignWorldMap"
        @selectLevel="selectLevel" @previewLevel="openDisabledBoard" @openShop="openShop" @openDisabledShop="openDisabledShop"
        @openCompiler="openCompiler" @openAltar="openAltar" @openDuplicator="openDuplicator"
        @openWorkbench="openWorkbench" @incrementProgress="(row) => { incrementMapProgress(row); saveGameState(); }"
        @addBoss="addBossAdmin" @replaceBosses="replaceBosses" @increaseDifficulty="increaseDifficulty" @mapEvent="handleMapEvent" />
      <CampaignWorldMap v-if="!displayEditor && currentAppMode === 'campaign'" class="stage-panel" :class="{ active: showMap }"
        :player="player" :cssclass="mapClass" :staticWorld="campaignWorldMap" :clearedNodes="campaignClearedNodes"
        @selectLevel="selectLevel" @previewLevel="openDisabledBoard" @openShop="openShop" @openDisabledShop="openDisabledShop"
        @openCompiler="openCompiler" @openAltar="openAltar" @openDuplicator="openDuplicator"
        @openWorkbench="openWorkbench" @incrementProgress="incrementMapProgress(); saveGameState()"
        @addBoss="addBossAdmin" @clearNode="handleCampaignNodeCleared" @mapEvent="handleMapEvent" />
      <Shop v-if="!displayEditor && currentAppMode !== 'campaign'" class="stage-panel" :class="{ active: showShop }" :cssclass="shopClass"
        :shopBlueprints="shopBlueprints" :shopItems="shopItems" :rerollCost="rerollCost" :target="shopTarget"
        :hasStolen="hasStolenFromThisShop" @refresh-shop="refreshShop(false)" @buy-blueprint="buyBlueprint" @steal-blueprint="stealBlueprint"
        @buy-item="buyItem" @steal-item="stealItem" @selectTarget="selectShopTarget" @clearTarget="clearShopTarget" @closeShop="closeShop"
        :player="player" :shop-disabled="shopDisabled" :canProceed="canProceedFromShop" />
      <CampaignShop v-if="!displayEditor && currentAppMode === 'campaign'" class="stage-panel" :class="{ active: showShop }" :cssclass="shopClass"
        :campaignBlueprints="campaignBlueprints" :campaignItems="campaignItems" :campaignAdmins="campaignAdmins" :target="shopTarget"
        :hasStolen="hasStolenFromThisShop" :player="player" :shopDisabled="false" :canProceed="canProceedFromShop"
        @buy-blueprint="buyBlueprint" @steal-blueprint="stealBlueprint"
        @buy-item="buyItem" @steal-item="stealItem" @selectTarget="selectShopTarget" @clearTarget="clearShopTarget" @closeShop="closeShop"
      />
      <HybridCompiler v-if="!displayEditor" class="stage-panel" :class="{ active: showCompiler }" :player="player"
        :pieceToPlace="pieceToPlace" :isDraggingPlacement="isDraggingPlacement" @openCompiler="openCompiler"
        @toggleCompiler="toggleCompiler" @clear-drag="clearDrag" @close="toggleCompiler" />
      <Altar v-if="!displayEditor" class="stage-panel" :class="{ active: showAltar }" :player="player"
        :pieceToPlace="pieceToPlace" :isDraggingPlacement="isDraggingPlacement" @openAltar="openAltar"
        @toggleAltar="toggleAltar" @clear-drag="clearDrag" @close="toggleAltar" />
      <Duplicator v-if="!displayEditor" class="stage-panel" :class="{ active: showDuplicator }" :player="player"
        :pieceToPlace="pieceToPlace" :isDraggingPlacement="isDraggingPlacement" @openDuplicator="openDuplicator"
        @toggleDuplicator="toggleDuplicator" @clear-drag="clearDrag" @close="toggleDuplicator" />
      <Workbench v-if="!displayEditor" class="stage-panel" :class="{ active: showWorkbench }" :player="player"
        :pieceToPlace="pieceToPlace" :isDraggingPlacement="isDraggingPlacement" @openWorkbench="openWorkbench"
        @toggleWorkbench="toggleWorkbench" @clear-drag="clearDrag" @close="toggleWorkbench" />
      <Board ref="boardRef" v-if="!displayEditor" class="stage-panel" :class="{ active: showBoard }"
        :tiles="level.tiles" :foggedTiles="foggedTiles" :pieces="activePieces" :selectedPiece="selectedPiece"
        :placementHighlights="playerSpawns" :isFirstTurn="isFirstTurn" :placementMode="isPlacing"
        :movementMode="isMoving" :hasFinishedTurn="hasFinishedTurn" :player="player"
        :showFastControls="showFastControls" :showStats="showStats" :isDraggingPlacement="isDraggingPlacement" :pieceToPlace="pieceToPlace"
        :tileColor="currentCompany.tileColor" :edgeColor="currentCompany.edgeColor" @placeOnBoard="placePieceOnBoardAt"
        @handlePieceSelect="handlePieceSelect" @deselect="deselectPiece" @movePiece="movePiece"
        @damagePieceAt="damagePieceAt" @specialActionAt="handleSpecialActionAt" @placeAt="placeAt" gameStart="true" />

      <Teleport to="body">
        <MessagingSystem 
          ref="messagingSystemRef"
          v-if="activeDialogueTree"
          :dialogueTree="activeDialogueTree"
          :activeMapEvent="appDialogueEvent"
          :minimizedIconID="isRogueTutorialActive ? 227 : undefined"
          :currentAppMode="currentAppMode"
        />
      </Teleport>
      <Leveleditor v-if="currentAppMode === 'levelEditor'" @export-level="handleExport" />
    </div>
    <div v-if="gameStarted || debugMode" class="player-area">
      <!-- PlayerView + End Turn / Retry -->
      <PlayerView v-if="!displayEditor" ref="playerViewRef" :player="isQuickMatch1v1 ? player1 : player" :showInventory="showInventory" :selectedPiece="selectedPiece" :isCampaign="currentAppMode === 'campaign'" :hasPin="!!pinnedState && !isQuickMatch"
        :playerName="isQuickMatch1v1 ? quickMatchConfig?.player1Name : undefined" :isPlayerActive="!isQuickMatch1v1 || (activeTurnPlayer === 1 && !showTurnSwitcher)"
        @selectBlueprint="handleBlueprintSelect" @deselectPiece="deselectPiece"
        @highlightPlacements="highlightPlacements" @sellBlueprint="sellBlueprint" @sellItem="sellItem"
        @applyItem="handleApplyItem" @sellAdmin="sellAdmin" @reorderAdmins="handleReorderAdmins"
        @startPlacementDrag="startPlacementDrag" @closeInventory="toggleInventory" @openInventory="toggleInventory" @requestLoadPin="requestLoadPin" @toggleShop="toggleShop">
        <div v-if="!displayEditor && roundHasStarted" class="player-helper">
          <div class="player-helper-left">
            <div v-if="roundHasStarted" class="turn-info">{{ activeTurnLabel }}</div>
            <div v-if="isPlacing && pieceToPlace">
              <p style="margin: 0">Loading:</p>
            </div>
          </div>
          <div class="player-helper-right">
            <div v-if="isPlacing && pieceToPlace" class="info">
              <BlueprintView :blueprint="pieceToPlace" :tileSize="60" :cssclass="'placing'" />
            </div>
          </div>
          <button v-if="isPlacing && pieceToPlace" @click="pieceToPlace = null">Cancel</button>
        </div>
      </PlayerView>
      <ControllerContainer v-if="selectedPiece" :selectedPiece="selectedPiece"
        :hasFinishedTurn="hasFinishedTurn" :canMove="player.canMove" :canAction="player.canAction" :canPlace="player.canPlace"
        :defaultPosition="{ x: 0, y: 0 }" @highlightMoves="boardRef.highlightMoves"
        @highlightTargets="boardRef.highlightTargets" @highlightSpecials="boardRef.highlightSpecials"
        @highlightPlacements="highlightPlacements" @sellBlueprint="sellBlueprint"
        @close="deselectPiece" />
      <div id="player-actions" v-if="!displayEditor" class="player-actions">
        <button :disabled="!canEndTurn" v-if="(!displayEditor && roundHasStarted) || debugMode" class="end-turn"
          v-on:click="endTurn()">End Turn</button>
        <button :disabled="hasFinishedTurn" v-if="!displayEditor && roundHasStarted && (currentAppMode === 'campaign' || player.lives > 1)"
          class="retry-btn" v-on:click="requestRetry()">Retry</button>
        <button :disabled="hasFinishedTurn" v-if="!displayEditor && roundHasStarted" class="forfeit-btn"
          v-on:click="requestForfeit()">Forfeit</button>
        
        <button v-if="currentAppMode === 'campaign' && showMap && campaignWorldMap && campaignSectorIndex > 0" class="end-turn"
          @click="loadPreviousSector()">Last Sector</button>
        <button v-if="currentAppMode === 'campaign' && showMap && campaignWorldMap && Object.values(campaignWorldMap.nodes).filter((n: any) => n.type === 'boss').every((n: any) => campaignClearedNodes.includes(n.id)) && campaignSectorIndex < allCampaignSectors.length - 1" class="end-turn"
          @click="loadNextSector()">Next Sector</button>
      </div>
    </div>
  </div>

  <Collection v-if="showCollection" @close="showCollection = false" :debugMode="debugMode" :currentSeed="currentSeed" />
  <SpriteSheet v-if="showSpriteSheet" @close="showSpriteSheet = false" />

  <div v-if="showConfirmModal" class="confirm-modal-overlay">
    <div class="confirm-modal">
      <h2>{{ confirmModalAction === 'forfeit' ? 'Forfeit Round?' : confirmModalAction === 'retry' ? 'Retry Round?' : confirmModalAction === 'clearSaveData' ? 'Clear Save Data?' : 'Return to Pinned State?' }}</h2>
      <p v-if="confirmModalAction === 'forfeit'">Are you sure you want to forfeit this round? <span v-if="currentAppMode !== 'campaign'">You will lose a life!</span></p>
      <p v-if="confirmModalAction === 'retry'">Are you sure you want to retry this round? <strong v-if="currentAppMode !== 'campaign'" style="color: #ff4444;">Warning: This will cost you 1 life.</strong></p>
      <p v-if="confirmModalAction === 'loadPin'">Are you sure you want to return to your pinned save state? This will consume the pin.</p>
      <p v-if="confirmModalAction === 'clearSaveData'">Are you sure? This will delete all current save data in local storage.</p>
      <div class="modal-actions">
        <button class="confirm-yes-btn" @click="handleConfirm">Yes</button>
        <button class="confirm-cancel-btn" @click="cancelConfirm">Cancel</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.welcome-ui {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rem;
}

.welcome-title {
  color: white;
  font-family: monospace;
  font-size: 4rem;
  margin: 0;
  text-shadow: 2px 2px 8px rgba(0, 0, 0, 0.8), 0 0 20px rgba(47, 197, 235, 0.5);
  letter-spacing: 0.2rem;
}

.play-btn {
  font-size: 2rem;
  padding: 1rem 3rem;
  font-family: monospace;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  border: 2px solid white;
  cursor: pointer;
  transition: all 0.2s ease;
  border-radius: 8px;
}

.play-btn:hover {
  background: white;
  color: black;
  transform: scale(1.05);
}

.confirm-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0, 0, 0, 0.78);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 100000;
  font-family: 'Courier New', Courier, monospace;
}
.confirm-modal {
  background: rgba(20, 20, 20, 0.95);
  color: white;
  padding: 2rem;
  border: 2px solid #444;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.8);
  text-align: center;
  max-width: 400px;
}
.confirm-modal h2 {
  margin-top: 0;
  color: #2fc5eb;
  text-shadow: 0 0 8px rgba(47, 197, 235, 0.35);
}
.confirm-modal .modal-actions {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-top: 1.5rem;
}
.confirm-modal button {
  padding: 0.5rem 1.4rem;
  cursor: pointer;
  background: #222;
  color: white;
  border: 2px solid #444;
  border-radius: 6px;
  font-family: inherit;
  font-weight: bold;
  transition: all 0.15s ease;
}
.confirm-modal button:hover {
  background: #333;
  border-color: #2fc5eb;
  color: #2fc5eb;
}
.confirm-modal .confirm-yes-btn {
  background-color: #2fc5eb;
  border-color: #2fc5eb;
  color: #111;
}
.confirm-modal .confirm-yes-btn:hover {
  background-color: #55d4f5;
  color: #111;
}
.turn-switching :deep(.hidden-true) {
  opacity: 0 !important;
}
.turn-switcher-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.92);
  backdrop-filter: blur(8px);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 99999;
}
.turn-switcher-modal {
  background: #1a1a1a;
  color: white;
  padding: 2.5rem 3.5rem;
  border: 2px solid #ccc;
  border-radius: 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.8);
}
.turn-switcher-modal h2 {
  margin: 0;
  font-size: 1.8rem;
}
.turn-switcher-ok-btn {
  padding: 0.6rem 2.5rem;
  font-size: 1.2rem;
  font-weight: bold;
  cursor: pointer;
  background: #2fc5eb;
  color: #111;
  border: 2px solid #2fc5eb;
  border-radius: 8px;
  transition: transform 0.15s ease, background 0.2s ease;
}
.turn-switcher-ok-btn:hover {
  background: #55d4f5;
  transform: scale(1.05);
}
.player-helper {
  display: flex;
}

.turn-info {
  font-weight: bold;
  color: red;
}

.enemy-info {
  display: flex;
  gap: 2rem;
}

.preview-back-btn {
  font-size: 1.2rem;
  font-weight: bold;
  padding: 0.5rem 1.5rem;
  background-color: #2563eb;
  color: white;
  border: 2px solid white;
  border-radius: 8px;
  cursor: pointer;
  margin: 0.4rem 0;
  transition: transform 0.15s ease, background-color 0.2s ease;
}

.preview-back-btn:hover {
  background-color: #1d4ed8;
  transform: scale(1.05);
}

.info {
  position: relative;
  height: 60px;
  display: flex;
  justify-content: center;
}

.debug-controls {
  position: absolute;
  background-color: transparent;
  color: white;
  border: 1px solid white;
  padding: 2px 4px;
  top: 2%;
  left: 2%;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
}

.end-turn,
.retry-btn,
.forfeit-btn {
  font-family: 'Courier New', Courier, monospace;
  font-weight: bold;
  background-color: #222;
  color: white;
  border: 2px solid #444;
  border-radius: 6px;
  z-index: 9999;
  margin-bottom: 0.25rem;
  transition: all 0.15s ease;
}

.end-turn {
  background-color: #2fc5eb;
  border-color: #2fc5eb;
  color: #111;
}

.end-turn:hover:not(:disabled) {
  background-color: #55d4f5;
  transform: scale(1.03);
}

.retry-btn:hover:not(:disabled),
.forfeit-btn:hover:not(:disabled) {
  background-color: #333;
  border-color: #2fc5eb;
  color: #2fc5eb;
}

.forfeit-btn:hover:not(:disabled) {
  border-color: #ff4444;
  color: #ff6666;
}

.end-turn:disabled,
.retry-btn:disabled,
.forfeit-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.logo {
  height: 6em;
  padding: 1.5em;
  will-change: filter;
  transition: filter 300ms;
}

.logo:hover {
  filter: drop-shadow(0 0 2em #646cffaa);
}

.logo.vue:hover {
  filter: drop-shadow(0 0 2em #42b883aa);
}

.mobile-menu-toggle {
  display: none;
}

@media (max-width: 500px) {
  .mobile-menu-toggle {
    display: block;
    position: absolute;
    top: 8px;
    right: 16px;
    z-index: 10001;
    background: #1e1e1e;
    color: #e5e7eb;
    border: 1px solid #444;
    padding: 0.3rem 0.6rem;
    border-radius: 4px;
    font-size: 0.85rem;
    font-weight: bold;
    cursor: pointer;
    pointer-events: auto;
  }

  .debug-controls {
    display: none;
  }

  .debug-controls.mobile-open {
    display: flex !important;
    margin: auto;
    width: 180px;
    max-height: 70vh;
    overflow-y: auto;
    background: rgba(17, 17, 17, 0.95);
    border: 2px solid #333;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.8);
    border-radius: 8px;
    z-index: 10000;
    flex-direction: column;
    gap: 0.5rem;
    padding: 10px;
    left: unset;
  }

  .debug-controls.mobile-open .phone-hide {
    display: block !important;
  }

  .debug-controls.mobile-open button {
    width: 100%;
    text-align: left;
    padding: 8px 12px;
    background: #222;
    border: 1px solid #444;
    color: #fff;
    border-radius: 6px;
    font-size: 0.85rem;
  }

  .debug-controls.mobile-open button:hover {
    background: #333;
    border-color: #555;
  }

  .top-hud {
    min-height: 80px;
  }
  .top-hud p {
    margin: 0;
    min-height: 30px;
  }

  .player-area {
    p {
      margin: 0;
    }
  }

  .phone-hide {
    display: none;
  }

  .overlay-route {
    left: 100%;
  }
}

.enemy-bosses,
.security,
.infamy {
  position: relative;
}

@keyframes popout {
  0% {
    transform: scale(1);
    filter: brightness(1) drop-shadow(0 0 0px yellow);
  }

  50% {
    transform: scale(1.15);
    filter: brightness(1.3) drop-shadow(0 0 12px yellow);
  }

  100% {
    transform: scale(1);
    filter: brightness(1) drop-shadow(0 0 0px yellow);
  }
}

.yourTurnWarning {
  position: absolute;
  margin: auto;
  z-index: 9999 !important;
  animation: popout 0.5s ease-in-out;
}

.flex{
  display: flex;
}
.security, .infamy{
  margin: 0;
}

.sprite-icon {
  width: 24px;
  height: 24px;
  display: inline-block;
  background-size: cover;
}

</style>