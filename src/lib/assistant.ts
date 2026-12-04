export type PersonId = "alex" | "jamie" | "ella" | "leo";

export interface ShoppingItem {
  id: string;
  name: string;
  quantity?: string;
  category: string;
  checked: boolean;
}

export interface FamilyTask {
  id: string;
  title: string;
  personId: PersonId;
  done: boolean;
  time?: string;
  icon?: string;
}

export interface FamilyEvent {
  id: string;
  title: string;
  time: string;
  endTime?: string;
  personIds: PersonId[];
  location?: string;
  kind: "school" | "activity" | "family" | "appointment";
  date: string;
}

export interface AssistantContext {
  shopping: ShoppingItem[];
  tasks: FamilyTask[];
  events: FamilyEvent[];
  /** Local calendar date in YYYY-MM-DD format. */
  today: string;
  /** Optional dashboard clock in 24-hour HH:mm format, including a fixed demo clock. */
  nowTime?: string;
}

export type AssistantAction =
  | { type: "add-shopping"; items: ShoppingItem[] }
  | { type: "add-task"; task: FamilyTask }
  | { type: "add-event"; event: FamilyEvent }
  | {
      type: "add-note";
      note: { id: string; text: string; from: string; color: string };
    }
  | { type: "complete-task"; taskId: string }
  | {
      type: "navigate";
      page: "today" | "calendar" | "routines" | "shopping" | "meals" | "family";
    };

export interface AssistantResult {
  reply: string;
  action?: AssistantAction;
}

const names: Record<PersonId, string> = {
  alex: "Alex",
  jamie: "Jamie",
  ella: "Ella",
  leo: "Leo",
};
const people: Record<string, PersonId> = {
  alex: "alex",
  dad: "alex",
  me: "alex",
  myself: "alex",
  jamie: "jamie",
  mum: "jamie",
  mom: "jamie",
  ella: "ella",
  leo: "leo",
};

const normalise = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const sentence = (value: string) =>
  value ? value[0].toUpperCase() + value.slice(1) : value;
const identifier = () =>
  globalThis.crypto?.randomUUID?.() ??
  `kin-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function joinList(items: string[]): string {
  if (items.length < 2) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function categoryFor(name: string): string {
  if (/\b(milk|cheese|yog[hu]urt|butter|cream|eggs?)\b/i.test(name))
    return "Dairy & eggs";
  if (
    /\b(apples?|bananas?|oranges?|berries|strawberries|grapes?|avocados?|lemons?|tomatoes?|potatoes?|onions?|carrots?|lettuce|spinach|broccoli|peppers?)\b/i.test(
      name,
    )
  )
    return "Fruit & veg";
  if (
    /\b(soap|detergent|cleaner|shampoo|toothpaste|toilet|kitchen roll|bin bags?)\b/i.test(
      name,
    )
  )
    return "Household";
  if (/\b(chicken|beef|salmon|fish|tofu|pork|ham|bacon)\b/i.test(name))
    return "Meat & fish";
  if (
    /\b(bread|rice|pasta|cereal|oats|flour|sugar|coffee|tea|oil|beans|sauce)\b/i.test(
      name,
    )
  )
    return "Pantry";
  return "Other";
}

function extractTime(input: string): {
  time?: string;
  title: string;
  invalid: boolean;
} {
  const match = input.match(
    /\s+(?:at|for)\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*$/i,
  );
  if (!match) return { title: input.trim(), invalid: false };
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const meridiem = match[3]?.replace(/\./g, "").toLowerCase();
  if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12))) {
    return { title: input, invalid: true };
  }
  if (meridiem) hour = (hour % 12) + (meridiem === "pm" ? 12 : 0);
  return {
    time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    title: input.slice(0, match.index).trim(),
    invalid: false,
  };
}

function friendlyTime(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}${hour >= 12 ? "pm" : "am"}`;
}

