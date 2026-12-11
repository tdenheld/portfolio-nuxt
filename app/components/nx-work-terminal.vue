<script setup lang="ts">
import type { ProjectsCollectionItem } from '@nuxt/content';
import type { WorkCardState } from '~/interfaces';
import svgChevron from '../assets/images/chevron-down.svg?component';

type Line = { id: number; type: 'cmd' | 'out'; text: string };

const props = defineProps<{
  projects: ProjectsCollectionItem[];
}>();

// Higher is faster: 2 runs twice as fast, 0.5 half as fast.
const SPEED = 1.8;
// Replays the boot faster when coming back to the page.
const REVISIT_SPEED = 3;
// Waits for the preloader on the first visit.
const START_DELAY = 900;
const BAR_WIDTH = 12;
const LOG_LINES = 5;

const refresh = useState('refresh');
const hasBooted = useState('workBooted', () => false);
const { isTouchDevice } = useTouchDevice();

const lines = ref<Line[]>([]);
const cardStates = ref<WorkCardState[]>(props.projects.map(() => 'hidden'));
const isInstant = ref(false);
const isReady = ref(false);

const scroller = ref<HTMLElement | null>(null);
const canPrev = ref(false);
const canNext = ref(false);

let lineId = 0;
let speed = SPEED;
let timer: ReturnType<typeof setTimeout> | undefined;
let disposed = false;
let wheelFrame: number | undefined;
let wheelTarget = 0;

const random = (min: number, max: number) => min + Math.random() * (max - min);
const asciiBar = (value: number) => {
  const filled = Math.round(value * BAR_WIDTH);
  return `[${'#'.repeat(filled)}${'.'.repeat(BAR_WIDTH - filled)}]`;
};

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms / speed);
  });

const push = (type: Line['type'], text: string) => {
  lines.value.push({ id: lineId++, type, text });
  return lines.value[lines.value.length - 1]!;
};

const typeCommand = async (text: string) => {
  const line = push('cmd', '');
  await wait(random(250, 450));

  for (const char of text) {
    if (disposed) return;
    line.text += char;
    await wait(random(18, 48));
  }

  await wait(random(150, 300));
};

const progressLine = async (label: string) => {
  const line = push('out', `${label} ${asciiBar(0)}`);

  for (let value = 0; value < 1 && !disposed;) {
    value = Math.min(1, value + random(0.06, 0.18));
    line.text = `${label} ${asciiBar(value)} ${Math.round(value * 100)}%`;
    await wait(random(30, 90));
  }
};

const boot = async () => {
  // The start delay isn't sped up, because it waits for the preloader.
  await wait((refresh.value ? START_DELAY : 150) * speed);

  await typeCommand('tibor work --list --render');
  push('out', `▸ indexing content … ${props.projects.length} projects`);
  await wait(220);
  await progressLine('▸ resolving assets');
  push('out', '▸ generating previews');
  await wait(260);

  for (const index of props.projects.keys()) {
    if (disposed) return;
    cardStates.value[index] = 'frame';
    await wait(70);
  }

  await wait(250);

  for (const index of props.projects.keys()) {
    if (disposed) return;
    cardStates.value[index] = 'generate';
    await wait(260);
  }

  await wait(800);
  if (disposed) return;
  push('cmd', '');
  isReady.value = true;
  updateScroll();
};

const showInstantly = () => {
  isInstant.value = true;
  lines.value = [];
  push('cmd', 'tibor work --list --render');
  push('out', `▸ indexing content … ${props.projects.length} projects`);
  push('out', `▸ resolving assets ${asciiBar(1)} 100%`);
  push('out', '▸ generating previews');
  push('cmd', '');
  cardStates.value = props.projects.map(() => 'generate');
  isReady.value = true;
};

const getCards = () =>
  Array.from(scroller.value?.querySelectorAll<HTMLElement>('[data-work-card]') ?? []);

const updateScroll = () => {
  const element = scroller.value;
  if (!element) return;

  const max = element.scrollWidth - element.clientWidth;
  canPrev.value = element.scrollLeft > 2;
  canNext.value = element.scrollLeft < max - 2;
};

const stopWheel = () => {
  if (wheelFrame) cancelAnimationFrame(wheelFrame);
  wheelFrame = undefined;
};

const go = (direction: 1 | -1) => {
  const element = scroller.value;
  const cards = getCards();
  if (!element || !cards.length) return;

  stopWheel();
  const max = element.scrollWidth - element.clientWidth;
  const offset = element.scrollLeft;
  // Cards near the end can't scroll further than the end of the row; a stop just
  // before the end would only nudge the row, so it snaps to the end instead.
  const stops = cards.map((card) => {
    const stop = card.offsetLeft - cards[0]!.offsetLeft;
    return max - stop < card.offsetWidth / 4 ? max : Math.min(max, stop);
  });
  const target =
    direction === 1
      ? stops.find((stop) => stop > offset + 2)
      : stops.findLast((stop) => stop < offset - 2);

  if (target !== undefined) element.scrollTo({ left: target, behavior: 'smooth' });
};

