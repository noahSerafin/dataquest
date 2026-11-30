<script setup lang="ts">
    import { ref } from 'vue';
    import type { PieceBlueprint, Immunities, StatusKey } from '../types';
    import { Player } from '../Player';
    import BlueprintView from './BlueprintView.vue';
    import BlueprintController from './BlueprintController.vue';
    import { DEFAULT_VERSION, addVersion } from '../version';

    const props = defineProps<{
        player: Player;
        pieceToPlace: PieceBlueprint | null;
        isDraggingPlacement: boolean
    }>();

    const emit = defineEmits<{
        (e: "openCompiler"): void;
        (e: "close"): void;
        (e: "toggleCompiler"): void;
        (e: "clear-drag"): void;
    }>();

    function removePrimary() {
        if (!primaryBP.value) return
        primaryBP.value.isPlaced = false
        primaryBP.value = null
        resultBP.value = null
    }

    function removeSecondary() {
        if (!secondaryBP.value) return
        secondaryBP.value.isPlaced = false
        secondaryBP.value = null
        resultBP.value = null
    }

    const primaryBP = ref<PieceBlueprint | null>(null)
    const secondaryBP = ref<PieceBlueprint | null>(null)
    const resultBP = ref<PieceBlueprint | null>(null)
    const selectedBP = ref<PieceBlueprint | null>(null)

    function makeHybridName(primaryName: string, secondaryName: string): string {
        // Primary → first word
        const primaryWord = primaryName.trim().split(/\s+/)[0];

        // Secondary → last word OR last 4 letters
        const secondaryParts = secondaryName.trim().split(/\s+/);

        let secondaryPart: string;

        if (secondaryParts.length > 1) {
            // Multi-word → last word
            secondaryPart = secondaryParts[secondaryParts.length - 1];
            return `${primaryWord} ${secondaryPart}`;
        } else {
            // Single word → last 3 letters (or whole word if shorter)
            const word = secondaryParts[0];
            secondaryPart = word.slice(-4).toLowerCase();
             return `${primaryWord}${secondaryPart}`;
        }
    }

    function calcVersion(p: number | undefined, s: number | undefined): number {
        const pExtra = (p ?? DEFAULT_VERSION) - DEFAULT_VERSION;
        const sExtra = (s ?? DEFAULT_VERSION) - DEFAULT_VERSION;
        return addVersion(DEFAULT_VERSION, pExtra + sExtra);
    }

    function createHybridBlueprint(
        primary: PieceBlueprint,
        secondary: PieceBlueprint
    ): PieceBlueprint {
        const combinedImmunities: Immunities = { ...primary.immunities };
        for (const key in secondary.immunities) {
            const statusKey = key as StatusKey;
            if (secondary.immunities[statusKey]) {
                combinedImmunities[statusKey] = true;
            }
        }

        if (props.player.hasAdmin('ribbon')) {
            return {
                iconID: primary.iconID,
                id: crypto.randomUUID(),
                name: primary.name, // for finding the base class with special move
                description: 'A boosted hybrid, primary feature: ' + primary.description, // need to remove string 'A boosted hybrid, primary feature: ' for double hybrid
                unicode: primary.unicode,
                // averaged stats (rounded down)
                maxSize: Math.ceil(primary.maxSize + secondary.maxSize), // change back
                moves: Math.ceil(primary.moves + secondary.moves),
                range: Math.ceil(primary.range + secondary.range),
                attack: Math.ceil(primary.attack + secondary.attack),
                defence: Math.ceil(primary.defence + secondary.defence),
                rarity: Math.max(primary.rarity, secondary.rarity),
                color: primary.color,
                isPlaced: false,
                cost: primary.cost + secondary.cost,
                hybridName: makeHybridName(primary.name, secondary.name),
                extraUnicode: secondary.unicode,
                hybridIconID: secondary.iconID,
                immunities: combinedImmunities,
                variantName: primary.variantName,
                damageMult: primary.damageMult,
                version: calcVersion(primary.version, secondary.version)
            }
        }
        return {
            iconID: primary.iconID,
            id: crypto.randomUUID(),
            name: primary.name, // for finding the base class with special move
            description: 'A hybrid, primary feature: ' + primary.description,
            unicode: primary.unicode,
            // averaged stats (rounded down)
            maxSize: primary.maxSize + secondary.maxSize, // Math.ceil((primary.maxSize + secondary.maxSize) / 2),
            moves: primary.moves + secondary.moves, // Math.ceil((primary.moves + secondary.moves) / 2),
            range: primary.range + secondary.range, // Math.ceil((primary.range + secondary.range) / 2),
            attack: primary.attack + secondary.attack, // Math.ceil((primary.attack + secondary.attack) / 2),
            defence: primary.defence + secondary.defence, // Math.ceil((primary.defence + secondary.defence) / 2),
            rarity: Math.max(primary.rarity, secondary.rarity),
            color: primary.color,
            isPlaced: false,
            cost: primary.cost + secondary.cost,
            hybridName: makeHybridName(primary.name, secondary.name),
            extraUnicode: secondary.unicode,
            hybridIconID: secondary.iconID,
            immunities: combinedImmunities,
            variantName: primary.variantName,
            damageMult: primary.damageMult,
            version: calcVersion(primary.version, secondary.version)
        }
    };

    function compile() {
        if (!primaryBP.value || !secondaryBP.value) return

        resultBP.value = createHybridBlueprint(
            primaryBP.value,
            secondaryBP.value
        )
    }

    function collectHybrid() {
        if (!resultBP.value || !primaryBP.value || !secondaryBP.value) return

        // Remove originals
        props.player.removeProgram(primaryBP.value);
        props.player.removeProgram(secondaryBP.value);

        // Add hybrid
        props.player.addProgram(resultBP.value);

        // Clean up local state
        primaryBP.value = null;
        secondaryBP.value = null;
        resultBP.value = null;
        selectedBP.value = null;
        emit('close')
    }

    function cancel() {
        if (primaryBP.value) primaryBP.value.isPlaced = false;
        if (secondaryBP.value) secondaryBP.value.isPlaced = false;

        primaryBP.value = null;
        secondaryBP.value = null;
        resultBP.value = null;
        selectedBP.value = null;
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
        if (secondaryBP.value){
            if(secondaryBP.value.name.includes(props.pieceToPlace.name)) return
        }
        if (primaryBP.value) primaryBP.value.isPlaced = false
        resultBP.value = null
        primaryBP.value = props.pieceToPlace
        primaryBP.value.isPlaced = true
        emit('clear-drag')
    }

    function tryAssignSecondary() {
        if (!props.isDraggingPlacement) return
        if (!props.pieceToPlace) return
        if (primaryBP.value){
            if (primaryBP.value.name.includes(props.pieceToPlace.name)) return
        }
        if (secondaryBP.value) secondaryBP.value.isPlaced = false
        resultBP.value = null
        secondaryBP.value = props.pieceToPlace
        secondaryBP.value.isPlaced = true
        emit('clear-drag')
    }

