<script setup lang="ts">
type Step =
  | { type: 'cmd'; text: string }
  | { type: 'out'; text: string }
  | { type: 'progress'; text: string };

interface Line {
  id: number;
  type: Step['type'];
  text: string;
}

const props = defineProps<{
  active?: boolean;
}>();

const SCRIPT: Step[] = [
  { type: 'cmd', text: 'npm install ai zod' },
  { type: 'progress', text: 'resolving' },
  { type: 'out', text: 'added 42 packages in 2.1s' },
  { type: 'cmd', text: 'export LLM_API_KEY=sk-••••••••' },
  {
    type: 'cmd',
    text: 'curl -s https://api.llm.dev/v1/chat/completions -H "Authorization: Bearer $LLM_API_KEY" -d @prompt.json',
  },
  { type: 'out', text: '{"id":"chat_9xQ2…","role":"assistant",' },
  { type: 'out', text: ' "content":"Sure, here is a draft…"}' },
  { type: 'cmd', text: 'ollama pull llama3.2:3b' },
  { type: 'out', text: 'pulling manifest' },
  { type: 'progress', text: 'pulling 6a0746a1' },
  { type: 'out', text: 'verifying sha256 digest' },
  { type: 'out', text: 'success' },
  {
    type: 'cmd',
    text: 'curl localhost:11434/api/generate -d \'{"model":"llama3.2","prompt":"hi"}\'',
  },
  { type: 'out', text: '{"response":"Hello! How can I help?","done":true}' },
  { type: 'cmd', text: 'pip install torch transformers --quiet' },
  { type: 'progress', text: 'downloading' },
  { type: 'out', text: 'Successfully installed torch-2.5.1 transformers-4.47.0' },
  { type: 'cmd', text: 'python embed.py --input ./docs --dims 1536' },
  { type: 'progress', text: 'embedding' },
  { type: 'out', text: '128 chunks → 1536 dims, saved to ./vectors' },
  { type: 'cmd', text: 'npx create-agent my-agent --template rag' },
  { type: 'out', text: '✔ scaffolding project in ./my-agent' },
  { type: 'out', text: '✔ installing dependencies' },
  { type: 'cmd', text: 'agent run "make the hero feel more alive"' },
  { type: 'out', text: '● reading app/components/nx-hero.vue' },
  { type: 'out', text: '● editing 3 files' },
  { type: 'out', text: '✔ done in 14s' },
  { type: 'cmd', text: 'git commit -am "feat: ship it"' },
  { type: 'out', text: '[main 1c4138e] feat: ship it' },
  { type: 'cmd', text: 'docker run -d -p 6333:6333 qdrant/qdrant' },
  { type: 'progress', text: 'pulling layers' },
  { type: 'out', text: 'a3f9c2e1b7d4 started on :6333' },
  { type: 'cmd', text: 'python ingest.py --collection docs --batch 64' },
  { type: 'progress', text: 'upserting' },
  { type: 'out', text: '2,048 vectors indexed in 3.4s' },
  {
    type: 'cmd',
    text: 'curl -s localhost:6333/collections/docs/points/search -d @query.json',
  },
  { type: 'out', text: '[{"id":412,"score":0.91},{"id":87,"score":0.88}]' },
  { type: 'cmd', text: 'nuxt-cli download mistralai/Mistral-7B-Instruct-v0.3' },
  { type: 'progress', text: 'model.safetensors' },
  { type: 'out', text: 'saved to ~/.cache/vue/hub' },
  { type: 'cmd', text: 'npx mcp add figma --transport http' },
  { type: 'out', text: '✔ connected to figma (12 tools)' },
  { type: 'cmd', text: 'agent run "turn this frame into a vue component"' },
  { type: 'out', text: '● fetching design context' },
  { type: 'out', text: '● mapping tokens → --nes-color-*' },
  { type: 'out', text: '● writing app/components/nx-card.vue' },
  { type: 'out', text: '✔ done in 22s' },
  { type: 'cmd', text: 'npm run test -- --run' },
  { type: 'progress', text: 'testing' },
  { type: 'out', text: '✓ 48 passed (1.9s)' },
  { type: 'cmd', text: 'npm run eval -- --suite prompts' },
  { type: 'out', text: 'accuracy 0.94 · latency p95 812ms · cost $0.03' },
  { type: 'cmd', text: 'npm run build' },
  { type: 'progress', text: 'bundling' },
  { type: 'out', text: '✔ client built in 6.2s' },
  { type: 'cmd', text: 'git push origin main' },
  { type: 'out', text: 'To github.com:tdenheld/portfolio-nuxt.git' },
  { type: 'out', text: '   1c4138e..7e2b9fa  main -> main' },
  { type: 'cmd', text: 'curl -sI $DEPLOY_URL | head -1' },
  { type: 'out', text: 'HTTP/2 200' },
];

