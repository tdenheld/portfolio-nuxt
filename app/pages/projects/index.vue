<script setup lang="ts">
const fromHome = useState('fromHome');

const page = await queryCollection('pages').path('/work').first();
const projects = await queryCollection('projects').all();

usePageColor(() => page?.color);

onBeforeMount(() => {
  fromHome.value = false;
});
</script>

<template>
  <div>
    <nx-meta-tags :title="page?.title"></nx-meta-tags>
    <h1 class="sr-only">{{ page?.title }}</h1>

    <div
      aria-hidden="true"
      class="work-grain fixed -inset-50 pointer-events-none"
    ></div>

    <!-- The first column matches main-grid, so the terminal lines up with the nav;
         an equal last column keeps it centred. -->
    <div
      class="fixed inset-0 px-contain pt-[calc(var(--spacing-contain)+3.5rem)] pb-contain grid grid-cols-1 items-center lg:grid-cols-[2fr_10fr_2fr] lg:gap-6"
    >
      <nx-work-terminal
        class="min-w-0 lg:col-start-2 a-fi blur-sm [animation-duration:800ms]"
        :projects="projects"
      ></nx-work-terminal>
    </div>
  </div>
</template>

<style scoped>
/* Fine grain dithers the dark background gradient, which otherwise shows banding.
   The noise is darkened to average out around the background, so it doesn't lighten it. */
.work-grain {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n' color-interpolation-filters='sRGB'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0.12 0.12 0.12 0 0 0.12 0.12 0.12 0 0 0.12 0.12 0.12 0 0 0 0 0 0 1'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  opacity: 0.6;
  will-change: transform;
  animation: work-grain 700ms steps(1) infinite;
}

/* The layer overhangs the viewport and jumps to a new offset every frame, so the
   grain flickers like film noise. Offsets avoid multiples of the 200px tile. */
@keyframes work-grain {
  0% {
    transform: translate(0, 0);
  }
  10% {
    transform: translate(-73px, 41px);
  }
  20% {
    transform: translate(37px, -89px);
  }
  30% {
    transform: translate(-121px, -23px);
  }
  40% {
    transform: translate(89px, 113px);
  }
  50% {
    transform: translate(-29px, -137px);
  }
  60% {
    transform: translate(143px, 17px);
  }
  70% {
    transform: translate(-97px, 79px);
  }
  80% {
    transform: translate(61px, -53px);
  }
  90% {
    transform: translate(-149px, 131px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .work-grain {
    animation: none;
  }
}
</style>
