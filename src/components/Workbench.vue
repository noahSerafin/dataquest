<script setup lang="ts">
    import { ref, computed } from 'vue';
    import type { PieceBlueprint, StatKey } from '../types';
    import { Player } from '../Player';
    import BlueprintView from './BlueprintView.vue';
    import BlueprintController from './BlueprintController.vue';
    // NUT AND BOLT, U+1F529 //GEAR, U+2699 //hammer and pick U+2692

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
        if (!primaryBP.value) return
        primaryBP.value.isPlaced = false
        primaryBP.value = null
        resultBP.value = null
        workingBP.value = null
        selectedBP.value = null
        freePoints.value = 0
    }


    const primaryBP = ref<PieceBlueprint | null>(null)
    const workingBP = ref<PieceBlueprint | null>(null)
    const resultBP = ref<PieceBlueprint | null>(null)
    const selectedBP = ref<PieceBlueprint | null>(null)
    const freePoints = ref(0);

    // Track original stats for the 5-point limit
    const originalStats = ref<Record<StatKey, number> | null>(null);

    const isModified = computed(() => {
        if (!workingBP.value || !originalStats.value) return false;
        return (
            workingBP.value.maxSize !== originalStats.value.maxSize ||
            workingBP.value.moves !== originalStats.value.moves ||
            workingBP.value.range !== originalStats.value.range ||
            workingBP.value.attack !== originalStats.value.attack ||
            workingBP.value.defence !== originalStats.value.defence
        );
    });

    function resetStats() {
        if (!originalStats.value || !workingBP.value) return;
        workingBP.value.maxSize = originalStats.value.maxSize;
        workingBP.value.moves = originalStats.value.moves;
        workingBP.value.range = originalStats.value.range;
        workingBP.value.attack = originalStats.value.attack;
        workingBP.value.defence = originalStats.value.defence;
        freePoints.value = 0;
    }

    function tweakStats(statToChange: StatKey, changeNum: number) {
        if (!workingBP.value || !originalStats.value) return;

        if (changeNum < 0) {
            // Decrement: Gain a free point, but only if the stat is > 0
            // AND we haven't already deducted 5 points in total
            if ((statToChange!== 'maxSize' && workingBP.value[statToChange] > 0) || (statToChange=== 'maxSize' && workingBP.value[statToChange] > 1)) {
                // Calculate current deductions
                const currentDeductions = Object.keys(originalStats.value).reduce((sum, key) => {
                    const k = key as StatKey;
                    return sum + Math.max(0, originalStats.value![k] - workingBP.value![k]);
                }, 0);

                if (currentDeductions < 5) {
                    (workingBP.value[statToChange] as number) -= 1;
                    freePoints.value += 1;
                }
            }
        } else {
            // Increment: Spend a free point
            if (freePoints.value > 0) {
                (workingBP.value[statToChange] as number) += 1;
                freePoints.value -= 1;
            }
        }
    }

    function applyStatMods() {
        if (!workingBP.value) return
        resultBP.value = {
            iconID: workingBP.value.iconID,
            id: crypto.randomUUID(),
            name: workingBP.value.name,
            description: workingBP.value.description,
            unicode: workingBP.value.unicode,
            maxSize: workingBP.value.maxSize,
            moves: workingBP.value.moves,
            range: workingBP.value.range,
            attack: workingBP.value.attack,
            defence: workingBP.value.defence,
            rarity: workingBP.value.rarity,
            color: workingBP.value.color,
            // blueprint-only fields:
            isPlaced: false,
            cost: workingBP.value.cost,
            immunities: workingBP.value.immunities
        }
        resultBP.value.variantName = 'Modded';
        if(workingBP.value.hybridName){
            resultBP.value.hybridName = workingBP.value.hybridName;
            resultBP.value.extraUnicode = workingBP.value.extraUnicode;
            resultBP.value.hybridIconID = workingBP.value.hybridIconID;
        }
        if(workingBP.value.version){
            resultBP.value.version = workingBP.value.version;
        }
        if(workingBP.value.damageMult){
            resultBP.value.damageMult = workingBP.value.damageMult;
        }
    }

    function cancel() {
        if (primaryBP.value) primaryBP.value.isPlaced = false;
        primaryBP.value = null;
        resultBP.value = null;
        workingBP.value = null;
        selectedBP.value = null;
        freePoints.value = 0;
    }

    function skip(){
        if (resultBP.value) return;
        cancel();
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

        if (primaryBP.value) primaryBP.value.isPlaced = false
        resultBP.value = null
        selectedBP.value = null

        primaryBP.value = props.pieceToPlace
        primaryBP.value.isPlaced = true

        // Clone for drafting
        workingBP.value = JSON.parse(JSON.stringify(props.pieceToPlace));
        originalStats.value = {
            maxSize: workingBP.value!.maxSize,
            moves: workingBP.value!.moves,
            range: workingBP.value!.range,
            attack: workingBP.value!.attack,
            defence: workingBP.value!.defence,
        };
        freePoints.value = 0;

        emit('clear-drag')
    }
    function collect() {
        if (!resultBP.value || !primaryBP.value) return;
        props.player.removeProgram(primaryBP.value);
        props.player.addProgram(resultBP.value);
        primaryBP.value = null;
        resultBP.value = null;
        workingBP.value = null;
        selectedBP.value = null;
        freePoints.value = 0;
        emit('close');
    }

