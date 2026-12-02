<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from "vue";
import type { WatchStopHandle } from "vue";
import { preloadSound, spritesheetReadyPromise, spritesheetState } from "../helperFunctions";
import { FULLSCREEN_QUAD_VERTEX_SHADER, BACKGROUND_VORONOI_FRAGMENT_SHADER } from "../shaders";

import dieSoundUrl from "../../sfx/die.ogg";
import dieAltSoundUrl from "../../sfx/dieAlt.ogg";
import selectSoundUrl from "../../sfx/select.ogg";
import cashOutSoundUrl from "../../sfx/cash.ogg";
import targetSoundUrl from "../../sfx/target.ogg";
import specialSoundUrl from "../../sfx/special.ogg";
import damageSoundUrl from "../../sfx/damageShort.ogg";
import trapSoundUrl from "../../sfx/trap.ogg";
import move1SoundUrl from "../../sfx/move1.ogg";
import move2SoundUrl from "../../sfx/move2.ogg";
import move3SoundUrl from "../../sfx/move3.ogg";
import move4SoundUrl from "../../sfx/move4.ogg";
import musicUrl from "../../sfx/dataDriven_wip.mp3";
import musicUrl2 from "../../sfx/dataDriveS4_wip.mp3";
import musicUrl3 from "../../sfx/dataDrivenSparkle.mp3";
import ambienceUrl from "../../sfx/ambience.mp3";

const props = withDefaults(
  defineProps<{
    welcomeShaderReady?: boolean;
  }>(),
  {
    welcomeShaderReady: true,
  }
);

const emit = defineEmits<{
  (e: "loaded"): void;
}>();

const spinnerFrames = ["\\", "|", "/", "-"];
const spinnerIndex = ref(0);
const spinnerChar = computed(() => spinnerFrames[spinnerIndex.value]);

const completedSteps = ref(0);
const totalSteps = ref(1);
const currentTaskLabel = ref("initializing installer...");

const progressPercent = computed(() => {
  if (totalSteps.value <= 0) return 0;
  return Math.min(100, Math.round((completedSteps.value / totalSteps.value) * 100));
});

let spinnerInterval: ReturnType<typeof setInterval> | null = null;
const stopWatchers: WatchStopHandle[] = [];

function withTimeout<T>(promise: Promise<T>, ms: number = 4000): Promise<T | void> {
  return Promise.race([
    promise,
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ]);
}

function waitForWelcomeShaderReady(): Promise<void> {
  if (props.welcomeShaderReady) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const stop = watch(
      () => props.welcomeShaderReady,
      (ready) => {
        if (ready) {
          stop();
          resolve();
        }
      },
      { immediate: true }
    );
    stopWatchers.push(stop);
  });
}

function warmupWebGLShaders(): Promise<void> {
  return new Promise((resolve) => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const gl = canvas.getContext("webgl");
      if (!gl) {
        resolve();
        return;
      }

      const vs = gl.createShader(gl.VERTEX_SHADER);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      if (vs && fs) {
        gl.shaderSource(vs, FULLSCREEN_QUAD_VERTEX_SHADER);
        gl.compileShader(vs);
        gl.shaderSource(fs, BACKGROUND_VORONOI_FRAGMENT_SHADER);
        gl.compileShader(fs);

        const prog = gl.createProgram();
        if (prog) {
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);

          if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            const positionBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1.0, 1.0, 1.0, 1.0, -1.0, -1.0, 1.0, -1.0]),
              gl.STATIC_DRAW
            );

            const posLoc = gl.getAttribLocation(prog, "aVertexPosition");
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
            gl.enableVertexAttribArray(posLoc);

            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.useProgram(prog);
            gl.uniform1f(gl.getUniformLocation(prog, "uProgress"), 0.0);
            gl.uniform1f(gl.getUniformLocation(prog, "iTime"), 0.0);
            gl.uniform2f(gl.getUniformLocation(prog, "iResolution"), canvas.width, canvas.height);
            gl.uniform3fv(gl.getUniformLocation(prog, "uEdgeColor"), [0.6, 0.78, 0.33]);
            gl.uniform3fv(gl.getUniformLocation(prog, "uTileColor"), [0.07, 0.12, 0.06]);

            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.finish();

            if (positionBuffer) gl.deleteBuffer(positionBuffer);
          }

          gl.deleteProgram(prog);
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }

      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch (e) {
      console.warn("Shader warmup skipped:", e);
    }
    resolve();
  });
}

function preloadAudioStream(url: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const audio = new Audio();
      const done = () => {
        audio.removeEventListener("canplaythrough", done);
        audio.removeEventListener("loadeddata", done);
        audio.removeEventListener("error", done);
        resolve();
      };
      audio.addEventListener("canplaythrough", done, { once: true });
      audio.addEventListener("loadeddata", done, { once: true });
      audio.addEventListener("error", done, { once: true });
      audio.preload = "auto";
      audio.src = url;
      audio.load();
    } catch {
      resolve();
    }
  });
}

