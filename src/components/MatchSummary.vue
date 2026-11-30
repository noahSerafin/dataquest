<script setup lang="ts">
defineProps<{
  winnerLabel: string;
  currentRound: number;
  totalRounds: number;
  isLastRound: boolean;
}>();

const emit = defineEmits<{
  (e: "nextRound"): void;
  (e: "replay"): void;
  (e: "mainMenu"): void;
}>();
</script>

<template>
  <div class="container match-summary">
    <div class="summary-card">
      <div class="round-badge" v-if="totalRounds > 1">
        Round {{ currentRound }} / {{ totalRounds }}
      </div>
      <h1 class="winner-heading">{{ winnerLabel }} WON!</h1>

      <div class="actions">
        <button
          v-if="!isLastRound"
          class="summary-btn primary-btn"
          @click="emit('nextRound')"
        >
          Next Round
        </button>
        <button
          v-else
          class="summary-btn primary-btn"
          @click="emit('replay')"
        >
          Replay
        </button>
        <button class="summary-btn" @click="emit('mainMenu')">
          Main Menu
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.match-summary {
  position: absolute;
  z-index: 1000;
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
}

.summary-card {
  padding: 4rem 6rem;
  background-color: rgba(0, 0, 0, 0.95);
  border: 2px solid #2fc5eb;
  border-radius: 15px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  box-shadow: 0 0 24px rgba(47, 197, 235, 0.35);
}

.round-badge {
  font-size: 1rem;
  color: #aaa;
  letter-spacing: 1px;
  text-transform: uppercase;
}

.winner-heading {
  margin: 0;
  font-size: 2.5rem;
  color: #2fc5eb;
  text-shadow: 0 0 10px rgba(47, 197, 235, 0.5);
}

.actions {
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.summary-btn {
  padding: 0.75rem 1.75rem;
  font-size: 1.1rem;
  font-weight: bold;
  border-radius: 8px;
  cursor: pointer;
  background-color: #333;
  color: white;
  border: 1px solid #888;
  transition: all 0.2s ease;
}

.summary-btn:hover {
  background-color: #444;
  transform: scale(1.05);
}

.primary-btn {
  background-color: #2fc5eb;
  color: #111;
  border-color: #2fc5eb;
}

.primary-btn:hover {
  background-color: #56d3f5;
}
</style>
