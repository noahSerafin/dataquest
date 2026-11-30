<script setup lang="ts">
import { ref, watch } from 'vue';
import { companies } from '../companies';

export interface QuickMatchConfig {
  vs: 'cpu' | '1v1';
  difficulty: number;
  bosses: number;
  companyName: string;
  player1Name: string;
  player2Name: string;
  spawns: number;
  mapSize: number;
  memory: number;
  adminSlots: number;
  money: number;
  rounds: number;
}

const emit = defineEmits<{
  (e: 'back'): void;
  (e: 'startMatch', config: QuickMatchConfig): void;
}>();

const vs = ref<'cpu' | '1v1'>('cpu');
const difficulty = ref<number>(1);
const bosses = ref<number>(0);
const companyName = ref<string>('Saturn Solutions');
const player1Name = ref<string>('Player 1');
const player2Name = ref<string>('Player 2');
const spawns = ref<number>(3);
const mapSize = ref<number>(8);
const memory = ref<number>(5);
const adminSlots = ref<number>(3);
const money = ref<number>(10);
const rounds = ref<number>(3);

watch([vs, difficulty], ([newVs, newDiff]) => {
  if (newVs === 'cpu') {
    money.value = Math.max(0, newDiff * 10);
  } else {
    money.value = 10;
  }
});

function startMatch() {
  emit('startMatch', {
    vs: vs.value,
    difficulty: Math.max(1, Math.floor(difficulty.value || 1)),
    bosses: Math.max(0, Math.floor(bosses.value || 0)),
    companyName: companyName.value,
    player1Name: player1Name.value.trim() || 'Player 1',
    player2Name: player2Name.value.trim() || 'Player 2',
    spawns: Math.max(1, Math.floor(spawns.value || 3)),
    mapSize: Math.max(6, Math.min(16, Math.floor(mapSize.value || 8))),
    memory: Math.max(1, Math.floor(memory.value || 5)),
    adminSlots: Math.max(0, Math.floor(adminSlots.value ?? 3)),
    money: Math.max(0, Math.floor(money.value || 0)),
    rounds: Math.max(1, Math.floor(rounds.value || 3))
  });
}
</script>

<template>
  <div class="quick-match-menu">
    <h1 class="title">Quick Match</h1>

    <div class="menu-panel">
      <!-- VS Toggle -->
      <div class="field-row">
        <label class="field-label">VS:</label>
        <div class="toggle-group">
          <button
            type="button"
            class="toggle-btn"
            :class="{ active: vs === 'cpu' }"
            @click="vs = 'cpu'"
          >
            CPU
          </button>
          <button
            type="button"
            class="toggle-btn"
            :class="{ active: vs === '1v1' }"
            @click="vs = '1v1'"
          >
            1v1
          </button>
        </div>
      </div>

      <!-- CPU Specific Options -->
      <template v-if="vs === 'cpu'">
        <div class="field-row">
          <label class="field-label">Difficulty:</label>
          <div class="number-control">
            <button type="button" @click="difficulty = Math.max(1, difficulty - 1)">-</button>
            <input type="number" v-model.number="difficulty" min="1" max="15" />
            <button type="button" @click="difficulty++">+</button>
          </div>
        </div>

        <div class="field-row">
          <label class="field-label">Bosses:</label>
          <div class="number-control">
            <button type="button" @click="bosses = Math.max(0, bosses - 1)">-</button>
            <input type="number" v-model.number="bosses" min="0" max="10" />
            <button type="button" @click="bosses++">+</button>
          </div>
        </div>

        <div class="field-row">
          <label class="field-label">Company:</label>
          <select v-model="companyName" class="company-select">
            <option v-for="c in companies" :key="c.name" :value="c.name">
              {{ c.name }} ({{ c.abbr }})
            </option>
            <option value="Random">Random</option>
          </select>
        </div>
      </template>

      <!-- 1v1 Specific Options -->
      <template v-if="vs === '1v1'">
        <div class="field-row names-row">
          <div class="name-col">
            <label class="field-label">Player 1 Name:</label>
            <input type="text" v-model="player1Name" class="name-input" placeholder="Player 1" />
          </div>
          <div class="name-col">
            <label class="field-label">Player 2 Name:</label>
            <input type="text" v-model="player2Name" class="name-input" placeholder="Player 2" />
          </div>
        </div>

        <div class="field-row">
          <label class="field-label">Spawns:</label>
          <div class="number-control">
            <button type="button" @click="spawns = Math.max(1, spawns - 1)">-</button>
            <input type="number" v-model.number="spawns" min="1" max="8" />
            <button type="button" @click="spawns = Math.min(8, spawns + 1)">+</button>
          </div>
        </div>

        <div class="field-row">
          <label class="field-label">Map Size:</label>
          <div class="number-control">
            <button type="button" @click="mapSize = Math.max(6, mapSize - 1)">-</button>
            <input type="number" v-model.number="mapSize" min="6" max="16" />
            <button type="button" @click="mapSize = Math.min(16, mapSize + 1)">+</button>
          </div>
        </div>
      </template>

      <!-- Shared Options -->
      <div class="field-row">
        <label class="field-label">Memory:</label>
        <div class="number-control">
          <button type="button" @click="memory = Math.max(1, memory - 1)">-</button>
          <input type="number" v-model.number="memory" min="1" max="20" />
          <button type="button" @click="memory++">+</button>
        </div>
      </div>

      <div class="field-row">
        <label class="field-label">Admin Slots:</label>
        <div class="number-control">
          <button type="button" @click="adminSlots = Math.max(0, adminSlots - 1)">-</button>
          <input type="number" v-model.number="adminSlots" min="0" max="15" />
          <button type="button" @click="adminSlots++">+</button>
        </div>
      </div>

      <div class="field-row">
        <label class="field-label">Money ($):</label>
        <div class="number-control">
          <button type="button" @click="money = Math.max(0, money - 5)">-5</button>
          <button type="button" @click="money = Math.max(0, money - 1)">-</button>
          <input type="number" v-model.number="money" min="0" />
          <button type="button" @click="money++">+</button>
          <button type="button" @click="money += 5">+5</button>
        </div>
      </div>

      <div class="field-row">
        <label class="field-label">Rounds:</label>
        <div class="number-control">
          <button type="button" @click="rounds = Math.max(1, rounds - 1)">-</button>
          <input type="number" v-model.number="rounds" min="1" max="20" />
          <button type="button" @click="rounds++">+</button>
        </div>
      </div>

      <div class="actions-row">
        <button type="button" class="start-btn" @click="startMatch">Start Match</button>
        <button type="button" class="back-btn" @click="emit('back')">Back</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.quick-match-menu {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  width: 100vw;
  background-color: transparent;
  color: white;
  font-family: 'Courier New', Courier, monospace;
}

