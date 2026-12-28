<script setup lang="ts">
import type { ProjectsCollectionItem } from '@nuxt/content';
import type { WorkCardState } from '~/interfaces';

const props = defineProps<{
  project: ProjectsCollectionItem;
  index: number;
  state: WorkCardState;
  instant?: boolean;
}>();

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&';
const DURATION = 800;
const SCRAMBLE_INTERVAL = 40;

const fromHome = useState('fromHome');

const progress = ref(props.instant && props.state === 'generate' ? 1 : 0);
const title = ref('');
const description = ref('');

let frame: number | undefined;

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const randomChar = (chars: string) => chars[Math.floor(Math.random() * chars.length)];

const scramble = (text: string, value: number) =>
  [...text]
    .map((char, i) =>
      char === ' ' || i / text.length < value ? char : randomChar(SCRAMBLE_CHARS)
    )
    .join('');

const render = (elapsed: number) => {
  const text = clamp((elapsed - 150) / (DURATION - 150));

  title.value = scramble(props.project.title, text);
  description.value = props.project.descriptionShort.slice(
    0,
    Math.round(props.project.descriptionShort.length * text)
  );
};

const finish = () => {
  progress.value = 1;
  title.value = props.project.title;
  description.value = props.project.descriptionShort;
};

const generate = () => {
  if (props.instant) return finish();

  const start = performance.now();
  let lastScramble = 0;

  const step = (now: number) => {
    const elapsed = now - start;
    if (elapsed >= DURATION) return finish();

    progress.value = ease(clamp(elapsed / (DURATION * 0.75)));

    // The scrambled letters change at a steady pace instead of on every frame.
    if (now - lastScramble >= SCRAMBLE_INTERVAL) {
      lastScramble = now;
      render(elapsed);
    }

    frame = requestAnimationFrame(step);
  };

  frame = requestAnimationFrame(step);
};

watch(
  () => props.state,
  (state) => {
    if (state === 'generate') generate();
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame);
});
</script>

<template>
  <nuxt-link
    :to="project.path"
    :aria-label="project.title"
    :tabindex="state === 'generate' ? undefined : -1"
    data-work-card
    class="group relative block shrink-0 w-[clamp(16rem,19vw,22rem)] touch-manipulation transition duration-500 cursor-pointer"
    :class="{
      'pointer-events-none': state !== 'generate',
      'opacity-0 translate-y-2 blur-sm': state === 'hidden',
    }"
    @click="fromHome = false"
  >
    <div class="relative aspect-video overflow-hidden rounded-lg">
      <nx-image
        :src="project.imageDark ?? project.image"
        :srcset="[320, 480, 640, 960]"
        sizes="(min-width: 61.25rem) 22rem, 14rem"
        :lazy="false"
        class="size-full"
        :style="{
          opacity: progress,
          filter: progress < 1 ? `blur(${(1 - progress) * 12}px)` : undefined,
        }"
      ></nx-image>

      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 rounded-lg border transition duration-500"
        :class="
          progress < 1
            ? 'border-dashed border-fg-primary/35'
            : 'border-fg-primary/20 group-hover:border-dashed group-hover:border-fg-primary/70'
        "
      ></div>

      <span
        v-if="state === 'frame'"
        aria-hidden="true"
        class="absolute inset-0 grid place-content-center font-mono text-[10px] tracking-[0.16em] text-fg-primary/60"
        >[ {{ String(index + 1).padStart(2, '0') }} ]</span
      >
    </div>

    <!-- The final text sits invisibly underneath to set the height, so the card
         doesn't grow while the title and description animate in. -->
    <div aria-hidden="true" class="mt-3 lg:mt-4">
      <h2 class="grid font-display text-xl lg:text-2xl leading-[1.15] font-[350]">
        <span class="invisible col-start-1 row-start-1">{{ project.title }}</span>
        <span class="col-start-1 row-start-1">{{ title }}</span>
      </h2>

      <p class="mt-1 grid text-xs text-fg-secondary/70 leading-normal">
        <span class="invisible col-start-1 row-start-1 line-clamp-2">{{
          project.descriptionShort
        }}</span>
        <span class="col-start-1 row-start-1 line-clamp-2">{{ description }}</span>
      </p>
    </div>
  </nuxt-link>
</template>
