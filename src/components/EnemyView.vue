<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import type { Player } from "../Player";
import type { Company, PieceBlueprint } from "../types";
import { Item } from "../Items";
import { Admin } from "../AdminPrograms";
import BossView from "./BossView.vue";
import ItemView from "./ItemView.vue";
import BlueprintView from "./BlueprintView.vue";
import { getSpriteStyle, playSoundFx, preloadSound } from "../helperFunctions";
import cashOutSoundUrl from "../../sfx/cash.ogg";

preloadSound(cashOutSoundUrl);

const props = defineProps<{
  boardDisabled: boolean;
  gameStarted: boolean;
  debugMode: boolean;
  currentCompany: Company | null;
  player: Player;
  bossAdmins: Admin[];
  is1v1?: boolean;
  player2?: Player | null;
  player2Name?: string;
  showPlayer2Inventory?: boolean;
  isPlayer2Active?: boolean;
  selectedPiece?: PieceBlueprint | any | null;
}>();

const emit = defineEmits<{
  (e: "closeDisabledBoard"): void;
  (e: "togglePlayer2Inventory"): void;
  (e: "selectBlueprint", blueprint: PieceBlueprint): void;
  (e: "highlightPlacements", blueprint: PieceBlueprint): void;
  (e: "startPlacementDrag", blueprint: PieceBlueprint): void;
  (e: "sellBlueprint", id: string): void;
  (e: "sellItem", id: string): void;
  (e: "applyItem", payload: { item: Item; id: string }): void;
  (e: "sellAdmin", id: string): void;
  (e: "reorderAdmins", admins: Admin[]): void;
}>();

const selectedItem = ref<Item | null>(null);
const selectedAdmin = ref<Item | null>(null);

// Drag state for Player 2 inventory popup
const isDragging = ref(false);
const dragState = ref({ x: 0, y: 0, startX: 0, startY: 0 });

function startDrag(e: MouseEvent | TouchEvent) {
  const target = e.target as HTMLElement;
  if (target.tagName.toLowerCase() === "button") return;
  e.stopPropagation();
  isDragging.value = true;
  let clientX: number, clientY: number;
  if (window.TouchEvent && e instanceof TouchEvent) {
    clientX = e.touches[0].clientX;
    clientY = e.touches[0].clientY;
  } else {
    clientX = (e as MouseEvent).clientX;
    clientY = (e as MouseEvent).clientY;
  }
  dragState.value.startX = clientX - dragState.value.x;
  dragState.value.startY = clientY - dragState.value.y;

  window.addEventListener("mousemove", onDrag, { passive: false });
  window.addEventListener("mouseup", stopDrag);
  window.addEventListener("touchmove", onDrag, { passive: false });
  window.addEventListener("touchend", stopDrag);
}

function onDrag(e: MouseEvent | TouchEvent) {
  if (!isDragging.value) return;
  e.preventDefault();
  e.stopPropagation();
  let clientX: number, clientY: number;
  if (window.TouchEvent && e instanceof TouchEvent) {
    clientX = e.touches[0].clientX;
    clientY = e.touches[0].clientY;
  } else {
    clientX = (e as MouseEvent).clientX;
    clientY = (e as MouseEvent).clientY;
  }
  dragState.value.x = clientX - dragState.value.startX;
  dragState.value.y = clientY - dragState.value.startY;
}

function stopDrag() {
  isDragging.value = false;
  window.removeEventListener("mousemove", onDrag);
  window.removeEventListener("mouseup", stopDrag);
  window.removeEventListener("touchmove", onDrag);
  window.removeEventListener("touchend", stopDrag);
}

const isMoneyTriggering = ref(false);
let moneyTriggerTimeout: ReturnType<typeof setTimeout> | null = null;

watch(
  () => [props.player2, props.player2?.money] as const,
  ([newP2, newMoney], [oldP2, oldMoney]) => {
    if (
      newP2 &&
      newP2 === oldP2 &&
      typeof newMoney === "number" &&
      typeof oldMoney === "number" &&
      newMoney > oldMoney
    ) {
      playSoundFx(cashOutSoundUrl, 1.0);
      isMoneyTriggering.value = false;
      nextTick(() => {
        isMoneyTriggering.value = true;
        if (moneyTriggerTimeout) clearTimeout(moneyTriggerTimeout);
        moneyTriggerTimeout = setTimeout(() => {
          isMoneyTriggering.value = false;
        }, 500);
      });
    }
  }
);

const memoryUsage = computed(() =>
  props.player2 ? `${props.player2.usedMemory}/${props.player2.memory}` : "0/0"
);

function getAdminCount() {
  if (!props.player2) return 0;
  return (
    props.player2.admins.length -
    props.player2.admins.filter((a) => a.compressed).length
  );
}

