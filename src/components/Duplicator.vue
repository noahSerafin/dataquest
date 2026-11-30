<script setup lang="ts">
    import { ref } from 'vue';
    import type { PieceBlueprint } from '../types';
    import { Player } from '../Player';
    import { Item } from '../Items';
    import BlueprintView from './BlueprintView.vue';
    import BlueprintController from './BlueprintController.vue';
    import ItemView from './ItemView.vue';
    //WOMAN WITH BUNNY EARS, U+1F46F
    const props = defineProps<{
        player: Player;
        pieceToPlace: PieceBlueprint | null;
        isDraggingPlacement: boolean
    }>();

    const emit = defineEmits<{
        (e: "openDuplicator"): void;
        (e: "close"): void;
        (e: "toggleDuplicator"): void;
        (e: "clear-drag"): void;
    }>();

    function removePrimary() {
        if (primaryBP.value) {
            primaryBP.value.isPlaced = false
            primaryBP.value = null
        }
        if (primaryItem.value) {
            props.player.addItem(primaryItem.value);
            primaryItem.value = null;
        }
        resultBP.value = null
    }


    const primaryBP = ref<PieceBlueprint | null>(null)
    const primaryItem = ref<Item | null>(null)
    const resultBP = ref<PieceBlueprint | null>(null)
    const selectedBP = ref<PieceBlueprint | null>(null)
    const selectedItem = ref<Item | null>(null)

    function duplicate() {
        const isBlueprint = !!primaryBP.value;
        const isItem = !!primaryItem.value;
        if (!isBlueprint && !isItem) return;

        const costToDupe = isBlueprint 
            ? (props.player.hasAdmin('Toolbox') ? 0.5 : 1) 
            : (props.player.hasAdmin('Schoolbag') ? 0.5 : 1);

        if (props.player.freeMemory < costToDupe) return;

        if (isBlueprint && primaryBP.value) {
            primaryBP.value.isPlaced = false;
            resultBP.value = {
                iconID: primaryBP.value.iconID,
                id: crypto.randomUUID(),
                name: primaryBP.value.name,
                description: primaryBP.value.description,
                unicode: primaryBP.value.unicode,
                maxSize: primaryBP.value.maxSize,
                moves: primaryBP.value.moves,
                range: primaryBP.value.range,
                attack: primaryBP.value.attack,
                defence: primaryBP.value.defence,
                rarity: primaryBP.value.rarity,
                color: primaryBP.value.color,
                // blueprint-only fields:
                isPlaced: false,
                cost: primaryBP.value.cost,
                immunities: { ...primaryBP.value.immunities },
                version: primaryBP.value.version
            }
            if(primaryBP.value.damageMult){
                resultBP.value.damageMult = primaryBP.value.damageMult;
            }
            if(primaryBP.value.variantName){
                resultBP.value.variantName = primaryBP.value.variantName;
            }
            if(primaryBP.value.hybridName){
                resultBP.value.hybridName = primaryBP.value.hybridName;
                resultBP.value.extraUnicode = primaryBP.value.extraUnicode;
                resultBP.value.hybridIconID = primaryBP.value.hybridIconID;
            }
            props.player.addProgram(resultBP.value);
            primaryBP.value = null;
            resultBP.value = null;
            emit('close');
        } else if (isItem && primaryItem.value) {
            // Clone the item twice (effectively one original and one copy)
            const item1 = Object.assign(Object.create(Object.getPrototypeOf(primaryItem.value)), primaryItem.value);
            item1.id = crypto.randomUUID();
            const item2 = Object.assign(Object.create(Object.getPrototypeOf(primaryItem.value)), primaryItem.value);
            item2.id = crypto.randomUUID();
            
            props.player.addItem(item1);
            props.player.addItem(item2);
            
            primaryItem.value = null;
            emit('close');
        }
    }


    function cancel() {
        if (primaryBP.value) primaryBP.value.isPlaced = false
        if (primaryItem.value) props.player.addItem(primaryItem.value)

        primaryBP.value = null
        primaryItem.value = null
        resultBP.value = null
    }

    function skip(){
        cancel()
        emit('close')
    }
    function select(bp: PieceBlueprint){
        selectedBP.value = bp
    }
    function deselect(){
        selectedBP.value = null;
    }

    function tryAssignPrimary() {
        if (!props.isDraggingPlacement) return
        if (!props.pieceToPlace) return
        if (primaryItem.value) return

        if (primaryBP.value) primaryBP.value.isPlaced = false
        primaryBP.value = props.pieceToPlace
        primaryBP.value.isPlaced = true

        emit('clear-drag')
    }

    function assignItem(item: Item) {
        if (primaryBP.value || primaryItem.value) return;
        props.player.removeItem(item);
        primaryItem.value = item;
    }

    function deselectItem() {
        selectedItem.value = null;
    }

</script>

