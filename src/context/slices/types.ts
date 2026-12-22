import type { Dispatch, SetStateAction } from "react";
import type { AccountRole, ActivityEntity, MessageChannel, MessageEvent, OutboxMessage } from "@/data/types";
import type { MessageContent, Recipient } from "@/lib/messaging";
import type { LMSState } from "../LMSContext";

/** Who is doing an action: the signed-in account, or "system" for automatic work. */
export interface Actor {
  id: string;
  name: string;
  role: AccountRole | "system";
}

/** What each store slice gets: the current state, a setter, the actor, the activity log and messaging. */
export interface SliceContext {
  state: LMSState;
  setState: Dispatch<SetStateAction<LMSState>>;
  actor: Actor;
  log: (entity: ActivityEntity, entityId: string, action: string, summary: string) => void;
  send: (event: MessageEvent, to: Recipient, content: MessageContent, only?: MessageChannel) => OutboxMessage[];
}