</script>

<template>
  <div class="container workbench">
    <div class="station-header">
      <h2 class="station-title">WORKBENCH {{ String.fromCodePoint(parseInt("U+2699".replace('U+', ''), 16), 0xFE0F) }}</h2>
      <p class="subtitle">Reassign up to 5 stat points of 1 program</p>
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
            v-if="primaryBP && !resultBP"
            :key="primaryBP.id"
            :blueprint="primaryBP"
            :tileSize="60"
            cssclass="inventory"
            :class="'placed-'+primaryBP.isPlaced"
            @select="select(primaryBP)"
          />
          <!-- Result preview -->
          <BlueprintView
            v-else-if="resultBP"
            :key="resultBP.id"
            :blueprint="resultBP"
            :tileSize="60"
            cssclass="inventory"
            :class="'placed-'+resultBP.isPlaced"
            @select="select(resultBP)"
          />
          <span v-else class="slot-placeholder">Drop Here</span>

          <BlueprintController
            v-if="selectedBP"
            :piece="selectedBP"
            mode="shop"
            :canBuy="false"
            :canPlace="false"
            :defaultPosition="{ x: 0, y: 0 }"
            @close="deselect"
          />
        </div>
        <button v-if="primaryBP" class="btn-cancel-slot" @click="removePrimary">Remove</button>
      </div>
    </div>

    <div v-if="workingBP" class="statMods">
      <div class="free-points">
        Free Points: <span class="points-badge">{{ freePoints }} / 5</span>
      </div>
      <div class="stats-row">
        <div class="stat-control">
          <div class="stat-label text-green">Size</div>
          <div class="stat-original" v-if="workingBP.maxSize !== originalStats?.maxSize">was {{ originalStats?.maxSize }}</div>
          <div class="stat-value">{{ workingBP.maxSize }}</div>
          <div class="stat-btns">
            <button class="small-btn" @click="tweakStats('maxSize', -1)">-</button>
            <button class="small-btn" @click="tweakStats('maxSize', 1)">+</button>
          </div>
        </div>
        <div class="stat-control">
          <div class="stat-label text-blue">Moves</div>
          <div class="stat-original" v-if="workingBP.moves !== originalStats?.moves">was {{ originalStats?.moves }}</div>
          <div class="stat-value">{{ workingBP.moves }}</div>
          <div class="stat-btns">
            <button class="small-btn" @click="tweakStats('moves', -1)">-</button>
            <button class="small-btn" @click="tweakStats('moves', 1)">+</button>
          </div>
        </div>
        <div class="stat-control">
          <div class="stat-label text-orange">Range</div>
          <div class="stat-original" v-if="workingBP.range !== originalStats?.range">was {{ originalStats?.range }}</div>
          <div class="stat-value">{{ workingBP.range }}</div>
          <div class="stat-btns">
            <button class="small-btn" @click="tweakStats('range', -1)">-</button>
            <button class="small-btn" @click="tweakStats('range', 1)">+</button>
          </div>
        </div>
        <div class="stat-control">
          <div class="stat-label text-red">Attack</div>
          <div class="stat-original" v-if="workingBP.attack !== originalStats?.attack">was {{ originalStats?.attack }}</div>
          <div class="stat-value">{{ workingBP.attack }}</div>
          <div class="stat-btns">
            <button class="small-btn" @click="tweakStats('attack', -1)">-</button>
            <button class="small-btn" @click="tweakStats('attack', 1)">+</button>
          </div>
        </div>
        <div class="stat-control">
          <div class="stat-label text-cyan">Defence</div>
          <div class="stat-original" v-if="workingBP.defence !== originalStats?.defence">was {{ originalStats?.defence }}</div>
          <div class="stat-value">{{ workingBP.defence }}</div>
          <div class="stat-btns">
            <button class="small-btn" @click="tweakStats('defence', -1)">-</button>
            <button class="small-btn" @click="tweakStats('defence', 1)">+</button>
          </div>
        </div>
      </div>
      <button class="btn-reset" :disabled="!isModified" @click="resetStats">Reset Stats</button>
    </div>

    <!-- Actions -->
    <div class="btns">
      <button
        class="primary-action-btn"
        :disabled="!primaryBP || !isModified"
        @click="applyStatMods"
      >
        Apply
      </button>
      <button
        v-if="resultBP"
        class="primary-action-btn"
        @click="collect"
      >
        Collect
      </button>
      <button class="secondary-btn" :disabled="!primaryBP" @click="cancel">Cancel</button>
      <button class="secondary-btn" :disabled="!!resultBP" @click="skip">Skip</button>
    </div>
  </div>
