<script setup lang="ts">
defineProps<{
  debugMode: boolean;
  displayEditor: boolean;
  showStats: boolean;
  showFastControls: boolean;
  isSoundEnabled: boolean;
  isMusicEnabled: boolean;
  isMobileMenuOpen: boolean;
  hasConvenienceStore?: boolean;
  hasGeneSplicing?: boolean;
  inGame?: boolean;
}>();

const emit = defineEmits<{
  (e: 'toggleCollection'): void;
  (e: 'swapDisplay'): void;
  (e: 'renewBlueprints'): void;
  (e: 'toggleShop'): void;
  (e: 'toggleCompiler'): void;
  (e: 'toggleAltar'): void;
  (e: 'toggleDuplicator'): void;
  (e: 'toggleWorkbench'): void;
  (e: 'toggleMap'): void;
  (e: 'showBoard'): void;
  (e: 'requestClearSaveData'): void;
  (e: 'decreaseDifficulty'): void;
  (e: 'increaseDifficulty'): void;
  (e: 'toggleFastControls'): void;
  (e: 'toggleStats'): void;
  (e: 'toggleDebug'): void;
  (e: 'toggleSound'): void;
  (e: 'toggleMusic'): void;
  (e: 'toggleMobileMenu'): void;
}>();
</script>

<template>
  <div class="debug-menu-wrapper">
    <button class="mobile-menu-toggle" @click="emit('toggleMobileMenu')">
      Menu ☰
    </button>

    <div class="debug-controls" :class="{ 'mobile-open': isMobileMenuOpen }">
      <button @click="emit('toggleCollection')" class="debug-btn info-btn">
        Info
      </button>

      <template v-if="inGame && (hasConvenienceStore || debugMode)">
        <button class="debug-btn shop-toggle" @mousedown="emit('toggleShop')">
          Toggle Shop 🛒
        </button>
      </template>

      <template v-if="inGame && (hasGeneSplicing || debugMode)">
        <button class="debug-btn compiler-toggle" @mousedown="emit('toggleCompiler')">
          Toggle Compiler 🧬
        </button>
      </template>

      <template v-if="debugMode">
        <div class="debug-divider"></div>
        <div class="debug-section-title">Debug Tools</div>

        <template v-if="inGame">
          <button class="debug-btn swap-display" @mousedown="emit('swapDisplay')">
            {{ displayEditor ? "Show Board" : "Show Editor" }}
          </button>
          <button class="debug-btn swap-display" @mousedown="emit('renewBlueprints')">
            Renew Blueprints
          </button>
          <button class="debug-btn altar-toggle" @mousedown="emit('toggleAltar')">
            Toggle Altar
          </button>
          <button class="debug-btn duplicator-toggle" @mousedown="emit('toggleDuplicator')">
            Toggle Duplicator
          </button>
          <button class="debug-btn workbench-toggle" @mousedown="emit('toggleWorkbench')">
            Toggle Workbench
          </button>
          <button class="debug-btn map-toggle" @mousedown="emit('toggleMap')">
            Toggle Map
          </button>
          <button class="debug-btn board-toggle" @mousedown="emit('showBoard')">
            Toggle Board
          </button>
          <div class="security-control">
            <button class="sec-btn phone-hide" @mousedown="emit('decreaseDifficulty')">
              -
            </button>
            <span class="sec-label">Security</span>
            <button class="sec-btn phone-hide" @mousedown="emit('increaseDifficulty')">
              +
            </button>
          </div>
        </template>

        <button class="debug-btn clear-save-btn" @mousedown="emit('requestClearSaveData')">
          Clear Save Data
        </button>
        <div class="debug-divider"></div>
      </template>

      <button
        class="debug-btn phone-hide"
        :class="{ 'is-on': showFastControls }"
        @mousedown="emit('toggleFastControls')"
      >
        <span>Fast Controls</span>
        <span class="state-tag">{{ showFastControls ? 'ON' : 'OFF' }}</span>
      </button>

      <button
        class="debug-btn phone-hide"
        :class="{ 'is-on': showStats }"
        @mousedown="emit('toggleStats')"
      >
        <span>Live Stats</span>
        <span class="state-tag">{{ showStats ? 'ON' : 'OFF' }}</span>
      </button>

      <button
        class="debug-btn phone-hide"
        :class="{ 'is-on': debugMode }"
        @mousedown="emit('toggleDebug')"
      >
        <span>Debug Mode</span>
        <span class="state-tag">{{ debugMode ? 'ON' : 'OFF' }}</span>
      </button>

      <button
        class="debug-btn phone-hide"
        :class="{ 'is-on': isSoundEnabled }"
        @mousedown="emit('toggleSound')"
      >
        <span>Sound FX</span>
        <span class="state-tag">{{ isSoundEnabled ? 'ON' : 'OFF' }}</span>
      </button>

      <button
        class="debug-btn phone-hide"
        :class="{ 'is-on': isMusicEnabled }"
        @mousedown="emit('toggleMusic')"
      >
        <span>Music</span>
        <span class="state-tag">{{ isMusicEnabled ? 'ON' : 'OFF' }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.debug-menu-wrapper {
  font-family: 'Courier New', Courier, monospace;
}

.debug-controls {
  display: none;
  position: fixed;
  top: 56px;
  right: 1.5%;
  left: unset;
  z-index: 10000;
  background-color: rgba(20, 20, 20, 0.96);
  color: white;
  border: 2px solid #444;
  border-radius: 10px;
  padding: 0.75rem;
  flex-direction: column;
  gap: 0.45rem;
  width: 210px;
  max-height: 85vh;
  overflow-y: auto;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.85);
  box-sizing: border-box;
}

