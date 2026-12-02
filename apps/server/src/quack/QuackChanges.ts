import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";

/**
 * Tasks are notes: a note write can change tasks and a planner write changes notes, so the two
 * services share their change signals. Each live list re-reads when its own signal fires.
 */
export class QuackChanges extends Context.Service<
  QuackChanges,
  { readonly notes: PubSub.PubSub<void>; readonly tasks: PubSub.PubSub<void> }
>()("t3/quack/QuackChanges") {}

export const layer = Layer.effect(
  QuackChanges,
  Effect.gen(function* () {
    return QuackChanges.of({
      notes: yield* PubSub.sliding<void>(1),
      tasks: yield* PubSub.sliding<void>(1),
    });
  }),
);
