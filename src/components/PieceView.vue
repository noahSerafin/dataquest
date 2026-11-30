<script setup lang="ts">
import { ref, computed } from "vue";
import type { Coordinate, PieceBlueprint } from "../types";
import { Piece } from "../Pieces";
import { STATUS_ICONS, STATUS_ICONIDS } from "../statuses";
import { getSpriteStyle } from "../helperFunctions";
import { formatVersion, hasVersionSuffix } from "../version";

//construction-------------

// Props
const props = withDefaults(
  defineProps<{
    piece: InstanceType<typeof Piece>
    selectedPiece: InstanceType<typeof Piece> | PieceBlueprint | null
    tileSize: number//provided by board.vue
    mapTiles?: Coordinate[] // optional when in inventory
    cssclass: string
    showFastControls: boolean
    showStats?: boolean
  }>(),
  {
    showStats: true
  }
);


//local state
const showController = ref(false);//todo change to selected piece

//emits
const emit = defineEmits<{
  (e: 'select', piece: Piece): void,
  (e: "highlightTargets", piece: Piece): void,
  (e: "highlightSpecials", piece: Piece): void,
  (e: "deselect"): void
}>()

const actionToEmit = ref<string>(props.piece.canAttack? 'A' : 'S');

function cycleAction(){
  //console.log(actionToEmit.value)
  emit('select', props.piece)
  if(actionToEmit.value === 'A') {
    emit('highlightTargets', props.piece);
    if(props.piece.specialName) {
      actionToEmit.value = 'S';
    }
  }
  else if(actionToEmit.value === 'S') {
    emit('highlightSpecials', props.piece);
    if(props.piece.canAttack){
      actionToEmit.value = 'A';
    }
  }
}

//computed
const unicodeSymbol = computed(() =>
  props.piece
    ? String.fromCodePoint(parseInt(props.piece.unicode.replace('U+', ''), 16), 0xFE0F)
    : ''
)
const ExtraUnicodeSymbol = computed(() =>
  props.piece.extraUnicode
    ? String.fromCodePoint(parseInt(props.piece.extraUnicode.replace('U+', ''), 16), 0xFE0F)
    : ''
)

// Windows preference bit of code
//const isWindows = navigator.userAgent.toLowerCase().includes('win');

const useUnicode = computed(() => {
  //if (isWindows) return true;
  //if (spritesheetState.value.error) return true;
  //if (props.piece.iconID === undefined || props.piece.iconID < 0) return true;
  return false;
});

const spriteStyle = computed(() => {
  if (useUnicode.value) return {};
  return {
    ...getSpriteStyle(props.piece.iconID),
    width: '100%',
    height: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 'inherit',
    zIndex: 1
  };
});

const hybridSpriteStyle = computed(() => {
  if (useUnicode.value || props.piece.hybridIconID === undefined) return {};
  return {
    ...getSpriteStyle(props.piece.hybridIconID),
    width: '100%',
    height: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 'inherit',
    zIndex: 2
  };
});

// --- reactive properties derived from the piece instance ---

// All non-head tiles
//TODO handle a situation where bodyTiles is empty
const bodyTiles = computed(() => 
  {
    if (!props.piece?.tiles?.length || !props.piece?.headPosition || props.piece.tiles[0] == undefined) {
      return []
    } else {
      //console.log(props.piece.name, ' tiles: ', props.piece.tiles)
      return props.piece.tiles.filter(
        (p) => p.x !== props.piece.headPosition.x || p.y !== props.piece.headPosition.y
      )
    }
  }
)

const getDirectionClass = (tile: Coordinate, index: number) => {
  const prev = props.piece.tiles[index - 1]
  if (!prev) return ''

  const dx = prev.x - tile.x
  const dy = prev.y - tile.y

  if (dx === 1) return 'from-right'
  if (dx === -1) return 'from-left'
  if (dy === 1) return 'from-bottom'
  if (dy === -1) return 'from-top'

  return ''
}