.debug-controls.mobile-open {
  display: flex;
}

.debug-section-title {
  font-size: 0.75rem;
  font-weight: bold;
  color: #2fc5eb;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  text-align: left;
  padding: 0 2px;
}

.debug-divider {
  height: 1px;
  background-color: #3a3a3a;
  margin: 0.15rem 0;
}

.debug-btn {
  background-color: #222;
  border: 1px solid #444;
  color: #ddd;
  padding: 0.4rem 0.65rem;
  border-radius: 6px;
  cursor: pointer;
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  text-align: left;
  transition: all 0.15s ease;
}

.debug-btn:hover {
  background-color: #333;
  border-color: #2fc5eb;
  color: white;
  transform: scale(1.02);
}

.debug-btn.info-btn {
  justify-content: center;
  border: 2px solid #2fc5eb;
  color: #2fc5eb;
  font-size: 0.9rem;
}

.debug-btn.info-btn:hover {
  background-color: #2fc5eb;
  color: #111;
}

.state-tag {
  font-size: 0.75rem;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: #151515;
  color: #888;
  border: 1px solid #333;
}

.debug-btn.is-on {
  border-color: #3a606a;
  color: white;
}

.debug-btn.is-on .state-tag {
  background-color: rgba(47, 197, 235, 0.18);
  color: #2fc5eb;
  border-color: #2fc5eb;
}

.clear-save-btn {
  border-color: #ff4444;
  color: #ff6666;
  justify-content: center;
}

.clear-save-btn:hover {
  background-color: #ff4444;
  border-color: #ff4444;
  color: white;
}

.security-control {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #181818;
  border: 1px solid #444;
  border-radius: 6px;
  padding: 0.2rem 0.35rem;
}

.sec-label {
  font-size: 0.82rem;
  font-weight: bold;
  color: #ddd;
}

.sec-btn {
  background-color: #333;
  border: 1px solid #666;
  color: white;
  padding: 0.15rem 0.55rem;
  border-radius: 4px;
  cursor: pointer;
  font-family: inherit;
  font-weight: bold;
  font-size: 0.85rem;
}

.sec-btn:hover {
  background-color: #444;
  border-color: #2fc5eb;
  color: #2fc5eb;
}

.mobile-menu-toggle {
  display: block;
  position: fixed;
  top: 12px;
  right: 1.5%;
  z-index: 10001;
  background: rgba(20, 20, 20, 0.92);
  color: #2fc5eb;
  border: 1px solid #444;
  padding: 0.45rem 0.85rem;
  border-radius: 6px;
  font-family: 'Courier New', Courier, monospace;
  font-size: 1.15rem;
  font-weight: bold;
  cursor: pointer;
  pointer-events: auto;
  transition: all 0.15s ease;
}

.mobile-menu-toggle:hover {
  background: #2a2a2a;
  border-color: #2fc5eb;
}

@media (min-width: 501px) {
  .debug-section-title {
    font-size: 0.85rem;
  }

  .debug-btn {
    font-size: 0.95rem;
  }

  .debug-btn.info-btn {
    font-size: 1.05rem;
  }

  .state-tag {
    font-size: 0.85rem;
  }

  .sec-label {
    font-size: 0.95rem;
  }

  .sec-btn {
    font-size: 0.95rem;
  }
}

@media (max-width: 500px) {
  .mobile-menu-toggle {
    top: 8px;
    right: 16px;
    padding: 0.35rem 0.65rem;
    font-size: 0.85rem;
  }

  .debug-controls.mobile-open {
    top: 44px;
    right: 16px;
    width: 195px;
    max-height: 75vh;
    padding: 10px;
  }

  .debug-controls.mobile-open .phone-hide {
    display: flex !important;
  }

  .phone-hide {
    display: none;
  }
}
</style>