// A mouse wheel scrolls the row sideways, eased so wheel steps don't jump.
const onWheel = (event: WheelEvent) => {
  const element = scroller.value;
  if (!element || isTouchDevice.value) return;
  if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

  const max = element.scrollWidth - element.clientWidth;
  if (max <= 0) return;

  event.preventDefault();
  if (!wheelFrame) wheelTarget = element.scrollLeft;
  wheelTarget = Math.min(max, Math.max(0, wheelTarget + event.deltaY));

  const step = () => {
    const distance = wheelTarget - element.scrollLeft;
    if (Math.abs(distance) < 0.5) {
      element.scrollLeft = wheelTarget;
      wheelFrame = undefined;
      return;
    }
    element.scrollLeft += distance * 0.18;
    wheelFrame = requestAnimationFrame(step);
  };

  if (!wheelFrame) wheelFrame = requestAnimationFrame(step);
};

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'ArrowRight') go(1);
  else if (event.key === 'ArrowLeft') go(-1);
  else return;
  event.preventDefault();
};

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    showInstantly();
    nextTick(updateScroll);
    return;
  }

  if (hasBooted.value) speed = SPEED * REVISIT_SPEED;
  hasBooted.value = true;
  boot();

  nextTick(updateScroll);
  window.addEventListener('resize', updateScroll);
});

onUnmounted(() => {
  disposed = true;
  clearTimeout(timer);
  stopWheel();
  window.removeEventListener('resize', updateScroll);
});
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between key mb-3 lg:mb-4">
      <p>Work — Terminal</p>
      <p class="hidden sm:block text-fg-secondary/60 normal-case tracking-wider">
        ~/tibor/work
      </p>
    </div>

    <div
      class="relative overflow-hidden rounded-xl lg:rounded-2xl border border-fg-secondary/25"
    >
      <div
        aria-hidden="true"
        class="px-3 pt-3 md:px-4 md:pt-3 font-mono text-[10px] md:text-xs leading-[1.6] text-fg-secondary/60"
        :style="{ minHeight: `calc(${LOG_LINES} * 1.6em + 1.25rem)` }"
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
            class="work-cursor ml-[0.1em] inline-block h-[1.1em] w-[0.55em] translate-y-[0.2em] bg-fg-primary"
          ></span>
        </p>
      </div>

      <div
        ref="scroller"
        role="region"
        aria-label="Projects"
        tabindex="0"
        class="work-scroller flex gap-5 lg:gap-6 overflow-x-auto no-scrollbar px-3 pt-3 pb-1 md:px-4 md:pt-3"
        :class="{
          'snap-x snap-mandatory scroll-px-4 md:scroll-px-6': isTouchDevice,
          'is-start': !canPrev,
          'is-end': !canNext,
        }"
        @scroll="updateScroll"
        @wheel="onWheel"
        @keydown="onKeydown"
      >
        <nx-work-card
          v-for="(project, index) in projects"
          :key="project.path"
          :project="project"
          :index="index"
          :state="cardStates[index] ?? 'hidden'"
          :instant="isInstant"
          class="snap-start"
        ></nx-work-card>
      </div>

      <div class="flex gap-2 px-3 pb-3 md:px-4 md:pb-4 pt-2">
        <button
          v-for="direction in [-1, 1] as const"
          :key="direction"
          type="button"
          class="grid place-content-center size-8 rounded-md border border-fg-secondary/25 font-mono text-[10px] md:text-xs text-fg-primary transition duration-500 hover:bg-fg-primary hover:text-bg-primary hover:border-fg-primary disabled:opacity-30 disabled:pointer-events-none"
          :aria-label="direction === 1 ? 'Next project' : 'Previous project'"
          :disabled="!isReady || (direction === 1 ? !canNext : !canPrev)"
          @click="go(direction)"
        >
          <svg-chevron
            aria-hidden="true"
            class="size-4"
            :class="direction === 1 ? '-rotate-90' : 'rotate-90'"
          ></svg-chevron>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Registered so the edge fades can transition. */
@property --work-fade-start {
  syntax: '<number>';
  inherits: false;
  initial-value: 0;
}

@property --work-fade-end {
  syntax: '<number>';
  inherits: false;
  initial-value: 0;
}

.work-scroller {
  --work-fade-start: 1;
  --work-fade-end: 1;
  mask-image: linear-gradient(
    to right,
    rgb(0 0 0 / calc(1 - var(--work-fade-start))),
    black 7%,
    black 85%,
    rgb(0 0 0 / calc(1 - var(--work-fade-end)))
  );
  transition:
    --work-fade-start 500ms ease,
    --work-fade-end 500ms ease;
}

.work-scroller.is-start {
  --work-fade-start: 0;
}

.work-scroller.is-end {
  --work-fade-end: 0;
}

.work-cursor {
  animation: work-blink 1s steps(1) infinite;
}

@keyframes work-blink {
  50% {
    opacity: 0;
  }
}
</style>