const pieceStyle = computed(() => {
  if (!props.piece) return {}
  let styles = {
    left: (props.piece.headPosition.x * props.tileSize)+6 + 'px',
    top: (props.piece.headPosition.y * props.tileSize)+6 + 'px',
    width: props.tileSize-16 + 'px',
    height: props.tileSize-16 + 'px',
    fontSize: props.tileSize * 0.6 + 'px',
    lineHeight: props.tileSize -24 + 'px',
    backgroundColor: props.piece.color,
    '--piece-color': props.piece.color,
    'z-index': 'auto',
    position: 'unset'
  }
  if (props.cssclass === 'inventory'){
    styles.left = 'unset'
    styles.top = 'unset'
    styles.position =  'relative';
  } else {
    styles.position = 'absolute'
  }
  return styles;
})

const getTileStyle = (tile: Coordinate) => ({
  left: tile.x * props.tileSize+6 + "px",
  top: tile.y * props.tileSize+6 + "px",
})

function handleSelect() {
  showController.value = !showController.value;
  if (props.piece)       emit('select', props.piece)
}

const activeStatuses = computed((): [string, boolean][] => {
  // Object.entries returns (string | boolean)[], so we assert/carefully filter
  return Object.entries(props.piece.statuses)
    .map(([k, v]) => [k, Boolean(v)] as [string, boolean]) // normalize to boolean
    .filter(([, active]) => active);
});

function pieceTipClass(){
  if(props.piece.name === 'Spawn') return 'spawnTip'
  if(props.piece.team === 'player') return 'playerPieceTip'
  if(props.piece.team === 'enemy') return 'enemyPieceTip'
}
</script>

<template>
  <div
  :class="`piece ${piece.headPosition.x}-${piece.headPosition.y} ${cssclass}-piece ${props.piece.variantName ? ('variant-program v_'+piece.variantName) : ''} ${props.piece.extraUnicode ? 'hybrid' : ''} team-${piece.team} visual-team-${piece.visualTeam || piece.team} ${piece.isPlayer2 ? 'player2-piece' : ''} taking-damage-${piece.isTakingDamage} triggering-${piece.isTriggering} hidden-${piece.statuses.hidden} tiles:(${piece.tiles.toString()}) redacted-${piece.redacted} ${pieceTipClass()}`"
    :name="piece?.hybridName? piece.hybridName : piece?.name"
    :id="'piece-'+piece?.id"
    :style="pieceStyle"
    @click="handleSelect"
  >
    <span class="version-badge" v-if="hasVersionSuffix(piece.version) && piece.name !== 'Spawn'">{{ formatVersion(piece.version) }}</span>

    <template v-if="!useUnicode">
      <div class="sprite-icon primary-sprite" :class="{ hybrid: !!piece.hybridIconID }" :style="spriteStyle"></div>
      <div v-if="piece.hybridIconID !== undefined" class="sprite-icon extra-sprite" :style="hybridSpriteStyle"></div>
    </template>
    <template v-else>
      <span class="primary-unicode">{{ unicodeSymbol }}</span>
      <span v-if="piece.extraUnicode" class="extra-unicode">{{ ExtraUnicodeSymbol }}</span>
    </template>
    
    <button v-if="showFastControls && selectedPiece === piece" class="deselect-btn"
    @click.stop = "$emit('deselect')"
    >x
    </button>
    <button v-if="showFastControls && selectedPiece === piece && !piece.statuses.disarmed && ((piece.team === 'player' && !piece.statuses.charmed) || (piece.team === 'enemy' && piece.statuses.charmed))" class="action-btn"
    @click.stop = "cycleAction"
    >{{ actionToEmit }}
    </button>
    <div class="status-icons">
      <span
        v-for="([key]) in activeStatuses"
        :key="key"
        class="status-icon"
        :title="key"          
      >
        <div v-if="STATUS_ICONIDS[key]" :style="{...getSpriteStyle(STATUS_ICONIDS[key]), width: '20px', height: '20px'}"></div>
        <template v-else>{{ STATUS_ICONS[key] ?? '?' }}</template>
      </span>
    </div>
    <div v-if="!piece.redacted && showStats && piece.name !== 'Spawn'" class="piece-stats-left">
      <div class="stat-actions" v-if="piece.actions > 0">
        <div v-for="n in piece.actions" :key="n" class="stat-icon" :style="getSpriteStyle(479)"></div>
      </div>
      <div class="stat-attack">
        <div class="stat-icon" :style="getSpriteStyle(83)"></div>
        <span class="stat-value">{{ piece.getStat('attack') }}</span>
      </div>
      <div class="stat-moves">
        <div class="stat-icon" :style="getSpriteStyle(480)"></div>
        <span class="stat-value">{{ piece.movesRemaining }}</span>
      </div>
      <div class="stat-defence" v-if="piece.defenceRemaining > 0">
        <div class="stat-icon" :style="getSpriteStyle(7)"></div>
        <span class="stat-value">{{ piece.defenceRemaining }}</span>
      </div>
    </div>
    <div class="popups-container">
      <div
        v-for="popup in (piece.popups || [])"
        :key="popup.id"
        :class="['damage-popup', { fixed: popup.isFixed }]"
        :style="{ color: popup.color }"
      >
        <span :key="popup.text" class="popup-text">{{ popup.text }}</span>
      </div>
    </div>
  </div>
  <div
    v-for="(tile, index) in (bodyTiles || [])"
    :key="index"
    :class="`piece-tile ${tile.x}-${tile.y} ${getDirectionClass(tile, index+1)} team-${piece.team} visual-team-${piece.visualTeam || piece.team} ${piece.isPlayer2 ? 'player2-piece' : ''} hidden-${piece.statuses.hidden} redacted-${piece.redacted}`"
    :style="{
      ...pieceStyle,
      ...getTileStyle(tile),
    }"
  />
