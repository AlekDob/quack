// Adapted from Up.computer (MIT), packages/tasks-web/src/bots/botOrder.ts

export const PAPERI_ORDER_STORAGE_KEY = "quack:paperi-order";

type Ordered = { readonly id: string };

/** The Paperi in the saved order; ones it does not name yet, such as new ones, follow in list order. */
export function orderPaperi<T extends Ordered>(
  paperi: ReadonlyArray<T>,
  order: ReadonlyArray<string>,
): ReadonlyArray<T> {
  const ranks = new Map(order.map((id, index) => [id, index]));
  return paperi
    .map((item, index) => ({ item, index, rank: ranks.get(item.id) ?? Number.POSITIVE_INFINITY }))
    .toSorted((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}

/**
 * The saved order after dropping `activeId` on `overId`'s place. It holds every Papero of the
 * list and forgets deleted ones.
 */
export function movePaperoInOrder(input: {
  readonly order: ReadonlyArray<string>;
  readonly paperi: ReadonlyArray<Ordered>;
  readonly activeId: string;
  readonly overId: string;
}): ReadonlyArray<string> {
  const { order, activeId, overId } = input;
  const known = new Set(input.paperi.map((papero) => papero.id));
  const ids = order.filter((id) => known.has(id));
  const kept = new Set(ids);
  for (const id of known) if (!kept.has(id)) ids.push(id);
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return order;
  ids.splice(from, 1);
  ids.splice(to, 0, activeId);
  return ids;
}
