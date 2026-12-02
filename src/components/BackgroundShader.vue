<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { FULLSCREEN_QUAD_VERTEX_SHADER, BACKGROUND_VORONOI_FRAGMENT_SHADER } from '../shaders';

const props = defineProps<{ 
  progress: number,
  edgeColor: string,
  tileColor: string
}>();

function parseRGB(colorStr: string): [number, number, number] {
  if (!colorStr) return [0, 0, 0];
  const match = colorStr.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (match) {
    return [
      parseInt(match[1], 10) / 255,
      parseInt(match[2], 10) / 255,
      parseInt(match[3], 10) / 255
    ];
  }
  return [0, 0, 0];
}

const canvasRef = ref<HTMLCanvasElement | null>(null);
let animationFrameId: number;
let gl: WebGLRenderingContext | null = null;
let programInfo: any = null;
let bufferInfo: any = null;
let resizeCanvasHandler: (() => void) | null = null;
let vertexShaderRef: WebGLShader | null = null;
let fragmentShaderRef: WebGLShader | null = null;

let parsedEdgeColor = parseRGB(props.edgeColor);
let parsedTileColor = parseRGB(props.tileColor);

watch(() => props.edgeColor, (newColor) => {
  parsedEdgeColor = parseRGB(newColor);
});

watch(() => props.tileColor, (newColor) => {
  parsedTileColor = parseRGB(newColor);
});

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  gl = canvas.getContext('webgl');
  if (!gl) {
    console.error('WebGL not supported');
    return;
  }

  // Handle high DPI displays - capped for performance
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  resizeCanvasHandler = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    gl?.viewport(0, 0, canvas.width, canvas.height);
  };
  
  window.addEventListener('resize', resizeCanvasHandler);
  resizeCanvasHandler();

  const vertexShader = loadShader(gl, gl.VERTEX_SHADER, FULLSCREEN_QUAD_VERTEX_SHADER);
  const fragmentShader = loadShader(gl, gl.FRAGMENT_SHADER, BACKGROUND_VORONOI_FRAGMENT_SHADER);

  if (!vertexShader || !fragmentShader) return;
  vertexShaderRef = vertexShader;
  fragmentShaderRef = fragmentShader;

  const shaderProgram = gl.createProgram();
  if (!shaderProgram) return;

  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);

  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
    console.error('Unable to initialize the shader program: ' + gl.getProgramInfoLog(shaderProgram));
    return;
  }

  programInfo = {
    program: shaderProgram,
    attribLocations: {
      vertexPosition: gl.getAttribLocation(shaderProgram, 'aVertexPosition'),
    },
    uniformLocations: {
      progress: gl.getUniformLocation(shaderProgram, 'uProgress'),
      resolution: gl.getUniformLocation(shaderProgram, 'iResolution'),
      edgeColor: gl.getUniformLocation(shaderProgram, 'uEdgeColor'),
      tileColor: gl.getUniformLocation(shaderProgram, 'uTileColor'),
      time: gl.getUniformLocation(shaderProgram, 'iTime'),
    },
  };

  // Create a buffer for the square's positions.
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);

  // A full-screen quad (two triangles forming a rectangle from -1 to +1)
  const positions = [
    -1.0,  1.0,
     1.0,  1.0,
    -1.0, -1.0,
     1.0, -1.0,
  ];

  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

  bufferInfo = {
    position: positionBuffer,
  };

  let currentProgress = props.progress;
  let lastFrameTime = 0;
  const FRAME_INTERVAL = 1000 / 30; // Cap at ~30 FPS to prevent sustained GPU load

  const render = (now: number) => {
    if (!gl || !programInfo) return;

    animationFrameId = requestAnimationFrame(render);

    if (document.hidden || now - lastFrameTime < FRAME_INTERVAL) {
      return;
    }
    lastFrameTime = now;

    const progressDiff = props.progress - currentProgress;
    if (Math.abs(progressDiff) > 0.0005) {
      currentProgress += progressDiff * 0.05;
    } else {
      currentProgress = props.progress;
    }

    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.bindBuffer(gl.ARRAY_BUFFER, bufferInfo.position);
    gl.vertexAttribPointer(
      programInfo.attribLocations.vertexPosition,
      2, // numComponents
      gl.FLOAT, // type
      false, // normalize
      0, // stride
      0 // offset
    );
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

    gl.useProgram(programInfo.program);

    gl.uniform1f(programInfo.uniformLocations.progress, currentProgress);
    // Wrap time every hour so float precision in sin/hash never degrades over long sessions
    gl.uniform1f(programInfo.uniformLocations.time, (now / 1000.0) % 3600.0);
    gl.uniform2f(programInfo.uniformLocations.resolution, canvas.width, canvas.height);
    
    gl.uniform3fv(programInfo.uniformLocations.edgeColor, parsedEdgeColor);
    gl.uniform3fv(programInfo.uniformLocations.tileColor, parsedTileColor);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  animationFrameId = requestAnimationFrame(render);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(animationFrameId);
  if (resizeCanvasHandler) {
    window.removeEventListener('resize', resizeCanvasHandler);
    resizeCanvasHandler = null;
  }
  if (gl) {
    if (bufferInfo?.position) gl.deleteBuffer(bufferInfo.position);
    if (programInfo?.program) gl.deleteProgram(programInfo.program);
    if (vertexShaderRef) gl.deleteShader(vertexShaderRef);
    if (fragmentShaderRef) gl.deleteShader(fragmentShaderRef);
    gl = null;
  }
  programInfo = null;
  bufferInfo = null;
});

function loadShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('An error occurred compiling the shaders: ' + gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}
</script>

<template>
  <canvas ref="canvasRef" class="bg-shader-canvas"></canvas>
</template>

<style scoped>
.bg-shader-canvas {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: -1;
  pointer-events: none;
}
</style>
