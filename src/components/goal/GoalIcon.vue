<script setup>
import { computed } from 'vue'
import { BookOpen, Briefcase, Code, Dumbbell, GraduationCap, Heart, Music, Palette, PiggyBank, Plane, Sprout, Target } from 'lucide-vue-next'

/** A goal's icon on a soft tile in the goal's colour. */
const props = defineProps({
  icon: { type: String, default: 'target' },
  color: { type: String, default: null },
  size: { type: Number, default: 36 },
})
const ICONS = {
  target: Target,
  book: BookOpen,
  code: Code,
  dumbbell: Dumbbell,
  heart: Heart,
  briefcase: Briefcase,
  graduation: GraduationCap,
  piggy: PiggyBank,
  plane: Plane,
  palette: Palette,
  music: Music,
  sprout: Sprout,
}
const comp = computed(() => ICONS[props.icon] ?? Target)
</script>

<template>
  <span class="gi" :style="{ '--c': color || 'var(--primary)', width: size + 'px', height: size + 'px' }" aria-hidden="true">
    <component :is="comp" :style="{ width: Math.round(size * 0.5) + 'px', height: Math.round(size * 0.5) + 'px' }" />
  </span>
</template>

<style scoped>
.gi {
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  border-radius: 30%;
  background: color-mix(in srgb, var(--c) 22%, var(--surface));
  color: color-mix(in srgb, var(--c), var(--chip-ink) var(--chip-ink-mix));
}
</style>