//NOT VISIBLE
</script>

<template>
  <div class="container hybrid-compiler">
    <div class="station-header">
      <h2 class="station-title">HYBRID COMPILER {{ String.fromCodePoint(parseInt("U+1F9EC".replace('U+', ''), 16), 0xFE0F) }}</h2>
      <p class="subtitle">Choose 2 different programs to combine into 1, adding their stats and immunities together while keeping the primary program's special move and variant.</p>
    </div>

    <!-- Slots -->
    <div class="slots">
      <div class="slot-container">
        <span class="slot-label">Primary</span>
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
          <span v-else class="slot-placeholder">Drop Primary</span>
        </div>
      </div>

      <div class="plus-divider">+</div>

      <div class="slot-container">
        <span class="slot-label">Secondary</span>
        <div
          label="Secondary"
          class="slot secondary"
          :class="{ filled: !!secondaryBP }"
          @mouseup="tryAssignSecondary"
          :bp="secondaryBP"
          @remove="removeSecondary"
        >
          <BlueprintView
            v-if="secondaryBP"
            :key="secondaryBP.id"
            :blueprint="secondaryBP"
            :tileSize="60"
            cssclass="inventory"
            :class="'placed-'+secondaryBP.isPlaced"
            @select="select(secondaryBP)"
          />
          <span v-else class="slot-placeholder">Drop Secondary</span>
        </div>
      </div>
    </div>

    <!-- Compile -->
    <button
      class="primary-action-btn"
      :disabled="!primaryBP || !secondaryBP"
      @click="compile"
    >
      Compile
    </button>

    <!-- Result preview -->
    <div v-if="resultBP" class="result-section">
      <span class="slot-label">Compiled Output</span>
      <BlueprintView
        :key="resultBP.id"
        :blueprint="resultBP"
        :tileSize="60"
        cssclass="inventory"
        :class="'placed-'+resultBP.isPlaced"
        @select="select(resultBP)"
      />
      <button class="primary-action-btn collect-btn" @click="collectHybrid">
        Collect
      </button>
    </div>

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
      <button class="secondary-btn" :disabled="!primaryBP && !secondaryBP" @click="cancel">Cancel</button>
      <button class="secondary-btn" :disabled="!!resultBP" @click="skip">Skip</button>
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
  gap: 1.15rem;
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
  font-size: 0.9rem;
  color: #aaa;
  max-width: 520px;
  line-height: 1.35;
}

.slots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2.25rem;
}

.plus-divider {
  font-size: 1.8rem;
  font-weight: bold;
  color: #2fc5eb;
  margin-top: 1.4rem;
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
  font-size: 0.72rem;
  color: #666;
  text-align: center;
  padding: 4px;
}

.result-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.65rem;
  background-color: rgba(34, 34, 34, 0.75);
  border: 1px solid #3a3a3a;
  border-radius: 8px;
  padding: 0.75rem 1.5rem;
}

.primary-action-btn {
  background-color: #2fc5eb;
  border: 2px solid #2fc5eb;
  color: #111;
  padding: 0.6rem 2.2rem;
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

.collect-btn {
  padding: 0.45rem 1.75rem;
  font-size: 1rem;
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
    gap: 0.65rem;
    padding: 0.85rem;
  }
  .station-title {
    font-size: 1.45rem;
  }
  .subtitle {
    font-size: 0.78rem;
  }
  .slots {
    gap: 1.25rem;
  }
  .slot {
    height: 70px;
    width: 70px;
  }
}
</style>