const MAX_LINES = 24;
const BAR_WIDTH = 12;
// Higher is faster: 2 runs twice as fast, 0.5 half as fast.
const SPEED = 2;
// Fades the top in once the text reaches this share of the terminal height.
const FADE_START = 0.75;
// Waits for the preloader and hero reveal on the first visit.
const START_DELAY = 700;

const hasStarted = useState('terminalStarted', () => false);
const lines = ref<Line[]>([]);
const screen = ref<HTMLElement | null>(null);
const scrolled = ref(false);

let lineId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let resume: (() => void) | undefined;
let disposed = false;

const random = (min: number, max: number) => min + Math.random() * (max - min);

const progressText = (label: string, percent: number) => {
  const filled = Math.round((percent / 100) * BAR_WIDTH);
  return `${label} [${'#'.repeat(filled)}${'.'.repeat(BAR_WIDTH - filled)}] ${String(percent).padStart(3)}%`;
};

const push = (type: Line['type'], text: string) => {
  lines.value.push({ id: lineId++, type, text });
  if (lines.value.length > MAX_LINES) lines.value.shift();
  return lines.value[lines.value.length - 1]!;
};

// Waits, then holds until the terminal is visible again.
const tick = async (ms: number) => {
  await new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)));
  if (!props.active && !disposed)
    await new Promise<void>((resolve) => (resume = resolve));
};

const pause = (min: number, max: number) => tick(random(min, max) / SPEED);

const typeCommand = async (text: string) => {
  const line = push('cmd', '');
  await pause(400, 900);

  for (const char of text) {
    line.text += char;
    await pause(15, 60);
  }

  await pause(200, 450);
};

const run = async () => {
  if (!hasStarted.value) {
    hasStarted.value = true;
    await tick(START_DELAY);
  }

  for (let index = 0; !disposed; index = (index + 1) % SCRIPT.length) {
    const step = SCRIPT[index]!;

    if (step.type === 'cmd') {
      await typeCommand(step.text);
    } else if (step.type === 'progress') {
      const line = push('progress', progressText(step.text, 0));

      for (let percent = 0; percent < 100;) {
        percent = Math.min(100, percent + Math.round(random(4, 14)));
        line.text = progressText(step.text, percent);
        await pause(40, 140);
      }
    } else {
      push('out', step.text);
      await pause(60, 240);
    }
  }
};

// Fill from the top like a real terminal, then keep the newest line in view.
watch(
  lines,
  () => {
    if (!screen.value) return;
    screen.value.scrollTop = screen.value.scrollHeight;

    const lastLine = screen.value.lastElementChild as HTMLElement | null;
    const contentBottom = lastLine ? lastLine.offsetTop + lastLine.offsetHeight : 0;
    scrolled.value = contentBottom > screen.value.clientHeight * FADE_START;
  },
  { deep: true, flush: 'post' }
);

watch(
  () => props.active,
  (active) => {
    if (!active) return;
    resume?.();
    resume = undefined;
  }
);

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    SCRIPT.slice(0, MAX_LINES).forEach((step) =>
      push(
        step.type,
        step.type === 'progress' ? progressText(step.text, 100) : step.text
      )
    );
    return;
  }

  run();
});

onUnmounted(() => {
  disposed = true;
  clearTimeout(timer);
});
</script>

<template>
  <div
    class="@container relative size-full overflow-hidden rounded-lg border border-fg-secondary/25"
    aria-hidden="true"
  >
    <div
      ref="screen"
      class="terminal-screen absolute inset-0 overflow-hidden p-[4cqw] font-mono text-[max(4px,3.4cqw)] leading-[1.45] text-fg-secondary/60"
      :class="{ 'is-scrolled': scrolled }"
    >
      <p
        v-for="(line, lineIndex) in lines"
        :key="line.id"
        class="whitespace-pre-wrap break-all"
        :class="{ 'text-fg-primary': line.type === 'cmd' }"
      >
        <span v-if="line.type === 'cmd'" class="opacity-60">$ </span>{{ line.text
        }}<span
          v-if="lineIndex === lines.length - 1"
          class="terminal-cursor ml-[0.1em] inline-block h-[1.1em] w-[0.55em] translate-y-[0.2em] bg-fg-primary"
        ></span>
      </p>
    </div>
  </div>
</template>

<style scoped>
/* Registered so the top fade can transition in. */
@property --terminal-fade {
  syntax: '<number>';
  inherits: false;
  initial-value: 1;
}

.terminal-screen {
  --terminal-fade: 1;
  mask-image: linear-gradient(
    to bottom,
    rgb(0 0 0 / var(--terminal-fade)),
    black 45%
  );
  transition: --terminal-fade 1200ms var(--ease-out);
}

.terminal-screen.is-scrolled {
  --terminal-fade: 0;
}

.terminal-cursor {
  animation: terminal-blink 1s steps(1) infinite;
}

@keyframes terminal-blink {
  50% {
    opacity: 0;
  }
}
</style>