function noteCommand(input: string): AssistantResult | undefined {
  const match = input.match(
    /^(?:please\s+)?(?:(?:leave|add|save|make)\s+(?:a\s+)?(?:family\s+)?note(?:\s+(?:saying|that|to say))?|tell\s+(?:the\s+)?family)\b\s*:?\s*(.*)$/i,
  );
  if (!match) return;
  const text = match[1].trim().replace(/^(?:["“])(.+)(?:["”])$/, "$1");
  if (!text) return { reply: "What would you like your family note to say?" };
  return {
    reply: `Left a note from Alex on your family board: “${text}”. It’s saved here in this browser; I haven’t sent anyone a message.`,
    action: {
      type: "add-note",
      note: { id: identifier(), text, from: "Alex", color: "green" },
    },
  };
}

function shoppingCommand(
  input: string,
  context: AssistantContext,
): AssistantResult | undefined {
  const match = input.match(
    /^(?:please\s+)?(?:add|put|buy|get|we need|i need)\s+(.+?)(?:\s+(?:to|on|onto)\s+(?:(?:our|my|the)\s+)?(?:shopping|grocery|groceries)(?:\s+list)?)?\s*[.!]?$/i,
  );
  if (!match) return;
  // An unqualified "add" belongs to shopping only when it does not look like an event or task.
  if (
    /\b(calendar|schedule|remind|tomorrow|today|at\s+\d|routines?)\b/i.test(
      match[1],
    )
  )
    return;
  let payload = match[1]
    .replace(
      /\s+(?:to|on|onto)\s+(?:(?:our|my|the)\s+)?(?:shopping|grocery|groceries)(?:\s+list)?$/i,
      "",
    )
    .trim();
  payload = payload.replace(/[.!]+$/, "");
  const candidates = payload
    .split(/\s*,\s*|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!candidates.length)
    return { reply: "What would you like to add to the shopping list?" };
  const seen = new Set(
    context.shopping
      .filter((item) => !item.checked)
      .map((item) => normalise(item.name)),
  );
  const items: ShoppingItem[] = [];
  for (const value of candidates) {
    const name = sentence(
      value.replace(/^(?:some|a little|a few)\s+/i, "").trim(),
    );
    const key = normalise(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: identifier(),
      name,
      checked: false,
      category: categoryFor(name),
    });
  }
  if (!items.length)
    return {
      reply: `${sentence(joinList(candidates))} ${candidates.length === 1 ? "is" : "are"} already on your shopping list.`,
    };
  return {
    reply: `Added ${joinList(items.map((item) => item.name.toLowerCase()))} to your shopping list. One less thing to remember.`,
    action: { type: "add-shopping", items },
  };
}

function taskCommand(input: string): AssistantResult | undefined {
  const match = input.match(
    /^(?:please\s+)?(?:remind|ask|tell)\s+(alex|dad|me|myself|jamie|mum|mom|ella|leo)\s+to\s+(.+)$/i,
  );
  if (!match) return;
  const personId = people[match[1].toLowerCase()];
  const parsed = extractTime(match[2].replace(/[.!]+$/, ""));
  if (parsed.invalid)
    return {
      reply:
        "That time does not look right. Try “remind Leo to pack his PE kit at 8am”.",
    };
  if (!parsed.title) return { reply: `What should ${names[personId]} do?` };
  const task: FamilyTask = {
    id: identifier(),
    title: sentence(parsed.title),
    personId,
    done: false,
    icon: "check",
    ...(parsed.time ? { time: parsed.time } : {}),
  };
  return {
    reply: `Added “${task.title}” to ${names[personId]}’s routine${task.time ? ` for ${friendlyTime(task.time)}` : ""}. It will appear here on the dashboard.`,
    action: { type: "add-task", task },
  };
}

