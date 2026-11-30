<script setup lang="ts">
    import { ref } from 'vue';
    import type { PieceBlueprint } from '../types';
    import { Player } from '../Player';
    import BlueprintView from './BlueprintView.vue';
    import BlueprintController from './BlueprintController.vue';

    const props = defineProps<{
        player: Player;
        pieceToPlace: PieceBlueprint | null;
        isDraggingPlacement: boolean
    }>();

    const emit = defineEmits<{
        (e: "openAltar"): void;
        (e: "close"): void;
        (e: "toggleAltar"): void;
        (e: "clear-drag"): void;
    }>();

    function removePrimary() {
        if (!primaryBP.value) return
        primaryBP.value.isPlaced = false
        primaryBP.value = null
        resultBP.value = null
    }


    const primaryBP = ref<PieceBlueprint | null>(null)
    const resultBP = ref<PieceBlueprint | null>(null)
    const selectedBP = ref<PieceBlueprint | null>(null)

    function sacrifice() {
        const bp = primaryBP.value;
        if (!bp) return;
        const idx = props.player.programs.findIndex(p => p.id === bp.id);
        if (idx !== -1) {
            props.player.programs.splice(idx, 1);
            props.player.money += bp.rarity * 3;
        }
        primaryBP.value = null;
        selectedBP.value = null;
    }

    function cancel() {
        if (primaryBP.value) primaryBP.value.isPlaced = false

        primaryBP.value = null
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
        //if (primaryBP.value) return

        if (primaryBP.value) primaryBP.value.isPlaced = false
        primaryBP.value = props.pieceToPlace
        primaryBP.value.isPlaced = true

        emit('clear-drag')
    }

//NOT VISIBLE
</script>

<template>
  <div class="container hybrid-compiler">
    <div class="station-header">
      <h2 class="station-title">SACRIFICIAL ALTAR {{ String.fromCodePoint(parseInt("U+1FAA6".replace('U+', ''), 16), 0xFE0F) }}</h2>
      <p class="subtitle">Sacrifice programs to gain 3x their sell value</p>
    </div>

    <!-- Slots -->
    <div class="slots">
      <div class="slot-container">
        <span class="slot-label">Program</span>
        <div
          label="Primary"
          class="slot primary"
          :class="{ filled: !!primaryBP }"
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
          <span v-else class="slot-placeholder">Drop Here</span>
        </div>
      </div>
    </div>

    <!-- Sacrifice -->
    <button
      class="primary-action-btn"
      :disabled="!primaryBP"
      @click="sacrifice"
    >
      Sacrifice{{ primaryBP ? ` (+$${primaryBP.rarity * 3})` : '' }}
    </button>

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
      <button class="secondary-btn" :disabled="!primaryBP" @click="cancel">Cancel</button>
      <button class="secondary-btn" @click="skip">Continue</button>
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