const dragIndex = ref<number | null>(null);
function onDragStart(index: number) {
  if (!props.isPlayer2Active) return;
  dragIndex.value = index;
}
function onDrop(dropIndex: number) {
  if (!props.isPlayer2Active || !props.player2 || dragIndex.value === null) return;
  const newOrder = [...props.player2.admins];
  const moved = newOrder.splice(dragIndex.value, 1)[0];
  newOrder.splice(dropIndex, 0, moved);
  dragIndex.value = null;
  emit("reorderAdmins", newOrder);
}

function openInventoryController(piece: PieceBlueprint) {
  if (!props.isPlayer2Active) return;
  emit("selectBlueprint", piece);
}

function startPlacementDrag(bp: PieceBlueprint) {
  if (!props.isPlayer2Active) return;
  emit("highlightPlacements", bp);
  emit("startPlacementDrag", bp);
}

function onUseItem(item: Item) {
  if (!props.isPlayer2Active) return;
  if (
    props.selectedPiece &&
    !("tiles" in props.selectedPiece) &&
    item.targetType === "blueprint"
  ) {
    emit("applyItem", { item, id: props.selectedPiece.id });
  } else {
    emit("applyItem", { item, id: "" });
  }
}

function selectItem(item: Item) {
  selectedItem.value = item;
}
function deselectItem() {
  selectedItem.value = null;
}
function selectAdmin(item: Item) {
  selectedAdmin.value = item;
}
function deselectAdmin() {
  selectedAdmin.value = null;
}
</script>

<template>
  <div class="enemy-info" :class="{ 'p2-enemy-info': is1v1 && player2 }">
    <!-- 1v1 Player 2 View -->
    <template v-if="is1v1 && player2">
      <div class="p2-bar">
        <div class="p2-info">
          <div class="p2-name">{{ player2Name || "Player 2" }}</div>
          <span
            class="money-counter"
            :class="{ 'is-triggering': isMoneyTriggering }"
          >
            <strong class="text-yellow">$:</strong> {{ player2.money }}
          </span>
          <div class="p2-lives">
            <span
              v-for="n in Math.max(0, Math.floor(player2.lives || 0))"
              :key="n"
            >
              {{ String.fromCodePoint(0x1fa77) }}
            </span>
          </div>
        </div>

        <div class="p2-admins-container">
          <div class="p2-admin-header">
            <span><strong>Admins:</strong> {{ getAdminCount() }}/{{ player2.adminSlots }}</span>
          </div>
          <ul class="p2-admins">
            <li
              v-for="(item, index) in player2.admins"
              :key="item.id"
              :class="{ 'z-top': selectedAdmin === item }"
              :draggable="!!isPlayer2Active"
              @dragstart="onDragStart(index)"
              @dragover.prevent
              @drop="onDrop(index)"
              class="p-1 border rounded mb-1 flex items-center"
            >
              <ItemView
                :item="item"
                type="admin"
                cssclass="inventory"
                :tileSize="52"
                :canBuy="false"
                :showController="selectedAdmin === item"
                :hideSpeechBubble="true"
                @sell="isPlayer2Active ? emit('sellAdmin', item.id) : undefined"
                @select="selectAdmin"
                @deselect="deselectAdmin"
              />
            </li>
          </ul>
        </div>

        <div class="p2-right">
          <button
            class="inv-btn px-2 py-1 bg-blue-500 text-white rounded"
            @click="emit('togglePlayer2Inventory')"
          >
            {{ showPlayer2Inventory ? "Hide" : "Inventory" }}
          </button>
        </div>
      </div>

      <!-- Player 2 Inventory Popup -->
      <Teleport to="#overlay-root">
        <div
          id="player2-inventory"
          v-if="showPlayer2Inventory"
          class="inventory mt-3 border-t pt-2"
          :style="{ transform: `translate(${dragState.x}px, ${dragState.y}px)` }"
        >
          <div
            class="inventory-head"
            @mousedown="startDrag"
            @touchstart="startDrag"
            :style="{ cursor: isDragging ? 'grabbing' : 'grab' }"
          >
            <p>
              <strong>{{ player2Name || "Player 2" }} — Memory:</strong>
              {{ memoryUsage }}
            </p>
            <button class="top-right" @click="emit('togglePlayer2Inventory')">
              X
            </button>
          </div>
          <div class="inventory-body">
            <h3 class="font-semibold">Programs</h3>
            <div v-if="player2.programs.length === 0">No programs</div>
            <ul class="inventory-relative">
              <BlueprintView
                v-for="pieceBlueprint in player2.programs"
                :key="pieceBlueprint.id"
                :blueprint="pieceBlueprint"
                :tileSize="70"
                cssclass="inventory"
                :class="'placed-' + pieceBlueprint.isPlaced"
                @select="openInventoryController"
                @mousedown="startPlacementDrag(pieceBlueprint)"
              />
            </ul>
            <h3 class="font-semibold mt-2">Items</h3>
            <div v-if="player2.items.length === 0">No items</div>
            <ul class="inventory-relative">
              <li
                v-for="item in player2.items"
                :key="item.id"
                class="p-1 border rounded mb-1 flex items-center"
                :class="{ 'z-top': selectedItem === item }"
              >
                <ItemView
                  :item="item"
                  type="consumable"
                  cssclass="inventory"
                  :tileSize="70"
                  :canBuy="false"
                  :showController="selectedItem === item && !!isPlayer2Active"
                  @sell="isPlayer2Active ? emit('sellItem', item.id) : undefined"
                  @use="onUseItem"
                  @select="selectItem"
                  @deselect="deselectItem"
                />
              </li>
            </ul>
          </div>
        </div>
      </Teleport>
    </template>

    <!-- Standard Enemy / CPU Info -->
    <template v-else>
      <button
        v-if="boardDisabled"
        class="preview-back-btn"
        @click="emit('closeDisabledBoard')"
      >
        ← Back to Map
      </button>
      <div
        v-if="(gameStarted || debugMode) && !boardDisabled"
        class="enemy-left"
      >
        <span v-if="currentCompany" class="flex">
          <div style="margin-right: 4px;">{{ currentCompany.abbr }}</div>
          <div
            v-if="currentCompany.iconID"
            class="sprite-icon"
            :style="getSpriteStyle(currentCompany.iconID)"
          ></div>
          <div v-else>
            {{
              currentCompany.unicode
                ? String.fromCodePoint(
                    parseInt(currentCompany.unicode.replace("U+", ""), 16),
                    0xfe0f
                  )
                : ""
            }}
          </div>
        </span>
        <p class="security">
          <strong>Security: </strong>{{ player.difficulty
          }}<span v-if="player.extraDifficulty > 0">
            + {{ player.extraDifficulty }}</span
          >
        </p>
        <p class="infamy"><strong>Infamy: </strong>{{ player.stake }}</p>
      </div>
      <div v-if="!boardDisabled" class="enemy-bosses">
        <BossView v-if="bossAdmins.length > 0" :admins="bossAdmins" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.enemy-info {
  display: flex;
  gap: 2rem;
}