function completedTaskCommand(
  input: string,
  context: AssistantContext,
): AssistantResult | undefined {
  const match = input.match(
    /^(?:please\s+)?(?:mark|check off|tick off|complete|finish)\s+(.+?)(?:\s+(?:as\s+)?(?:done|complete|finished))?[.!]?$/i,
  );
  if (!match) return;
  let query = normalise(match[1]).replace(
    /\s+(?:as\s+)?(?:done|complete|finished)$/,
    "",
  );
  const personMatch = query.match(
    /^(alex|dad|jamie|mum|mom|ella|leo)(?:s)?\s+/,
  );
  const personId = personMatch ? people[personMatch[1]] : undefined;
  if (personMatch) query = query.slice(personMatch[0].length);
  query = query.replace(/^(?:the|my)\s+/, "");
  const matches = context.tasks.filter(
    (task) =>
      (!personId || task.personId === personId) &&
      (normalise(task.title).includes(query) ||
        query.includes(normalise(task.title))),
  );
  const pending = matches.filter((task) => !task.done);
  if (pending.length > 1)
    return {
      reply: `I found more than one matching job. Tell me whose to tick off, for example “mark ${names[pending[0].personId]}’s ${pending[0].title.toLowerCase()} done”.`,
    };
  if (pending.length === 1)
    return {
      reply: `Done! “${pending[0].title}” is ticked off for ${names[pending[0].personId]}. Nice teamwork.`,
      action: { type: "complete-task", taskId: pending[0].id },
    };
  if (matches.length)
    return { reply: "That job is already ticked off. You’re all set." };
  return {
    reply: "I couldn’t find that job. Try its name as it appears in Routines.",
  };
}

