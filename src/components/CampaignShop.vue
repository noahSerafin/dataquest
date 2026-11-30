<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref} from "vue"
import type { PieceBlueprint } from "../types"
import { Player } from "../Player";
import BlueprintView from "./BlueprintView.vue";
import { Item } from "../Items";
import ItemView from "./ItemView.vue";
import { Admin } from "../AdminPrograms";
import BlueprintController from "./BlueprintController.vue";

const isMobile = ref(false);
const updateSize = () => {
  isMobile.value = window.innerWidth < 500;
};

onMounted(() => {
  updateSize();
  window.addEventListener('resize', updateSize);
});

onUnmounted(() => {
  window.removeEventListener('resize', updateSize);
});

const currentTileSize = computed(() => {
  return isMobile.value ? 52 : 76;
});

const emit = defineEmits<{
  (e: 'buy-blueprint', blueprint: PieceBlueprint): void;
  (e: 'buy-item', item: Item): void;
  (e: 'selectTarget', target: Item | PieceBlueprint | null): void;
  (e: 'clearTarget'): void;
  (e: 'closeShop'): void;
}>();

const props = defineProps<{
  cssclass: string;
  campaignBlueprints: PieceBlueprint[];
  campaignItems: InstanceType<typeof Item>[];
  campaignAdmins: InstanceType<typeof Admin>[];
  player: Player;
  target: Item | PieceBlueprint | null;
  shopDisabled: boolean;
  canProceed: boolean;
  hasStolen: boolean;
}>();

function openShopController(target: Item | PieceBlueprint | null) {
  emit('selectTarget', target)
}
function deselect() {
  emit('clearTarget')
}

function handleBuyBlueprint(blueprint: PieceBlueprint) {
  emit("buy-blueprint", blueprint);
}
function handleBuyItem(item: Item) {
  emit("buy-item", item);
}

// In Campaign, we disable stealing for simplicity unless we want to add infinite steal logic? 
// The user just said "programs can be purchased infinitely". Let's assume standard steal limits if any.
// To keep it safe and focus on core mechanics, I'll allow steal but it functions like buy.
const canStealGeneral = computed(() => props.player.hasAdmin('Five Finger Discount') && !props.hasStolen && !props.shopDisabled);

const hasItemSpace = (item: Item) => {
  if (item.compressed) return true;
  if (item instanceof Admin) {
    return props.player.usedAdminSlots < props.player.adminSlots;
  }
  const hasSchoolbag = props.player.hasAdmin('Schoolbag');
  return hasSchoolbag ? props.player.usedMemory <= props.player.memory - 0.5 : props.player.usedMemory <= props.player.memory - 1;
};

const hasPieceSpace = () => {
  const hasToolbox = props.player.hasAdmin('Toolbox');
  return hasToolbox ? props.player.usedMemory <= props.player.memory - 0.5 : props.player.usedMemory <= props.player.memory - 1;
};

const canBuyItem = ((item: Item) => {
  if(props.shopDisabled) return false;
  return (props.player.effectiveMoney >= item.cost || canStealGeneral.value) && hasItemSpace(item);
});

const canStealItem = ((item: Item) => {
  return canStealGeneral.value && hasItemSpace(item);
});

const canBuyTargetPiece = ((blueprint: PieceBlueprint) => {
  if(props.shopDisabled) return false;
  return (props.player.effectiveMoney >= blueprint.cost || canStealGeneral.value) && hasPieceSpace();
});

const canStealTargetPiece = (() => {
  return canStealGeneral.value && hasPieceSpace();
});

const type = ((item: Item) => {
  return ((item instanceof Admin) ? "admin" : "consumable")
});

function checkPlayerAlreadyOwns(admin: Admin) {
  if (admin instanceof Admin) {
    return props.player.hasAdmin(admin.name);
  }
  return false;
}
</script>