</template>

<style scoped>
.workbench {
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
  gap: 1rem;
}

.station-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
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
  gap: 2rem;
}

.slot-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.45rem;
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

.statMods {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  background-color: rgba(34, 34, 34, 0.75);
  border: 1px solid #3a3a3a;
  border-radius: 8px;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.free-points {
  font-weight: bold;
  font-size: 1rem;
  color: #ddd;
}

.points-badge {
  color: #2fc5eb;
  background-color: #151515;
  border: 1px solid #2fc5eb;
  padding: 2px 8px;
  border-radius: 4px;
}

.stats-row {
  display: flex;
  justify-content: center;
  gap: 1.1rem;
  width: 100%;
  flex-wrap: wrap;
}

.stat-control {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  min-width: 72px;
  background-color: #181818;
  border: 1px solid #333;
  border-radius: 6px;
  padding: 0.45rem 0.5rem;
}

.stat-label {
  font-size: 0.8rem;
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.stat-original {
  font-size: 0.72rem;
  color: #888;
  height: 0.85rem;
}

.stat-value {
  font-size: 1.4rem;
  font-weight: bold;
  color: white;
}

.stat-btns {
  display: flex;
  gap: 0.35rem;
}

.small-btn {
  background-color: #333;
  border: 1px solid #666;
  color: white;
  padding: 0.2rem 0.55rem;
  border-radius: 4px;
  cursor: pointer;
  font-family: inherit;
  font-weight: bold;
  font-size: 0.9rem;
  transition: all 0.15s ease;
}

.small-btn:hover {
  background-color: #444;
  border-color: #2fc5eb;
  color: #2fc5eb;
}

.btn-reset {
  background-color: #222;
  border: 1px solid #555;
  color: #ccc;
  font-family: inherit;
  font-weight: bold;
  font-size: 0.82rem;
  padding: 0.3rem 0.85rem;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-reset:hover:not(:disabled) {
  background-color: #333;
  border-color: #2fc5eb;
  color: #2fc5eb;
}

.btn-reset:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.btn-cancel-slot {
  font-family: inherit;
  font-weight: bold;
  font-size: 0.78rem;
  padding: 0.2rem 0.65rem;
  border-radius: 4px;
  background-color: transparent;
  border: 1px solid #ff4444;
  color: #ff6666;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn-cancel-slot:hover {
  background-color: #ff4444;
  color: white;
}

.btns {
  display: flex;
  justify-content: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.primary-action-btn {
  background-color: #2fc5eb;
  border: 2px solid #2fc5eb;
  color: #111;
  padding: 0.55rem 1.8rem;
  font-size: 1.05rem;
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

.secondary-btn {
  background-color: #222;
  border: 2px solid #444;
  color: #ddd;
  padding: 0.55rem 1.35rem;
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
  .workbench {
    gap: 0.5rem;
    padding: 0.75rem;
  }
  .station-title {
    font-size: 1.45rem;
  }
  .subtitle {
    font-size: 0.8rem;
  }
  .stats-row {
    gap: 0.45rem;
  }
  .stat-control {
    min-width: 54px;
    padding: 0.3rem;
  }
  .stat-value {
    font-size: 1.1rem;
  }
  .btns {
    gap: 0.5rem;
  }
  .small-btn {
    padding: 1px 6px;
    font-size: 0.8rem;
  }
  .slot {
    height: 68px;
    width: 68px;
  }
}
</style>