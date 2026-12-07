import { defaultPaperoDuck, PAPERO_DUCK_IDS, type Papero } from "@t3tools/contracts";
import { Image } from "expo-image";

// Copies of apps/web/src/duck/ducks: Metro bundles only literal requires, so each duck is listed.
const DUCK_IMAGES: Readonly<Record<(typeof PAPERO_DUCK_IDS)[number], number>> = {
  duck1: require("../../../../assets/ducks/duck1.webp"),
  duck2: require("../../../../assets/ducks/duck2.webp"),
  duck3: require("../../../../assets/ducks/duck3.webp"),
  duck4: require("../../../../assets/ducks/duck4.webp"),
  duck5: require("../../../../assets/ducks/duck5.webp"),
  duck6: require("../../../../assets/ducks/duck6.webp"),
  duck7: require("../../../../assets/ducks/duck7.webp"),
  duck8: require("../../../../assets/ducks/duck8.webp"),
  duck9: require("../../../../assets/ducks/duck9.webp"),
  duck10: require("../../../../assets/ducks/duck10.webp"),
  duck11: require("../../../../assets/ducks/duck11.webp"),
  duck12: require("../../../../assets/ducks/duck12.webp"),
  duck13: require("../../../../assets/ducks/duck13.webp"),
  duck14: require("../../../../assets/ducks/duck14.webp"),
  duck15: require("../../../../assets/ducks/duck15.webp"),
  duck16: require("../../../../assets/ducks/duck16.webp"),
  duck17: require("../../../../assets/ducks/duck17.webp"),
  duck18: require("../../../../assets/ducks/duck18.webp"),
  duck19: require("../../../../assets/ducks/duck19.webp"),
  duck20: require("../../../../assets/ducks/duck20.webp"),
  duck21: require("../../../../assets/ducks/duck21.webp"),
  duck22: require("../../../../assets/ducks/duck22.webp"),
  duck23: require("../../../../assets/ducks/duck23.webp"),
  duck24: require("../../../../assets/ducks/duck24.webp"),
  duck25: require("../../../../assets/ducks/duck25.webp"),
  duck26: require("../../../../assets/ducks/duck26.webp"),
  duck27: require("../../../../assets/ducks/duck27.webp"),
  duck28: require("../../../../assets/ducks/duck28.webp"),
  duck29: require("../../../../assets/ducks/duck29.webp"),
  duck30: require("../../../../assets/ducks/duck30.webp"),
  duck31: require("../../../../assets/ducks/duck31.webp"),
  duck32: require("../../../../assets/ducks/duck32.webp"),
  duck33: require("../../../../assets/ducks/duck33.webp"),
  duck34: require("../../../../assets/ducks/duck34.webp"),
  duck35: require("../../../../assets/ducks/duck35.webp"),
  jack: require("../../../../assets/ducks/jack.webp"),
  astro: require("../../../../assets/ducks/astro.webp"),
};

export const DUCK_IDS = PAPERO_DUCK_IDS;

export const randomDuck = () =>
  PAPERO_DUCK_IDS[Math.floor(Math.random() * PAPERO_DUCK_IDS.length)] ?? "duck1";

/** A Papero's face: the duck it picked, or the one its id draws. */
export function paperoDuckId(papero: Pick<Papero, "id" | "duck">): string {
  return papero.duck ?? defaultPaperoDuck(papero.id);
}

/** An id no longer shipped falls back to the first duck instead of a broken image. */
export function DuckImage(props: {
  readonly duck: string;
  readonly size: number;
  readonly circle?: boolean;
}) {
  return (
    <Image
      source={DUCK_IMAGES[props.duck as keyof typeof DUCK_IMAGES] ?? DUCK_IMAGES.duck1}
      accessibilityIgnoresInvertColors
      contentFit="cover"
      style={{
        width: props.size,
        height: props.size,
        borderRadius: props.circle ? props.size / 2 : props.size / 5,
      }}
    />
  );
}