</template>

<style scoped>
.editor-piece{
  pointer-events: none;
}
.piece, .board-piece, .piece-tile{
  text-align: center;
  transition: all 0.2s ease;
  border: outset;
  overflow: visible;
}
.visual-team-enemy{
  border: outset red;
}
.player2-piece{
  filter: invert(1);
  border: outset black;
}
.piece:not(.team-enemy.hidden-true):hover{
  cursor: pointer;
}

.piece-tile::before {
  content: '';
  position: absolute;
  width: 25%;
  height: 25%;
  background-color: var(--piece-color);
}
.piece-tile.redacted-true::before {
  background-color: black;
}

/* directional placement */
.piece-tile.from-left::before {
  left: -12.5%;
  top: 37.5%;
}
.piece-tile.from-right::before {
  right: -12.5%;
  top: 37.5%;
}
.piece-tile.from-top::before {
  top: -12.5%;
  left: 37.5%;
}
.piece-tile.from-bottom::before {
  bottom: -12.5%;
  left: 37.5%;
}
.move-btn {
  position: absolute;
  z-index: 2;
  bottom: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  font-size: 10px;
  border: none;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.4);
  color: white;
  cursor: pointer;
  z-index: 5;
  transition: background 0.2s;
}
.move-btn:hover {
  background: rgba(0, 0, 0, 0.7);
}
.version-badge{
  position: absolute;
  top: 1px;
  right: 2px;
  z-index: 3;
  font-size: 9px;
  line-height: 1;
  font-weight: bold;
  color: white;
  text-shadow: 0 0 2px black, 0 0 2px black;
  pointer-events: none;
}
.status-icons {
  position: absolute;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 2px;
  font-size: 0.3em;
  margin-left: 0.2rem;
  bottom: 100%;
  margin-bottom: 2px;
  z-index: 20;
  line-height: 1;
}
.status-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.action-btn, .deselect-btn{
  position: absolute;
  font-size: 10px;
  padding: 2px 5px 2px 5px;
  background-color: black;
  border: 1px solid white;
  color: white;
  right: 0;
  border-radius: 0;
  z-index: 1000;
}
.action-btn{
  bottom: 0;
}
.deselect-btn{
  top: 0;
  color: red;
  font-weight: bold;
  line-height: 12px;
}
@keyframes shake {
  0% { transform: translate(0,0); }
  25% { transform: translate(-3px, 1px); }
  50% { transform: translate(3px, -2px); }
  75% { transform: translate(-2px, 2px); }
  100% { transform: translate(0,0); }
}
.taking-damage-true::after{
  content: '';
  position: absolute;
  width: 100%;
  height: 100%;
  background-color: red;
  opacity: 60%;
  top: 0%;
  left: 0%;
  animation: shake 0.25s ease;
}
@keyframes trapTrigger {
  0% { transform: scale(1); filter: brightness(1) drop-shadow(0 0 0px yellow); }
  50% { transform: scale(1.2); filter: brightness(1.5) drop-shadow(0 0 10px yellow); }
  100% { transform: scale(1); filter: brightness(1) drop-shadow(0 0 0px yellow); }
}
.triggering-true {
  z-index: 9999 !important;
  animation: trapTrigger 0.5s ease-in-out;
}
.team-enemy.hidden-true{
  opacity: 0;
}
.editor{
  .team-enemy.hidden-true{
     opacity: 1;
  }
}
.hybrid .primary-unicode, .primary-sprite.hybrid{
  position: absolute;
  left: 5%;
  z-index: 1;
}
.primary-sprite.hybrid {
  transform: scale(1.3);
  left: -10%;
}
.hybrid .extra-unicode, .extra-sprite{
  position: absolute;
  left: 5%;
  top: -15%;
  z-index: 2 !important;
  transform: scale(0.5);
}
.extra-sprite {
  transform: scale(0.65);
  left: 25%;
  top: -20%;
}
.redacted-true{
  background-color: black;
}
.redacted-true::after{
  content: '';
  position: absolute;
  width: 100%;
  height: 100%;
  background-color: black;
  z-index: 3;
  top: 0;
  left: 0;
}
.popups-container {
  position: absolute;
  top: -20px;
  left: 0;
  width: 100%;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  z-index: 1000;
}