<template>
  <div class="container shop-container"
    :class="props.cssclass">
    <div class="shop-top">
      <h2 class="shop-title">Campaign Shop</h2>
    </div>
    <div class="shop-rows">
      <div class="blueprint-row">
        <div class="programs-header">
          Programs:
        </div>
        <div class="row-items">
          <BlueprintView
            v-for="bp in props.campaignBlueprints"
            :key="bp.id"
            :blueprint="bp"
            :tileSize="currentTileSize"
            cssclass="shop"
            :class="'placed-'+bp.isPlaced"
            @select="openShopController"
            @deselect="deselect"
          />
        </div>
      </div>
      <div class="item-row">
        <div class="items-header">
          <div>Consumables:</div>
        </div>
        <ul class="row-items">
          <li 
            v-for="item in props.campaignItems"
            :key="item.id"
            :class="{ 'z-top': target === item }">
            <ItemView 
              :item="item"
              :type="type(item)"
              cssclass="shop"
              :tileSize="currentTileSize"
              :canBuy= "canBuyItem(item)"
              :showController="(props.target === item)"
              :canSteal="canStealItem(item)"
              @buy="handleBuyItem"
              @steal="handleBuyItem" 
              @select="openShopController"
              @deselect="deselect"
            />
          </li>
        </ul>
      </div>
      <div class="admin-row">
        <div class="items-header">
          <div>Admins:</div>
        </div>
        <ul class="row-items">
          <li 
            v-for="admin in props.campaignAdmins"
            :key="admin.id"
            :class="{ 'z-top': target === admin }">
            <ItemView 
              :item="admin"
              :type="type(admin)"
              cssclass="shop"
              :tileSize="currentTileSize"
              :canBuy= "canBuyItem(admin)"
              :showController="(props.target === admin)"
              :canSteal="canStealItem(admin)"
              @buy="handleBuyItem"
              @steal="handleBuyItem" 
              @select="openShopController"
              @deselect="deselect"
              :disabled="checkPlayerAlreadyOwns(admin)"
            />
          </li>
        </ul>
      </div>
    </div>
    <BlueprintController
      v-if="props.target && !(props.target instanceof Item)"
      :piece="props.target"
      mode="shop"
      :canBuy= "canBuyTargetPiece(props.target)"
      :defaultPosition="{ x: 0, y: 0 }"
      :canSteal="canStealTargetPiece()"
      @buy="handleBuyBlueprint"
      @steal="handleBuyBlueprint" 
      @close="deselect"
    />
    <div class="btn-container-centered">
      <button v-if="canProceed"
      class="proceed-btn"
      @click="emit('closeShop')">
        Proceed
      </button>
      <button v-if="!canProceed"
      class="proceed-btn secondary"
      @click="emit('closeShop')">
        Close
      </button>
    </div>
  </div>
</template>

<style scoped>
.shop-container {
  font-family: 'Courier New', Courier, monospace;
  color: white;
  background-color: rgba(20, 20, 20, 0.94);
  border: 2px solid #444;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.8);
  position: absolute;
  transition: transform 0.3s ease;
  z-index: 9;
  width: 96%;
  height: 85%;
  bottom: 1.5rem;
  padding: 1.25rem 1.75rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.shop-top {
  display: flex;
  justify-content: center;
  flex-direction: column;
  align-items: center;
}

.shop-title {
  font-size: 2.2rem;
  margin: 0;
  color: white;
  text-shadow: 0 0 10px #2fc5eb;
  letter-spacing: 1px;
}

.shop-rows {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  width: 100%;
  margin: auto 0;
}

.blueprint-row,
.item-row,
.admin-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 1rem;
  width: 100%;
  background-color: rgba(34, 34, 34, 0.75);
  border: 1px solid #3a3a3a;
  border-radius: 8px;
  padding: 0.65rem 1rem;
  box-sizing: border-box;
}

.programs-header,
.items-header {
  font-weight: bold;
  font-size: 1.05rem;
  color: #2fc5eb;
  text-align: left;
  min-width: 120px;
  flex-shrink: 0;
}

.row-items {
  display: flex;
  justify-content: space-around;
  align-items: center;
  flex: 1;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tile {
  background-color: gainsboro;
  border: 2px solid black;
  width: 100%;
  height: 100%;
}

button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-container-centered {
  width: 100%;
  display: flex;
  justify-content: center;
  padding-top: 0.5rem;
}

.proceed-btn {
  background-color: #2fc5eb;
  border: 2px solid #2fc5eb;
  color: #111;
  padding: 0.65rem 2.25rem;
  font-size: 1.15rem;
  font-weight: bold;
  font-family: inherit;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.proceed-btn:hover {
  background-color: #55d4f5;
  transform: scale(1.04);
}

.proceed-btn.secondary {
  background-color: #222;
  border: 2px solid #444;
  color: white;
}

.proceed-btn.secondary:hover {
  background-color: #333;
  border-color: #2fc5eb;
  color: #2fc5eb;
}

.visible {
  transform: translateY(0);
}

.collapsed {
  transform: translateY(500%);
}

.z-top {
  position: relative;
  z-index: 1000;
}

@media (max-width: 500px) {
  .shop-container {
    height: 90%;
    bottom: 0.5rem;
    width: 98%;
    padding: 0.75rem;
  }
  .shop-title {
    font-size: 1.5rem;
  }
  .blueprint-row,
  .item-row,
  .admin-row {
    width: 100%;
    padding: 0.45rem;
    gap: 0.5rem;
  }
  .programs-header,
  .items-header {
    min-width: 85px;
    font-size: 0.85rem;
  }
  .item-row,
  .admin-row {
    padding-right: 60px;
  }
}
</style>