.title {
  font-size: 3rem;
  margin-bottom: 1.5rem;
  text-shadow: 0 0 10px #2fc5eb;
}

.menu-panel {
  background-color: rgba(20, 20, 20, 0.92);
  border: 2px solid #444;
  border-radius: 10px;
  padding: 1.5rem 2rem;
  width: 440px;
  max-width: 92vw;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.7);
}

.field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.field-label {
  font-weight: bold;
  font-size: 1.05rem;
  color: #ddd;
}

.toggle-group {
  display: flex;
  gap: 0.5rem;
}

.toggle-btn {
  background-color: #222;
  border: 2px solid #555;
  color: #aaa;
  padding: 0.4rem 1.2rem;
  cursor: pointer;
  border-radius: 6px;
  font-family: inherit;
  font-weight: bold;
  font-size: 1rem;
  transition: all 0.15s ease;
}

.toggle-btn.active {
  background-color: #2fc5eb;
  border-color: #2fc5eb;
  color: #111;
}

.number-control {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.number-control button {
  background-color: #333;
  border: 1px solid #666;
  color: white;
  padding: 0.3rem 0.65rem;
  border-radius: 4px;
  cursor: pointer;
  font-family: inherit;
  font-weight: bold;
}

.number-control button:hover {
  background-color: #444;
  border-color: #2fc5eb;
}

.number-control input {
  width: 64px;
  text-align: center;
  background-color: #111;
  border: 1px solid #555;
  color: white;
  padding: 0.3rem;
  border-radius: 4px;
  font-family: inherit;
  font-size: 1rem;
}

.company-select {
  background-color: #111;
  border: 1px solid #555;
  color: white;
  padding: 0.4rem 0.6rem;
  border-radius: 4px;
  font-family: inherit;
  font-size: 0.95rem;
  max-width: 240px;
}

.names-row {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
}

.name-col {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  flex: 1;
}

.name-input {
  width: 100%;
  box-sizing: border-box;
  background-color: #111;
  border: 1px solid #555;
  color: white;
  padding: 0.45rem;
  border-radius: 4px;
  font-family: inherit;
  font-size: 0.95rem;
}

.actions-row {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-top: 0.75rem;
}

.start-btn {
  background-color: #2fc5eb;
  border: 2px solid #2fc5eb;
  color: #111;
  padding: 0.75rem;
  font-size: 1.25rem;
  font-weight: bold;
  font-family: inherit;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.start-btn:hover {
  background-color: #55d4f5;
  transform: scale(1.02);
}

.back-btn {
  background-color: transparent;
  border: 1px solid #aaa;
  color: #aaa;
  padding: 0.5rem;
  font-size: 1rem;
  font-family: inherit;
  cursor: pointer;
  border-radius: 6px;
}

.back-btn:hover {
  background-color: #aaa;
  color: #111;
}
</style>
