<script setup lang="ts">
import { computed } from "vue";
import { Piece } from "../Pieces";
import type { PieceBlueprint } from "../types";
import PieceController from "./PieceController.vue";
import BlueprintController from "./BlueprintController.vue";

const props = defineProps<{
  selectedPiece: InstanceType<typeof Piece> | PieceBlueprint | null;
  hasFinishedTurn?: boolean;
  canMove?: boolean;
  canAction?: boolean;
  canPlace?: boolean;
  defaultPosition?: {
    x: number;
    y: number;
  };
}>();

const emit = defineEmits<{
  (e: "highlightMoves", piece: InstanceType<typeof Piece>): void;
  (e: "highlightTargets", piece: InstanceType<typeof Piece>): void;
  (e: "highlightSpecials", piece: InstanceType<typeof Piece>): void;
  (e: "highlightPlacements", blueprint: PieceBlueprint): void;
  (e: "sellBlueprint", id: string): void;
  (e: "close"): void;
}>();

const isPiece = computed((): boolean => {
  return props.selectedPiece instanceof Piece;
});

const activePiece = computed((): InstanceType<typeof Piece> | null => {
  return props.selectedPiece instanceof Piece ? props.selectedPiece : null;
});

const activeBlueprint = computed((): PieceBlueprint | null => {
  return props.selectedPiece && !(props.selectedPiece instanceof Piece)
    ? props.selectedPiece
    : null;
});

function handlePlace(bp: PieceBlueprint) {
  emit("highlightPlacements", bp);
  emit("close");
}

function handleSell(bp: PieceBlueprint) {
  emit("sellBlueprint", bp.id);
  emit("close");
}
</script>

<template>
  <div class="controller-container" v-if="selectedPiece">
    <PieceController
      v-if="isPiece && activePiece && !hasFinishedTurn"
      :piece="activePiece"
      :canMove="canMove"
      :canAction="canAction"
      :defaultPosition="defaultPosition ?? { x: 0, y: 0 }"
      @highlightMoves="emit('highlightMoves', $event)"
      @highlightTargets="emit('highlightTargets', $event)"
      @highlightSpecials="emit('highlightSpecials', $event)"
      @close="emit('close')"
    />
    <BlueprintController
      v-else-if="!isPiece && activeBlueprint"
      :piece="activeBlueprint"
      mode="inventory"
      :canBuy="false"
      :canPlace="canPlace && !activeBlueprint.isPlaced"
      :defaultPosition="defaultPosition ?? { x: 0, y: 0 }"
      @highlightPlacements="handlePlace"
      @sell="handleSell"
      @close="emit('close')"
    />
  </div>
</template>

<style scoped>
.controller-container {
  display: contents;
}
</style>
