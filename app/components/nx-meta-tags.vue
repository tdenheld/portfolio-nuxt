<script setup>
const siteTitle = 'Tibor den Held';
const subtitle = 'Design Engineer & Creative Developer';

const props = defineProps({
  title: String,
  description: {
    type: String,
    default:
      'Tibor crafts scalable and accessible experiences. He specializes in design systems, product design and engineering.',
  },
  // Name of a screenshot in /og made by scripts/og-images.mjs. Defaults to the current page.
  ogImage: String,
});

const route = useRoute();
const requestUrl = useRequestURL();
const { buildId } = useRuntimeConfig().app;

// Keep in sync with getImageName in scripts/og-images.mjs.
const getOgImageName = () => {
  const path = route.path.replace(/(.)\/+$/, '$1');
  return path === '/' ? 'home' : path.slice(1).replace(/\//g, '-');
};

// Absolute for link previews; the build ID makes them fetch new screenshots after a deploy.
const image = `${requestUrl.origin}/og/${props.ogImage ?? getOgImageName()}.jpg?v=${buildId}`;

const getTitle = () => {
  return props.title ? `${props.title} – ${siteTitle}` : `${siteTitle} – ${subtitle}`;
};

useHead({
  titleTemplate: () => getTitle(),

  meta: [
    {
      name: 'description',
      content: props.description,
    },
    {
      property: 'og:title',
      content: getTitle(),
    },
    {
      property: 'og:description',
      content: props.description,
    },
    {
      property: 'og:image',
      content: image,
    },
    {
      property: 'og:image:width',
      content: '2400',
    },
    {
      property: 'og:image:height',
      content: '1260',
    },
    {
      property: 'og:image:alt',
      content: getTitle(),
    },
    {
      property: 'og:type',
      content: 'website',
    },
    {
      name: 'twitter:card',
      content: 'summary_large_image',
    },
  ],
});
</script>

<template>
  <span v-if="false" />
</template>