<template>
  <div class="container hybrid-compiler">
    <div class="station-header">
      <h2 class="station-title">DUPLICATOR {{ String.fromCodePoint(parseInt("U+1F46F".replace('U+', ''), 16), 0xFE0F) }}</h2>
      <p class="subtitle">Choose 1 program or item to duplicate (must have room)</p>
    </div>

    <!-- Slots -->
    <div class="slots">
      <div class="slot-container">
        <span class="slot-label">Program / Item to Copy</span>
        <div
          label="Primary"
          class="slot primary"
          :class="{ filled: !!(primaryBP || primaryItem) }"
          @mouseup="tryAssignPrimary"
          :bp="primaryBP"
          @remove="removePrimary"
        >
          <BlueprintView
            v-if="primaryBP"
            :key="primaryBP.id"
            :blueprint="primaryBP"
            :tileSize="60"
            cssclass="inventory"
            :class="'placed-'+primaryBP.isPlaced"
            @select="select(primaryBP)"
          />
          <ItemView
            v-else-if="primaryItem"
            :key="primaryItem.id"
            :item="primaryItem"
            type="consumable"
            :tileSize="60"
            cssclass="inventory"
            :canBuy="false"
            :showController="selectedItem?.id === primaryItem.id"
            @select="selectedItem = primaryItem"
            @deselect="deselectItem"
          />
          <span v-else class="slot-placeholder">Drop Here</span>
        </div>
      </div>
    </div>

    <!-- Duplicate Primary Action -->
    <button
      class="primary-action-btn"
      :disabled="(!primaryBP && !primaryItem) || (props.player.freeMemory < (primaryBP ? (props.player.hasAdmin('Toolbox') ? 0.5 : 1) : (props.player.hasAdmin('Schoolbag') ? 0.5 : 1)))"
      @click="duplicate"
    >
      Duplicate
    </button>

    <div class="item-selection" v-if="!primaryBP && !primaryItem">
      <span class="slot-label">Or select an item from inventory:</span>
      <div v-if="props.player.items.length === 0" class="empty-items">No items in inventory</div>
      <div v-else class="item-grid">
        <ItemView
          v-for="item in props.player.items"
          :key="item.id"
          :item="item"
          type="consumable"
          :tileSize="50"
          :canBuy="false"
          :showController="false"
          @select="assignItem(item)"
        />
      </div>
    </div>

    <!-- Result preview -->
    <BlueprintView
      v-if="resultBP"
      :key="resultBP.id"
      :blueprint="resultBP"
      :tileSize="60"
      cssclass="inventory"
      :class="'placed-'+resultBP.isPlaced"
      @select="select(resultBP)"
    />
    <BlueprintController
      v-if="selectedBP"
      :piece="selectedBP"
      mode="shop"
      :canBuy="false"
      :canPlace="false"
      :defaultPosition="{ x: 0, y: 0 }"
      @close="deselect"
    />

    <div class="btns">
      <button class="secondary-btn" :disabled="!primaryBP && !primaryItem" @click="cancel">Cancel</button>
      <button class="secondary-btn" @click="skip">Skip</button>
    </div>
  </div>
</template>

<style scoped>
.hybrid-compiler {
  font-family: 'Courier New', Courier, monospace;
  color: white;
  z-index: 3;
  width: 96%;
  height: 92%;
  background-color: rgba(20, 20, 20, 0.99);
  border: 2px solid #444;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.8);
  padding: 1.5rem 2rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
}

.station-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  text-align: center;
}

.station-title {
  font-size: 2rem;
  margin: 0;
  color: white;
  text-shadow: 0 0 10px #2fc5eb;
  letter-spacing: 1px;
}

.subtitle {
  margin: 0;
  font-size: 0.95rem;
  color: #aaa;
  max-width: 460px;
}

.slots {
  display: flex;
  justify-content: center;
  gap: 3rem;
}

.slot-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.slot-label {
  font-weight: bold;
  font-size: 0.95rem;
  color: #2fc5eb;
}

.slot {
  height: 84px;
  width: 84px;
  background-color: #141414;
  border: 2px dashed #555;
  border-radius: 8px;
  display: flex;
  justify-content: center;
  align-items: center;
  transition: all 0.2s ease;
}

.slot:hover,
.slot.filled {
  border-color: #2fc5eb;
  border-style: solid;
  box-shadow: 0 0 12px rgba(47, 197, 235, 0.2);
}

.slot-placeholder {
  font-size: 0.75rem;
  color: #666;
  text-align: center;
  padding: 4px;
}

.primary-action-btn {
  background-color: #2fc5eb;
  border: 2px solid #2fc5eb;
  color: #111;
  padding: 0.65rem 2.2rem;
  font-size: 1.1rem;
  font-weight: bold;
  font-family: inherit;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.primary-action-btn:hover:not(:disabled) {
  background-color: #55d4f5;
  transform: scale(1.04);
}

.primary-action-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.item-selection {
  width: 100%;
  max-width: 480px;
  background-color: rgba(34, 34, 34, 0.75);
  border: 1px solid #3a3a3a;
  border-radius: 8px;
  padding: 0.75rem 1rem;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.empty-items {
  font-size: 0.85rem;
  color: #777;
  padding: 0.35rem 0;
}

.item-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  max-height: 150px;
  overflow-y: auto;
  padding: 6px;
}

.btns {
  display: flex;
  justify-content: center;
  gap: 1.25rem;
}

.secondary-btn {
  background-color: #222;
  border: 2px solid #444;
  color: #ddd;
  padding: 0.5rem 1.4rem;
  font-size: 1rem;
  font-weight: bold;
  font-family: inherit;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.secondary-btn:hover:not(:disabled) {
  background-color: #333;
  border-color: #2fc5eb;
  color: #2fc5eb;
}

.secondary-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

@media (max-width: 500px) {
  .hybrid-compiler {
    gap: 0.75rem;
    padding: 0.85rem;
  }
  .station-title {
    font-size: 1.45rem;
  }
  .subtitle {
    font-size: 0.8rem;
  }
  .slot {
    height: 70px;
    width: 70px;
  }
}
</style>