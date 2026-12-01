"use node";
// Actions that call the AI import `action` and `internalAction` from here, not from _generated/server.
// Each run keeps its ctx where lib/ai.ts can find it, so every AI call is logged (feature, model, tokens) without
// passing ctx through every helper.
import { action as rawAction, internalAction as rawInternalAction } from "../_generated/server";
import { aiStore } from "./ai";

type Def = { handler: (ctx: never, args: never) => unknown };

function withStore<T extends Def>(def: T): T {
  const handler = def.handler as (ctx: unknown, args: unknown) => unknown;
  return { ...def, handler: (ctx: never, args: never) => aiStore.run({ ctx }, () => handler(ctx, args)) };
}

export const action = ((def: Def) => rawAction(withStore(def) as never)) as typeof rawAction;
export const internalAction = ((def: Def) => rawInternalAction(withStore(def) as never)) as typeof rawInternalAction;