.p2-enemy-info {
  width: 100%;
  max-width: 720px;
}

.p2-bar {
  background-color: black;
  border: 2px solid #ff4d4d;
  border-radius: 0.75rem;
  padding: 6px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
}

.p2-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 90px;
  line-height: 1.2;
}

.p2-name {
  font-weight: bold;
  color: #ff6666;
  font-size: 0.95rem;
}

.p2-admins-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.p2-admin-header {
  font-size: 0.85rem;
  margin-bottom: 2px;
}

.p2-admins {
  display: flex;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
  min-height: 52px;
  align-items: center;
}

.p2-right {
  display: flex;
  align-items: center;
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

.enemy-bosses,
.security,
.infamy {
  position: relative;
  margin: 0;
}

.flex {
  display: flex;
}

.sprite-icon {
  width: 24px;
  height: 24px;
  display: inline-block;
  background-size: cover;
}

.z-top {
  position: relative;
  z-index: 1000;
}

.inventory {
  text-align: left;
  color: #fff;
  padding: 1rem;
  margin: 0;
  display: block;
  top: 0;
  height: 75%;
  width: 100%;
  max-width: 1280px;
  border: 2px solid #ff4d4d;
  border-radius: 0.75rem;
  z-index: 99999;
  left: -2%;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(4px);
}

.inventory .top-right {
  position: fixed;
  top: 0.5rem;
  right: 0.5rem;
}

.inventory h3,
.inventory p,
.inventory button,
.inventory strong {
  text-align: left;
  margin: 6px;
  font-size: 14px;
}

.inventory-head {
  background-color: #5c1f1f;
  padding: 0.5rem;
  margin: -1rem -1rem 1rem -1rem;
  border-top-left-radius: 12px;
  border-top-right-radius: 12px;
}

.inventory-head p {
  background-color: transparent;
  margin: 0;
}

.inventory-body {
  overflow-y: scroll;
  height: 80%;
  z-index: 2;
}

.inventory-relative {
  margin: 0;
  padding: 0 12px;
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr 1fr 1fr;
  gap: 5px;
  width: 50%;
}

.money-counter {
  display: inline-block;
  transition: transform 0.2s ease;
}

@keyframes moneyTrigger {
  0% {
    transform: scale(1);
    filter: brightness(1) drop-shadow(0 0 0px yellow);
  }
  50% {
    transform: scale(1.3);
    filter: brightness(1.3) drop-shadow(0 0 12px yellow);
  }
  100% {
    transform: scale(1);
    filter: brightness(1) drop-shadow(0 0 0px yellow);
  }
}

.money-counter.is-triggering {
  z-index: 9999 !important;
  animation: moneyTrigger 0.5s ease-in-out;
}
</style>