.damage-popup {
  font-weight: bold;
  font-size: 1.2rem;
  text-shadow: 1px 1px 2px black;
  position: absolute;
  white-space: nowrap;
}

.damage-popup:not(.fixed) {
  animation: floatUp 1.5s forwards;
}

@keyframes floatUp {
  0% { transform: translateY(0); opacity: 1; }
  100% { transform: translateY(-60px); opacity: 0; }
}

.popup-text {
  display: inline-block;
  animation: pulse 0.3s ease-out;
}

@keyframes pulse {
  0% { transform: scale(1); }
  50% { transform: scale(1.4); }
  100% { transform: scale(1); }
}

.piece-stats-left {
  position: absolute;
  left: 2px;
  top: 2px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  z-index: 10;
  pointer-events: none;
  line-height: 1;
}

.stat-icon {
  width: 15px;
  height: 15px;
  display: inline-block;
}

.stat-actions {
  font-size: 15px;
  display: flex;
  gap: 1px;
}

.stat-attack, .stat-moves, .stat-defence {
  font-size: 15px;
  display: flex;
  align-items: center;
  gap: 1px;
  color: white;
  font-weight: bold;
  text-shadow: 1px 1px 1px black;
}

.red-sword {
  color: #ff3b30;
  font-weight: bold;
}

@media (max-width: 500px) {
  .piece-stats-left {
    gap: 0px;
    left: 1px;
    top: 1px;
  }
  .stat-actions, .stat-moves {
    font-size: 9px !important;
  }
  .stat-attack, .stat-defence {
    display: none !important;
  }
}
</style>