onMounted(async () => {
  spinnerInterval = setInterval(() => {
    spinnerIndex.value = (spinnerIndex.value + 1) % spinnerFrames.length;
  }, 90);

  const sfxTasks: { label: string; url: string }[] = [
    { label: "sfx/select.ogg", url: selectSoundUrl },
    { label: "sfx/cash.ogg", url: cashOutSoundUrl },
    { label: "sfx/target.ogg", url: targetSoundUrl },
    { label: "sfx/special.ogg", url: specialSoundUrl },
    { label: "sfx/damageShort.ogg", url: damageSoundUrl },
    { label: "sfx/trap.ogg", url: trapSoundUrl },
    { label: "sfx/die.ogg", url: dieSoundUrl },
    { label: "sfx/dieAlt.ogg", url: dieAltSoundUrl },
    { label: "sfx/move1.ogg", url: move1SoundUrl },
    { label: "sfx/move2.ogg", url: move2SoundUrl },
    { label: "sfx/move3.ogg", url: move3SoundUrl },
    { label: "sfx/move4.ogg", url: move4SoundUrl },
  ];

  const streamTasks: { label: string; url: string }[] = [
    { label: "sfx/ambience.mp3", url: ambienceUrl },
    { label: "sfx/dataDriveS4_wip.mp3", url: musicUrl2 },
    { label: "sfx/dataDriven_wip.mp3", url: musicUrl },
    { label: "sfx/dataDrivenSparkle.mp3", url: musicUrl3 },
  ];

  // Total steps: 1 (game shaders) + 1 (large-spritesheet.png) + 1 (menu background shader) + sfxTasks + streamTasks
  totalSteps.value = 3 + sfxTasks.length + streamTasks.length;
  completedSteps.value = 0;

  // Step 1: Compile & warm up in-game WebGL shader (BackgroundShader)
  currentTaskLabel.value = "shaders (webgl)";
  await withTimeout(warmupWebGLShaders(), 2000);
  await new Promise((r) => setTimeout(r, 80));
  completedSteps.value++;

  // Step 2: Load large-spritesheet.png
  currentTaskLabel.value = "large-spritesheet.png";
  if (!spritesheetState.value.loaded && !spritesheetState.value.error) {
    await withTimeout(spritesheetReadyPromise, 6000);
  }
  await new Promise((r) => setTimeout(r, 80));
  completedSteps.value++;

  // Step 3: Wait for menu background shader (WelcomeScreen) to compile, upload texture & render first frame
  currentTaskLabel.value = "menu background shader";
  await withTimeout(waitForWelcomeShaderReady(), 6000);
  await new Promise((r) => setTimeout(r, 80));
  completedSteps.value++;

  // Step 4: Preload SFX audio buffers
  for (const sfx of sfxTasks) {
    currentTaskLabel.value = sfx.label;
    await withTimeout(preloadSound(sfx.url), 2500);
    completedSteps.value++;
  }

  // Step 5: Preload music & ambience streams
  for (const track of streamTasks) {
    currentTaskLabel.value = track.label;
    await withTimeout(preloadAudioStream(track.url), 2500);
    completedSteps.value++;
  }

  currentTaskLabel.value = "done.";
  await new Promise((r) => setTimeout(r, 180));
  emit("loaded");
});

onBeforeUnmount(() => {
  if (spinnerInterval) {
    clearInterval(spinnerInterval);
    spinnerInterval = null;
  }
  while (stopWatchers.length > 0) {
    stopWatchers.pop()?.();
  }
});
</script>

<template>
  <div class="loading-screen">
    <div class="terminal-box">
      <div class="terminal-line">
        <span class="prompt">&gt;</span>
        <span>installing dataquest</span>
        <span class="spinner">{{ spinnerChar }}</span>
      </div>

      <div class="progress-row">
        <div class="progress-bar-track">
          <div
            class="progress-bar-fill"
            :style="{ width: `${progressPercent}%` }"
          ></div>
        </div>
        <span class="spinner-inline">{{ spinnerChar }}</span>
        <span class="percent">{{ progressPercent }}%</span>
      </div>

      <div class="status-line">
        loading {{ currentTaskLabel }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading-screen {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  background-color: #000000;
  color: #ffffff;
  font-family: 'Courier New', Courier, monospace;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999999;
  user-select: none;
}

.terminal-box {
  width: 380px;
  max-width: 88vw;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  text-align: left;
}

.terminal-line {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.05rem;
  font-weight: bold;
  letter-spacing: 0.03em;
}

.prompt {
  color: #ffffff;
}

.spinner,
.spinner-inline {
  display: inline-block;
  width: 1.2ch;
  text-align: center;
  font-weight: bold;
  color: #ffffff;
}

.progress-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.progress-bar-track {
  flex: 1;
  height: 18px;
  background-color: #000000;
  border: 2px solid #ffffff;
  padding: 2px;
  box-sizing: border-box;
}

.progress-bar-fill {
  height: 100%;
  background-color: #ffffff;
  transition: width 0.08s linear;
}

.percent {
  min-width: 4ch;
  text-align: right;
  font-size: 0.95rem;
  font-weight: bold;
}

.status-line {
  font-size: 0.82rem;
  color: #bbbbbb;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