function eventCommand(
  input: string,
  context: AssistantContext,
): AssistantResult | undefined {
  const match = input.match(/^(?:please\s+)?(?:schedule|plan|add)\s+(.+)$/i);
  if (
    !match ||
    !/\b(calendar|schedule|today|tomorrow|at\s+\d)\b/i.test(match[1])
  )
    return;
  let title = match[1]
    .replace(
      /\s+(?:to|on)\s+(?:(?:our|my|the)\s+)?(?:family\s+)?calendar\b/i,
      "",
    )
    .replace(/[.!]+$/, "")
    .trim();
  const parsed = extractTime(title);
  if (parsed.invalid)
    return { reply: "Please use a valid time, such as 4pm or 16:00." };
  title = parsed.title;
  const tomorrow = /\btomorrow\b/i.test(title);
  title = title.replace(/\s*\b(?:today|tomorrow)\b\s*/gi, " ").trim();
  if (!parsed.time)
    return {
      reply:
        "What time should I put it in the calendar? Try “add swimming tomorrow at 4pm”.",
    };
  if (!title) return { reply: "What should I call the event?" };
  const date = new Date(`${context.today}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()))
    return {
      reply:
        "The dashboard date is unavailable. Please try again once today’s date has loaded.",
    };
  if (tomorrow) date.setUTCDate(date.getUTCDate() + 1);
  const personIds = (Object.keys(names) as PersonId[]).filter((person) =>
    new RegExp(`\\b${person}\\b`, "i").test(title),
  );
  const event: FamilyEvent = {
    id: identifier(),
    title: sentence(title),
    time: parsed.time,
    personIds: personIds.length ? personIds : ["alex", "jamie", "ella", "leo"],
    kind: /\b(doctor|dentist|appointment)\b/i.test(title)
      ? "appointment"
      : "family",
    date: date.toISOString().slice(0, 10),
  };
  return {
    reply: `Added “${event.title}” ${tomorrow ? "tomorrow" : "today"} at ${friendlyTime(event.time)} to your dashboard calendar.`,
    action: { type: "add-event", event },
  };
}

/** A transparent, local command interpreter. No external AI or calendar service is called. */
export function interpretCommand(
  rawInput: string,
  context: AssistantContext,
): AssistantResult {
  const input = rawInput.trim().replace(/[’‘]/g, "'");
  if (!input)
    return {
      reply: "I’m here. Try “what’s on today?” or “add milk to shopping”.",
    };
  const clean = normalise(input);

  const note = noteCommand(input);
  if (note) return note;

  if (
    /^(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:send|text|email|call|book|order|purchase|pay)\b/.test(
      clean,
    )
  ) {
    return {
      reply:
        "This local demo can organise your dashboard, but it can’t send messages, place orders, book services, or contact anyone.",
    };
  }

  const actionResult =
    taskCommand(input) ??
    completedTaskCommand(input, context) ??
    eventCommand(input, context) ??
    shoppingCommand(input, context);
  if (actionResult) return actionResult;

  if (/\b(open|show|take me|go to)\b/.test(clean)) {
    const destinations: Array<
      [RegExp, Extract<AssistantAction, { type: "navigate" }>["page"], string]
    > = [
      [/\b(calendar|week|schedule)\b/, "calendar", "family calendar"],
      [
        /\b(routine|routines|jobs|tasks|chores)\b/,
        "routines",
        "family routines",
      ],
      [/\b(shopping|groceries|grocery|list)\b/, "shopping", "shopping list"],
      [/\b(meals|dinner|food)\b/, "meals", "meal plan"],
      [/\b(family|people|members)\b/, "family", "family space"],
      [/\b(today|home|dashboard)\b/, "today", "today view"],
    ];
    const destination = destinations.find(([pattern]) => pattern.test(clean));
    if (destination)
      return {
        reply: `Here’s your ${destination[2]}.`,
        action: { type: "navigate", page: destination[1] },
      };
  }
  if (/\b(dinner|tonight|eating|for tea)\b/.test(clean)) {
    return {
      reply:
        "Tonight’s demo meal is salmon rice bowls. A little prep now makes the evening easier. Open Meals for this week’s plan.",
      action: { type: "navigate", page: "meals" },
    };
  }
  if (
    /\b(whats on|what is on|today|next|schedule|happening)\b/.test(clean) &&
    !/\b(shopping|groceries|grocery|jobs|tasks|routines)\b/.test(clean)
  ) {
    const events = context.events
      .filter((event) => event.date === context.today)
      .sort((a, b) => a.time.localeCompare(b.time));
    if (!events.length)
      return {
        reply:
          "Your calendar is clear today. A little breathing room for the whole family.",
        action: { type: "navigate", page: "today" },
      };
    if (/\bnext\b/.test(clean)) {
      const now = new Date();
      const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const dashboardTime =
        context.nowTime && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(context.nowTime)
          ? context.nowTime
          : undefined;
      const currentTime =
        dashboardTime ??
        `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const next =
        dashboardTime || context.today === localToday
          ? events.find((event) => event.time >= currentTime)
          : events[0];
      return next
        ? {
            reply: `Next up: ${next.title} at ${friendlyTime(next.time)}${next.location ? `, ${next.location}` : ""}.`,
            action: { type: "navigate", page: "today" },
          }
        : {
            reply:
              "There are no more events on today’s calendar. Time to wind down.",
            action: { type: "navigate", page: "today" },
          };
    }
    return {
      reply: `Here’s today: ${events.map((event) => `${event.title} at ${friendlyTime(event.time)}`).join("; ")}.`,
      action: { type: "navigate", page: "today" },
    };
  }
  if (
    /\b(what.*(?:left|jobs|tasks)|who.*(?:jobs|tasks)|routines)\b/.test(
      clean,
    ) &&
    !/\b(open|show|take)\b/.test(clean)
  ) {
    const pending = context.tasks.filter((task) => !task.done);
    return {
      reply: pending.length
        ? `${pending.length} little ${pending.length === 1 ? "job" : "jobs"} left: ${pending.map((task) => `${names[task.personId]} — ${task.title.toLowerCase()}`).join("; ")}.`
        : "Every job is ticked off. Beautiful teamwork, family.",
      action: { type: "navigate", page: "routines" },
    };
  }
  if (/\b(shopping|groceries|grocery)\b/.test(clean)) {
    const remaining = context.shopping.filter((item) => !item.checked);
    return {
      reply: remaining.length
        ? `On the list: ${joinList(remaining.map((item) => item.name.toLowerCase()))}.`
        : "Your shopping list is clear. Say “add milk to shopping” to start a list.",
      action: { type: "navigate", page: "shopping" },
    };
  }
  return {
    reply:
      "I’m your local demo assistant. Try “what’s on today?”, “add bananas and milk to shopping”, “remind Leo to pack his PE kit at 8am”, or “show the calendar”. Changes stay in this browser; I don’t contact external services.",
  };
}
